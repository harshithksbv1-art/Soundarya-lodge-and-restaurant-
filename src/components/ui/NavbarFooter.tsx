import { useState } from 'react';
import { Menu, X, Pencil, Phone, MessageCircle, UtensilsCrossed, BedDouble, MapPin } from 'lucide-react';
import { buildWhatsAppUrl, type BusinessSettingsRecord, type SupportedLanguage } from '../../shared/types.ts';
import { getTranslations } from '../../lib/i18n.ts';

export type RoutePath = '/' | '/lodge' | '/restaurant' | '/about' | '/contact' | '/menu' | '/admin';

interface NavbarProps {
  currentPath: RoutePath;
  onNavigate: (path: RoutePath) => void;
  onOpenAdmin: () => void;
  onOpenQuickEdit: () => void;
  settings: BusinessSettingsRecord;
  language: SupportedLanguage;
  onChangeLanguage: (lang: SupportedLanguage) => void;
}

export function Navbar({
  currentPath,
  onNavigate,
  onOpenAdmin,
  onOpenQuickEdit,
  language,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const t = getTranslations(language);

  const navItems: Array<{ label: string; path: RoutePath }> = [
    { label: t.nav.home, path: '/' },
    { label: t.nav.lodge, path: '/lodge' },
    { label: t.nav.restaurant, path: '/restaurant' },
    { label: t.nav.about, path: '/about' },
    { label: t.nav.contact, path: '/contact' },
  ];

  const handleLink = (path: RoutePath) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#101010] border-b border-[#39342C]">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Clean single-line brand wordmark */}
          <button
            type="button"
            onClick={() => handleLink('/')}
            className="font-editorial text-xl sm:text-2xl tracking-[0.16em] text-[#F5F0E6] whitespace-nowrap shrink-0 hover:text-[#C6A66B] transition-colors cursor-pointer"
            aria-label="Soundarya home"
          >
            SOUNDARYA
          </button>

          {/* Zone 2: Exactly 5 single-line navigation links */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7">
            {navItems.map((item) => {
              const active = currentPath === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleLink(item.path)}
                  className={`relative py-1 text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-[#C6A66B]' : 'text-[#B7B0A4] hover:text-[#F5F0E6]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-[2px] h-px bg-[#C6A66B]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action + owner entry controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleLink('/lodge')}
              className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-medium tracking-wide bg-[#C6A66B] text-[#101010] hover:bg-[#d4b67d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.bookStay}
            </button>

            <button
              type="button"
              onClick={onOpenQuickEdit}
              aria-label="Owner Quick Edit"
              title="Owner Quick Edit"
              className="w-8 h-8 flex items-center justify-center text-[#B7B0A4] hover:text-[#C6A66B] border border-[#39342C] hover:border-[#C6A66B]/60 transition-colors cursor-pointer shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label="Soundarya Control Centre"
              title="Owner Control Centre"
              className="w-8 h-8 rounded-full border border-[#C6A66B]/80 bg-[#171614] text-[#C6A66B] hover:bg-[#C6A66B] hover:text-[#101010] text-xs font-serif font-semibold transition-colors flex items-center justify-center cursor-pointer shrink-0"
            >
              G
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden w-9 h-9 flex items-center justify-center text-[#F5F0E6] border border-[#39342C] cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-[#101010] flex flex-col">
          <div className="h-16 px-4 flex items-center justify-between border-b border-[#39342C]">
            <span className="font-editorial text-xl tracking-[0.16em] text-[#F5F0E6]">
              SOUNDARYA
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="w-10 h-10 flex items-center justify-center text-[#F5F0E6] border border-[#39342C]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <nav className="flex-1 flex flex-col justify-center px-6 gap-1">
            {navItems.map((item) => {
              const active = currentPath === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleLink(item.path)}
                  className={`py-4 text-left font-editorial text-3xl border-b border-[#39342C]/60 transition-colors ${
                    active ? 'text-[#C6A66B]' : 'text-[#F5F0E6]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleLink('/menu')}
              className="py-4 text-left font-editorial text-3xl text-[#C6A66B] border-b border-[#39342C]/60"
            >
              {t.actions.digitalMenu}
            </button>
          </nav>
          <div className="px-6 pb-8 pt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleLink('/lodge')}
              className="flex-1 py-3.5 bg-[#C6A66B] text-[#101010] text-sm font-medium"
            >
              {t.nav.bookStay}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

interface MobileActionBarProps {
  settings: BusinessSettingsRecord;
  onNavigate: (path: RoutePath) => void;
  language: SupportedLanguage;
}

export function MobileActionBar({ settings, onNavigate, language }: MobileActionBarProps) {
  const t = getTranslations(language);
  const waUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    'Hello Soundarya Restaurant & Grand Lodge, I would like to inquire about dining or room availability.',
  );

  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-[#171614] border-t border-[#39342C] grid grid-cols-4 h-14">
      <a
        href={`tel:+91${settings.phone.replace(/\D/g, '')}`}
        className="flex flex-col items-center justify-center gap-0.5 text-[11px] text-[#F5F0E6] active:text-[#C6A66B]"
      >
        <Phone className="w-4 h-4 text-[#C6A66B]" />
        <span className="whitespace-nowrap">{t.actions.callNow.split(' ')[0]}</span>
      </a>
      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex flex-col items-center justify-center gap-0.5 text-[11px] text-[#F5F0E6] active:text-[#C6A66B]"
      >
        <MessageCircle className="w-4 h-4 text-[#C6A66B]" />
        <span className="whitespace-nowrap">{t.actions.whatsapp}</span>
      </a>
      <button
        type="button"
        onClick={() => onNavigate('/menu')}
        className="flex flex-col items-center justify-center gap-0.5 text-[11px] text-[#F5F0E6] active:text-[#C6A66B]"
      >
        <UtensilsCrossed className="w-4 h-4 text-[#C6A66B]" />
        <span className="whitespace-nowrap">Menu</span>
      </button>
      <button
        type="button"
        onClick={() => onNavigate('/lodge')}
        className="flex flex-col items-center justify-center gap-0.5 text-[11px] text-[#101010] bg-[#C6A66B] font-medium"
      >
        <BedDouble className="w-4 h-4" />
        <span className="whitespace-nowrap">Rooms</span>
      </button>
    </div>
  );
}

interface FooterProps {
  settings: BusinessSettingsRecord;
  onNavigate: (path: RoutePath) => void;
  language: SupportedLanguage;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onOpenPrivacy: () => void;
}

export function Footer({ settings, onNavigate, language, onChangeLanguage, onOpenPrivacy }: FooterProps) {
  const t = getTranslations(language);
  const enabledLangs = settings.enabledLanguages?.length ? settings.enabledLanguages : ['en'];

  return (
    <footer className="bg-[#171614] border-t border-[#39342C] text-[#F5F0E6] pb-20 lg:pb-0">
      <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-12 border-b border-[#39342C]">
          <div className="md:col-span-5 space-y-5">
            <div>
              <p className="font-editorial text-3xl tracking-[0.14em] text-[#F5F0E6]">
                SOUNDARYA
              </p>
              <p className="text-xs tracking-[0.18em] text-[#C6A66B] mt-1">
                Restaurant &amp; Grand Lodge
              </p>
            </div>
            <p className="font-editorial italic text-xl text-[#B7B0A4]">
              &ldquo;{settings.tagline}&rdquo;
            </p>
            <p className="text-sm text-[#B7B0A4] leading-relaxed max-w-md">
              {settings.address}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <a
                href={`tel:+91${settings.phone.replace(/\D/g, '')}`}
                className="text-sm text-[#F5F0E6] hover:text-[#C6A66B] transition-colors tabular"
              >
                +91 {settings.phone}
              </a>
              <span className="text-[#39342C]">·</span>
              <a
                href={settings.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-[#C6A66B] hover:text-[#F5F0E6] transition-colors"
              >
                <MapPin className="w-3.5 h-3.5" />
                {t.actions.getDirections}
              </a>
            </div>
          </div>

          <div className="md:col-span-3 space-y-4">
            <p className="text-xs tracking-[0.16em] text-[#C6A66B] font-medium">Explore</p>
            <ul className="space-y-2.5 text-sm text-[#B7B0A4]">
              {(
                [
                  [t.nav.home, '/'],
                  [t.nav.lodge, '/lodge'],
                  [t.nav.restaurant, '/restaurant'],
                  [t.actions.digitalMenu, '/menu'],
                  [t.nav.about, '/about'],
                  [t.nav.contact, '/contact'],
                ] as Array<[string, RoutePath]>
              ).map(([label, path]) => (
                <li key={path}>
                  <button
                    type="button"
                    onClick={() => onNavigate(path)}
                    className="hover:text-[#F5F0E6] transition-colors cursor-pointer"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4 space-y-4">
            <p className="text-xs tracking-[0.16em] text-[#C6A66B] font-medium">Hours &amp; Stay</p>
            <div className="space-y-2 text-sm text-[#B7B0A4]">
              <p>
                {settings.openingTime} – {settings.closingTime}
              </p>
              <p>{settings.operatingDays}</p>
              <p className="pt-2 text-[#F5F0E6] tabular">
                {settings.displayedRating} / 5 · {settings.displayedReviewCount.toLocaleString('en-IN')} reviews
              </p>
              <p className="text-xs text-[#B7B0A4]">
                Owner-managed rating summary. Room tariffs and menu prices are shown only when published by management.
              </p>
            </div>

            {enabledLangs.length > 1 && (
              <div className="pt-3">
                <p className="text-xs text-[#B7B0A4] mb-2">Language</p>
                <div className="inline-flex border border-[#39342C] bg-[#101010]">
                  {enabledLangs.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onChangeLanguage(code as SupportedLanguage)}
                      className={`px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                        language === code
                          ? 'bg-[#C6A66B] text-[#101010] font-medium'
                          : 'text-[#B7B0A4] hover:text-[#F5F0E6]'
                      }`}
                    >
                      {code === 'en' ? 'English' : code === 'kn' ? 'ಕನ್ನಡ' : 'हिन्दी'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#B7B0A4]">
          <p>
            &copy; {new Date().getFullYear()} {settings.businessName}. Chikkamagaluru, Karnataka – {settings.pinCode}.
          </p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="hover:text-[#F5F0E6] transition-colors cursor-pointer"
            >
              Privacy &amp; Booking Terms
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
