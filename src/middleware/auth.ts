import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { adminSecuritySettings, users } from '../db/schema.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  adminUser?: {
    id: number;
    uid: string;
    email: string;
    displayName: string;
    role: string;
  };
}

function getAllowedAdminEmails(): string[] {
  const raw = process.env['ADMIN_EMAILS'] ?? '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Your session is invalid or expired. Please sign in again.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  try {
    const uid = req.user.uid;
    const email = (req.user.email ?? '').toLowerCase();
    const allowlist = getAllowedAdminEmails();

    const [existingUser] = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    const [security] = await db
      .select()
      .from(adminSecuritySettings)
      .where(eq(adminSecuritySettings.id, 'primary'))
      .limit(1);

    const isAllowlisted = email && allowlist.includes(email);
    const isOwnerByRecord = security?.isOwnerClaimed && security.ownerUid === uid;
    const isRoleAuthorized =
      existingUser && ['owner', 'admin', 'staff'].includes(existingUser.role);

    if (!isAllowlisted && !isOwnerByRecord && !isRoleAuthorized) {
      res.status(403).json({
        error: 'Access denied. This account is not authorized to manage Soundarya Control Centre.',
      });
      return;
    }

    const effectiveRole = isOwnerByRecord
      ? 'owner'
      : isAllowlisted && (!existingUser || existingUser.role === 'viewer')
        ? 'owner'
        : existingUser?.role ?? 'admin';

    if (!existingUser) {
      const [inserted] = await db
        .insert(users)
        .values({
          uid,
          email,
          displayName: (security?.ownerAdminLabel ?? 'SOUNDARYA ADMIN').toUpperCase(),
          role: effectiveRole,
          lastLoginAt: new Date(),
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email, lastLoginAt: new Date(), updatedAt: new Date() },
        })
        .returning();
      req.adminUser = {
        id: inserted.id,
        uid: inserted.uid,
        email: inserted.email,
        displayName: inserted.displayName,
        role: inserted.role,
      };
    } else {
      req.adminUser = {
        id: existingUser.id,
        uid: existingUser.uid,
        email: existingUser.email,
        displayName: existingUser.displayName,
        role: effectiveRole,
      };
    }

    next();
  } catch (error) {
    console.error('Authorization check failed:', error);
    res.status(500).json({ error: 'Unable to verify permissions right now.' });
  }
};

export function checkOwnerEligibility(email: string | undefined, ownerClaimed: boolean): boolean {
  const allowlist = getAllowedAdminEmails();
  if (allowlist.length > 0 && email) {
    return allowlist.includes(email.toLowerCase());
  }
  return !ownerClaimed;
}
