import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from '../db/index.ts';
import { auditLogs, notifications } from '../db/schema.ts';

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function createRateLimiter(maxRequests: number, windowMs: number, keyPrefix: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);

    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (bucket.count >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }

    bucket.count += 1;
    next();
  };
}

const SESSION_SECRET = process.env['SESSION_SECRET'] || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createAdminSessionToken(displayName: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: 'owner',
      name: displayName.toUpperCase(),
      exp: Date.now() + SESSION_TTL_MS,
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string,
): { sub: string; name: string; exp: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    if (!timingSafeEqualString(providedSig, expectedSig)) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      name?: string;
      exp?: number;
    };
    if (decoded.sub !== 'owner' || !decoded.exp || decoded.exp <= Date.now()) {
      return null;
    }
    return {
      sub: decoded.sub,
      name: decoded.name || 'SOUNDARYA ADMIN',
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export function hashSecretPin(pin: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifySecretPin(pin: string, expectedHash: string, salt: string): boolean {
  try {
    const derived = crypto.scryptSync(pin, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function isSafeHttpOrRelativeUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const ALLOWED_IMAGE_MIME = new Map<string, number[]>([
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47]],
  ['image/webp', [0x52, 0x49, 0x46, 0x46]],
]);

export function validateUploadedImageBase64(
  dataUrlOrBase64: string,
  mimeType: string,
  maxBytes = 2_500_000,
): { valid: true; base64: string; byteLength: number } | { valid: false; error: string } {
  const magic = ALLOWED_IMAGE_MIME.get(mimeType);
  if (!magic) {
    return {
      valid: false,
      error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP image.',
    };
  }

  const raw = dataUrlOrBase64.includes(',')
    ? dataUrlOrBase64.split(',')[1]?.trim() ?? ''
    : dataUrlOrBase64.trim();

  if (!raw || !/^[A-Za-z0-9+/=]+$/.test(raw)) {
    return { valid: false, error: 'Image data is invalid or corrupted.' };
  }

  const buffer = Buffer.from(raw, 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > maxBytes) {
    return {
      valid: false,
      error: `Image must be smaller than ${Math.round(maxBytes / 1000000)} MB.`,
    };
  }

  for (let i = 0; i < magic.length; i++) {
    if (buffer[i] !== magic[i]) {
      return {
        valid: false,
        error: 'Uploaded file contents do not match the declared image format.',
      };
    }
  }

  return { valid: true, base64: raw, byteLength: buffer.byteLength };
}

export async function recordAuditLog(params: {
  eventType: string;
  actorId?: string | null;
  actorLabel: string;
  recordType?: string | null;
  recordId?: string | null;
  summary: string;
  beforeMeta?: unknown;
  afterMeta?: unknown;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      eventType: params.eventType,
      actorId: params.actorId ?? null,
      actorLabel: params.actorLabel.toUpperCase(),
      recordType: params.recordType ?? null,
      recordId: params.recordId ?? null,
      summary: params.summary,
      beforeMeta: params.beforeMeta ?? null,
      afterMeta: params.afterMeta ?? null,
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

export async function createNotification(params: {
  type: string;
  title: string;
  message: string;
  entityId?: string | null;
}): Promise<void> {
  try {
    await db.insert(notifications).values({
      type: params.type,
      title: params.title,
      message: params.message,
      entityId: params.entityId ?? null,
    });
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}

export function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  const sanitized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

export function generateBookingReference(): string {
  const year = new Date().getUTCFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `SND-${year}-${suffix}`;
}
