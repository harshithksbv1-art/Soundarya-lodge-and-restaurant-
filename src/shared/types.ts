export type RoomOperationalStatus =
  | 'available'
  | 'booked'
  | 'temporarily_unavailable'
  | 'maintenance';

export type ReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'completed';

export type SupportedLanguage = 'en' | 'kn' | 'hi';

export interface RoomRecord {
  id: number;
  roomNumber: number;
  code: string;
  name: string;
  description: string;
  imageUrl: string | null;
  isPhotoIllustrative: boolean;
  operationalStatus: RoomOperationalStatus;
  nightlyRate: number | null;
  currency: string;
  maxMembers: number | null;
  maintenanceNotes: string | null;
  updatedAt: string;
  isAvailableForDates?: boolean;
  unavailabilityReason?: string | null;
}

export interface RoomBlockRecord {
  id: number;
  roomId: number;
  roomCode?: string;
  startDate: string;
  endDate: string;
  blockType: 'maintenance' | 'unavailable';
  reason: string;
  createdBy: string | null;
  createdAt: string;
}

export interface ReservationRecord {
  id: number;
  bookingReference: string;
  roomId: number;
  roomCode?: string;
  customerId: number;
  customerName: string;
  customerPhone: string;
  checkIn: string;
  checkOut: string;
  numDays: number;
  preferredTime: string;
  numMembers: number;
  quotedRatePerNight: number | null;
  status: ReservationStatus;
  notes: string | null;
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  completedAt: string | null;
}

export interface PublicReservationStatus {
  bookingReference: string;
  roomCode: string;
  checkIn: string;
  checkOut: string;
  numDays: number;
  numMembers: number;
  preferredTime: string;
  status: ReservationStatus;
  quotedRatePerNight: number | null;
  createdAt: string;
}

export interface MenuCategoryRecord {
  id: number;
  slug: string;
  name: string;
  description: string;
  serviceHours: string;
  displayOrder: number;
}

export interface MenuItemRecord {
  id: number;
  categoryId: number;
  categorySlug?: string;
  categoryName?: string;
  name: string;
  description: string;
  price: number | null;
  imageUrl: string | null;
  isPhotoIllustrative: boolean;
  isAvailable: boolean;
  isPublished: boolean;
  draftData: Record<string, unknown> | null;
  displayOrder: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface BusinessSettingsRecord {
  id: string;
  businessName: string;
  tagline: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  pinCode: string;
  openingTime: string;
  closingTime: string;
  operatingDays: string;
  displayedRating: string;
  displayedReviewCount: number;
  googleMapsUrl: string;
  googleReviewsUrl: string | null;
  canonicalSiteUrl: string | null;
  activeLanguage: SupportedLanguage;
  enabledLanguages: SupportedLanguage[];
  socialLinks: Record<string, string>;
  updatedAt: string;
}

export interface WebsiteContentRecord {
  id: number;
  sectionKey: string;
  page: string;
  title: string;
  subtitle: string;
  body: string;
  imageUrl: string | null;
  isIllustrative: boolean;
  draftPayload: {
    title?: string;
    subtitle?: string;
    body?: string;
    imageUrl?: string | null;
    isIllustrative?: boolean;
  } | null;
  isPublished: boolean;
  version: number;
  updatedAt: string;
  publishedAt: string | null;
}

export interface MediaAssetRecord {
  id: number;
  category: string;
  title: string;
  altText: string;
  url: string;
  mimeType: string;
  fileSizeBytes: number;
  isIllustrative: boolean;
  isPublished: boolean;
  uploadedBy: string | null;
  createdAt: string;
}

export interface NotificationRecord {
  id: number;
  type: string;
  title: string;
  message: string;
  entityId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogRecord {
  id: number;
  eventType: string;
  actorId: string | null;
  actorLabel: string;
  recordType: string | null;
  recordId: string | null;
  summary: string;
  beforeMeta: unknown;
  afterMeta: unknown;
  createdAt: string;
}

export interface ContentVersionRecord {
  id: number;
  entityType: string;
  entityId: string;
  versionNumber: number;
  snapshot: Record<string, unknown>;
  summary: string;
  createdBy: string | null;
  createdAt: string;
}

export interface PublicSitePayload {
  settings: BusinessSettingsRecord;
  content: Record<string, WebsiteContentRecord>;
  rooms: RoomRecord[];
  menuCategories: MenuCategoryRecord[];
  menuItems: MenuItemRecord[];
}

export interface AdminSessionStatus {
  authenticated: boolean;
  email: string | null;
  uid: string | null;
  role: string | null;
  displayName: string;
  isOwnerClaimed: boolean;
  isAuthorizedAdmin: boolean;
  canClaimOwner: boolean;
  pinEnabled: boolean;
  pinLockedUntil: string | null;
}

export interface AnalyticsPayload {
  range: { from: string; to: string; label: string };
  lodge: {
    totalRooms: number;
    confirmedReservationsInRange: number;
    pendingRequestsInRange: number;
    todayCheckIns: number;
    todayCheckOuts: number;
    todayOccupiedRooms: number;
    todayAvailableRooms: number;
    todayMaintenanceRooms: number;
    occupancyPercentToday: number;
  };
  bookings: {
    totalRequests: number;
    pending: number;
    confirmed: number;
    rejected: number;
    cancelled: number;
    completed: number;
    conversionRatePercent: number;
    dailyTrend: Array<{ date: string; requests: number; confirmed: number }>;
    topRooms: Array<{ roomCode: string; reservations: number }>;
  };
  restaurant: {
    totalPublishedItems: number;
    totalDraftItems: number;
    availableItems: number;
    unavailableItems: number;
    categoryDistribution: Array<{ category: string; count: number }>;
    recentlyUpdated: Array<{ id: number; name: string; category: string; updatedAt: string; isPublished: boolean }>;
  };
}

export const HERO_IMAGE = '/src/assets/images/hero_soundarya_sanctuary_1797653837190.jpg';
export const BREAKFAST_IMAGE = '/src/assets/images/dining_south_breakfast_1797653838284.jpg';
export const LUNCH_THALI_IMAGE = '/src/assets/images/dining_north_thali_1797653839035.jpg';
export const DINNER_PANEER_IMAGE = '/src/assets/images/dining_evening_paneer_1797653837880.jpg';
export const LODGE_SUITE_IMAGE = '/src/assets/images/lodge_deluxe_suite_1797653839288.jpg';
export const LODGE_LOBBY_IMAGE = '/src/assets/images/lodge_corridor_lobby_1797653839622.jpg';

export function buildWhatsAppUrl(whatsappDigits: string, message: string): string {
  const digits = whatsappDigits.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function calculateNights(checkIn: string, checkOut: string): number {
  const a = new Date(`${checkIn}T00:00:00Z`).getTime();
  const b = new Date(`${checkOut}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.round((b - a) / 86400000);
}

export function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysDateString(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
