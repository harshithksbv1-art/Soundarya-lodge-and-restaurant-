import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('SOUNDARYA ADMIN'),
  role: text('role').notNull().default('viewer'), // 'owner' | 'admin' | 'staff' | 'viewer'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  lastLoginAt: timestamp('last_login_at'),
});

export const adminSecuritySettings = pgTable('admin_security_settings', {
  id: text('id').primaryKey(), // singleton 'primary'
  isOwnerClaimed: boolean('is_owner_claimed').notNull().default(false),
  ownerUid: text('owner_uid'),
  ownerAdminLabel: text('owner_admin_label').notNull().default('SOUNDARYA ADMIN'),
  pinEnabled: boolean('pin_enabled').notNull().default(false),
  pinHash: text('pin_hash'),
  pinSalt: text('pin_salt'),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rooms = pgTable('rooms', {
  id: serial('id').primaryKey(),
  roomNumber: integer('room_number').notNull().unique(), // 1..15 strictly
  code: text('code').notNull().unique(), // 'ROOM 01' .. 'ROOM 15'
  name: text('name').notNull(),
  description: text('description').notNull(),
  imageUrl: text('image_url'),
  isPhotoIllustrative: boolean('is_photo_illustrative').notNull().default(false),
  operationalStatus: text('operational_status').notNull().default('available'), // 'available' | 'booked' | 'temporarily_unavailable' | 'maintenance'
  nightlyRate: integer('nightly_rate'), // STRICTLY NULL unless owner sets real rate
  currency: text('currency').notNull().default('INR'),
  maxMembers: integer('max_members'), // NULL unless owner sets capacity
  maintenanceNotes: text('maintenance_notes'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const roomAvailabilityBlocks = pgTable(
  'room_availability_blocks',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    startDate: text('start_date').notNull(), // YYYY-MM-DD inclusive
    endDate: text('end_date').notNull(), // YYYY-MM-DD exclusive
    blockType: text('block_type').notNull().default('maintenance'), // 'maintenance' | 'unavailable'
    reason: text('reason').notNull(),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_blocks_room_dates').on(table.roomId, table.startDate, table.endDate),
  ],
);

export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('idx_customers_phone_name').on(table.phone, table.name)],
);

export const reservations = pgTable(
  'reservations',
  {
    id: serial('id').primaryKey(),
    bookingReference: text('booking_reference').notNull().unique(),
    idempotencyKey: text('idempotency_key').unique(),
    roomId: integer('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'restrict' }),
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    checkIn: text('check_in').notNull(), // YYYY-MM-DD inclusive
    checkOut: text('check_out').notNull(), // YYYY-MM-DD exclusive
    numDays: integer('num_days').notNull(),
    preferredTime: text('preferred_time').notNull(),
    numMembers: integer('num_members').notNull(),
    quotedRatePerNight: integer('quoted_rate_per_night'), // Snapshot ONLY if owner configured room rate
    status: text('status').notNull().default('pending'), // 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'completed'
    notes: text('notes'),
    adminNotes: text('admin_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    confirmedAt: timestamp('confirmed_at'),
    cancelledAt: timestamp('cancelled_at'),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    index('idx_reservations_room_status').on(table.roomId, table.status),
    index('idx_reservations_dates').on(table.checkIn, table.checkOut),
    index('idx_reservations_status').on(table.status),
  ],
);

export const menuCategories = pgTable('menu_categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(), // 'breakfast' | 'lunch' | 'dinner'
  name: text('name').notNull(),
  description: text('description').notNull(),
  serviceHours: text('service_hours').notNull().default(''),
  displayOrder: integer('display_order').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const menuItems = pgTable(
  'menu_items',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => menuCategories.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    price: integer('price'), // STRICTLY NULL unless owner sets real price (no invented prices)
    imageUrl: text('image_url'),
    isPhotoIllustrative: boolean('is_photo_illustrative').notNull().default(true),
    isAvailable: boolean('is_available').notNull().default(true),
    isPublished: boolean('is_published').notNull().default(false),
    draftData: jsonb('draft_data'),
    displayOrder: integer('display_order').notNull().default(0),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    publishedAt: timestamp('published_at'),
  },
  (table) => [
    index('idx_menu_items_category').on(table.categoryId),
    index('idx_menu_items_published').on(table.isPublished),
  ],
);

export const businessSettings = pgTable('business_settings', {
  id: text('id').primaryKey(), // singleton 'primary'
  businessName: text('business_name').notNull(),
  tagline: text('tagline').notNull(),
  phone: text('phone').notNull(),
  whatsappNumber: text('whatsapp_number').notNull(),
  address: text('address').notNull(),
  pinCode: text('pin_code').notNull(),
  openingTime: text('opening_time').notNull(),
  closingTime: text('closing_time').notNull(),
  operatingDays: text('operating_days').notNull(),
  displayedRating: text('displayed_rating').notNull(),
  displayedReviewCount: integer('displayed_review_count').notNull(),
  googleMapsUrl: text('google_maps_url').notNull(),
  googleReviewsUrl: text('google_reviews_url'),
  canonicalSiteUrl: text('canonical_site_url'),
  activeLanguage: text('active_language').notNull().default('en'),
  enabledLanguages: jsonb('enabled_languages').$type<string[]>().notNull().default(sql`'["en"]'::jsonb`),
  socialLinks: jsonb('social_links').$type<Record<string, string>>().notNull().default(sql`'{}'::jsonb`),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const websiteContent = pgTable('website_content', {
  id: serial('id').primaryKey(),
  sectionKey: text('section_key').notNull().unique(),
  page: text('page').notNull(), // 'home' | 'lodge' | 'restaurant' | 'about' | 'contact'
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  body: text('body').notNull().default(''),
  imageUrl: text('image_url'),
  isIllustrative: boolean('is_illustrative').notNull().default(true),
  draftPayload: jsonb('draft_payload'),
  isPublished: boolean('is_published').notNull().default(true),
  version: integer('version').notNull().default(1),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  publishedAt: timestamp('published_at'),
});

export const contentVersions = pgTable(
  'content_versions',
  {
    id: serial('id').primaryKey(),
    entityType: text('entity_type').notNull(), // 'website_content' | 'menu_item' | 'business_settings'
    entityId: text('entity_id').notNull(),
    versionNumber: integer('version_number').notNull(),
    snapshot: jsonb('snapshot').notNull(),
    summary: text('summary').notNull().default('Published update'),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_versions_entity').on(table.entityType, table.entityId),
  ],
);

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: serial('id').primaryKey(),
    category: text('category').notNull(), // 'homepage' | 'restaurant_interior' | 'lodge_exterior' | 'room_photography' | 'breakfast' | 'lunch' | 'dinner' | 'about_us' | 'brand_identity'
    title: text('title').notNull(),
    altText: text('alt_text').notNull().default(''),
    url: text('url').notNull(),
    mimeType: text('mime_type').notNull().default('image/jpeg'),
    fileSizeBytes: integer('file_size_bytes').notNull().default(0),
    dataBase64: text('data_base64'),
    isIllustrative: boolean('is_illustrative').notNull().default(false),
    isPublished: boolean('is_published').notNull().default(true),
    uploadedBy: text('uploaded_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_media_category').on(table.category)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    entityId: text('entity_id'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_notifications_read').on(table.isRead, table.createdAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    eventType: text('event_type').notNull(),
    actorId: text('actor_id'),
    actorLabel: text('actor_label').notNull(),
    recordType: text('record_type'),
    recordId: text('record_id'),
    summary: text('summary').notNull(),
    beforeMeta: jsonb('before_meta'),
    afterMeta: jsonb('after_meta'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_audit_event_time').on(table.eventType, table.createdAt),
  ],
);

export const roomsRelations = relations(rooms, ({ many }) => ({
  reservations: many(reservations),
  blocks: many(roomAvailabilityBlocks),
}));

export const roomAvailabilityBlocksRelations = relations(roomAvailabilityBlocks, ({ one }) => ({
  room: one(rooms, {
    fields: [roomAvailabilityBlocks.roomId],
    references: [rooms.id],
  }),
}));

export const reservationsRelations = relations(reservations, ({ one }) => ({
  room: one(rooms, {
    fields: [reservations.roomId],
    references: [rooms.id],
  }),
  customer: one(customers, {
    fields: [reservations.customerId],
    references: [customers.id],
  }),
}));

export const menuCategoriesRelations = relations(menuCategories, ({ many }) => ({
  items: many(menuItems),
}));

export const menuItemsRelations = relations(menuItems, ({ one }) => ({
  category: one(menuCategories, {
    fields: [menuItems.categoryId],
    references: [menuCategories.id],
  }),
}));
