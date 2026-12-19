import { and, asc, desc, eq, gt, gte, lt, lte, ne, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  customers,
  menuCategories,
  menuItems,
  notifications,
  reservations,
  roomAvailabilityBlocks,
  rooms,
} from '../db/schema.ts';
import {
  addDaysDateString,
  calculateNights,
  todayDateString,
  type AnalyticsPayload,
  type RoomOperationalStatus,
  type RoomRecord,
} from '../shared/types.ts';
import { generateBookingReference } from './security.ts';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export class BookingError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function getAllRoomsWithAvailability(
  checkIn?: string,
  checkOut?: string,
): Promise<RoomRecord[]> {
  const allRooms = await db.select().from(rooms).orderBy(asc(rooms.roomNumber));

  if (!checkIn || !checkOut) {
    return allRooms.map((r) => ({
      ...r,
      operationalStatus: r.operationalStatus as RoomOperationalStatus,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut) || checkOut <= checkIn) {
    throw new BookingError('Check-out date must be after check-in date.', 400);
  }

  // Overlap condition using check-in inclusive, check-out exclusive: [start, end)
  const confirmedOverlaps = await db
    .select({
      roomId: reservations.roomId,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
    })
    .from(reservations)
    .where(
      and(
        eq(reservations.status, 'confirmed'),
        lt(reservations.checkIn, checkOut),
        gt(reservations.checkOut, checkIn),
      ),
    );

  const blockOverlaps = await db
    .select({
      roomId: roomAvailabilityBlocks.roomId,
      blockType: roomAvailabilityBlocks.blockType,
      reason: roomAvailabilityBlocks.reason,
      startDate: roomAvailabilityBlocks.startDate,
      endDate: roomAvailabilityBlocks.endDate,
    })
    .from(roomAvailabilityBlocks)
    .where(
      and(
        lt(roomAvailabilityBlocks.startDate, checkOut),
        gt(roomAvailabilityBlocks.endDate, checkIn),
      ),
    );

  const confirmedSet = new Set(confirmedOverlaps.map((o) => o.roomId));
  const blockMap = new Map<number, { blockType: string; reason: string }>();
  for (const blk of blockOverlaps) {
    if (!blockMap.has(blk.roomId)) {
      blockMap.set(blk.roomId, { blockType: blk.blockType, reason: blk.reason });
    }
  }

  return allRooms.map((r) => {
    let available = true;
    let reason: string | null = null;

    if (r.operationalStatus === 'maintenance') {
      available = false;
      reason = 'Under maintenance';
    } else if (r.operationalStatus === 'temporarily_unavailable') {
      available = false;
      reason = 'Temporarily unavailable';
    } else if (blockMap.has(r.id)) {
      const b = blockMap.get(r.id)!;
      available = false;
      reason = b.blockType === 'maintenance' ? 'Scheduled maintenance' : 'Unavailable for selected dates';
    } else if (confirmedSet.has(r.id)) {
      available = false;
      reason = 'Already reserved for selected dates';
    }

    return {
      ...r,
      operationalStatus: r.operationalStatus as RoomOperationalStatus,
      updatedAt: r.updatedAt.toISOString(),
      isAvailableForDates: available,
      unavailabilityReason: reason,
    };
  });
}

export async function createPendingReservation(input: {
  roomId: number;
  customerName: string;
  customerPhone: string;
  checkIn: string;
  checkOut: string;
  preferredTime: string;
  numMembers: number;
  notes?: string;
  idempotencyKey?: string;
}) {
  if (!isValidIsoDate(input.checkIn) || !isValidIsoDate(input.checkOut)) {
    throw new BookingError('Please provide valid check-in and check-out dates.', 400);
  }
  const numDays = calculateNights(input.checkIn, input.checkOut);
  if (numDays <= 0 || numDays > 90) {
    throw new BookingError('Check-out date must be between 1 and 90 days after check-in.', 400);
  }
  const today = todayDateString();
  if (input.checkIn < today) {
    throw new BookingError('Check-in date cannot be in the past.', 400);
  }

  const normalizedPhone = input.customerPhone.replace(/[^\d+]/g, '');
  if (normalizedPhone.replace(/\D/g, '').length < 7) {
    throw new BookingError('Please enter a valid phone number.', 400);
  }

  if (input.idempotencyKey) {
    const [existing] = await db
      .select()
      .from(reservations)
      .where(eq(reservations.idempotencyKey, input.idempotencyKey))
      .limit(1);
    if (existing) {
      const [r] = await db.select().from(rooms).where(eq(rooms.id, existing.roomId)).limit(1);
      return { reservation: existing, room: r };
    }
  }

  return await db.transaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(rooms)
      .where(eq(rooms.id, input.roomId))
      .limit(1);

    if (!room) {
      throw new BookingError('Selected room was not found.', 404);
    }

    if (room.maxMembers !== null && input.numMembers > room.maxMembers) {
      throw new BookingError(
        `${room.code} accommodates up to ${room.maxMembers} guests. Please choose another room or reduce guest count.`,
        400,
      );
    }

    if (room.operationalStatus === 'maintenance' || room.operationalStatus === 'temporarily_unavailable') {
      throw new BookingError(`${room.code} is currently unavailable for booking.`, 409);
    }

    const [blockConflict] = await tx
      .select({ id: roomAvailabilityBlocks.id })
      .from(roomAvailabilityBlocks)
      .where(
        and(
          eq(roomAvailabilityBlocks.roomId, room.id),
          lt(roomAvailabilityBlocks.startDate, input.checkOut),
          gt(roomAvailabilityBlocks.endDate, input.checkIn),
        ),
      )
      .limit(1);

    if (blockConflict) {
      throw new BookingError(`${room.code} is blocked for the selected dates.`, 409);
    }

    const [confirmedConflict] = await tx
      .select({ id: reservations.id })
      .from(reservations)
      .where(
        and(
          eq(reservations.roomId, room.id),
          eq(reservations.status, 'confirmed'),
          lt(reservations.checkIn, input.checkOut),
          gt(reservations.checkOut, input.checkIn),
        ),
      )
      .limit(1);

    if (confirmedConflict) {
      throw new BookingError(`${room.code} is already confirmed for the selected dates.`, 409);
    }

    const cleanName = input.customerName.trim();
    const [customer] = await tx
      .insert(customers)
      .values({ name: cleanName, phone: normalizedPhone })
      .onConflictDoUpdate({
        target: [customers.phone, customers.name],
        set: { updatedAt: new Date() },
      })
      .returning();

    let bookingReference = generateBookingReference();
    for (let attempt = 0; attempt < 5; attempt++) {
      const [collision] = await tx
        .select({ id: reservations.id })
        .from(reservations)
        .where(eq(reservations.bookingReference, bookingReference))
        .limit(1);
      if (!collision) break;
      bookingReference = generateBookingReference();
    }

    const [created] = await tx
      .insert(reservations)
      .values({
        bookingReference,
        idempotencyKey: input.idempotencyKey ?? null,
        roomId: room.id,
        customerId: customer.id,
        customerName: cleanName,
        customerPhone: normalizedPhone,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        numDays,
        preferredTime: input.preferredTime.trim(),
        numMembers: input.numMembers,
        quotedRatePerNight: room.nightlyRate,
        status: 'pending',
        notes: input.notes?.trim() || null,
      })
      .returning();

    await tx.insert(notifications).values({
      type: 'booking_created',
      title: `New Booking Request · ${bookingReference}`,
      message: `${cleanName} requested ${room.code} (${input.checkIn} to ${input.checkOut}, ${input.numMembers} guest${input.numMembers > 1 ? 's' : ''}).`,
      entityId: String(created.id),
    });

    await tx.insert(auditLogs).values({
      eventType: 'booking_requested',
      actorId: null,
      actorLabel: 'GUEST PORTAL',
      recordType: 'reservation',
      recordId: bookingReference,
      summary: `Pending booking request created for ${room.code} (${input.checkIn} → ${input.checkOut}).`,
      afterMeta: {
        bookingReference,
        roomCode: room.code,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        numDays,
        numMembers: input.numMembers,
        status: 'pending',
      },
    });

    return { reservation: created, room };
  });
}

export async function confirmReservationTransaction(
  reservationId: number,
  adminActor: { uid: string; displayName: string },
) {
  return await db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, reservationId))
      .limit(1);

    if (!target) {
      throw new BookingError('Reservation not found.', 404);
    }

    if (target.status === 'confirmed') {
      throw new BookingError('This reservation is already confirmed.', 409);
    }

    if (!['pending'].includes(target.status)) {
      throw new BookingError(
        `Only pending reservations can be confirmed (current status: ${target.status}).`,
        409,
      );
    }

    // Lock the room row FOR UPDATE to strictly serialize concurrent confirmations on the same room
    const lockResult = await tx.execute(
      sql`SELECT id, code, operational_status FROM rooms WHERE id = ${target.roomId} FOR UPDATE`,
    );
    const lockedRoom = lockResult.rows[0] as
      | { id: number; code: string; operational_status: string }
      | undefined;

    if (!lockedRoom) {
      throw new BookingError('Associated room not found.', 404);
    }

    if (
      lockedRoom.operational_status === 'maintenance' ||
      lockedRoom.operational_status === 'temporarily_unavailable'
    ) {
      throw new BookingError(
        `${lockedRoom.code} is currently marked as ${lockedRoom.operational_status.replace('_', ' ')}. Resolve status before confirming.`,
        409,
      );
    }

    const [blockConflict] = await tx
      .select()
      .from(roomAvailabilityBlocks)
      .where(
        and(
          eq(roomAvailabilityBlocks.roomId, target.roomId),
          lt(roomAvailabilityBlocks.startDate, target.checkOut),
          gt(roomAvailabilityBlocks.endDate, target.checkIn),
        ),
      )
      .limit(1);

    if (blockConflict) {
      throw new BookingError(
        `Cannot confirm: ${lockedRoom.code} has a ${blockConflict.blockType} block (${blockConflict.startDate} to ${blockConflict.endDate}: ${blockConflict.reason}).`,
        409,
      );
    }

    const [overlapConflict] = await tx
      .select({
        bookingReference: reservations.bookingReference,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
      })
      .from(reservations)
      .where(
        and(
          eq(reservations.roomId, target.roomId),
          eq(reservations.status, 'confirmed'),
          ne(reservations.id, target.id),
          lt(reservations.checkIn, target.checkOut),
          gt(reservations.checkOut, target.checkIn),
        ),
      )
      .limit(1);

    if (overlapConflict) {
      throw new BookingError(
        `Conflict detected: ${lockedRoom.code} already has confirmed booking ${overlapConflict.bookingReference} (${overlapConflict.checkIn} to ${overlapConflict.checkOut}).`,
        409,
      );
    }

    const [updated] = await tx
      .update(reservations)
      .set({
        status: 'confirmed',
        confirmedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(reservations.id, target.id))
      .returning();

    await tx.insert(notifications).values({
      type: 'booking_confirmed',
      title: `Confirmed · ${target.bookingReference}`,
      message: `${lockedRoom.code} confirmed for ${target.customerName} (${target.checkIn} to ${target.checkOut}).`,
      entityId: String(updated.id),
    });

    await tx.insert(auditLogs).values({
      eventType: 'booking_confirmed',
      actorId: adminActor.uid,
      actorLabel: adminActor.displayName.toUpperCase(),
      recordType: 'reservation',
      recordId: target.bookingReference,
      summary: `Confirmed ${lockedRoom.code} reservation ${target.bookingReference} (${target.checkIn} → ${target.checkOut}).`,
      beforeMeta: { status: target.status },
      afterMeta: { status: 'confirmed', roomCode: lockedRoom.code },
    });

    return { reservation: updated, roomCode: lockedRoom.code };
  });
}

export async function transitionReservationStatus(
  reservationId: number,
  nextStatus: 'rejected' | 'cancelled' | 'completed',
  adminNotes: string | undefined,
  adminActor: { uid: string; displayName: string },
) {
  return await db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, reservationId))
      .limit(1);

    if (!target) {
      throw new BookingError('Reservation not found.', 404);
    }

    const [room] = await tx.select().from(rooms).where(eq(rooms.id, target.roomId)).limit(1);

    const allowedFrom: Record<string, string[]> = {
      rejected: ['pending'],
      cancelled: ['pending', 'confirmed'],
      completed: ['confirmed'],
    };

    if (!allowedFrom[nextStatus].includes(target.status)) {
      throw new BookingError(
        `Cannot transition reservation from ${target.status} to ${nextStatus}.`,
        409,
      );
    }

    const now = new Date();
    const [updated] = await tx
      .update(reservations)
      .set({
        status: nextStatus,
        adminNotes: adminNotes !== undefined ? adminNotes.trim() || null : target.adminNotes,
        cancelledAt: nextStatus === 'cancelled' ? now : target.cancelledAt,
        completedAt: nextStatus === 'completed' ? now : target.completedAt,
        updatedAt: now,
      })
      .where(eq(reservations.id, target.id))
      .returning();

    await tx.insert(notifications).values({
      type: `booking_${nextStatus}`,
      title: `Booking ${nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1)} · ${target.bookingReference}`,
      message: `${room?.code ?? 'Room'} booking ${target.bookingReference} marked ${nextStatus}.`,
      entityId: String(updated.id),
    });

    await tx.insert(auditLogs).values({
      eventType: `booking_${nextStatus}`,
      actorId: adminActor.uid,
      actorLabel: adminActor.displayName.toUpperCase(),
      recordType: 'reservation',
      recordId: target.bookingReference,
      summary: `Reservation ${target.bookingReference} changed from ${target.status} to ${nextStatus}.`,
      beforeMeta: { status: target.status },
      afterMeta: { status: nextStatus, adminNotes: adminNotes ?? null },
    });

    return { reservation: updated, roomCode: room?.code ?? '' };
  });
}

export async function createRoomBlockSafe(input: {
  roomId: number;
  startDate: string;
  endDate: string;
  blockType: 'maintenance' | 'unavailable';
  reason: string;
  adminActor: { uid: string; displayName: string };
}) {
  if (!isValidIsoDate(input.startDate) || !isValidIsoDate(input.endDate) || input.endDate <= input.startDate) {
    throw new BookingError('Block end date must be after start date.', 400);
  }

  return await db.transaction(async (tx) => {
    const lockResult = await tx.execute(
      sql`SELECT id, code FROM rooms WHERE id = ${input.roomId} FOR UPDATE`,
    );
    const lockedRoom = lockResult.rows[0] as { id: number; code: string } | undefined;
    if (!lockedRoom) {
      throw new BookingError('Room not found.', 404);
    }

    const conflicts = await tx
      .select({
        bookingReference: reservations.bookingReference,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
      })
      .from(reservations)
      .where(
        and(
          eq(reservations.roomId, input.roomId),
          eq(reservations.status, 'confirmed'),
          lt(reservations.checkIn, input.endDate),
          gt(reservations.checkOut, input.startDate),
        ),
      );

    if (conflicts.length > 0) {
      const refs = conflicts.map((c) => `${c.bookingReference} (${c.checkIn}→${c.checkOut})`).join(', ');
      await tx.insert(notifications).values({
        type: 'maintenance_conflict',
        title: `Block Conflict · ${lockedRoom.code}`,
        message: `Blocked attempt overlapped confirmed reservations: ${refs}.`,
        entityId: String(input.roomId),
      });
      throw new BookingError(
        `Cannot block ${lockedRoom.code}: confirmed reservation(s) overlap these dates (${refs}). Resolve or cancel the reservation first.`,
        409,
      );
    }

    const [block] = await tx
      .insert(roomAvailabilityBlocks)
      .values({
        roomId: input.roomId,
        startDate: input.startDate,
        endDate: input.endDate,
        blockType: input.blockType,
        reason: input.reason.trim(),
        createdBy: input.adminActor.uid,
      })
      .returning();

    await tx.insert(auditLogs).values({
      eventType: 'maintenance_block_created',
      actorId: input.adminActor.uid,
      actorLabel: input.adminActor.displayName.toUpperCase(),
      recordType: 'room',
      recordId: lockedRoom.code,
      summary: `Created ${input.blockType} block on ${lockedRoom.code} (${input.startDate} → ${input.endDate}): ${input.reason.trim()}`,
      afterMeta: {
        roomCode: lockedRoom.code,
        startDate: input.startDate,
        endDate: input.endDate,
        blockType: input.blockType,
        reason: input.reason.trim(),
      },
    });

    return { block, roomCode: lockedRoom.code };
  });
}

export async function computeBusinessAnalytics(fromDate: string, toDate: string, label: string): Promise<AnalyticsPayload> {
  const today = todayDateString();
  const tomorrow = addDaysDateString(today, 1);
  const allRooms = await db.select().from(rooms).orderBy(asc(rooms.roomNumber));
  const roomCodeById = new Map(allRooms.map((r) => [r.id, r.code]));

  const allReservations = await db
    .select()
    .from(reservations)
    .orderBy(desc(reservations.createdAt));

  const todayBlocks = await db
    .select()
    .from(roomAvailabilityBlocks)
    .where(
      and(
        lt(roomAvailabilityBlocks.startDate, tomorrow),
        gt(roomAvailabilityBlocks.endDate, today),
      ),
    );

  const todayBlockedSet = new Set(todayBlocks.map((b) => b.roomId));

  const todayConfirmedRoomIds = new Set(
    allReservations
      .filter((r) => r.status === 'confirmed' && r.checkIn <= today && r.checkOut > today)
      .map((r) => r.roomId),
  );

  const todayCheckIns = allReservations.filter(
    (r) => r.status === 'confirmed' && r.checkIn === today,
  ).length;
  const todayCheckOuts = allReservations.filter(
    (r) => r.status === 'confirmed' && r.checkOut === today,
  ).length;

  const todayMaintenanceRooms = allRooms.filter(
    (r) => r.operationalStatus === 'maintenance' || todayBlockedSet.has(r.id),
  ).length;
  const todayUnavailableRooms = allRooms.filter(
    (r) => r.operationalStatus === 'temporarily_unavailable',
  ).length;
  const todayOccupiedRooms = todayConfirmedRoomIds.size;
  const todayAvailableRooms = Math.max(
    0,
    allRooms.filter((r) => {
      if (r.operationalStatus === 'maintenance' || r.operationalStatus === 'temporarily_unavailable') return false;
      if (todayBlockedSet.has(r.id)) return false;
      if (todayConfirmedRoomIds.has(r.id)) return false;
      return true;
    }).length,
  );

  const inRange = allReservations.filter((r) => {
    const createdDate = r.createdAt.toISOString().slice(0, 10);
    return createdDate >= fromDate && createdDate <= toDate;
  });

  const confirmedCount = inRange.filter((r) => r.status === 'confirmed' || r.status === 'completed').length;
  const pendingCount = inRange.filter((r) => r.status === 'pending').length;
  const rejectedCount = inRange.filter((r) => r.status === 'rejected').length;
  const cancelledCount = inRange.filter((r) => r.status === 'cancelled').length;
  const completedCount = inRange.filter((r) => r.status === 'completed').length;
  const conversionRatePercent =
    inRange.length > 0 ? Math.round((confirmedCount / inRange.length) * 100) : 0;

  // Daily trend buckets within range (cap at 31 points cleanly)
  const dailyMap = new Map<string, { requests: number; confirmed: number }>();
  for (const r of inRange) {
    const day = r.createdAt.toISOString().slice(0, 10);
    const current = dailyMap.get(day) ?? { requests: 0, confirmed: 0 };
    current.requests += 1;
    if (r.status === 'confirmed' || r.status === 'completed') current.confirmed += 1;
    dailyMap.set(day, current);
  }
  const dailyTrend = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({ date: date.slice(5), ...stats }));

  // Most frequently reserved rooms (confirmed + completed + pending)
  const roomCounts = new Map<string, number>();
  for (const r of inRange) {
    if (r.status === 'rejected' || r.status === 'cancelled') continue;
    const code = roomCodeById.get(r.roomId) ?? `ROOM ${r.roomId}`;
    roomCounts.set(code, (roomCounts.get(code) ?? 0) + 1);
  }
  const topRooms = Array.from(roomCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([roomCode, count]) => ({ roomCode, reservations: count }));

  // Restaurant stats from real menu tables
  const allCats = await db.select().from(menuCategories).orderBy(asc(menuCategories.displayOrder));
  const catNameById = new Map(allCats.map((c) => [c.id, c.name]));
  const allItems = await db.select().from(menuItems).orderBy(desc(menuItems.updatedAt));

  const publishedItems = allItems.filter((i) => i.isPublished);
  const categoryDistribution = allCats.map((c) => ({
    category: c.name,
    count: publishedItems.filter((i) => i.categoryId === c.id).length,
  }));

  return {
    range: { from: fromDate, to: toDate, label },
    lodge: {
      totalRooms: allRooms.length,
      confirmedReservationsInRange: confirmedCount,
      pendingRequestsInRange: pendingCount,
      todayCheckIns,
      todayCheckOuts,
      todayOccupiedRooms,
      todayAvailableRooms,
      todayMaintenanceRooms: todayMaintenanceRooms + todayUnavailableRooms,
      occupancyPercentToday:
        allRooms.length > 0 ? Math.round((todayOccupiedRooms / allRooms.length) * 100) : 0,
    },
    bookings: {
      totalRequests: inRange.length,
      pending: pendingCount,
      confirmed: inRange.filter((r) => r.status === 'confirmed').length,
      rejected: rejectedCount,
      cancelled: cancelledCount,
      completed: completedCount,
      conversionRatePercent,
      dailyTrend,
      topRooms,
    },
    restaurant: {
      totalPublishedItems: publishedItems.length,
      totalDraftItems: allItems.filter((i) => !i.isPublished).length,
      availableItems: publishedItems.filter((i) => i.isAvailable).length,
      unavailableItems: publishedItems.filter((i) => !i.isAvailable).length,
      categoryDistribution,
      recentlyUpdated: allItems.slice(0, 5).map((i) => ({
        id: i.id,
        name: i.name,
        category: catNameById.get(i.categoryId) ?? 'Menu',
        updatedAt: i.updatedAt.toISOString(),
        isPublished: i.isPublished,
      })),
    },
  };
}
