import { ArrowRight, MapPin, Phone, MessageCircle, Star, UtensilsCrossed, BedDouble } from 'lucide-react';
import {
  BREAKFAST_IMAGE,
  DINNER_PANEER_IMAGE,
  HERO_IMAGE,
  LODGE_LOBBY_IMAGE,
  LODGE_SUITE_IMAGE,
  LUNCH_THALI_IMAGE,
  buildWhatsAppUrl,
  type BusinessSettingsRecord,
  type SupportedLanguage,
  type WebsiteContentRecord,
} from '../shared/types.ts';
import { getTranslations } from '../lib/i18n.ts';
import { MediaFrame } from '../components/ui/MediaFrame.tsx';
import type { RoutePath } from '../components/ui/NavbarFooter.tsx';

interface HomePageProps {
  settings: BusinessSettingsRecord;
  content: Record<string, WebsiteContentRecord>;
  language: SupportedLanguage;
  onNavigate: (path: RoutePath) => void;
}

export function HomePage({ settings, content, language, onNavigate }: HomePageProps) {
  const t = getTranslations(language);

  const hero = content['home_hero'];
  const storyRest = content['home_story_restaurant'];
  const storyLodge = content['home_story_lodge'];
  const lodgePreview = content['home_lodge_preview'];
  const finalCta = content['home_final_cta'];

  const waUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    'Hello Soundarya Restaurant & Grand Lodge, I would like to inquire about dining or room availability.',
  );

  const diningMoments = [
    {
      period: 'Morning',
      meal: 'Breakfast',
      note: 'South Indian breakfast classics served fresh from 7:00 AM.',
      image: BREAKFAST_IMAGE,
    },
    {
      period: 'Midday',
      meal: 'Lunch',
      note: 'Pure vegetarian meals, thalis, and North Indian favourites.',
      image: LUNCH_THALI_IMAGE,
    },
    {
      period: 'Evening',
      meal: 'Dinner',
      note: 'Comforting South and North Indian dinner dishes until 10:00 PM.',
      image: DINNER_PANEER_IMAGE,
    },
  ];

  const differences = [
    { num: '01', title: 'Pure Vegetarian Kitchen', body: 'South Indian breakfast and North Indian dishes prepared daily.' },
    { num: '02', title: '15 Individual Rooms', body: 'Live room-by-room availability with owner-confirmed bookings.' },
    { num: '03', title: 'Opposite KSRTC Bus Stand', body: 'Simple central arrival on Indira Gandhi Road, Chikkamagaluru.' },
    { num: '04', title: 'Food & Stay Together', body: 'Dine comfortably and rest upstairs under one roof.' },
  ];

  return (
    <div className="bg-[#101010]">
      {/* Section A: Clear, Fast-Loading Hero */}
      <section className="relative min-h-[72vh] flex items-end overflow-hidden border-b border-[#39342C]">
        <div className="absolute inset-0">
          <img
            src={hero?.imageUrl || HERO_IMAGE}
            alt="Soundarya Restaurant & Grand Lodge architectural dusk mood view"
            fetchPriority="high"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#101010] via-[#101010]/65 to-[#101010]/30"
          />
        </div>

        <div className="relative z-10 w-full max-w-[1240px] mx-auto px-4 sm:px-8 pt-24 pb-12 sm:pb-16">
          <p className="text-xs tracking-[0.2em] text-[#C6A66B] mb-3">
            Chikkamagaluru · Opposite KSRTC Bus Stand
          </p>
          <h1 className="font-editorial font-normal text-[#F5F0E6] text-[clamp(2.35rem,5vw,4.35rem)] leading-[1.06] tracking-tight text-balance max-w-3xl">
            Soundarya Restaurant &amp; Grand Lodge
          </h1>
          <p className="font-editorial italic text-[clamp(1.25rem,2.2vw,1.8rem)] text-[#C6A66B] mt-3">
            &ldquo;{hero?.subtitle || settings.tagline}&rdquo;
          </p>
          <p className="text-sm text-[#B7B0A4] max-w-lg leading-relaxed mt-3">
            {hero?.body ||
              'Authentic vegetarian flavours and comfortable stays, brought together under one destination.'}
          </p>

          <div className="flex flex-wrap items-center gap-3 mt-7">
            <button
              type="button"
              onClick={() => onNavigate('/lodge')}
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors cursor-pointer"
            >
              {t.actions.discoverLodge}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/restaurant')}
              className="inline-flex items-center gap-2 px-5 py-3 border border-[#F5F0E6]/35 bg-[#101010]/50 text-[#F5F0E6] text-sm hover:border-[#C6A66B] hover:text-[#C6A66B] transition-colors cursor-pointer"
            >
              {t.actions.exploreRestaurant}
            </button>
          </div>
        </div>
      </section>

      {/* Instant One-Tap Quick Actions Bar */}
      <section className="bg-[#171614] border-b border-[#39342C]">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-8 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#39342C]">
          <button
            type="button"
            onClick={() => onNavigate('/lodge')}
            className="flex items-center justify-center gap-2.5 py-4 px-3 text-xs sm:text-sm text-[#F5F0E6] hover:text-[#C6A66B] transition-colors cursor-pointer"
          >
            <BedDouble className="w-4 h-4 text-[#C6A66B] shrink-0" />
            Check 15 Rooms
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/menu')}
            className="flex items-center justify-center gap-2.5 py-4 px-3 text-xs sm:text-sm text-[#F5F0E6] hover:text-[#C6A66B] transition-colors cursor-pointer"
          >
            <UtensilsCrossed className="w-4 h-4 text-[#C6A66B] shrink-0" />
            Digital Menu
          </button>
          <a
            href={`tel:+91${settings.phone.replace(/\D/g, '')}`}
            className="flex items-center justify-center gap-2.5 py-4 px-3 text-xs sm:text-sm text-[#F5F0E6] hover:text-[#C6A66B] transition-colors tabular"
          >
            <Phone className="w-4 h-4 text-[#C6A66B] shrink-0" />
            {settings.phone}
          </a>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2.5 py-4 px-3 text-xs sm:text-sm text-[#F5F0E6] hover:text-[#C6A66B] transition-colors"
          >
            <MessageCircle className="w-4 h-4 text-[#C6A66B] shrink-0" />
            WhatsApp Desk
          </a>
        </div>
      </section>

      {/* Section B: Two Complementary Experiences */}
      <section className="max-w-[1240px] mx-auto px-4 sm:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <article className="group flex flex-col bg-[#171614] border border-[#39342C]">
            <MediaFrame
              src={storyRest?.imageUrl || BREAKFAST_IMAGE}
              alt="Illustrative South Indian vegetarian breakfast presentation"
              aspectClass="aspect-[16/10]"
              isIllustrative={storyRest?.isIllustrative ?? true}
              imgClassName="group-hover:scale-[1.02]"
            />
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-5">
              <div>
                <p className="text-xs tracking-[0.16em] text-[#C6A66B] mb-1.5">
                  {storyRest?.subtitle || 'Pure Vegetarian Dining'}
                </p>
                <h2 className="font-editorial text-3xl text-[#F5F0E6]">
                  {storyRest?.title || 'Soundarya Restaurant'}
                </h2>
                <p className="text-sm text-[#B7B0A4] leading-relaxed mt-2">
                  {storyRest?.body ||
                    'Savour authentic vegetarian dining and discover the flavours of South India and beyond.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/restaurant')}
                className="self-start inline-flex items-center gap-2 text-sm text-[#C6A66B] hover:text-[#F5F0E6] transition-colors cursor-pointer"
              >
                Explore Menu &amp; Dining
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </article>

          <article className="group flex flex-col bg-[#171614] border border-[#39342C]">
            <MediaFrame
              src={storyLodge?.imageUrl || LODGE_SUITE_IMAGE}
              alt="Illustrative boutique hotel guest suite interior"
              aspectClass="aspect-[16/10]"
              isIllustrative={storyLodge?.isIllustrative ?? true}
              imgClassName="group-hover:scale-[1.02]"
            />
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-5">
              <div>
                <p className="text-xs tracking-[0.16em] text-[#C6A66B] mb-1.5">
                  {storyLodge?.subtitle || '15 Individually Managed Rooms'}
                </p>
                <h2 className="font-editorial text-3xl text-[#F5F0E6]">
                  {storyLodge?.title || 'Soundarya Grand Lodge'}
                </h2>
                <p className="text-sm text-[#B7B0A4] leading-relaxed mt-2">
                  {storyLodge?.body ||
                    'Discover convenient accommodation in the heart of Chikkamagaluru.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/lodge')}
                className="self-start inline-flex items-center gap-2 text-sm text-[#C6A66B] hover:text-[#F5F0E6] transition-colors cursor-pointer"
              >
                Check Room Availability
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </article>
        </div>
      </section>

      {/* Section C: Three Dining Moments (Clean, Simple 3-Column) */}
      <section className="bg-[#171614] border-y border-[#39342C]">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-8 py-14 sm:py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs tracking-[0.18em] text-[#C6A66B] mb-2">Daily Kitchen Hours</p>
              <h2 className="font-editorial text-3xl sm:text-4xl text-[#F5F0E6]">
                Morning, midday &amp; evening dining.
              </h2>
            </div>
            <p className="text-xs text-[#B7B0A4] max-w-xs">
              Illustrative mood imagery · View live published dishes in our Digital Menu.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {diningMoments.map((slot) => (
              <div key={slot.period} className="bg-[#101010] border border-[#39342C] flex flex-col">
                <MediaFrame
                  src={slot.image}
                  alt={`Illustrative ${slot.meal} photograph`}
                  aspectClass="aspect-[4/3]"
                  isIllustrative
                />
                <div className="p-5 space-y-1.5">
                  <p className="text-xs text-[#C6A66B]">
                    {slot.period} · {slot.meal}
                  </p>
                  <p className="text-sm text-[#B7B0A4] leading-relaxed">{slot.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section D: Why Guests Choose Soundarya */}
      <section className="max-w-[1240px] mx-auto px-4 sm:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-[#39342C]">
          {differences.map((item) => (
            <div key={item.num} className="p-6 border-r border-b border-[#39342C] bg-[#101010] space-y-2.5">
              <span className="font-mono text-xs text-[#C6A66B] tabular">{item.num}</span>
              <h3 className="font-editorial text-2xl text-[#F5F0E6] leading-snug">{item.title}</h3>
              <p className="text-xs text-[#B7B0A4] leading-relaxed">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section E & F: Rating + Grand Lodge Preview */}
      <section className="bg-[#171614] border-y border-[#39342C]">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-8 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6">
            <MediaFrame
              src={lodgePreview?.imageUrl || LODGE_LOBBY_IMAGE}
              alt="Illustrative stone and teakwood hotel reception lounge"
              aspectClass="aspect-[16/10] lg:h-full"
              isIllustrative={lodgePreview?.isIllustrative ?? true}
            />
          </div>
          <div className="lg:col-span-6 bg-[#101010] border border-[#39342C] p-7 sm:p-10 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <div className="flex items-baseline gap-3 flex-wrap pb-4 border-b border-[#39342C]">
                <span className="font-editorial text-5xl text-[#F5F0E6] tabular leading-none">
                  {settings.displayedRating}
                </span>
                <span className="font-editorial text-2xl text-[#B7B0A4]">/ 5</span>
                <span className="text-xs text-[#F5F0E6] tabular inline-flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-[#C6A66B] fill-[#C6A66B]" />
                  {settings.displayedReviewCount.toLocaleString('en-IN')} reviews
                </span>
              </div>
              <h2 className="font-editorial text-3xl sm:text-4xl text-[#F5F0E6] leading-[1.12]">
                {lodgePreview?.title || 'Quiet Comfort Opposite KSRTC Bus Stand'}
              </h2>
              <p className="text-sm text-[#B7B0A4] leading-relaxed">
                {lodgePreview?.body ||
                  'Every stay is managed room by room with live date availability, transparent pending confirmation, and direct desk support.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/lodge')}
                className="px-5 py-3 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors cursor-pointer"
              >
                Book Your Stay
              </button>
              <a
                href={settings.googleReviewsUrl || settings.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-3 border border-[#39342C] text-sm text-[#F5F0E6] hover:border-[#C6A66B] transition-colors"
              >
                {t.actions.viewReviews}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Section G: Simple Final Action */}
      <section className="max-w-[1240px] mx-auto px-4 sm:px-8 py-16 sm:py-20 text-center space-y-5">
        <p className="text-xs tracking-[0.18em] text-[#C6A66B]">
          {finalCta?.subtitle || `${settings.operatingDays} · ${settings.openingTime} – ${settings.closingTime}`}
        </p>
        <h2 className="font-editorial text-[clamp(2rem,3.8vw,3.2rem)] text-[#F5F0E6] leading-tight text-balance max-w-2xl mx-auto">
          {finalCta?.title || 'Your Taste of Chikkamagaluru. Your Place to Stay.'}
        </h2>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/lodge')}
            className="px-6 py-3 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors cursor-pointer"
          >
            Reserve Your Stay
          </button>
          <a
            href={settings.googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 border border-[#39342C] text-[#F5F0E6] text-sm hover:border-[#C6A66B] transition-colors"
          >
            <MapPin className="w-4 h-4 text-[#C6A66B]" />
            {t.actions.getDirections}
          </a>
        </div>
      </section>
    </div>
  );
}
