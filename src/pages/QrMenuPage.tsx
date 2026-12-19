import { useState } from 'react';
import { Phone, MessageCircle, ArrowLeft, UtensilsCrossed } from 'lucide-react';
import {
  buildWhatsAppUrl,
  type BusinessSettingsRecord,
  type MenuCategoryRecord,
  type MenuItemRecord,
} from '../shared/types.ts';
import type { RoutePath } from '../components/ui/NavbarFooter.tsx';

interface QrMenuPageProps {
  settings: BusinessSettingsRecord;
  categories: MenuCategoryRecord[];
  menuItems: MenuItemRecord[];
  onNavigate: (path: RoutePath) => void;
}

export function QrMenuPage({ settings, categories, menuItems, onNavigate }: QrMenuPageProps) {
  const [activeSlug, setActiveSlug] = useState<string>('all');

  const items =
    activeSlug === 'all'
      ? menuItems
      : menuItems.filter((item) => item.categorySlug === activeSlug);

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F0E6] pb-24">
      <div className="max-w-lg mx-auto px-5 py-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/restaurant')}
            className="inline-flex items-center gap-1.5 text-xs text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to site
          </button>
          <span className="text-[11px] tracking-[0.16em] text-[#C6A66B] tabular">
            {settings.openingTime} – {settings.closingTime}
          </span>
        </div>

        <header className="text-center py-6 border-y border-[#39342C] space-y-2">
          <p className="font-editorial text-4xl tracking-[0.14em] text-[#F5F0E6]">SOUNDARYA</p>
          <p className="text-xs tracking-[0.18em] text-[#C6A66B]">Pure Vegetarian Digital Menu</p>
          <p className="text-xs text-[#B7B0A4]">Opposite KSRTC Bus Stand, Chikkamagaluru</p>
        </header>

        {/* Category Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveSlug('all')}
            className={`px-3.5 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer border ${
              activeSlug === 'all'
                ? 'bg-[#C6A66B] text-[#101010] border-[#C6A66B] font-medium'
                : 'bg-[#171614] text-[#B7B0A4] border-[#39342C]'
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveSlug(cat.slug)}
              className={`px-3.5 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer border ${
                activeSlug === cat.slug
                  ? 'bg-[#C6A66B] text-[#101010] border-[#C6A66B] font-medium'
                  : 'bg-[#171614] text-[#B7B0A4] border-[#39342C]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Menu List */}
        {items.length === 0 ? (
          <div className="py-16 px-6 bg-[#171614] border border-[#39342C] text-center space-y-3">
            <UtensilsCrossed className="w-6 h-6 text-[#C6A66B] mx-auto" />
            <p className="font-editorial text-2xl text-[#F5F0E6]">Menu being updated</p>
            <p className="text-xs text-[#B7B0A4] leading-relaxed">
              No dishes are currently published in this category. Ask our team for today&rsquo;s fresh South &amp; North Indian vegetarian selection.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#39342C] border-y border-[#39342C]">
            {items.map((item) => (
              <div key={item.id} className="py-5 flex items-start gap-4">
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 object-cover border border-[#39342C] shrink-0 bg-[#171614]"
                  />
                )}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-editorial text-xl text-[#F5F0E6]">{item.name}</h2>
                    <span className="font-mono text-sm text-[#C6A66B] tabular shrink-0">
                      {item.price !== null ? `₹${item.price}` : 'Ask'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#B7B0A4]">
                    {item.categoryName} ·{' '}
                    <span className={item.isAvailable ? 'text-emerald-400' : 'text-amber-300'}>
                      {item.isAvailable ? 'Available' : 'Unavailable'}
                    </span>
                  </p>
                  {item.description && (
                    <p className="text-xs text-[#B7B0A4] leading-relaxed">{item.description}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-3 pt-4">
          <a
            href={`tel:+91${settings.phone.replace(/\D/g, '')}`}
            className="inline-flex items-center justify-center gap-2 py-3 bg-[#171614] border border-[#39342C] text-xs text-[#F5F0E6]"
          >
            <Phone className="w-3.5 h-3.5 text-[#C6A66B]" />
            Call {settings.phone}
          </a>
          <a
            href={buildWhatsAppUrl(
              settings.whatsappNumber,
              'Hello Soundarya Restaurant, I am viewing your digital menu and would like to check today’s specials.',
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 py-3 bg-[#C6A66B] text-[#101010] text-xs font-medium"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
