import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { and, asc, desc, eq, gt, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import QRCode from 'qrcode';
import { db } from './src/db/index.ts';
import {
  adminSecuritySettings,
  auditLogs,
  businessSettings,
  contentVersions,
  mediaAssets,
  menuCategories,
  menuItems,
  notifications,
  reservations,
  roomAvailabilityBlocks,
  rooms,
  users,
  websiteContent,
} from './src/db/schema.ts';
import {
  checkOwnerEligibility,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  BookingError,
  computeBusinessAnalytics,
  confirmReservationTransaction,
  createPendingReservation,
  createRoomBlockSafe,
  getAllRoomsWithAvailability,
  isValidIsoDate,
  transitionReservationStatus,
} from './src/server/bookingEngine.ts';
import {
  createRateLimiter,
  csvEscape,
  hashSecretPin,
  isSafeHttpOrRelativeUrl,
  recordAuditLog,
  validateUploadedImageBase64,
  verifySecretPin,
} from './src/server/security.ts';
import { addDaysDateString, todayDateString } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Security headers suitable for iframe embedding
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const publicBookingLimiter = createRateLimiter(12, 60_000, 'booking');
const trackerLimiter = createRateLimiter(20, 60_000, 'tracker');
const pinLimiter = createRateLimiter(8, 60_000, 'pin');

// ---------- Public Media Blob Serving ----------
app.get('/api/media/:id/blob', async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid media ID.' });
      return;
    }
    const [asset] = await db
      .select({
        mimeType: mediaAssets.mimeType,
        dataBase64: mediaAssets.dataBase64,
        isPublished: mediaAssets.isPublished,
      })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id))
      .limit(1);

    if (!asset || !asset.dataBase64 || !asset.isPublished) {
      res.status(404).end();
      return;
    }

    const buf = Buffer.from(asset.dataBase64, 'base64');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  } catch (err) {
    console.error('Media serve error:', err);
    res.status(500).end();
  }
});

// ---------- Public Website Payload ----------
app.get('/api/public/site', async (_req: Request, res: Response) => {
  try {
    const [settingsRows, contentRows, roomRows, categoryRows, publishedItems] =
      await Promise.all([
        db.select().from(businessSettings).where(eq(businessSettings.id, 'primary')).limit(1),
        db.select().from(websiteContent).where(eq(websiteContent.isPublished, true)),
        db.select().from(rooms).orderBy(asc(rooms.roomNumber)),
        db.select().from(menuCategories).orderBy(asc(menuCategories.displayOrder)),
        db
          .select()
          .from(menuItems)
          .where(eq(menuItems.isPublished, true))
          .orderBy(asc(menuItems.displayOrder), asc(menuItems.id)),
      ]);

    const settingsRow = settingsRows[0];
    if (!settingsRow) {
      res.status(503).json({ error: 'Site settings are not yet initialized.' });
      return;
    }

    const catById = new Map(categoryRows.map((c) => [c.id, c]));
    const contentMap: Record<string, unknown> = {};
    for (const row of contentRows) {
      contentMap[row.sectionKey] = {
        id: row.id,
        sectionKey: row.sectionKey,
        page: row.page,
        title: row.title,
        subtitle: row.subtitle,
        body: row.body,
        imageUrl: row.imageUrl,
        isIllustrative: row.isIllustrative,
        isPublished: row.isPublished,
        version: row.version,
        updatedAt: row.updatedAt.toISOString(),
        publishedAt: row.publishedAt?.toISOString() ?? null,
      };
    }

    res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=120');
    res.json({
      settings: {
        ...settingsRow,
        updatedAt: settingsRow.updatedAt.toISOString(),
      },
      content: contentMap,
      rooms: roomRows.map((r) => ({
        id: r.id,
        roomNumber: r.roomNumber,
        code: r.code,
        name: r.name,
        description: r.description,
        imageUrl: r.imageUrl,
        isPhotoIllustrative: r.isPhotoIllustrative,
        operationalStatus: r.operationalStatus,
        nightlyRate: r.nightlyRate,
        currency: r.currency,
        maxMembers: r.maxMembers,
        maintenanceNotes: null, // Never expose internal notes publicly
        updatedAt: r.updatedAt.toISOString(),
      })),
      menuCategories: categoryRows,
      menuItems: publishedItems.map((i) => ({
        id: i.id,
        categoryId: i.categoryId,
        categorySlug: catById.get(i.categoryId)?.slug,
        categoryName: catById.get(i.categoryId)?.name,
        name: i.name,
        description: i.description,
        price: i.price,
        imageUrl: i.imageUrl,
        isPhotoIllustrative: i.isPhotoIllustrative,
        isAvailable: i.isAvailable,
        isPublished: i.isPublished,
        draftData: null, // Never leak drafts publicly
        displayOrder: i.displayOrder,
        version: i.version,
        createdAt: i.createdAt.toISOString(),
        updatedAt: i.updatedAt.toISOString(),
        publishedAt: i.publishedAt?.toISOString() ?? null,
      })),
    });
  } catch (err) {
    console.error('Failed to load public site data:', err);
    res.status(500).json({ error: 'Unable to load website details right now.' });
  }
});

// ---------- Public Live Room Availability ----------
app.get('/api/public/rooms/availability', async (req: Request, res: Response) => {
  try {
    const checkIn = typeof req.query.checkIn === 'string' ? req.query.checkIn.trim() : '';
    const checkOut = typeof req.query.checkOut === 'string' ? req.query.checkOut.trim() : '';
    const members = req.query.members ? Number(req.query.members) : undefined;

    if (!checkIn || !checkOut) {
      res.status(400).json({ error: 'Please select both check-in and check-out dates.' });
      return;
    }

    const list = await getAllRoomsWithAvailability(checkIn, checkOut);
    const enriched = list.map((room) => {
      let isAvailable = room.isAvailableForDates ?? true;
      let reason = room.unavailabilityReason ?? null;
      if (isAvailable && members && Number.isFinite(members) && room.maxMembers !== null && members > room.maxMembers) {
        isAvailable = false;
        reason = `Max capacity ${room.maxMembers} guests`;
      }
      return {
        ...room,
        maintenanceNotes: null, // Keep internal notes private
        isAvailableForDates: isAvailable,
        unavailabilityReason: reason,
      };
    });

    res.json({
      checkIn,
      checkOut,
      available: enriched.filter((r) => r.isAvailableForDates),
      unavailable: enriched.filter((r) => !r.isAvailableForDates),
    });
  } catch (err) {
    if (err instanceof BookingError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('Availability lookup error:', err);
    res.status(500).json({ error: 'Unable to check room availability right now.' });
  }
});

// ---------- Public Single Room Record ----------
app.get('/api/public/rooms/:id', async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid room identifier.' });
      return;
    }
    const checkIn = typeof req.query.checkIn === 'string' ? req.query.checkIn : undefined;
    const checkOut = typeof req.query.checkOut === 'string' ? req.query.checkOut : undefined;
    const list = await getAllRoomsWithAvailability(checkIn, checkOut);
    const found = list.find((r) => r.id === id);
    if (!found) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    res.json({ room: { ...found, maintenanceNotes: null } });
  } catch (err) {
    if (err instanceof BookingError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('Room detail error:', err);
    res.status(500).json({ error: 'Unable to load room details.' });
  }
});

// ---------- Public Booking Request Creation (ALWAYS PENDING) ----------
const CreateBookingSchema = z.object({
  roomId: z.number().int().positive(),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(7).max(20),
  checkIn: z.string().trim(),
  checkOut: z.string().trim(),
  preferredTime: z.string().trim().min(1).max(40),
  numMembers: z.number().int().min(1).max(20),
  notes: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

app.post('/api/public/bookings', publicBookingLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = CreateBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please check your booking details and complete all required fields.',
      });
      return;
    }

    const { reservation, room } = await createPendingReservation(parsed.data);

    res.status(201).json({
      booking: {
        bookingReference: reservation.bookingReference,
        roomCode: room?.code ?? `ROOM ${reservation.roomId}`,
        customerName: reservation.customerName,
        checkIn: reservation.checkIn,
        checkOut: reservation.checkOut,
        numDays: reservation.numDays,
        preferredTime: reservation.preferredTime,
        numMembers: reservation.numMembers,
        quotedRatePerNight: reservation.quotedRatePerNight,
        status: reservation.status,
        createdAt: reservation.createdAt.toISOString(),
      },
      message:
        'Your booking request has been saved with status Pending. It is not confirmed until approved by Soundarya Grand Lodge management.',
    });
  } catch (err) {
    if (err instanceof BookingError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('Create booking error:', err);
    res.status(500).json({ error: 'Unable to submit booking request right now.' });
  }
});

// ---------- Public Reservation Status Tracker (Phone last 4 verification) ----------
const TrackSchema = z.object({
  bookingReference: z.string().trim().min(6).max(40),
  phoneLast4: z.string().trim().regex(/^\d{4}$/, 'Enter the last 4 digits of the phone number used.'),
});

app.post('/api/public/bookings/track', trackerLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = TrackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Enter a valid booking reference and the last 4 digits of your phone number.',
      });
      return;
    }

    const ref = parsed.data.bookingReference.toUpperCase();
    const [row] = await db
      .select({
        bookingReference: reservations.bookingReference,
        roomId: reservations.roomId,
        customerPhone: reservations.customerPhone,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        numDays: reservations.numDays,
        numMembers: reservations.numMembers,
        preferredTime: reservations.preferredTime,
        status: reservations.status,
        quotedRatePerNight: reservations.quotedRatePerNight,
        createdAt: reservations.createdAt,
      })
      .from(reservations)
      .where(eq(reservations.bookingReference, ref))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'No reservation found matching those details.' });
      return;
    }

    const phoneDigits = row.customerPhone.replace(/\D/g, '');
    if (!phoneDigits.endsWith(parsed.data.phoneLast4)) {
      // Uniform safe error so references cannot be enumerated
      res.status(404).json({ error: 'No reservation found matching those details.' });
      return;
    }

    const [room] = await db
      .select({ code: rooms.code })
      .from(rooms)
      .where(eq(rooms.id, row.roomId))
      .limit(1);

    res.json({
      reservation: {
        bookingReference: row.bookingReference,
        roomCode: room?.code ?? 'ROOM',
        checkIn: row.checkIn,
        checkOut: row.checkOut,
        numDays: row.numDays,
        numMembers: row.numMembers,
        preferredTime: row.preferredTime,
        status: row.status,
        quotedRatePerNight: row.quotedRatePerNight,
        createdAt: row.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Track booking error:', err);
    res.status(500).json({ error: 'Unable to look up reservation status right now.' });
  }
});

// ---------- Public Digital Menu QR Code Endpoint ----------
app.get('/api/public/menu-qr', async (req: Request, res: Response) => {
  try {
    const [settings] = await db
      .select({ canonicalSiteUrl: businessSettings.canonicalSiteUrl })
      .from(businessSettings)
      .where(eq(businessSettings.id, 'primary'))
      .limit(1);

    const requestOrigin = `${req.protocol}://${req.get('host')}`;
    const envAppUrl = process.env['APP_URL'];
    const canonical = settings?.canonicalSiteUrl?.trim();
    const baseUrl = canonical || envAppUrl || requestOrigin;
    const isTemporaryUrl = !canonical;

    if (!isSafeHttpOrRelativeUrl(baseUrl)) {
      res.status(400).json({ error: 'Configured public URL is invalid.' });
      return;
    }

    const menuUrl = `${baseUrl.replace(/\/+$/, '')}/menu`;
    const format = req.query.format === 'svg' ? 'svg' : 'png';

    if (format === 'svg') {
      const svg = await QRCode.toString(menuUrl, {
        type: 'svg',
        margin: 2,
        width: 512,
        color: { dark: '#101010', light: '#F5F0E6' },
      });
      res.json({ menuUrl, isTemporaryUrl, svg });
      return;
    }

    const dataUrl = await QRCode.toDataURL(menuUrl, {
      margin: 2,
      width: 600,
      color: { dark: '#101010', light: '#F5F0E6' },
    });
    res.json({ menuUrl, isTemporaryUrl, dataUrl });
  } catch (err) {
    console.error('QR generation error:', err);
    res.status(500).json({ error: 'Unable to generate QR code.' });
  }
});

// =======================================================================
// AUTH & OWNER SETUP ROUTES
// =======================================================================
app.get('/api/auth/status', async (req: AuthRequest, res: Response) => {
  try {
    const [security] = await db
      .select()
      .from(adminSecuritySettings)
      .where(eq(adminSecuritySettings.id, 'primary'))
      .limit(1);

    const isOwnerClaimed = security?.isOwnerClaimed ?? false;
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.json({
        authenticated: false,
        email: null,
        uid: null,
        role: null,
        displayName: security?.ownerAdminLabel ?? 'SOUNDARYA ADMIN',
        isOwnerClaimed,
        isAuthorizedAdmin: false,
        canClaimOwner: false,
        pinEnabled: security?.pinEnabled ?? false,
        pinLockedUntil: security?.lockedUntil?.toISOString() ?? null,
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const { adminAuth } = await import('./src/lib/firebase-admin.ts');
    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(token);
    } catch {
      res.json({
        authenticated: false,
        email: null,
        uid: null,
        role: null,
        displayName: security?.ownerAdminLabel ?? 'SOUNDARYA ADMIN',
        isOwnerClaimed,
        isAuthorizedAdmin: false,
        canClaimOwner: false,
        pinEnabled: security?.pinEnabled ?? false,
        pinLockedUntil: null,
      });
      return;
    }

    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    const isOwnerByRecord = isOwnerClaimed && security?.ownerUid === decoded.uid;
    const isAdminEmailAllowed = checkOwnerEligibility(decoded.email, isOwnerClaimed);
    const isAuthorizedAdmin =
      isOwnerByRecord ||
      Boolean(userRow && ['owner', 'admin', 'staff'].includes(userRow.role)) ||
      (Boolean(process.env['ADMIN_EMAILS']) && isAdminEmailAllowed);

    const canClaimOwner = !isOwnerClaimed && isAdminEmailAllowed;

    res.json({
      authenticated: true,
      email: decoded.email ?? null,
      uid: decoded.uid,
      role: isOwnerByRecord ? 'owner' : userRow?.role ?? (isAuthorizedAdmin ? 'owner' : 'guest'),
      displayName: userRow?.displayName ?? security?.ownerAdminLabel ?? 'SOUNDARYA ADMIN',
      isOwnerClaimed,
      isAuthorizedAdmin,
      canClaimOwner,
      pinEnabled: security?.pinEnabled ?? false,
      pinLockedUntil: security?.lockedUntil?.toISOString() ?? null,
    });
  } catch (err) {
    console.error('Auth status error:', err);
    res.status(500).json({ error: 'Unable to check authentication status.' });
  }
});

// Protected One-Time Owner Claim (atomic transaction)
const ClaimOwnerSchema = z.object({
  adminDisplayName: z.string().trim().min(2).max(50),
  optionalPin: z
    .string()
    .trim()
    .regex(/^\d{5}$/, 'Security PIN must be exactly 5 digits.')
    .optional()
    .or(z.literal('')),
});

app.post('/api/auth/claim-owner', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = ClaimOwnerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide an administrator name and optional 5-digit PIN.' });
      return;
    }

    const uid = req.user!.uid;
    const email = (req.user!.email ?? '').toLowerCase();
    const upperLabel = parsed.data.adminDisplayName.toUpperCase();

    const claimed = await db.transaction(async (tx) => {
      const lock = await tx.execute(
        sql`SELECT * FROM admin_security_settings WHERE id = 'primary' FOR UPDATE`,
      );
      const sec = lock.rows[0] as
        | { is_owner_claimed: boolean; owner_uid: string | null }
        | undefined;

      if (sec?.is_owner_claimed) {
        throw new BookingError('Owner setup has already been completed.', 409);
      }

      if (!checkOwnerEligibility(email, false)) {
        throw new BookingError('This account is not permitted to claim ownership.', 403);
      }

      let pinHash: string | null = null;
      let pinSalt: string | null = null;
      let pinEnabled = false;
      if (parsed.data.optionalPin && /^\d{5}$/.test(parsed.data.optionalPin)) {
        const hashed = hashSecretPin(parsed.data.optionalPin);
        pinHash = hashed.hash;
        pinSalt = hashed.salt;
        pinEnabled = true;
      }

      await tx
        .update(adminSecuritySettings)
        .set({
          isOwnerClaimed: true,
          ownerUid: uid,
          ownerAdminLabel: upperLabel,
          pinEnabled,
          pinHash,
          pinSalt,
          failedAttempts: 0,
          lockedUntil: null,
          updatedAt: new Date(),
        })
        .where(eq(adminSecuritySettings.id, 'primary'));

      const [ownerUser] = await tx
        .insert(users)
        .values({
          uid,
          email,
          displayName: upperLabel,
          role: 'owner',
          lastLoginAt: new Date(),
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email,
            displayName: upperLabel,
            role: 'owner',
            lastLoginAt: new Date(),
            updatedAt: new Date(),
          },
        })
        .returning();

      await tx.insert(auditLogs).values({
        eventType: 'owner_initialized',
        actorId: uid,
        actorLabel: upperLabel,
        recordType: 'security',
        recordId: 'primary',
        summary: `Owner administration initialized (${upperLabel}) with optional secondary PIN ${pinEnabled ? 'enabled' : 'not set'}.`,
      });

      return { ownerUser, pinEnabled };
    });

    res.status(201).json({
      success: true,
      displayName: claimed.ownerUser.displayName,
      role: claimed.ownerUser.role,
      pinEnabled: claimed.pinEnabled,
    });
  } catch (err) {
    if (err instanceof BookingError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('Claim owner error:', err);
    res.status(500).json({ error: 'Unable to complete owner setup right now.' });
  }
});

// Secondary 5-digit PIN verification (strictly inside authenticated admin session)
app.post('/api/admin/security/verify-pin', pinLimiter, requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const [sec] = await db
      .select()
      .from(adminSecuritySettings)
      .where(eq(adminSecuritySettings.id, 'primary'))
      .limit(1);

    if (!sec || !sec.pinEnabled || !sec.pinHash || !sec.pinSalt) {
      res.json({ verified: true, pinEnabled: false });
      return;
    }

    if (sec.lockedUntil && sec.lockedUntil.getTime() > Date.now()) {
      res.status(423).json({
        error: 'Security PIN is temporarily locked due to repeated failed attempts. Please try again later.',
      });
      return;
    }

    if (!verifySecretPin(pin, sec.pinHash, sec.pinSalt)) {
      const nextAttempts = sec.failedAttempts + 1;
      const shouldLock = nextAttempts >= 5;
      await db
        .update(adminSecuritySettings)
        .set({
          failedAttempts: nextAttempts,
          lockedUntil: shouldLock ? new Date(Date.now() + 15 * 60_000) : null,
          updatedAt: new Date(),
        })
        .where(eq(adminSecuritySettings.id, 'primary'));

      await recordAuditLog({
        eventType: 'login_pin_failed',
        actorId: req.adminUser!.uid,
        actorLabel: req.adminUser!.displayName,
        recordType: 'security',
        summary: shouldLock
          ? 'Secondary PIN locked for 15 minutes after 5 failed attempts.'
          : `Failed secondary PIN attempt (${nextAttempts}/5).`,
      });

      res.status(401).json({
        error: shouldLock
          ? 'Too many incorrect PIN attempts. Locked for 15 minutes.'
          : `Incorrect PIN (${5 - nextAttempts} attempts remaining).`,
      });
      return;
    }

    await db
      .update(adminSecuritySettings)
      .set({ failedAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(adminSecuritySettings.id, 'primary'));

    await recordAuditLog({
      eventType: 'login_success',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'security',
      summary: 'Administrator verified secondary PIN for Control Centre access.',
    });

    res.json({ verified: true, pinEnabled: true });
  } catch (err) {
    console.error('PIN verification error:', err);
    res.status(500).json({ error: 'PIN verification failed.' });
  }
});

// =======================================================================
// PROTECTED ADMIN API ROUTES (All require Firebase token + DB RBAC)
// =======================================================================

// --- Analytics & Overview ---
app.get('/api/admin/analytics', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const preset = typeof req.query.preset === 'string' ? req.query.preset : '30d';
    const today = todayDateString();
    let from = today;
    let to = today;
    let label = 'Today';

    if (preset === '7d') {
      from = addDaysDateString(today, -6);
      label = 'Last 7 Days';
    } else if (preset === '30d') {
      from = addDaysDateString(today, -29);
      label = 'Last 30 Days';
    } else if (preset === 'month') {
      from = `${today.slice(0, 7)}-01`;
      label = 'This Month';
    } else if (preset === 'custom') {
      const qFrom = typeof req.query.from === 'string' ? req.query.from : '';
      const qTo = typeof req.query.to === 'string' ? req.query.to : '';
      if (!isValidIsoDate(qFrom) || !isValidIsoDate(qTo) || qTo < qFrom) {
        res.status(400).json({ error: 'Provide a valid custom date range.' });
        return;
      }
      from = qFrom;
      to = qTo;
      label = `${qFrom} to ${qTo}`;
    }

    const payload = await computeBusinessAnalytics(from, to, label);
    res.json(payload);
  } catch (err) {
    console.error('Analytics error:', err);
    res.status(500).json({ error: 'Unable to calculate analytics right now.' });
  }
});

// --- Rooms & Maintenance ---
app.get('/api/admin/rooms', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const roomRows = await db.select().from(rooms).orderBy(asc(rooms.roomNumber));
    const blockRows = await db
      .select()
      .from(roomAvailabilityBlocks)
      .orderBy(desc(roomAvailabilityBlocks.startDate));
    const roomMap = new Map(roomRows.map((r) => [r.id, r.code]));

    res.json({
      rooms: roomRows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() })),
      blocks: blockRows.map((b) => ({
        ...b,
        roomCode: roomMap.get(b.roomId) ?? `ROOM ${b.roomId}`,
        createdAt: b.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Admin rooms fetch error:', err);
    res.status(500).json({ error: 'Unable to fetch room inventory.' });
  }
});

const UpdateRoomSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(1000).optional(),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  isPhotoIllustrative: z.boolean().optional(),
  operationalStatus: z
    .enum(['available', 'booked', 'temporarily_unavailable', 'maintenance'])
    .optional(),
  nightlyRate: z.number().int().min(0).max(500000).nullable().optional(),
  maxMembers: z.number().int().min(1).max(20).nullable().optional(),
  maintenanceNotes: z.string().trim().max(500).nullable().optional(),
});

app.patch('/api/admin/rooms/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid room ID.' });
      return;
    }
    const parsed = UpdateRoomSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid room update details.' });
      return;
    }
    if (parsed.data.imageUrl && !isSafeHttpOrRelativeUrl(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Invalid image URL.' });
      return;
    }

    const [before] = await db.select().from(rooms).where(eq(rooms.id, id)).limit(1);
    if (!before) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }

    const [updated] = await db
      .update(rooms)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, id))
      .returning();

    await recordAuditLog({
      eventType: 'room_updated',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'room',
      recordId: updated.code,
      summary: `Updated ${updated.code} details / operational status (${updated.operationalStatus}).`,
      beforeMeta: {
        operationalStatus: before.operationalStatus,
        nightlyRate: before.nightlyRate,
        maxMembers: before.maxMembers,
      },
      afterMeta: {
        operationalStatus: updated.operationalStatus,
        nightlyRate: updated.nightlyRate,
        maxMembers: updated.maxMembers,
      },
    });

    res.json({ room: { ...updated, updatedAt: updated.updatedAt.toISOString() } });
  } catch (err) {
    console.error('Update room error:', err);
    res.status(500).json({ error: 'Unable to update room.' });
  }
});

const CreateBlockSchema = z.object({
  roomId: z.number().int().positive(),
  startDate: z.string().trim(),
  endDate: z.string().trim(),
  blockType: z.enum(['maintenance', 'unavailable']).default('maintenance'),
  reason: z.string().trim().min(2).max(300),
});

app.post('/api/admin/room-blocks', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = CreateBlockSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide room, valid dates, and a reason for blocking.' });
      return;
    }
    const result = await createRoomBlockSafe({
      ...parsed.data,
      adminActor: req.adminUser!,
    });
    res.status(201).json({
      block: {
        ...result.block,
        roomCode: result.roomCode,
        createdAt: result.block.createdAt.toISOString(),
      },
    });
  } catch (err) {
    if (err instanceof BookingError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('Create block error:', err);
    res.status(500).json({ error: 'Unable to save maintenance block.' });
  }
});

app.delete('/api/admin/room-blocks/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid block ID.' });
      return;
    }
    const [removed] = await db
      .delete(roomAvailabilityBlocks)
      .where(eq(roomAvailabilityBlocks.id, id))
      .returning();

    if (!removed) {
      res.status(404).json({ error: 'Block not found.' });
      return;
    }

    await recordAuditLog({
      eventType: 'maintenance_block_removed',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'room_block',
      recordId: String(id),
      summary: `Removed ${removed.blockType} block (${removed.startDate} → ${removed.endDate}).`,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Delete block error:', err);
    res.status(500).json({ error: 'Unable to remove block.' });
  }
});

// --- Reservations Management ---
app.get('/api/admin/reservations', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
    const roomRows = await db.select({ id: rooms.id, code: rooms.code }).from(rooms);
    const roomMap = new Map(roomRows.map((r) => [r.id, r.code]));

    const rows =
      statusFilter && statusFilter !== 'all'
        ? await db
            .select()
            .from(reservations)
            .where(eq(reservations.status, statusFilter))
            .orderBy(desc(reservations.createdAt))
        : await db.select().from(reservations).orderBy(desc(reservations.createdAt));

    res.json({
      reservations: rows.map((r) => ({
        ...r,
        roomCode: roomMap.get(r.roomId) ?? `ROOM ${r.roomId}`,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
        confirmedAt: r.confirmedAt?.toISOString() ?? null,
        cancelledAt: r.cancelledAt?.toISOString() ?? null,
        completedAt: r.completedAt?.toISOString() ?? null,
      })),
    });
  } catch (err) {
    console.error('Reservations fetch error:', err);
    res.status(500).json({ error: 'Unable to fetch reservations.' });
  }
});

app.post('/api/admin/reservations/:id/confirm', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid reservation ID.' });
      return;
    }
    const { reservation, roomCode } = await confirmReservationTransaction(id, req.adminUser!);
    res.json({
      reservation: {
        ...reservation,
        roomCode,
        createdAt: reservation.createdAt.toISOString(),
        updatedAt: reservation.updatedAt.toISOString(),
        confirmedAt: reservation.confirmedAt?.toISOString() ?? null,
        cancelledAt: reservation.cancelledAt?.toISOString() ?? null,
        completedAt: reservation.completedAt?.toISOString() ?? null,
      },
    });
  } catch (err) {
    if (err instanceof BookingError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('Confirm reservation error:', err);
    res.status(500).json({ error: 'Unable to confirm reservation.' });
  }
});

const TransitionSchema = z.object({
  adminNotes: z.string().trim().max(500).optional(),
});

for (const action of ['reject', 'cancel', 'complete'] as const) {
  const nextStatus =
    action === 'reject' ? 'rejected' : action === 'cancel' ? 'cancelled' : 'completed';
  app.post(
    `/api/admin/reservations/:id/${action}`,
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'Invalid reservation ID.' });
          return;
        }
        const parsed = TransitionSchema.safeParse(req.body ?? {});
        const { reservation, roomCode } = await transitionReservationStatus(
          id,
          nextStatus,
          parsed.success ? parsed.data.adminNotes : undefined,
          req.adminUser!,
        );
        res.json({
          reservation: {
            ...reservation,
            roomCode,
            createdAt: reservation.createdAt.toISOString(),
            updatedAt: reservation.updatedAt.toISOString(),
            confirmedAt: reservation.confirmedAt?.toISOString() ?? null,
            cancelledAt: reservation.cancelledAt?.toISOString() ?? null,
            completedAt: reservation.completedAt?.toISOString() ?? null,
          },
        });
      } catch (err) {
        if (err instanceof BookingError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        console.error(`Reservation ${action} error:`, err);
        res.status(500).json({ error: `Unable to ${action} reservation.` });
      }
    },
  );
}

// Secure CSV Export with formula-injection neutralization
app.get('/api/admin/export/reservations.csv', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const roomRows = await db.select({ id: rooms.id, code: rooms.code }).from(rooms);
    const roomMap = new Map(roomRows.map((r) => [r.id, r.code]));
    const rows = await db.select().from(reservations).orderBy(desc(reservations.createdAt));

    const header = [
      'Booking Reference',
      'Customer Name',
      'Customer Phone',
      'Room',
      'Check-in',
      'Check-out',
      'Days',
      'Members',
      'Quoted Rate',
      'Status',
      'Request Date',
    ]
      .map(csvEscape)
      .join(',');

    const lines = rows.map((r) =>
      [
        r.bookingReference,
        r.customerName,
        r.customerPhone,
        roomMap.get(r.roomId) ?? `ROOM ${r.roomId}`,
        r.checkIn,
        r.checkOut,
        r.numDays,
        r.numMembers,
        r.quotedRatePerNight ?? 'Not configured',
        r.status,
        r.createdAt.toISOString(),
      ]
        .map(csvEscape)
        .join(','),
    );

    await recordAuditLog({
      eventType: 'report_exported',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'reservation_export',
      summary: `Exported ${rows.length} reservation records to CSV.`,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="soundarya-reservations.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    console.error('CSV export error:', err);
    res.status(500).json({ error: 'Unable to export reservations.' });
  }
});

// --- Restaurant Menu Management (Draft -> Publish -> Version Rollback) ---
app.get('/api/admin/menu', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const categories = await db
      .select()
      .from(menuCategories)
      .orderBy(asc(menuCategories.displayOrder));
    const items = await db
      .select()
      .from(menuItems)
      .orderBy(asc(menuItems.displayOrder), asc(menuItems.id));
    const catMap = new Map(categories.map((c) => [c.id, c]));

    res.json({
      categories,
      items: items.map((i) => ({
        ...i,
        categorySlug: catMap.get(i.categoryId)?.slug,
        categoryName: catMap.get(i.categoryId)?.name,
        createdAt: i.createdAt.toISOString(),
        updatedAt: i.updatedAt.toISOString(),
        publishedAt: i.publishedAt?.toISOString() ?? null,
      })),
    });
  } catch (err) {
    console.error('Admin menu error:', err);
    res.status(500).json({ error: 'Unable to fetch restaurant menu.' });
  }
});

const MenuItemSchema = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).default(''),
  price: z.number().int().min(0).max(50000).nullable().optional(),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  isPhotoIllustrative: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  isPublished: z.boolean().default(false),
  displayOrder: z.number().int().min(0).max(1000).default(0),
});

app.post('/api/admin/menu', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = MenuItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid dish name and category.' });
      return;
    }
    if (parsed.data.imageUrl && !isSafeHttpOrRelativeUrl(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Invalid dish image URL.' });
      return;
    }

    const [created] = await db
      .insert(menuItems)
      .values({
        categoryId: parsed.data.categoryId,
        name: parsed.data.name,
        description: parsed.data.description,
        price: parsed.data.price ?? null,
        imageUrl: parsed.data.imageUrl ?? null,
        isPhotoIllustrative: parsed.data.isPhotoIllustrative,
        isAvailable: parsed.data.isAvailable,
        isPublished: parsed.data.isPublished,
        displayOrder: parsed.data.displayOrder,
        version: 1,
        publishedAt: parsed.data.isPublished ? new Date() : null,
      })
      .returning();

    await recordAuditLog({
      eventType: 'menu_item_created',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'menu_item',
      recordId: String(created.id),
      summary: `Added dish "${created.name}" (${created.isPublished ? 'Published' : 'Draft'}).`,
      afterMeta: { name: created.name, price: created.price, isPublished: created.isPublished },
    });

    res.status(201).json({
      item: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
        publishedAt: created.publishedAt?.toISOString() ?? null,
      },
    });
  } catch (err) {
    console.error('Create menu item error:', err);
    res.status(500).json({ error: 'Unable to create menu dish.' });
  }
});

app.patch('/api/admin/menu/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid menu item ID.' });
      return;
    }
    const mode = req.body?.mode === 'draft' ? 'draft' : 'publish';
    const parsed = MenuItemSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid dish details.' });
      return;
    }
    if (parsed.data.imageUrl && !isSafeHttpOrRelativeUrl(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Invalid dish image URL.' });
      return;
    }

    const [before] = await db.select().from(menuItems).where(eq(menuItems.id, id)).limit(1);
    if (!before) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }

    if (mode === 'draft') {
      const [updated] = await db
        .update(menuItems)
        .set({
          draftData: parsed.data,
          updatedAt: new Date(),
        })
        .where(eq(menuItems.id, id))
        .returning();
      res.json({ item: updated, mode: 'draft' });
      return;
    }

    // Save snapshot of previous version for rollback
    await db.insert(contentVersions).values({
      entityType: 'menu_item',
      entityId: String(id),
      versionNumber: before.version,
      snapshot: {
        name: before.name,
        description: before.description,
        price: before.price,
        imageUrl: before.imageUrl,
        isAvailable: before.isAvailable,
        isPublished: before.isPublished,
        categoryId: before.categoryId,
        displayOrder: before.displayOrder,
      },
      summary: `Version ${before.version} before edit`,
      createdBy: req.adminUser!.displayName,
    });

    const [updated] = await db
      .update(menuItems)
      .set({
        ...parsed.data,
        draftData: null,
        version: before.version + 1,
        publishedAt:
          parsed.data.isPublished ?? before.isPublished ? new Date() : before.publishedAt,
        updatedAt: new Date(),
      })
      .where(eq(menuItems.id, id))
      .returning();

    await recordAuditLog({
      eventType: before.price !== updated.price ? 'menu_price_updated' : 'menu_item_updated',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'menu_item',
      recordId: String(id),
      summary: `Updated "${updated.name}" (v${updated.version}).`,
      beforeMeta: { price: before.price, isPublished: before.isPublished, isAvailable: before.isAvailable },
      afterMeta: { price: updated.price, isPublished: updated.isPublished, isAvailable: updated.isAvailable },
    });

    res.json({
      item: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
        publishedAt: updated.publishedAt?.toISOString() ?? null,
      },
    });
  } catch (err) {
    console.error('Update menu item error:', err);
    res.status(500).json({ error: 'Unable to update menu dish.' });
  }
});

app.delete('/api/admin/menu/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid menu item ID.' });
      return;
    }
    const [deleted] = await db.delete(menuItems).where(eq(menuItems.id, id)).returning();
    if (!deleted) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    await recordAuditLog({
      eventType: 'menu_item_deleted',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'menu_item',
      recordId: String(id),
      summary: `Removed dish "${deleted.name}".`,
    });
    res.json({ success: true });
  } catch (err) {
    console.error('Delete menu item error:', err);
    res.status(500).json({ error: 'Unable to delete menu dish.' });
  }
});

// --- Website Content Management & Version Rollback ---
app.get('/api/admin/content', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const sections = await db.select().from(websiteContent).orderBy(asc(websiteContent.id));
    const versions = await db
      .select()
      .from(contentVersions)
      .orderBy(desc(contentVersions.createdAt))
      .limit(40);
    res.json({
      sections: sections.map((s) => ({
        ...s,
        updatedAt: s.updatedAt.toISOString(),
        publishedAt: s.publishedAt?.toISOString() ?? null,
      })),
      versions: versions.map((v) => ({
        ...v,
        createdAt: v.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Content fetch error:', err);
    res.status(500).json({ error: 'Unable to load website content.' });
  }
});

const ContentUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().max(300).default(''),
  body: z.string().trim().max(3000).default(''),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  isIllustrative: z.boolean().optional(),
  mode: z.enum(['draft', 'publish']).default('publish'),
});

app.patch('/api/admin/content/:sectionKey', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const sectionKey = req.params.sectionKey;
    const parsed = ContentUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid content fields.' });
      return;
    }
    if (parsed.data.imageUrl && !isSafeHttpOrRelativeUrl(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Invalid image URL.' });
      return;
    }

    const [before] = await db
      .select()
      .from(websiteContent)
      .where(eq(websiteContent.sectionKey, sectionKey))
      .limit(1);

    if (!before) {
      res.status(404).json({ error: 'Content section not found.' });
      return;
    }

    if (parsed.data.mode === 'draft') {
      const [updated] = await db
        .update(websiteContent)
        .set({
          draftPayload: {
            title: parsed.data.title,
            subtitle: parsed.data.subtitle,
            body: parsed.data.body,
            imageUrl: parsed.data.imageUrl ?? before.imageUrl,
            isIllustrative: parsed.data.isIllustrative ?? before.isIllustrative,
          },
          updatedAt: new Date(),
        })
        .where(eq(websiteContent.id, before.id))
        .returning();
      res.json({ section: updated, mode: 'draft' });
      return;
    }

    // Store rollback snapshot
    await db.insert(contentVersions).values({
      entityType: 'website_content',
      entityId: sectionKey,
      versionNumber: before.version,
      snapshot: {
        title: before.title,
        subtitle: before.subtitle,
        body: before.body,
        imageUrl: before.imageUrl,
        isIllustrative: before.isIllustrative,
      },
      summary: `Section ${sectionKey} v${before.version}`,
      createdBy: req.adminUser!.displayName,
    });

    const [updated] = await db
      .update(websiteContent)
      .set({
        title: parsed.data.title,
        subtitle: parsed.data.subtitle,
        body: parsed.data.body,
        imageUrl: parsed.data.imageUrl !== undefined ? parsed.data.imageUrl : before.imageUrl,
        isIllustrative:
          parsed.data.isIllustrative !== undefined
            ? parsed.data.isIllustrative
            : before.isIllustrative,
        draftPayload: null,
        isPublished: true,
        version: before.version + 1,
        publishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(websiteContent.id, before.id))
      .returning();

    await recordAuditLog({
      eventType: 'content_published',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'website_content',
      recordId: sectionKey,
      summary: `Published "${sectionKey}" (v${updated.version}).`,
    });

    res.json({
      section: {
        ...updated,
        updatedAt: updated.updatedAt.toISOString(),
        publishedAt: updated.publishedAt?.toISOString() ?? null,
      },
    });
  } catch (err) {
    console.error('Update content error:', err);
    res.status(500).json({ error: 'Unable to save content section.' });
  }
});

app.post('/api/admin/versions/:id/restore', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const [ver] = await db
      .select()
      .from(contentVersions)
      .where(eq(contentVersions.id, id))
      .limit(1);

    if (!ver) {
      res.status(404).json({ error: 'Version record not found.' });
      return;
    }

    const snap = ver.snapshot as Record<string, unknown>;
    if (ver.entityType === 'website_content') {
      await db
        .update(websiteContent)
        .set({
          title: String(snap.title ?? ''),
          subtitle: String(snap.subtitle ?? ''),
          body: String(snap.body ?? ''),
          imageUrl: snap.imageUrl ? String(snap.imageUrl) : null,
          isIllustrative: Boolean(snap.isIllustrative),
          draftPayload: null,
          publishedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(websiteContent.sectionKey, ver.entityId));
    } else if (ver.entityType === 'menu_item') {
      const itemId = Number(ver.entityId);
      await db
        .update(menuItems)
        .set({
          name: String(snap.name ?? ''),
          description: String(snap.description ?? ''),
          price: typeof snap.price === 'number' ? snap.price : null,
          imageUrl: snap.imageUrl ? String(snap.imageUrl) : null,
          isAvailable: Boolean(snap.isAvailable),
          isPublished: Boolean(snap.isPublished),
          draftData: null,
          updatedAt: new Date(),
        })
        .where(eq(menuItems.id, itemId));
    }

    await recordAuditLog({
      eventType: 'content_restored',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: ver.entityType,
      recordId: ver.entityId,
      summary: `Restored ${ver.entityType} "${ver.entityId}" to version ${ver.versionNumber}.`,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Restore version error:', err);
    res.status(500).json({ error: 'Unable to restore version.' });
  }
});

// --- Business Information, Contact, Hours, Reviews, Languages ---
const SettingsUpdateSchema = z.object({
  businessName: z.string().trim().min(2).max(150).optional(),
  tagline: z.string().trim().min(2).max(200).optional(),
  phone: z.string().trim().min(7).max(25).optional(),
  whatsappNumber: z.string().trim().min(7).max(25).optional(),
  address: z.string().trim().min(5).max(500).optional(),
  pinCode: z.string().trim().min(4).max(12).optional(),
  openingTime: z.string().trim().min(2).max(30).optional(),
  closingTime: z.string().trim().min(2).max(30).optional(),
  operatingDays: z.string().trim().min(2).max(100).optional(),
  displayedRating: z.string().trim().min(1).max(10).optional(),
  displayedReviewCount: z.number().int().min(0).max(10000000).optional(),
  googleMapsUrl: z.string().trim().max(500).optional(),
  googleReviewsUrl: z.string().trim().max(500).nullable().optional(),
  canonicalSiteUrl: z.string().trim().max(500).nullable().optional(),
  activeLanguage: z.enum(['en', 'kn', 'hi']).optional(),
  enabledLanguages: z.array(z.enum(['en', 'kn', 'hi'])).min(1).optional(),
  socialLinks: z.record(z.string(), z.string()).optional(),
});

app.get('/api/admin/settings', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const [settings] = await db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.id, 'primary'))
      .limit(1);
    const [security] = await db
      .select({
        ownerAdminLabel: adminSecuritySettings.ownerAdminLabel,
        pinEnabled: adminSecuritySettings.pinEnabled,
        isOwnerClaimed: adminSecuritySettings.isOwnerClaimed,
      })
      .from(adminSecuritySettings)
      .where(eq(adminSecuritySettings.id, 'primary'))
      .limit(1);
    res.json({ settings, security });
  } catch (err) {
    console.error('Admin settings error:', err);
    res.status(500).json({ error: 'Unable to load settings.' });
  }
});

app.patch('/api/admin/settings', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = SettingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid business settings values.' });
      return;
    }
    if (parsed.data.googleMapsUrl && !isSafeHttpOrRelativeUrl(parsed.data.googleMapsUrl)) {
      res.status(400).json({ error: 'Invalid Google Maps URL.' });
      return;
    }
    if (parsed.data.googleReviewsUrl && !isSafeHttpOrRelativeUrl(parsed.data.googleReviewsUrl)) {
      res.status(400).json({ error: 'Invalid Google Reviews URL.' });
      return;
    }
    if (parsed.data.canonicalSiteUrl && !isSafeHttpOrRelativeUrl(parsed.data.canonicalSiteUrl)) {
      res.status(400).json({ error: 'Invalid canonical site URL.' });
      return;
    }

    const [updated] = await db
      .update(businessSettings)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(businessSettings.id, 'primary'))
      .returning();

    await recordAuditLog({
      eventType: 'business_settings_updated',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'business_settings',
      recordId: 'primary',
      summary: 'Updated business information, hours, reviews, or canonical URL.',
      afterMeta: Object.keys(parsed.data),
    });

    res.json({ settings: { ...updated, updatedAt: updated.updatedAt.toISOString() } });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Unable to update business settings.' });
  }
});

// --- Admin Security Profile & Optional PIN ---
const SecurityUpdateSchema = z.object({
  ownerAdminLabel: z.string().trim().min(2).max(50).optional(),
  newPin: z
    .string()
    .trim()
    .regex(/^\d{5}$/, 'PIN must be exactly 5 digits.')
    .optional(),
  disablePin: z.boolean().optional(),
});

app.patch('/api/admin/security', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = SecurityUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid admin name or 5-digit PIN.' });
      return;
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.ownerAdminLabel) {
      const upper = parsed.data.ownerAdminLabel.toUpperCase();
      updates.ownerAdminLabel = upper;
      await db
        .update(users)
        .set({ displayName: upper, updatedAt: new Date() })
        .where(eq(users.uid, req.adminUser!.uid));
    }
    if (parsed.data.newPin) {
      const { hash, salt } = hashSecretPin(parsed.data.newPin);
      updates.pinHash = hash;
      updates.pinSalt = salt;
      updates.pinEnabled = true;
      updates.failedAttempts = 0;
      updates.lockedUntil = null;
    } else if (parsed.data.disablePin) {
      updates.pinHash = null;
      updates.pinSalt = null;
      updates.pinEnabled = false;
    }

    const [updated] = await db
      .update(adminSecuritySettings)
      .set(updates)
      .where(eq(adminSecuritySettings.id, 'primary'))
      .returning({
        ownerAdminLabel: adminSecuritySettings.ownerAdminLabel,
        pinEnabled: adminSecuritySettings.pinEnabled,
        isOwnerClaimed: adminSecuritySettings.isOwnerClaimed,
      });

    await recordAuditLog({
      eventType: 'security_settings_updated',
      actorId: req.adminUser!.uid,
      actorLabel: updated.ownerAdminLabel,
      recordType: 'security',
      recordId: 'primary',
      summary: 'Updated administrator display label or secondary PIN preference.',
    });

    res.json({ security: updated });
  } catch (err) {
    console.error('Security update error:', err);
    res.status(500).json({ error: 'Unable to update security settings.' });
  }
});

// --- Media Library ---
app.get('/api/admin/media', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const assets = await db
      .select({
        id: mediaAssets.id,
        category: mediaAssets.category,
        title: mediaAssets.title,
        altText: mediaAssets.altText,
        url: mediaAssets.url,
        mimeType: mediaAssets.mimeType,
        fileSizeBytes: mediaAssets.fileSizeBytes,
        isIllustrative: mediaAssets.isIllustrative,
        isPublished: mediaAssets.isPublished,
        uploadedBy: mediaAssets.uploadedBy,
        createdAt: mediaAssets.createdAt,
      })
      .from(mediaAssets)
      .orderBy(desc(mediaAssets.createdAt));

    res.json({
      assets: assets.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
    });
  } catch (err) {
    console.error('Media list error:', err);
    res.status(500).json({ error: 'Unable to load media library.' });
  }
});

const MediaUploadSchema = z.object({
  category: z.enum([
    'homepage',
    'restaurant_interior',
    'lodge_exterior',
    'room_photography',
    'breakfast',
    'lunch',
    'dinner',
    'about_us',
    'brand_identity',
  ]),
  title: z.string().trim().min(2).max(120),
  altText: z.string().trim().max(300).default(''),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  dataBase64: z.string().min(16),
  isIllustrative: z.boolean().default(false),
});

app.post('/api/admin/media', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = MediaUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid title, category, and JPEG/PNG/WebP image.' });
      return;
    }

    const validated = validateUploadedImageBase64(parsed.data.dataBase64, parsed.data.mimeType);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const [created] = await db
      .insert(mediaAssets)
      .values({
        category: parsed.data.category,
        title: parsed.data.title,
        altText: parsed.data.altText,
        url: '/pending',
        mimeType: parsed.data.mimeType,
        fileSizeBytes: validated.byteLength,
        dataBase64: validated.base64,
        isIllustrative: parsed.data.isIllustrative,
        isPublished: true,
        uploadedBy: req.adminUser!.displayName,
      })
      .returning();

    const finalUrl = `/api/media/${created.id}/blob`;
    await db
      .update(mediaAssets)
      .set({ url: finalUrl })
      .where(eq(mediaAssets.id, created.id));

    await recordAuditLog({
      eventType: 'media_uploaded',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'media_asset',
      recordId: String(created.id),
      summary: `Uploaded "${created.title}" to ${created.category}.`,
    });

    res.status(201).json({
      asset: {
        id: created.id,
        category: created.category,
        title: created.title,
        altText: created.altText,
        url: finalUrl,
        mimeType: created.mimeType,
        fileSizeBytes: created.fileSizeBytes,
        isIllustrative: created.isIllustrative,
        isPublished: created.isPublished,
        uploadedBy: created.uploadedBy,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Media upload error:', err);
    res.status(500).json({ error: 'Unable to upload image.' });
  }
});

app.delete('/api/admin/media/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid media ID.' });
      return;
    }
    const [deleted] = await db.delete(mediaAssets).where(eq(mediaAssets.id, id)).returning({
      id: mediaAssets.id,
      title: mediaAssets.title,
    });
    if (!deleted) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    await recordAuditLog({
      eventType: 'media_deleted',
      actorId: req.adminUser!.uid,
      actorLabel: req.adminUser!.displayName,
      recordType: 'media_asset',
      recordId: String(id),
      summary: `Deleted media asset "${deleted.title}".`,
    });
    res.json({ success: true });
  } catch (err) {
    console.error('Media delete error:', err);
    res.status(500).json({ error: 'Unable to delete media asset.' });
  }
});

// --- Notifications & Audit Logs ---
app.get('/api/admin/notifications', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({
      notifications: rows.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })),
      unreadCount: rows.filter((n) => !n.isRead).length,
    });
  } catch (err) {
    console.error('Notifications fetch error:', err);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

app.post('/api/admin/notifications/mark-read', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.isRead, false));
    res.json({ success: true });
  } catch (err) {
    console.error('Mark read error:', err);
    res.status(500).json({ error: 'Unable to update notifications.' });
  }
});

app.get('/api/admin/audit-logs', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const eventFilter = typeof req.query.eventType === 'string' ? req.query.eventType.trim() : '';
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const fromDate = typeof req.query.from === 'string' ? req.query.from.trim() : '';
    const toDate = typeof req.query.to === 'string' ? req.query.to.trim() : '';

    const conditions = [];
    if (eventFilter && eventFilter !== 'all') {
      conditions.push(eq(auditLogs.eventType, eventFilter));
    }
    if (fromDate && isValidIsoDate(fromDate)) {
      conditions.push(gt(auditLogs.createdAt, new Date(`${fromDate}T00:00:00Z`)));
    }
    if (toDate && isValidIsoDate(toDate)) {
      conditions.push(lt(auditLogs.createdAt, new Date(`${toDate}T23:59:59Z`)));
    }

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(auditLogs)
            .where(and(...conditions))
            .orderBy(desc(auditLogs.createdAt))
            .limit(200)
        : await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(200);

    const filtered = search
      ? rows.filter(
          (r) =>
            r.summary.toLowerCase().includes(search) ||
            r.actorLabel.toLowerCase().includes(search) ||
            (r.recordId ?? '').toLowerCase().includes(search),
        )
      : rows;

    res.json({
      logs: filtered.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
    });
  } catch (err) {
    console.error('Audit logs error:', err);
    res.status(500).json({ error: 'Unable to load audit logs.' });
  }
});

// Unknown API route 404
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

// ---------- Vite Middleware (Dev) or Static Assets (Prod) ----------
const PORT = Number(process.env['PORT'] ?? 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          maxAge: '1h',
          setHeaders: (res, filePath) => {
            if (filePath.includes(`${path.sep}assets${path.sep}`)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
          },
        }),
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Soundarya Hospitality Platform listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
