import { useState, useMemo, type FormEvent } from 'react';
import {
  BedDouble,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Search,
  Users,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  LODGE_SUITE_IMAGE,
  addDaysDateString,
  buildWhatsAppUrl,
  calculateNights,
  todayDateString,
  type BusinessSettingsRecord,
  type PublicReservationStatus,
  type RoomRecord,
  type WebsiteContentRecord,
} from '../shared/types.ts';
import { MediaFrame } from '../components/ui/MediaFrame.tsx';

interface GrandLodgePageProps {
  settings: BusinessSettingsRecord;
  content: Record<string, WebsiteContentRecord>;
  initialRooms: RoomRecord[];
}

export function GrandLodgePage({ settings, content, initialRooms }: GrandLodgePageProps) {
  const lodgeHero = content['lodge_hero'];
  const today = useMemo(() => todayDateString(), []);

  // Availability search state
  const [checkIn, setCheckIn] = useState<string>('');
  const [checkOut, setCheckOut] = useState<string>('');
  const [members, setMembers] = useState<number>(2);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchPerformed, setSearchPerformed] = useState(false);
  const [availableRooms, setAvailableRooms] = useState<RoomRecord[]>([]);
  const [unavailableRooms, setUnavailableRooms] = useState<RoomRecord[]>([]);

  // Room detail & booking modal
  const [detailRoom, setDetailRoom] = useState<RoomRecord | null>(null);
  const [bookingRoom, setBookingRoom] = useState<RoomRecord | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [preferredTime, setPreferredTime] = useState('12:00 PM');
  const [bookingNotes, setBookingNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<{
    bookingReference: string;
    roomCode: string;
    customerName: string;
    checkIn: string;
    checkOut: string;
    numDays: number;
    numMembers: number;
    preferredTime: string;
    quotedRatePerNight: number | null;
    status: string;
  } | null>(null);

  // Reservation status tracker
  const [trackRef, setTrackRef] = useState('');
  const [trackPhone4, setTrackPhone4] = useState('');
  const [tracking, setTracking] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackedResult, setTrackedResult] = useState<PublicReservationStatus | null>(null);

  const selectedNights = checkIn && checkOut ? calculateNights(checkIn, checkOut) : 0;

  async function handleSearch(e?: FormEvent) {
    if (e) e.preventDefault();
    setSearchError(null);
    if (!checkIn || !checkOut) {
      setSearchError('Please select both check-in and check-out dates.');
      return;
    }
    if (checkOut <= checkIn) {
      setSearchError('Check-out date must be after check-in date.');
      return;
    }
    setSearching(true);
    try {
      const params = new URLSearchParams({
        checkIn,
        checkOut,
        members: String(members),
      });
      const res = await fetch(`/api/public/rooms/availability?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error || 'Unable to check availability.');
        return;
      }
      setAvailableRooms(data.available || []);
      setUnavailableRooms(data.unavailable || []);
      setSearchPerformed(true);
    } catch {
      setSearchError('Network error while checking room availability.');
    } finally {
      setSearching(false);
    }
  }

  async function openRoomDetails(room: RoomRecord) {
    setDetailRoom(room);
    try {
      const qs = checkIn && checkOut ? `?checkIn=${checkIn}&checkOut=${checkOut}` : '';
      const res = await fetch(`/api/public/rooms/${room.id}${qs}`);
      if (res.ok) {
        const data = await res.json();
        if (data.room) setDetailRoom(data.room);
      }
    } catch {
      // Keep displayed record gracefully
    }
  }

  async function openBookingForRoom(room: RoomRecord) {
    setDetailRoom(null);
    setBookingError(null);
    setBookingSuccess(null);
    if (!checkIn) setCheckIn(today);
    if (!checkOut) setCheckOut(addDaysDateString(checkIn || today, 1));
    setBookingRoom(room);
    try {
      const ci = checkIn || today;
      const co = checkOut || addDaysDateString(ci, 1);
      const res = await fetch(`/api/public/rooms/${room.id}?checkIn=${ci}&checkOut=${co}`);
      if (res.ok) {
        const data = await res.json();
        if (data.room) setBookingRoom(data.room);
      }
    } catch {
      // Non-blocking revalidation
    }
  }

  function handleRequestQuotationWhatsApp() {
    if (!bookingRoom) return;
    const ci = checkIn || today;
    const co = checkOut || addDaysDateString(ci, 1);
    const days = calculateNights(ci, co);
    const msg = [
      'QUOTATION REQUEST — Soundarya Grand Lodge',
      '(Not a confirmed reservation)',
      `Name: ${customerName || 'Guest'}`,
      `Phone: ${customerPhone || 'Not provided'}`,
      `Room: ${bookingRoom.code}`,
      `Check-in: ${ci}`,
      `Check-out: ${co} (${days} night${days === 1 ? '' : 's'})`,
      `Preferred Arrival Time: ${preferredTime}`,
      `Members: ${members}`,
      bookingNotes ? `Notes: ${bookingNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const url = buildWhatsAppUrl(settings.whatsappNumber, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function handleSubmitBookingRequest(e: FormEvent) {
    e.preventDefault();
    if (!bookingRoom) return;
    setBookingError(null);

    if (customerName.trim().length < 2) {
      setBookingError('Please enter your full name.');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 7) {
      setBookingError('Please enter a valid contact phone number.');
      return;
    }
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setBookingError('Please choose valid check-in and check-out dates.');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `snd-${bookingRoom.id}-${checkIn}-${checkOut}-${customerPhone.replace(/\D/g, '').slice(-6)}-${Math.floor(Date.now() / 10000)}`;
      const res = await fetch('/api/public/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: bookingRoom.id,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          checkIn,
          checkOut,
          preferredTime,
          numMembers: members,
          notes: bookingNotes.trim() || undefined,
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBookingError(data.error || 'Could not submit booking request.');
        return;
      }
      setBookingSuccess(data.booking);
      if (searchPerformed) {
        handleSearch();
      }
    } catch {
      setBookingError('Network error while saving your request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTrackReservation(e: FormEvent) {
    e.preventDefault();
    setTrackError(null);
    setTrackedResult(null);
    if (!trackRef.trim() || !/^\d{4}$/.test(trackPhone4.trim())) {
      setTrackError('Enter your booking reference and the last 4 digits of your phone number.');
      return;
    }
    setTracking(true);
    try {
      const res = await fetch('/api/public/bookings/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingReference: trackRef.trim().toUpperCase(),
          phoneLast4: trackPhone4.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTrackError(data.error || 'No reservation found.');
        return;
      }
      setTrackedResult(data.reservation);
    } catch {
      setTrackError('Unable to check reservation status right now.');
    } finally {
      setTracking(false);
    }
  }

  const renderRoomCard = (room: RoomRecord, mode: 'directory' | 'available' | 'unavailable') => (
    <article
      key={room.id}
      className="bg-[#171614] border border-[#39342C] flex flex-col justify-between overflow-hidden"
    >
      <MediaFrame
        src={room.imageUrl}
        alt={`${room.code} photograph`}
        aspectClass="aspect-[4/3]"
        isIllustrative={room.isPhotoIllustrative}
        fallbackTitle={room.code}
        fallbackSubtitle="Official room photograph pending owner upload"
      />
      <div className="p-6 flex-1 flex flex-col justify-between gap-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[#C6A66B] tabular">{room.code}</span>
            {mode === 'available' && <span className="text-emerald-400">Available for dates</span>}
            {mode === 'unavailable' && (
              <span className="text-amber-300">
                {room.unavailabilityReason || 'Unavailable'}
              </span>
            )}
            {mode === 'directory' && (
              <span className="text-[#B7B0A4]">Select dates to check</span>
            )}
          </div>
          <h3 className="font-editorial text-2xl text-[#F5F0E6]">{room.name}</h3>
          <p className="text-xs text-[#B7B0A4] leading-relaxed line-clamp-2">{room.description}</p>
          <p className="text-xs text-[#F5F0E6]/85 pt-1 tabular">
            {room.nightlyRate !== null
              ? `₹${room.nightlyRate.toLocaleString('en-IN')} / night`
              : 'Tariff on request'}
            {room.maxMembers !== null ? ` · Up to ${room.maxMembers} guests` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2.5 pt-2 border-t border-[#39342C]">
          <button
            type="button"
            onClick={() => openRoomDetails(room)}
            className="flex-1 py-2.5 px-3 text-xs border border-[#39342C] text-[#F5F0E6] hover:border-[#C6A66B] transition-colors cursor-pointer"
          >
            View Details
          </button>
          <button
            type="button"
            disabled={mode === 'unavailable'}
            onClick={() => openBookingForRoom(room)}
            className={`flex-1 py-2.5 px-3 text-xs font-medium transition-colors ${
              mode === 'unavailable'
                ? 'bg-[#201E1A] text-[#B7B0A4]/50 cursor-not-allowed'
                : 'bg-[#C6A66B] text-[#101010] hover:bg-[#d6b981] cursor-pointer'
            }`}
          >
            {mode === 'unavailable' ? 'Unavailable' : 'Select Room'}
          </button>
        </div>
      </div>
    </article>
  );

  return (
    <div className="bg-[#101010]">
      {/* Section A: Grand Lodge Hero */}
      <section className="relative border-b border-[#39342C] overflow-hidden">
        <div className="absolute inset-0 opacity-38">
          <img
            src={lodgeHero?.imageUrl || LODGE_SUITE_IMAGE}
            alt="Illustrative guest suite atmosphere"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101010] via-[#101010]/70 to-[#101010]/55" />
        </div>
        <div className="relative z-10 max-w-[1320px] mx-auto px-5 sm:px-8 py-20 sm:py-24">
          <p className="text-xs tracking-[0.22em] text-[#C6A66B] mb-3">
            15 Individually Managed Rooms · Opposite KSRTC Bus Stand
          </p>
          <h1 className="font-editorial text-[clamp(2.4rem,4.8vw,4.2rem)] leading-[1.06] text-[#F5F0E6] text-balance max-w-3xl">
            {lodgeHero?.title || 'Soundarya Grand Lodge'}
          </h1>
          <p className="font-editorial italic text-xl sm:text-2xl text-[#C6A66B] mt-3">
            &ldquo;{lodgeHero?.subtitle || 'Your Comfortable Stay in the Heart of Chikkamagaluru.'}&rdquo;
          </p>
          <p className="text-sm text-[#B7B0A4] max-w-xl mt-4 leading-relaxed">
            Check live availability across Room 01 through Room 15. Every booking request is recorded securely with status Pending until approved by management.
          </p>
        </div>
      </section>

      {/* Section C: Intelligent Availability Search */}
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 -mt-8 relative z-20">
        <form
          onSubmit={handleSearch}
          className="bg-[#171614] border border-[#C6A66B]/45 p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-5 items-end"
        >
          <div className="sm:col-span-2 lg:col-span-12 flex flex-wrap items-center gap-2 pb-1">
            <span className="text-[11px] text-[#B7B0A4] mr-1">Quick dates:</span>
            {[
              { label: 'Tonight (1 night)', ci: today, co: addDaysDateString(today, 1) },
              {
                label: 'Tomorrow (1 night)',
                ci: addDaysDateString(today, 1),
                co: addDaysDateString(today, 2),
              },
              { label: '2 Nights from today', ci: today, co: addDaysDateString(today, 2) },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setCheckIn(preset.ci);
                  setCheckOut(preset.co);
                }}
                className="px-3 py-1 text-[11px] border border-[#39342C] bg-[#101010] text-[#F5F0E6] hover:border-[#C6A66B] hover:text-[#C6A66B] transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="lg:col-span-3 space-y-2">
            <label htmlFor="lodge-checkin" className="text-xs text-[#C6A66B] flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" />
              Check-in Date
            </label>
            <input
              id="lodge-checkin"
              type="date"
              min={today}
              value={checkIn}
              onChange={(e) => {
                setCheckIn(e.target.value);
                if (checkOut && e.target.value >= checkOut) {
                  setCheckOut(addDaysDateString(e.target.value, 1));
                }
              }}
              className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] tabular focus:border-[#C6A66B] outline-none"
            />
          </div>

          <div className="lg:col-span-3 space-y-2">
            <label htmlFor="lodge-checkout" className="text-xs text-[#C6A66B] flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" />
              Check-out Date
            </label>
            <input
              id="lodge-checkout"
              type="date"
              min={checkIn ? addDaysDateString(checkIn, 1) : addDaysDateString(today, 1)}
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] tabular focus:border-[#C6A66B] outline-none"
            />
          </div>

          <div className="lg:col-span-3 space-y-2">
            <label htmlFor="lodge-members" className="text-xs text-[#C6A66B] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Number of Members
            </label>
            <select
              id="lodge-members"
              value={members}
              onChange={(e) => setMembers(Number(e.target.value))}
              className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] tabular focus:border-[#C6A66B] outline-none"
            >
              {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'Member' : 'Members'}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <button
              type="submit"
              disabled={searching}
              className="w-full h-11 inline-flex items-center justify-center gap-2 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              {searching ? 'Checking…' : 'Check Availability'}
            </button>
          </div>

          {searchError && (
            <div className="sm:col-span-2 lg:col-span-12 flex items-center gap-2 text-xs text-red-300 bg-red-950/40 border border-red-800/60 px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {searchError}
            </div>
          )}

          {searchPerformed && !searchError && (
            <div className="sm:col-span-2 lg:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#39342C] text-xs text-[#B7B0A4] tabular">
              <span>
                Showing live availability for <strong className="text-[#F5F0E6]">{checkIn}</strong> to{' '}
                <strong className="text-[#F5F0E6]">{checkOut}</strong> ({selectedNights} night
                {selectedNights === 1 ? '' : 's'}) · {members} member{members === 1 ? '' : 's'}
              </span>
              <span>
                {availableRooms.length} Available · {unavailableRooms.length} Unavailable
              </span>
            </div>
          )}
        </form>
      </section>

      {/* Section B & D: Exactly 15 Rooms Inventory */}
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-16">
        {!searchPerformed ? (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs tracking-[0.2em] text-[#C6A66B] mb-2">Room Directory</p>
                <h2 className="font-editorial text-4xl text-[#F5F0E6]">
                  All 15 Rooms (Room 01 – Room 15)
                </h2>
              </div>
              <p className="text-xs text-[#B7B0A4]">
                Select check-in and check-out dates above to see real-time room availability.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {initialRooms.map((room) => renderRoomCard(room, 'directory'))}
            </div>
          </div>
        ) : (
          <>
            <div>
              <div className="flex items-end justify-between gap-4 mb-8 pb-4 border-b border-[#39342C]">
                <div>
                  <p className="text-xs tracking-[0.2em] text-emerald-400 mb-1">Open for Request</p>
                  <h2 className="font-editorial text-4xl text-[#F5F0E6]">
                    Available Rooms ({availableRooms.length})
                  </h2>
                </div>
                <p className="text-xs text-[#B7B0A4]">Check-in inclusive · Check-out exclusive</p>
              </div>
              {availableRooms.length === 0 ? (
                <div className="p-10 bg-[#171614] border border-[#39342C] text-center space-y-3">
                  <BedDouble className="w-6 h-6 text-[#C6A66B] mx-auto" />
                  <p className="font-editorial text-2xl text-[#F5F0E6]">
                    No rooms are open for these dates
                  </p>
                  <p className="text-sm text-[#B7B0A4]">
                    Try alternate check-in dates or contact our desk directly on +91 {settings.phone}.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {availableRooms.map((room) => renderRoomCard(room, 'available'))}
                </div>
              )}
            </div>

            {unavailableRooms.length > 0 && (
              <div>
                <div className="mb-8 pb-4 border-b border-[#39342C]">
                  <p className="text-xs tracking-[0.2em] text-amber-300 mb-1">Not Bookable for Selected Dates</p>
                  <h2 className="font-editorial text-3xl text-[#F5F0E6]">
                    Unavailable Rooms ({unavailableRooms.length})
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 opacity-80">
                  {unavailableRooms.map((room) => renderRoomCard(room, 'unavailable'))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Section H: Reservation Status Tracker */}
      <section className="bg-[#171614] border-y border-[#39342C]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs tracking-[0.2em] text-[#C6A66B]">Guest Verification</p>
            <h2 className="font-editorial text-4xl text-[#F5F0E6]">Track Your Reservation</h2>
            <p className="text-sm text-[#B7B0A4] leading-relaxed">
              Enter your unique booking reference (e.g., SND-2026-XXXXXX) and the last 4 digits of the phone number used during booking. For your privacy, only your stay summary and current status are displayed.
            </p>
          </div>
          <div className="lg:col-span-7">
            <form onSubmit={handleTrackReservation} className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
              <div className="sm:col-span-6 space-y-1.5">
                <label htmlFor="track-ref" className="text-xs text-[#B7B0A4]">
                  Booking Reference
                </label>
                <input
                  id="track-ref"
                  type="text"
                  placeholder="SND-2026-XXXXXX"
                  value={trackRef}
                  onChange={(e) => setTrackRef(e.target.value.toUpperCase())}
                  className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm font-mono text-[#F5F0E6] uppercase focus:border-[#C6A66B] outline-none"
                />
              </div>
              <div className="sm:col-span-3 space-y-1.5">
                <label htmlFor="track-phone4" className="text-xs text-[#B7B0A4]">
                  Last 4 Digits
                </label>
                <input
                  id="track-phone4"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="5257"
                  value={trackPhone4}
                  onChange={(e) => setTrackPhone4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm font-mono text-[#F5F0E6] tabular focus:border-[#C6A66B] outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={tracking}
                  className="w-full h-11 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors cursor-pointer"
                >
                  {tracking ? 'Checking…' : 'Check Status'}
                </button>
              </div>
            </form>

            {trackError && (
              <p className="mt-4 text-xs text-red-300 bg-red-950/40 border border-red-800/60 px-3.5 py-2.5">
                {trackError}
              </p>
            )}

            {trackedResult && (
              <div className="mt-6 bg-[#101010] border border-[#C6A66B]/50 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#39342C]">
                  <span className="font-mono text-sm text-[#C6A66B] tabular">
                    {trackedResult.bookingReference}
                  </span>
                  <span className="text-xs font-medium uppercase tracking-wider text-[#F5F0E6]">
                    Status: {trackedResult.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs tabular">
                  <div>
                    <p className="text-[#B7B0A4]">Room</p>
                    <p className="text-[#F5F0E6] mt-0.5">{trackedResult.roomCode}</p>
                  </div>
                  <div>
                    <p className="text-[#B7B0A4]">Check-in</p>
                    <p className="text-[#F5F0E6] mt-0.5">{trackedResult.checkIn}</p>
                  </div>
                  <div>
                    <p className="text-[#B7B0A4]">Check-out</p>
                    <p className="text-[#F5F0E6] mt-0.5">{trackedResult.checkOut}</p>
                  </div>
                  <div>
                    <p className="text-[#B7B0A4]">Stay / Guests</p>
                    <p className="text-[#F5F0E6] mt-0.5">
                      {trackedResult.numDays}d · {trackedResult.numMembers}m
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section J: Final Lodge Conversion */}
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 py-20 text-center space-y-6">
        <h2 className="font-editorial text-[clamp(2rem,3.6vw,3.2rem)] text-[#F5F0E6] text-balance max-w-2xl mx-auto">
          Make Your Stay in Chikkamagaluru Comfortable and Convenient.
        </h2>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <a
            href={`tel:+91${settings.phone.replace(/\D/g, '')}`}
            className="px-6 py-3.5 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors"
          >
            Contact Lodge · {settings.phone}
          </a>
          <a
            href={settings.googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3.5 border border-[#39342C] text-[#F5F0E6] text-sm hover:border-[#C6A66B] transition-colors"
          >
            <MapPin className="w-4 h-4 text-[#C6A66B]" />
            Get Directions
          </a>
        </div>
      </section>

      {/* Room Detail Modal */}
      {detailRoom && (
        <div className="fixed inset-0 z-50 bg-[#101010]/90 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#171614] border border-[#39342C] overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#39342C]">
              <span className="font-mono text-sm text-[#C6A66B]">{detailRoom.code}</span>
              <button
                type="button"
                onClick={() => setDetailRoom(null)}
                aria-label="Close room details"
                className="w-8 h-8 flex items-center justify-center text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto">
              <MediaFrame
                src={detailRoom.imageUrl}
                alt={`${detailRoom.code} room view`}
                aspectClass="aspect-[16/9]"
                isIllustrative={detailRoom.isPhotoIllustrative}
                fallbackTitle={detailRoom.code}
                fallbackSubtitle="Owner-approved room photography will appear here once uploaded."
              />
              <div className="p-6 sm:p-8 space-y-4">
                <h3 className="font-editorial text-3xl text-[#F5F0E6]">{detailRoom.name}</h3>
                <p className="text-sm text-[#B7B0A4] leading-relaxed">{detailRoom.description}</p>
                <div className="grid grid-cols-2 gap-4 pt-3 border-t border-[#39342C] text-xs tabular">
                  <div>
                    <p className="text-[#B7B0A4]">Tariff</p>
                    <p className="text-[#F5F0E6] mt-0.5">
                      {detailRoom.nightlyRate !== null
                        ? `₹${detailRoom.nightlyRate.toLocaleString('en-IN')} / night`
                        : 'On quotation request'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#B7B0A4]">Status</p>
                    <p className="text-[#F5F0E6] mt-0.5">
                      {detailRoom.isAvailableForDates === false
                        ? detailRoom.unavailabilityReason || 'Unavailable for selected dates'
                        : detailRoom.operationalStatus === 'available'
                          ? 'Open for booking requests'
                          : detailRoom.operationalStatus.replace('_', ' ')}
                    </p>
                  </div>
                </div>
                <div className="pt-4">
                  <button
                    type="button"
                    disabled={detailRoom.isAvailableForDates === false}
                    onClick={() => openBookingForRoom(detailRoom)}
                    className="w-full py-3 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    Proceed to Booking Request
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Advanced Booking Request & Quotation Modal */}
      {bookingRoom && (
        <div className="fixed inset-0 z-50 bg-[#101010]/90 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#171614] border border-[#39342C] max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#39342C]">
              <div>
                <p className="text-xs text-[#C6A66B] font-mono">{bookingRoom.code}</p>
                <h3 className="font-editorial text-2xl text-[#F5F0E6]">
                  {bookingSuccess ? 'Booking Request Recorded' : 'Request a Reservation'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBookingRoom(null)}
                aria-label="Close booking dialog"
                className="w-8 h-8 flex items-center justify-center text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 sm:p-8">
              {bookingSuccess ? (
                <div className="space-y-6">
                  <div className="flex items-start gap-3 p-4 bg-[#101010] border border-[#C6A66B]/60">
                    <CheckCircle2 className="w-5 h-5 text-[#C6A66B] shrink-0 mt-0.5" />
                    <div className="space-y-1 text-sm">
                      <p className="text-[#F5F0E6] font-medium">
                        Saved with Status: <span className="text-[#C6A66B]">Pending Confirmation</span>
                      </p>
                      <p className="text-[#B7B0A4] text-xs leading-relaxed">
                        Your request is securely stored even if you do not open WhatsApp. This is not yet a confirmed booking until approved by management.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-5 bg-[#101010] border border-[#39342C] text-xs tabular">
                    <div>
                      <p className="text-[#B7B0A4]">Booking Reference</p>
                      <p className="font-mono text-sm text-[#C6A66B] mt-0.5">
                        {bookingSuccess.bookingReference}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#B7B0A4]">Room</p>
                      <p className="text-[#F5F0E6] mt-0.5">{bookingSuccess.roomCode}</p>
                    </div>
                    <div>
                      <p className="text-[#B7B0A4]">Guest</p>
                      <p className="text-[#F5F0E6] mt-0.5">{bookingSuccess.customerName}</p>
                    </div>
                    <div>
                      <p className="text-[#B7B0A4]">Check-in</p>
                      <p className="text-[#F5F0E6] mt-0.5">{bookingSuccess.checkIn}</p>
                    </div>
                    <div>
                      <p className="text-[#B7B0A4]">Check-out</p>
                      <p className="text-[#F5F0E6] mt-0.5">{bookingSuccess.checkOut}</p>
                    </div>
                    <div>
                      <p className="text-[#B7B0A4]">Days / Members</p>
                      <p className="text-[#F5F0E6] mt-0.5">
                        {bookingSuccess.numDays}d · {bookingSuccess.numMembers}m
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <a
                      href={buildWhatsAppUrl(
                        settings.whatsappNumber,
                        [
                          'BOOKING REQUEST — Soundarya Grand Lodge',
                          `Reference: ${bookingSuccess.bookingReference}`,
                          `Status: Pending Confirmation`,
                          `Guest: ${bookingSuccess.customerName}`,
                          `Room: ${bookingSuccess.roomCode}`,
                          `Dates: ${bookingSuccess.checkIn} to ${bookingSuccess.checkOut} (${bookingSuccess.numDays} night${bookingSuccess.numDays === 1 ? '' : 's'})`,
                          `Preferred Time: ${bookingSuccess.preferredTime}`,
                          `Members: ${bookingSuccess.numMembers}`,
                        ].join('\n'),
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-2 py-3 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Send Reference on WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setTrackRef(bookingSuccess.bookingReference);
                        setBookingRoom(null);
                      }}
                      className="py-3 px-5 border border-[#39342C] text-sm text-[#F5F0E6] hover:border-[#C6A66B] cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitBookingRequest} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="bk-name" className="text-xs text-[#B7B0A4]">
                        Customer Name *
                      </label>
                      <input
                        id="bk-name"
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Full name"
                        className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] focus:border-[#C6A66B] outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="bk-phone" className="text-xs text-[#B7B0A4]">
                        Phone Number *
                      </label>
                      <input
                        id="bk-phone"
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="Mobile or contact number"
                        className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] tabular focus:border-[#C6A66B] outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="bk-ci" className="text-xs text-[#B7B0A4]">
                        Check-in Date *
                      </label>
                      <input
                        id="bk-ci"
                        type="date"
                        required
                        min={today}
                        value={checkIn}
                        onChange={(e) => {
                          setCheckIn(e.target.value);
                          if (checkOut && e.target.value >= checkOut) {
                            setCheckOut(addDaysDateString(e.target.value, 1));
                          }
                        }}
                        className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] tabular focus:border-[#C6A66B] outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="bk-co" className="text-xs text-[#B7B0A4]">
                        Check-out Date *
                      </label>
                      <input
                        id="bk-co"
                        type="date"
                        required
                        min={checkIn ? addDaysDateString(checkIn, 1) : addDaysDateString(today, 1)}
                        value={checkOut}
                        onChange={(e) => setCheckOut(e.target.value)}
                        className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] tabular focus:border-[#C6A66B] outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="bk-time" className="text-xs text-[#B7B0A4] flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Preferred Booking Time *
                      </label>
                      <select
                        id="bk-time"
                        value={preferredTime}
                        onChange={(e) => setPreferredTime(e.target.value)}
                        className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] focus:border-[#C6A66B] outline-none"
                      >
                        {['7:00 AM', '9:00 AM', '12:00 PM', '2:00 PM', '4:00 PM', '6:00 PM', '8:00 PM'].map((tm) => (
                          <option key={tm} value={tm}>{tm}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="bk-members" className="text-xs text-[#B7B0A4]">
                        Number of Members *
                      </label>
                      <input
                        id="bk-members"
                        type="number"
                        min={1}
                        max={bookingRoom.maxMembers ?? 20}
                        value={members}
                        onChange={(e) => setMembers(Math.max(1, Number(e.target.value)))}
                        className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] tabular focus:border-[#C6A66B] outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="bk-notes" className="text-xs text-[#B7B0A4]">
                      Optional Arrival Note
                    </label>
                    <textarea
                      id="bk-notes"
                      rows={2}
                      value={bookingNotes}
                      onChange={(e) => setBookingNotes(e.target.value)}
                      placeholder="Any request for the reception desk"
                      className="w-full px-3 py-2 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] focus:border-[#C6A66B] outline-none"
                    />
                  </div>

                  {/* Live Booking Summary */}
                  <div className="p-4 bg-[#101010] border border-[#39342C] text-xs space-y-1.5 tabular">
                    <p className="text-[#C6A66B] tracking-wide uppercase">Booking Summary</p>
                    <div className="flex justify-between text-[#B7B0A4]">
                      <span>Selected Room</span>
                      <span className="text-[#F5F0E6]">{bookingRoom.code}</span>
                    </div>
                    <div className="flex justify-between text-[#B7B0A4]">
                      <span>Duration (check-out exclusive)</span>
                      <span className="text-[#F5F0E6]">
                        {selectedNights} night{selectedNights === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#B7B0A4]">
                      <span>Applicable Tariff</span>
                      <span className="text-[#F5F0E6]">
                        {bookingRoom.nightlyRate !== null && selectedNights > 0
                          ? `₹${(bookingRoom.nightlyRate * selectedNights).toLocaleString('en-IN')} (₹${bookingRoom.nightlyRate}/night)`
                          : 'Shared on confirmation / quotation'}
                      </span>
                    </div>
                  </div>

                  {bookingError && (
                    <div className="flex items-center gap-2 text-xs text-red-300 bg-red-950/40 border border-red-800/60 px-3.5 py-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      {bookingError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleRequestQuotationWhatsApp}
                      className="inline-flex items-center justify-center gap-2 py-3 px-4 border border-[#C6A66B] text-[#C6A66B] text-xs font-medium hover:bg-[#C6A66B]/10 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Request a Quotation
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="py-3 px-4 bg-[#C6A66B] text-[#101010] text-xs font-medium hover:bg-[#d6b981] transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? 'Saving Request…' : 'Submit Booking Request'}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#B7B0A4] text-center">
                    Quotation opens WhatsApp without reserving. Submitting saves a Pending request awaiting owner approval.
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
