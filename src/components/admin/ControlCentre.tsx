import { useState, useEffect, useCallback, type FormEvent } from 'react';
import {
  BarChart3,
  BedDouble,
  ClipboardList,
  LogOut,
  Settings,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  adminFetch,
  clearAdminToken,
  setAdminToken,
} from '../../lib/adminSession.ts';
import type {
  AdminSessionStatus,
  AnalyticsPayload,
  BusinessSettingsRecord,
  MediaAssetRecord,
  MenuCategoryRecord,
  MenuItemRecord,
  ReservationRecord,
  RoomBlockRecord,
  RoomRecord,
  WebsiteContentRecord,
} from '../../shared/types.ts';
import { AdminAuthGate } from './AdminAuthGate.tsx';
import { AdminBookingsTab } from './AdminBookingsTab.tsx';
import { AdminRoomsTab } from './AdminRoomsTab.tsx';
import { AdminMenuTab, AdminMediaTab } from './AdminMenuMediaTabs.tsx';

export type AdminTab = 'overview' | 'bookings' | 'rooms' | 'menu' | 'settings';

interface ControlCentreProps {
  initialTab?: AdminTab;
  onExit: () => void;
  onPublicDataChanged: () => Promise<void>;
}

export function ControlCentre({
  initialTab = 'overview',
  onExit,
  onPublicDataChanged,
}: ControlCentreProps) {
  const [authStatus, setAuthStatus] = useState<AdminSessionStatus | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Core data
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [rooms, setRooms] = useState<RoomRecord[]>([]);
  const [blocks, setBlocks] = useState<RoomBlockRecord[]>([]);
  const [menuCategories, setMenuCategories] = useState<MenuCategoryRecord[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemRecord[]>([]);
  const [media, setMedia] = useState<MediaAssetRecord[]>([]);
  const [settings, setSettings] = useState<BusinessSettingsRecord | null>(null);

  // Simple hero headline edit
  const [heroTitle, setHeroTitle] = useState('');
  const [heroSubtitle, setHeroSubtitle] = useState('');

  // Simple PIN reset
  const [usingEnvPin, setUsingEnvPin] = useState(false);
  const [ownerLabelInput, setOwnerLabelInput] = useState('SOUNDARYA ADMIN');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingHero, setSavingHero] = useState(false);
  const [savingPin, setSavingPin] = useState(false);

  const notify = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await adminFetch('/api/auth/status');
      const data = await res.json();
      setAuthStatus(data);
    } catch {
      setAuthStatus({
        authenticated: false,
        displayName: 'SOUNDARYA ADMIN',
        pinConfigured: true,
        usingEnvPin: false,
        canSetupPin: false,
        pinLockedUntil: null,
      });
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const loadAllAdminData = useCallback(async () => {
    try {
      const [analyticsRes, bkRes, rmRes, menuRes, cntRes, medRes, setRes] =
        await Promise.all([
          adminFetch('/api/admin/analytics?preset=30d'),
          adminFetch('/api/admin/reservations'),
          adminFetch('/api/admin/rooms'),
          adminFetch('/api/admin/menu'),
          adminFetch('/api/admin/content'),
          adminFetch('/api/admin/media'),
          adminFetch('/api/admin/settings'),
        ]);

      if (analyticsRes.ok) setAnalytics(await analyticsRes.json());
      if (bkRes.ok) setReservations((await bkRes.json()).reservations || []);
      if (rmRes.ok) {
        const d = await rmRes.json();
        setRooms(d.rooms || []);
        setBlocks(d.blocks || []);
      }
      if (menuRes.ok) {
        const d = await menuRes.json();
        setMenuCategories(d.categories || []);
        setMenuItems(d.items || []);
      }
      if (cntRes.ok) {
        const d = await cntRes.json();
        const sections = (d.sections || []) as WebsiteContentRecord[];
        const hero = sections.find((s) => s.sectionKey === 'home_hero');
        if (hero) {
          setHeroTitle(hero.title);
          setHeroSubtitle(hero.subtitle);
        }
      }
      if (medRes.ok) setMedia((await medRes.json()).assets || []);
      if (setRes.ok) {
        const d = await setRes.json();
        setSettings(d.settings || null);
        setOwnerLabelInput(d.security?.ownerAdminLabel || 'SOUNDARYA ADMIN');
        setUsingEnvPin(Boolean(d.security?.usingEnvPin));
      }
    } catch (err) {
      console.error('Admin data load failed:', err);
    }
  }, []);

  const unlocked = Boolean(authStatus?.authenticated);

  useEffect(() => {
    if (unlocked) {
      loadAllAdminData();
    }
  }, [unlocked, loadAllAdminData]);

  async function refreshBoth() {
    await loadAllAdminData();
    await onPublicDataChanged();
  }

  async function saveBusinessSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          businessName: settings.businessName,
          tagline: settings.tagline,
          phone: settings.phone,
          whatsappNumber: settings.whatsappNumber,
          address: settings.address,
          pinCode: settings.pinCode,
          openingTime: settings.openingTime,
          closingTime: settings.closingTime,
          operatingDays: settings.operatingDays,
          displayedRating: settings.displayedRating,
          displayedReviewCount: Number(settings.displayedReviewCount),
          googleMapsUrl: settings.googleMapsUrl,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        notify(d.error || 'Failed to save business details.', 'err');
        return;
      }
      notify('Business details saved.', 'ok');
      await refreshBoth();
    } catch {
      notify('Network error. Please try again.', 'err');
    } finally {
      setSavingSettings(false);
    }
  }

  async function saveHeroCopy(e: FormEvent) {
    e.preventDefault();
    setSavingHero(true);
    try {
      const res = await adminFetch('/api/admin/content/home_hero', {
        method: 'PATCH',
        body: JSON.stringify({
          title: heroTitle.trim(),
          subtitle: heroSubtitle.trim(),
          body: '',
          isIllustrative: true,
          mode: 'publish',
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        notify(d.error || 'Could not update homepage headline.', 'err');
        return;
      }
      notify('Homepage headline updated.', 'ok');
      await refreshBoth();
    } catch {
      notify('Network error. Please try again.', 'err');
    } finally {
      setSavingHero(false);
    }
  }

  async function savePinSettings(e: FormEvent) {
    e.preventDefault();
    const wantsPinReset = Boolean(newPin.trim() || confirmNewPin.trim());
    if (wantsPinReset) {
      if (!/^\d{5}$/.test(currentPin.trim())) {
        notify('Enter your current 5-digit password (PIN) first.', 'err');
        return;
      }
      if (!/^\d{5}$/.test(newPin.trim())) {
        notify('New password (PIN) must be exactly 5 numbers.', 'err');
        return;
      }
      if (newPin.trim() !== confirmNewPin.trim()) {
        notify('New PIN and confirm PIN do not match.', 'err');
        return;
      }
    }
    setSavingPin(true);
    try {
      const body: Record<string, string> = {
        ownerAdminLabel: ownerLabelInput.trim().toUpperCase() || 'SOUNDARYA ADMIN',
      };
      if (wantsPinReset) {
        body.currentPin = currentPin.trim();
        body.newPin = newPin.trim();
      }
      const res = await adminFetch('/api/admin/security', {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      const d = await res.json();
      if (!res.ok) {
        notify(d.error || 'Could not reset password.', 'err');
        return;
      }
      if (d.token) setAdminToken(d.token);
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      notify(wantsPinReset ? 'Website password (5-digit PIN) has been reset.' : 'Admin name updated.', 'ok');
      await refreshAuthStatus();
    } catch {
      notify('Network error. Please try again.', 'err');
    } finally {
      setSavingPin(false);
    }
  }

  function handleLockOut() {
    clearAdminToken();
    refreshAuthStatus();
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-[#101010] text-[#B7B0A4] flex items-center justify-center text-sm">
        Loading…
      </div>
    );
  }

  if (!unlocked) {
    return (
      <AdminAuthGate
        status={authStatus}
        targetLabel={initialTab === 'settings' ? 'website settings' : undefined}
        onAuthenticated={refreshAuthStatus}
        onClose={onExit}
      />
    );
  }

  const pendingCount = reservations.filter((r) => r.status === 'pending').length;

  const navTabs: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    {
      id: 'bookings',
      label: pendingCount > 0 ? `Bookings (${pendingCount})` : 'Bookings',
      icon: ClipboardList,
    },
    { id: 'rooms', label: 'Rooms', icon: BedDouble },
    { id: 'menu', label: 'Menu & QR', icon: UtensilsCrossed },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F0E6] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-56 bg-[#171614] border-b lg:border-b-0 lg:border-r border-[#39342C] flex flex-col shrink-0">
        <div className="p-5 border-b border-[#39342C] flex items-center justify-between gap-2">
          <div>
            <p className="font-editorial text-2xl tracking-[0.1em] text-[#F5F0E6]">SOUNDARYA</p>
            <p className="text-[11px] text-[#C6A66B] font-mono mt-0.5">{authStatus.displayName}</p>
          </div>
          <button
            type="button"
            onClick={onExit}
            aria-label="Return to public website"
            className="p-1.5 text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex lg:flex-col overflow-x-auto lg:overflow-visible p-3 gap-1">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#C6A66B] text-[#101010] font-medium'
                    : 'text-[#B7B0A4] hover:text-[#F5F0E6] hover:bg-[#201E1A]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block mt-auto p-4 border-t border-[#39342C] space-y-2">
          <button
            type="button"
            onClick={onExit}
            className="w-full py-2 text-xs border border-[#39342C] text-[#F5F0E6] hover:border-[#C6A66B] cursor-pointer"
          >
            View Website
          </button>
          <button
            type="button"
            onClick={handleLockOut}
            className="w-full inline-flex items-center justify-center gap-2 py-2 text-xs text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lock Dashboard
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-5 sm:p-8 lg:p-10 space-y-8 overflow-y-auto">
        <header className="flex items-end justify-between gap-4 pb-5 border-b border-[#39342C]">
          <div>
            <p className="text-xs tracking-[0.18em] text-[#C6A66B]">Owner Dashboard</p>
            <h1 className="font-editorial text-3xl sm:text-4xl text-[#F5F0E6] mt-1">
              {navTabs.find((t) => t.id === activeTab)?.label}
            </h1>
          </div>
          <button
            type="button"
            onClick={handleLockOut}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 border border-[#39342C] text-xs text-[#B7B0A4]"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lock
          </button>
        </header>

        {toast && (
          <div
            className={`p-3.5 text-xs border ${
              toast.kind === 'ok'
                ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                : 'bg-red-950/50 border-red-700/60 text-red-200'
            }`}
          >
            {toast.msg}
          </div>
        )}

        {/* OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-l border-[#39342C]">
              {[
                { label: 'Total Rooms', value: analytics?.lodge.totalRooms ?? 15 },
                { label: 'Available Today', value: analytics?.lodge.todayAvailableRooms ?? '—' },
                { label: 'Occupied Today', value: analytics?.lodge.todayOccupiedRooms ?? '—' },
                { label: 'Pending Bookings', value: pendingCount },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-6 bg-[#171614] border-r border-b border-[#39342C]"
                >
                  <p className="text-[11px] text-[#B7B0A4]">{stat.label}</p>
                  <p className="font-editorial text-4xl text-[#F5F0E6] mt-1 tabular">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="p-6 bg-[#171614] border border-[#39342C] space-y-4">
              <h2 className="font-editorial text-2xl text-[#F5F0E6]">Quick Actions</h2>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('bookings')}
                  className="px-4 py-2.5 bg-[#C6A66B] text-[#101010] text-xs font-medium cursor-pointer"
                >
                  Review Bookings
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('rooms')}
                  className="px-4 py-2.5 border border-[#39342C] text-xs text-[#F5F0E6] hover:border-[#C6A66B] cursor-pointer"
                >
                  Manage 15 Rooms
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('menu')}
                  className="px-4 py-2.5 border border-[#39342C] text-xs text-[#F5F0E6] hover:border-[#C6A66B] cursor-pointer"
                >
                  Add Menu Dish
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="px-4 py-2.5 border border-[#39342C] text-xs text-[#F5F0E6] hover:border-[#C6A66B] cursor-pointer"
                >
                  Edit Info &amp; Photos
                </button>
              </div>
            </div>

            {analytics && (
              <div className="p-6 bg-[#171614] border border-[#39342C] space-y-3">
                <h2 className="font-editorial text-2xl text-[#F5F0E6]">Published Menu Summary</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {analytics.restaurant.categoryDistribution.map((c) => (
                    <div
                      key={c.category}
                      className="p-4 bg-[#101010] border border-[#39342C] flex items-center justify-between text-xs tabular"
                    >
                      <span className="text-[#B7B0A4]">{c.category}</span>
                      <span className="font-mono text-[#C6A66B]">{c.count} dishes</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* BOOKINGS */}
        {activeTab === 'bookings' && (
          <AdminBookingsTab reservations={reservations} onRefresh={refreshBoth} onNotify={notify} />
        )}

        {/* ROOMS */}
        {activeTab === 'rooms' && (
          <AdminRoomsTab
            rooms={rooms}
            blocks={blocks}
            reservations={reservations}
            media={media}
            onRefresh={refreshBoth}
            onNotify={notify}
          />
        )}

        {/* MENU & QR */}
        {activeTab === 'menu' && (
          <AdminMenuTab
            categories={menuCategories}
            items={menuItems}
            media={media}
            onRefresh={refreshBoth}
            onNotify={notify}
          />
        )}

        {/* SIMPLE ALL-IN-ONE SETTINGS */}
        {activeTab === 'settings' && (
          <div className="space-y-8 max-w-4xl">
            {/* 1. Business Info */}
            {settings && (
              <form
                onSubmit={saveBusinessSettings}
                className="p-6 bg-[#171614] border border-[#39342C] space-y-4"
              >
                <h2 className="font-editorial text-2xl text-[#F5F0E6]">Business Details</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs text-[#B7B0A4]">Business Name</label>
                    <input
                      value={settings.businessName}
                      onChange={(e) => setSettings({ ...settings, businessName: e.target.value })}
                      className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#B7B0A4]">Tagline</label>
                    <input
                      value={settings.tagline}
                      onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                      className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#B7B0A4]">Phone Number</label>
                    <input
                      value={settings.phone}
                      onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                      className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] tabular"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#B7B0A4]">WhatsApp Number</label>
                    <input
                      value={settings.whatsappNumber}
                      onChange={(e) =>
                        setSettings({ ...settings, whatsappNumber: e.target.value })
                      }
                      className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] tabular"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#B7B0A4]">Opening Time</label>
                    <input
                      value={settings.openingTime}
                      onChange={(e) => setSettings({ ...settings, openingTime: e.target.value })}
                      className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#B7B0A4]">Closing Time</label>
                    <input
                      value={settings.closingTime}
                      onChange={(e) => setSettings({ ...settings, closingTime: e.target.value })}
                      className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#B7B0A4]">Displayed Rating</label>
                    <input
                      value={settings.displayedRating}
                      onChange={(e) =>
                        setSettings({ ...settings, displayedRating: e.target.value })
                      }
                      className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] tabular"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#B7B0A4]">Review Count</label>
                    <input
                      type="number"
                      value={settings.displayedReviewCount}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          displayedReviewCount: Number(e.target.value),
                        })
                      }
                      className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] tabular"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[#B7B0A4]">Address</label>
                  <textarea
                    rows={2}
                    value={settings.address}
                    onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                    className="w-full p-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[#B7B0A4]">Google Maps Link</label>
                  <input
                    value={settings.googleMapsUrl}
                    onChange={(e) => setSettings({ ...settings, googleMapsUrl: e.target.value })}
                    className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-6 py-2.5 bg-[#C6A66B] text-[#101010] text-xs font-medium disabled:opacity-60 cursor-pointer"
                >
                  {savingSettings ? 'Saving…' : 'Save Business Details'}
                </button>
              </form>
            )}

            {/* 2. Simple Homepage Headline */}
            <form
              onSubmit={saveHeroCopy}
              className="p-6 bg-[#171614] border border-[#39342C] space-y-4"
            >
              <h2 className="font-editorial text-2xl text-[#F5F0E6]">Homepage Headline</h2>
              <div className="space-y-1">
                <label className="text-xs text-[#B7B0A4]">Main Title</label>
                <input
                  value={heroTitle}
                  onChange={(e) => setHeroTitle(e.target.value)}
                  className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#B7B0A4]">Subtitle</label>
                <input
                  value={heroSubtitle}
                  onChange={(e) => setHeroSubtitle(e.target.value)}
                  className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                />
              </div>
              <button
                type="submit"
                disabled={savingHero}
                className="px-6 py-2.5 border border-[#C6A66B] text-[#C6A66B] text-xs hover:bg-[#C6A66B] hover:text-[#101010] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {savingHero ? 'Updating…' : 'Update Headline'}
              </button>
            </form>

            {/* 3. Photos */}
            <div className="p-6 bg-[#171614] border border-[#39342C] space-y-4">
              <h2 className="font-editorial text-2xl text-[#F5F0E6]">Photos</h2>
              <AdminMediaTab assets={media} onRefresh={refreshBoth} onNotify={notify} />
            </div>

            {/* 4. Reset Website Password (5-Digit PIN) */}
            <form
              onSubmit={savePinSettings}
              className="p-6 bg-[#171614] border border-[#39342C] space-y-5"
            >
              <div>
                <h2 className="font-editorial text-2xl text-[#F5F0E6]">
                  Reset Website Password (5-Digit PIN)
                </h2>
                <p className="text-xs text-[#B7B0A4] mt-1">
                  Change your 5-digit password used for the lock and pencil icons.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="admin-name-input" className="text-xs text-[#B7B0A4]">
                    Admin Name
                  </label>
                  <input
                    id="admin-name-input"
                    value={ownerLabelInput}
                    onChange={(e) => setOwnerLabelInput(e.target.value.toUpperCase())}
                    className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs font-mono uppercase text-[#F5F0E6]"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="current-pin-input" className="text-xs text-[#B7B0A4]">
                    Current 5-Digit Password
                  </label>
                  <input
                    id="current-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={5}
                    disabled={usingEnvPin}
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    placeholder={usingEnvPin ? 'Managed via ADMIN_PIN secret' : '•••••'}
                    className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs font-mono tracking-[0.35em] text-[#F5F0E6] disabled:opacity-60"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="new-pin-input" className="text-xs text-[#B7B0A4]">
                    New 5-Digit Password
                  </label>
                  <input
                    id="new-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={5}
                    disabled={usingEnvPin}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    placeholder={usingEnvPin ? 'Managed via ADMIN_PIN secret' : '•••••'}
                    className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs font-mono tracking-[0.35em] text-[#F5F0E6] disabled:opacity-60"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="confirm-pin-input" className="text-xs text-[#B7B0A4]">
                    Confirm New 5-Digit Password
                  </label>
                  <input
                    id="confirm-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={5}
                    disabled={usingEnvPin}
                    value={confirmNewPin}
                    onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    placeholder={usingEnvPin ? 'Managed via ADMIN_PIN secret' : '•••••'}
                    className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs font-mono tracking-[0.35em] text-[#F5F0E6] disabled:opacity-60"
                  />
                </div>
              </div>
              {usingEnvPin ? (
                <p className="text-[11px] text-[#C6A66B]">
                  Your password is currently locked by the ADMIN_PIN secret in app settings. Update it there to reset it.
                </p>
              ) : (
                <p className="text-[11px] text-[#B7B0A4]">
                  Forgot your current PIN? You can override it anytime by setting a new 5-digit value in Settings → Secrets as <span className="font-mono text-[#F5F0E6]">ADMIN_PIN</span>.
                </p>
              )}
              <button
                type="submit"
                disabled={savingPin}
                className="px-6 py-2.5 bg-[#C6A66B] text-[#101010] text-xs font-medium disabled:opacity-60 cursor-pointer"
              >
                {savingPin
                  ? 'Saving…'
                  : newPin.trim() || confirmNewPin.trim()
                    ? 'Reset Website Password'
                    : 'Save Admin Name'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
