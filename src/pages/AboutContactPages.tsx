import { ArrowRight, Clock, MapPin, MessageCircle, Phone, Star } from 'lucide-react';
import {
  BREAKFAST_IMAGE,
  LODGE_LOBBY_IMAGE,
  LODGE_SUITE_IMAGE,
  buildWhatsAppUrl,
  type BusinessSettingsRecord,
  type WebsiteContentRecord,
} from '../shared/types.ts';
import { MediaFrame } from '../components/ui/MediaFrame.tsx';
import type { RoutePath } from '../components/ui/NavbarFooter.tsx';

interface SharedPageProps {
  settings: BusinessSettingsRecord;
  content: Record<string, WebsiteContentRecord>;
  onNavigate: (path: RoutePath) => void;
}

export function AboutPage({ settings, content, onNavigate }: SharedPageProps) {
  const intro = content['about_intro'];
  const rest = content['about_restaurant'];
  const lodge = content['about_lodge'];

  return (
    <div className="bg-[#101010]">
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 py-20 sm:py-28 space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs tracking-[0.22em] text-[#C6A66B]">
              {intro?.subtitle || 'Chikkamagaluru, Karnataka'}
            </p>
            <h1 className="font-editorial text-[clamp(2.4rem,4.5vw,4rem)] leading-[1.08] text-[#F5F0E6] text-balance">
              {intro?.title || 'Discover Soundarya Restaurant & Grand Lodge.'}
            </h1>
            <p className="text-sm sm:text-base text-[#B7B0A4] leading-relaxed">
              {intro?.body ||
                'Located in the heart of Chikkamagaluru, Soundarya Restaurant & Grand Lodge brings together authentic vegetarian dining and comfortable accommodation in one convenient destination. Whether you are visiting for a delicious meal or looking for a place to stay, Soundarya welcomes you with the convenience of food and accommodation under one roof.'}
            </p>
          </div>
          <div className="lg:col-span-6">
            <MediaFrame
              src={intro?.imageUrl || LODGE_LOBBY_IMAGE}
              alt="Illustrative hospitality reception lobby"
              aspectClass="aspect-[4/3]"
              isIllustrative={intro?.isIllustrative ?? true}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 pt-10 border-t border-[#39342C]">
          <div className="space-y-5">
            <MediaFrame
              src={rest?.imageUrl || BREAKFAST_IMAGE}
              alt="Illustrative vegetarian South Indian dining"
              aspectClass="aspect-[16/10]"
              isIllustrative={rest?.isIllustrative ?? true}
            />
            <p className="text-xs tracking-[0.18em] text-[#C6A66B]">
              {rest?.subtitle || 'Pure Vegetarian Dining Concept'}
            </p>
            <h2 className="font-editorial text-3xl text-[#F5F0E6]">
              {rest?.title || 'The Restaurant Experience'}
            </h2>
            <p className="text-sm text-[#B7B0A4] leading-relaxed">{rest?.body}</p>
          </div>

          <div className="space-y-5">
            <MediaFrame
              src={lodge?.imageUrl || LODGE_SUITE_IMAGE}
              alt="Illustrative comfortable lodge interior"
              aspectClass="aspect-[16/10]"
              isIllustrative={lodge?.isIllustrative ?? true}
            />
            <p className="text-xs tracking-[0.18em] text-[#C6A66B]">
              {lodge?.subtitle || '15 Individually Managed Rooms'}
            </p>
            <h2 className="font-editorial text-3xl text-[#F5F0E6]">
              {lodge?.title || 'The Grand Lodge'}
            </h2>
            <p className="text-sm text-[#B7B0A4] leading-relaxed">{lodge?.body}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-12 border-t border-[#39342C]">
          <div className="space-y-2">
            <p className="text-xs tracking-[0.18em] text-[#C6A66B]">Location &amp; Accessibility</p>
            <p className="text-sm text-[#F5F0E6] leading-relaxed">{settings.address}</p>
          </div>
          <div className="space-y-2">
            <p className="text-xs tracking-[0.18em] text-[#C6A66B]">Guest Rating Summary</p>
            <p className="font-editorial text-4xl text-[#F5F0E6] tabular">
              {settings.displayedRating} / 5
            </p>
            <p className="text-xs text-[#B7B0A4] tabular">
              {settings.displayedReviewCount.toLocaleString('en-IN')} reviews · Owner-managed figure
            </p>
          </div>
          <div className="space-y-3">
            <p className="text-xs tracking-[0.18em] text-[#C6A66B]">Contact Information</p>
            <p className="text-sm text-[#F5F0E6] tabular">+91 {settings.phone}</p>
            <p className="text-xs text-[#B7B0A4]">
              {settings.operatingDays} · {settings.openingTime} – {settings.closingTime}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="inline-flex items-center gap-2 text-xs text-[#C6A66B] hover:text-[#F5F0E6] pt-1 cursor-pointer"
            >
              Visit Us &amp; Directions
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function ContactPage({ settings, onNavigate }: SharedPageProps) {
  const waUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    'Hello Soundarya Restaurant & Grand Lodge, I would like to get in touch regarding dining or accommodation.',
  );

  return (
    <div className="bg-[#101010]">
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 py-20 sm:py-28">
        <div className="max-w-2xl mb-14 space-y-4">
          <p className="text-xs tracking-[0.22em] text-[#C6A66B]">Visit Us in Chikkamagaluru</p>
          <h1 className="font-editorial text-[clamp(2.4rem,4.6vw,4.2rem)] leading-[1.06] text-[#F5F0E6]">
            {settings.businessName}
          </h1>
          <p className="font-editorial italic text-2xl text-[#C6A66B]">
            &ldquo;{settings.tagline}&rdquo;
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 bg-[#171614] border border-[#39342C] p-8 sm:p-12 space-y-8 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="space-y-1.5">
                <p className="text-xs text-[#C6A66B] flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5" />
                  Official Address
                </p>
                <p className="text-base text-[#F5F0E6] leading-relaxed">{settings.address}</p>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs text-[#C6A66B] flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5" />
                  Telephone &amp; WhatsApp
                </p>
                <a
                  href={`tel:+91${settings.phone.replace(/\D/g, '')}`}
                  className="font-mono text-xl text-[#F5F0E6] hover:text-[#C6A66B] transition-colors tabular block"
                >
                  +91 {settings.phone}
                </a>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs text-[#C6A66B] flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5" />
                  Opening Hours
                </p>
                <p className="text-base text-[#F5F0E6]">
                  {settings.openingTime} – {settings.closingTime}
                </p>
                <p className="text-xs text-[#B7B0A4]">{settings.operatingDays}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-6 border-t border-[#39342C]">
              <a
                href={`tel:+91${settings.phone.replace(/\D/g, '')}`}
                className="inline-flex items-center justify-center gap-2 py-3.5 px-4 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors"
              >
                <Phone className="w-4 h-4" />
                Call Now
              </a>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 py-3.5 px-4 border border-[#C6A66B] text-[#C6A66B] text-sm hover:bg-[#C6A66B]/10 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
              <a
                href={settings.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 py-3.5 px-4 border border-[#39342C] text-[#F5F0E6] text-sm hover:border-[#C6A66B] transition-colors"
              >
                <MapPin className="w-4 h-4 text-[#C6A66B]" />
                Get Directions
              </a>
              <a
                href={settings.googleReviewsUrl || settings.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 py-3.5 px-4 border border-[#39342C] text-[#F5F0E6] text-sm hover:border-[#C6A66B] transition-colors"
              >
                <Star className="w-4 h-4 text-[#C6A66B]" />
                View Google Reviews
              </a>
            </div>
          </div>

          <div className="lg:col-span-6 bg-[#171614] border border-[#39342C] p-8 sm:p-12 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <p className="text-xs tracking-[0.18em] text-[#C6A66B]">Official Google Maps Destination</p>
              <h2 className="font-editorial text-3xl text-[#F5F0E6]">
                Directly Opposite KSRTC Bus Stand
              </h2>
              <p className="text-sm text-[#B7B0A4] leading-relaxed">
                For exact turn-by-turn navigation without relying on estimated map pins, open our official Google Maps listing directly.
              </p>
              <div className="p-6 bg-[#101010] border border-[#39342C] space-y-2 text-xs">
                <p className="text-[#C6A66B] font-mono">Plus Code: 8QCC+QU4</p>
                <p className="text-[#F5F0E6]">Indira Gandhi Road, Jyothi Nagar</p>
                <p className="text-[#B7B0A4]">Chikkamagaluru, Karnataka – {settings.pinCode}</p>
                <a
                  href={settings.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-[#C6A66B] hover:text-[#F5F0E6] pt-3"
                >
                  Open Official Map Link
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-6 border-t border-[#39342C]">
              <button
                type="button"
                onClick={() => onNavigate('/restaurant')}
                className="py-3.5 px-4 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] hover:border-[#C6A66B] transition-colors cursor-pointer"
              >
                Explore Restaurant
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/lodge')}
                className="py-3.5 px-4 bg-[#101010] border border-[#39342C] text-sm text-[#F5F0E6] hover:border-[#C6A66B] transition-colors cursor-pointer"
              >
                Book a Room
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
