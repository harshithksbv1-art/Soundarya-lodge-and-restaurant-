import { useState } from 'react';
import { ArrowRight, QrCode, UtensilsCrossed } from 'lucide-react';
import {
  BREAKFAST_IMAGE,
  DINNER_PANEER_IMAGE,
  LUNCH_THALI_IMAGE,
  type BusinessSettingsRecord,
  type MenuCategoryRecord,
  type MenuItemRecord,
  type WebsiteContentRecord,
} from '../shared/types.ts';
import { MediaFrame } from '../components/ui/MediaFrame.tsx';
import type { RoutePath } from '../components/ui/NavbarFooter.tsx';

interface RestaurantPageProps {
  settings: BusinessSettingsRecord;
  content: Record<string, WebsiteContentRecord>;
  categories: MenuCategoryRecord[];
  menuItems: MenuItemRecord[];
  onNavigate: (path: RoutePath) => void;
}

export function RestaurantPage({
  settings,
  content,
  categories,
  menuItems,
  onNavigate,
}: RestaurantPageProps) {
  const hero = content['restaurant_hero'];
  const eveningFeature = content['restaurant_dining_feature'];
  const [selectedSlug, setSelectedSlug] = useState<string>('all');

  const filteredItems =
    selectedSlug === 'all'
      ? menuItems
      : menuItems.filter((item) => item.categorySlug === selectedSlug);

  const moodCards = [
    { period: 'Breakfast', sub: `From ${settings.openingTime}`, title: 'Idli, Sambar & Masala Dosa', img: BREAKFAST_IMAGE },
    { period: 'Lunch', sub: 'Midday Service', title: 'Vegetarian Meals & North Indian Thali', img: LUNCH_THALI_IMAGE },
    { period: 'Dinner', sub: `Until ${settings.closingTime}`, title: 'Paneer Specials & Evening Plates', img: DINNER_PANEER_IMAGE },
  ];

  return (
    <div className="bg-[#101010]">
      {/* Compact Hero */}
      <section className="relative border-b border-[#39342C] overflow-hidden">
        <div className="absolute inset-0 opacity-35">
          <img
            src={hero?.imageUrl || LUNCH_THALI_IMAGE}
            alt="Illustrative pure vegetarian thali meal"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101010] via-[#101010]/72 to-[#101010]/55" />
        </div>
        <div className="relative z-10 max-w-[1240px] mx-auto px-4 sm:px-8 py-14 sm:py-20 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="text-xs tracking-[0.2em] text-[#C6A66B] mb-2">
              Pure Vegetarian Kitchen · {settings.openingTime} – {settings.closingTime}
            </p>
            <h1 className="font-editorial text-[clamp(2.2rem,4.4vw,3.8rem)] leading-[1.06] text-[#F5F0E6] text-balance max-w-2xl">
              {hero?.title || 'Soundarya Vegetarian Restaurant'}
            </h1>
            <p className="font-editorial italic text-xl text-[#C6A66B] mt-2">
              &ldquo;{hero?.subtitle || 'Authentic Flavours. Memorable Dining.'}&rdquo;
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/menu')}
            className="self-start md:self-auto inline-flex items-center gap-2 px-5 py-3 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            Open Mobile QR Menu
          </button>
        </div>
      </section>

      {/* Live Published Digital Menu FIRST so hungry guests find items instantly */}
      <section className="max-w-[1240px] mx-auto px-4 sm:px-8 py-14 sm:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
          <div className="space-y-1">
            <p className="text-xs tracking-[0.18em] text-[#C6A66B]">Live Digital Menu</p>
            <h2 className="font-editorial text-3xl sm:text-4xl text-[#F5F0E6]">
              Published Dishes &amp; Prices
            </h2>
          </div>

          <div className="inline-flex flex-wrap border border-[#39342C] bg-[#171614] p-1 gap-1 self-start">
            <button
              type="button"
              onClick={() => setSelectedSlug('all')}
              className={`px-3.5 py-2 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                selectedSlug === 'all'
                  ? 'bg-[#C6A66B] text-[#101010] font-medium'
                  : 'text-[#B7B0A4] hover:text-[#F5F0E6]'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedSlug(cat.slug)}
                className={`px-3.5 py-2 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  selectedSlug === cat.slug
                    ? 'bg-[#C6A66B] text-[#101010] font-medium'
                    : 'text-[#B7B0A4] hover:text-[#F5F0E6]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 bg-[#171614] border border-[#39342C] text-center space-y-3">
            <UtensilsCrossed className="w-6 h-6 text-[#C6A66B] mx-auto" />
            <p className="font-editorial text-2xl text-[#F5F0E6]">
              Published menu items are being updated
            </p>
            <p className="text-sm text-[#B7B0A4] max-w-md mx-auto leading-relaxed">
              We never display estimated prices. Call +91 {settings.phone} for today&rsquo;s menu or publish dishes in the Control Centre.
            </p>
            <a
              href={`tel:+91${settings.phone.replace(/\D/g, '')}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 border border-[#C6A66B] text-[#C6A66B] text-xs hover:bg-[#C6A66B] hover:text-[#101010] transition-colors mt-1"
            >
              Call Restaurant · {settings.phone}
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredItems.map((item) => (
              <article
                key={item.id}
                className="bg-[#171614] border border-[#39342C] p-5 flex items-start gap-4"
              >
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 object-cover border border-[#39342C] shrink-0 bg-[#101010]"
                  />
                )}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-editorial text-2xl text-[#F5F0E6] truncate">
                      {item.name}
                    </h3>
                    <span className="font-mono text-sm text-[#C6A66B] tabular shrink-0">
                      {item.price !== null ? `₹${item.price}` : 'Ask'}
                    </span>
                  </div>
                  <p className="text-xs text-[#B7B0A4]">
                    {item.categoryName} ·{' '}
                    <span className={item.isAvailable ? 'text-emerald-400' : 'text-amber-300'}>
                      {item.isAvailable ? 'Available' : 'Unavailable'}
                    </span>
                  </p>
                  {item.description && (
                    <p className="text-xs text-[#B7B0A4] leading-relaxed">{item.description}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Clean Breakfast / Lunch / Dinner Mood Showcase */}
      <section className="bg-[#171614] border-y border-[#39342C]">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-8 py-14 sm:py-16 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <h2 className="font-editorial text-3xl text-[#F5F0E6]">
              Breakfast, Lunch &amp; Dinner Atmosphere
            </h2>
            <p className="text-xs text-[#B7B0A4]">
              Illustrative mood photography · Replaceable by management
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {moodCards.map((card) => (
              <article key={card.period} className="bg-[#101010] border border-[#39342C]">
                <MediaFrame
                  src={card.img}
                  alt={`Illustrative ${card.period} presentation`}
                  aspectClass="aspect-[4/3]"
                  isIllustrative
                />
                <div className="p-5 space-y-1">
                  <p className="text-xs text-[#C6A66B]">
                    {card.period} · {card.sub}
                  </p>
                  <h3 className="font-editorial text-xl text-[#F5F0E6]">{card.title}</h3>
                </div>
              </article>
            ))}
          </div>

          <div className="p-6 sm:p-8 bg-[#101010] border border-[#39342C] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
            <div className="space-y-1">
              <p className="text-xs tracking-[0.16em] text-[#C6A66B]">Table QR Experience</p>
              <h3 className="font-editorial text-2xl text-[#F5F0E6]">
                {eveningFeature?.title || 'Mobile-First Digital Menu'}
              </h3>
              <p className="text-xs text-[#B7B0A4]">
                No login or app download required — opens cleanly on any phone browser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/menu')}
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors shrink-0 cursor-pointer"
            >
              Open Menu
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
