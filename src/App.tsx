import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { X, AlertCircle } from 'lucide-react';
import type { PublicSitePayload, SupportedLanguage } from './shared/types.ts';
import {
  Navbar,
  Footer,
  MobileActionBar,
  type RoutePath,
} from './components/ui/NavbarFooter.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { clearAdminToken } from './lib/adminSession.ts';

// Lazy-load secondary pages & admin console so initial bundle stays tiny and fast everywhere
const GrandLodgePage = lazy(() =>
  import('./pages/GrandLodgePage.tsx').then((m) => ({ default: m.GrandLodgePage })),
);
const RestaurantPage = lazy(() =>
  import('./pages/RestaurantPage.tsx').then((m) => ({ default: m.RestaurantPage })),
);
const QrMenuPage = lazy(() =>
  import('./pages/QrMenuPage.tsx').then((m) => ({ default: m.QrMenuPage })),
);
const AboutPage = lazy(() =>
  import('./pages/AboutContactPages.tsx').then((m) => ({ default: m.AboutPage })),
);
const ContactPage = lazy(() =>
  import('./pages/AboutContactPages.tsx').then((m) => ({ default: m.ContactPage })),
);
const ControlCentre = lazy(() =>
  import('./components/admin/ControlCentre.tsx').then((m) => ({ default: m.ControlCentre })),
);

const SITE_CACHE_KEY = 'soundarya_public_site_v1';

// Exact supplied official business info as instant shell fallback while live DB refreshes
const INITIAL_SHELL_DATA: PublicSitePayload = {
  settings: {
    id: 'primary',
    businessName: 'SOUNDARYA RESTAURANT & GRAND LODGE',
    tagline: 'Taste Chikkamagaluru. Stay in Chikkamagaluru.',
    phone: '8262235257',
    whatsappNumber: '918262235257',
    address:
      '8QCC+QU4, Indira Gandhi Road, Opposite KSRTC Bus Stand, Jyothi Nagar, Chikkamagaluru, Karnataka, India – 577101.',
    pinCode: '577101',
    openingTime: '7:00 AM',
    closingTime: '10:00 PM',
    operatingDays: 'Monday to Sunday',
    displayedRating: '3.8',
    displayedReviewCount: 3197,
    googleMapsUrl: 'https://maps.app.goo.gl/iRK2rTgtDi8pWvwQ7?g_st=aw',
    googleReviewsUrl: 'https://maps.app.goo.gl/iRK2rTgtDi8pWvwQ7?g_st=aw',
    canonicalSiteUrl: null,
    activeLanguage: 'en',
    enabledLanguages: ['en', 'kn', 'hi'],
    socialLinks: {},
    updatedAt: '',
  },
  content: {},
  rooms: [],
  menuCategories: [
    { id: 1, slug: 'breakfast', name: 'Breakfast', description: '', serviceHours: 'From 7:00 AM', displayOrder: 1 },
    { id: 2, slug: 'lunch', name: 'Lunch', description: '', serviceHours: 'Midday Service', displayOrder: 2 },
    { id: 3, slug: 'dinner', name: 'Dinner', description: '', serviceHours: 'Until 10:00 PM', displayOrder: 3 },
  ],
  menuItems: [],
};

function readCachedSite(): PublicSitePayload | null {
  try {
    const raw = sessionStorage.getItem(SITE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublicSitePayload;
    return parsed?.settings?.businessName ? parsed : null;
  } catch {
    return null;
  }
}

function normalizePath(pathname: string): RoutePath | '404' {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (
    clean === '/' ||
    clean === '/lodge' ||
    clean === '/restaurant' ||
    clean === '/about' ||
    clean === '/contact' ||
    clean === '/menu' ||
    clean === '/admin'
  ) {
    return clean;
  }
  return '404';
}

function RouteFallback() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center bg-[#101010] text-[#B7B0A4] text-xs tracking-widest">
      Loading…
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState<RoutePath | '404'>(() =>
    normalizePath(window.location.pathname),
  );
  const [adminInitialTab, setAdminInitialTab] = useState<
    'overview' | 'bookings' | 'rooms' | 'menu' | 'settings'
  >('overview');
  const [siteData, setSiteData] = useState<PublicSitePayload>(
    () => readCachedSite() ?? INITIAL_SHELL_DATA,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [language, setLanguage] = useState<SupportedLanguage>(
    () => readCachedSite()?.settings.activeLanguage ?? 'en',
  );
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  const loadSite = useCallback(async (bypassCache = false) => {
    try {
      setLoadError(null);
      const url = bypassCache ? `/api/public/site?_t=${Date.now()}` : '/api/public/site';
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error('Unable to refresh live details.');
      }
      const data: PublicSitePayload = await res.json();
      setSiteData(data);
      setLanguage(data.settings.activeLanguage || 'en');
      try {
        sessionStorage.setItem(SITE_CACHE_KEY, JSON.stringify(data));
      } catch {
        // Ignore storage quota errors
      }
    } catch {
      setLoadError('Live updates could not load right now. Showing latest saved info.');
    }
  }, []);

  useEffect(() => {
    loadSite(false);
  }, [loadSite]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: RoutePath) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(path);
    window.scrollTo({ top: 0 });
  }, []);

  const openAdmin = useCallback(() => {
    clearAdminToken();
    setAdminInitialTab('overview');
    navigate('/admin');
  }, [navigate]);

  const openQuickEdit = useCallback(() => {
    clearAdminToken();
    setAdminInitialTab('settings');
    navigate('/admin');
  }, [navigate]);

  if (route === '/admin') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <ControlCentre
          initialTab={adminInitialTab}
          onExit={() => {
            clearAdminToken();
            navigate('/');
          }}
          onPublicDataChanged={() => loadSite(true)}
        />
      </Suspense>
    );
  }

  if (route === '/menu') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <QrMenuPage
          settings={siteData.settings}
          categories={siteData.menuCategories}
          menuItems={siteData.menuItems}
          onNavigate={navigate}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#101010] text-[#F5F0E6]">
      <Navbar
        currentPath={route === '404' ? '/' : route}
        onNavigate={navigate}
        onOpenAdmin={openAdmin}
        onOpenQuickEdit={openQuickEdit}
        settings={siteData.settings}
        language={language}
        onChangeLanguage={setLanguage}
      />

      {loadError && (
        <div className="bg-[#171614] border-b border-[#39342C] px-4 py-2 text-center text-xs text-[#C6A66B] flex items-center justify-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => loadSite(true)}
            className="underline hover:text-[#F5F0E6] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <main className="flex-1">
        {route === '/' && (
          <HomePage
            settings={siteData.settings}
            content={siteData.content}
            language={language}
            onNavigate={navigate}
          />
        )}

        <Suspense fallback={<RouteFallback />}>
          {route === '/lodge' && (
            <GrandLodgePage
              settings={siteData.settings}
              content={siteData.content}
              initialRooms={siteData.rooms}
            />
          )}

          {route === '/restaurant' && (
            <RestaurantPage
              settings={siteData.settings}
              content={siteData.content}
              categories={siteData.menuCategories}
              menuItems={siteData.menuItems}
              onNavigate={navigate}
            />
          )}

          {route === '/about' && (
            <AboutPage
              settings={siteData.settings}
              content={siteData.content}
              onNavigate={navigate}
            />
          )}

          {route === '/contact' && (
            <ContactPage
              settings={siteData.settings}
              content={siteData.content}
              onNavigate={navigate}
            />
          )}
        </Suspense>

        {route === '404' && (
          <div className="max-w-xl mx-auto px-5 py-24 text-center space-y-5">
            <p className="font-mono text-xs text-[#C6A66B]">404</p>
            <h1 className="font-editorial text-5xl text-[#F5F0E6]">Page Not Found</h1>
            <p className="text-sm text-[#B7B0A4]">
              The page you requested does not exist on Soundarya Restaurant &amp; Grand Lodge.
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-6 py-3 bg-[#C6A66B] text-[#101010] text-sm font-medium cursor-pointer"
            >
              Return Home
            </button>
          </div>
        )}
      </main>

      <Footer
        settings={siteData.settings}
        onNavigate={navigate}
        language={language}
        onChangeLanguage={setLanguage}
        onOpenPrivacy={() => setShowPrivacyModal(true)}
      />

      <MobileActionBar
        settings={siteData.settings}
        onNavigate={navigate}
        language={language}
      />

      {showPrivacyModal && (
        <div className="fixed inset-0 z-50 bg-[#101010]/90 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-[#171614] border border-[#39342C] p-6 sm:p-8 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#39342C]">
              <h2 className="font-editorial text-3xl text-[#F5F0E6]">
                Privacy Policy &amp; Booking Terms
              </h2>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                aria-label="Close privacy policy"
                className="p-1 text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-[#B7B0A4] leading-relaxed">
              <p>
                <strong className="text-[#F5F0E6]">1. Pending Reservations:</strong> Submitting a booking request saves your inquiry with status Pending. Reservations are not confirmed until reviewed and explicitly approved by Soundarya Grand Lodge management.
              </p>
              <p>
                <strong className="text-[#F5F0E6]">2. Quotation Requests:</strong> Selecting Request a Quotation opens WhatsApp to message the lodge desk and does not reserve or block room dates.
              </p>
              <p>
                <strong className="text-[#F5F0E6]">3. Guest Privacy:</strong> We collect only the details necessary to coordinate your stay (name, phone number, dates, and member count). Customer phone numbers are never shown on public pages, and reservation status lookups require both the booking reference and the last 4 digits of your phone number.
              </p>
              <p>
                <strong className="text-[#F5F0E6]">4. Check-in / Check-out Logic:</strong> Date availability uses check-in inclusive and check-out exclusive logic. Two overlapping confirmed reservations on the same room are blocked at the database transaction level.
              </p>
              <p>
                <strong className="text-[#F5F0E6]">5. Pricing &amp; Imagery:</strong> Room tariffs and menu prices appear only when published by management. Images labeled &ldquo;Illustrative photography&rdquo; are representative mood visuals until replaced with official owner-approved photographs.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
