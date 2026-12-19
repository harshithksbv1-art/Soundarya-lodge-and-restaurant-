import { useState, useEffect, useCallback, type FormEvent } from 'react';
import {
  BarChart3,
  BedDouble,
  Bell,
  ClipboardList,
  FileText,
  History,
  Image as ImageIcon,
  LogOut,
  Settings,
  Shield,
  UtensilsCrossed,
  X,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { authFetch, logOut } from '../../lib/firebase.ts';
import type {
  AdminSessionStatus,
  AnalyticsPayload,
  AuditLogRecord,
  BusinessSettingsRecord,
  ContentVersionRecord,
  MediaAssetRecord,
  MenuCategoryRecord,
  MenuItemRecord,
  NotificationRecord,
  ReservationRecord,
  RoomBlockRecord,
  RoomRecord,
  WebsiteContentRecord,
} from '../../shared/types.ts';
import { AdminAuthGate } from './AdminAuthGate.tsx';
import { AdminBookingsTab } from './AdminBookingsTab.tsx';
import { AdminRoomsTab } from './AdminRoomsTab.tsx';
import { AdminMenuTab, AdminMediaTab } from './AdminMenuMediaTabs.tsx';

type AdminTab =
  | 'overview'
  | 'bookings'
  | 'rooms'
  | 'menu'
  | 'content'
  | 'media'
  | 'business'
  | 'notifications'
  | 'security';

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
  const [pinVerified, setPinVerified] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  // Backend data
  const [analyticsPreset, setAnalyticsPreset] = useState('30d');
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [rooms, setRooms] = useState<RoomRecord[]>([]);
  const [blocks, setBlocks] = useState<RoomBlockRecord[]>([]);
  const [menuCategories, setMenuCategories] = useState<MenuCategoryRecord[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemRecord[]>([]);
  const [contentSections, setContentSections] = useState<WebsiteContentRecord[]>([]);
  const [versions, setVersions] = useState<ContentVersionRecord[]>([]);
  const [media, setMedia] = useState<MediaAssetRecord[]>([]);
  const [settings, setSettings] = useState<BusinessSettingsRecord | null>(null);
  const [securityInfo, setSecurityInfo] = useState<{
    ownerAdminLabel: string;
    pinEnabled: boolean;
    isOwnerClaimed: boolean;
  } | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [auditSearch, setAuditSearch] = useState('');

  // Business form state
  const [newPin, setNewPin] = useState('');
  const [ownerLabelInput, setOwnerLabelInput] = useState('');

  // Content editor state
  const [editingSection, setEditingSection] = useState<WebsiteContentRecord | null>(null);
  const [secTitle, setSecTitle] = useState('');
  const [secSubtitle, setSecSubtitle] = useState('');
  const [secBody, setSecBody] = useState('');
  const [secImage, setSecImage] = useState('');

  const notify = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      let res: Response;
      try {
        res = await authFetch('/api/auth/status');
      } catch {
        res = await fetch('/api/auth/status');
      }
      const data = await res.json();
      setAuthStatus(data);
      if (!data.pinEnabled) setPinVerified(true);
    } catch {
      setAuthStatus({
        authenticated: false,
        email: null,
        uid: null,
        role: null,
        displayName: 'SOUNDARYA ADMIN',
        isOwnerClaimed: false,
        isAuthorizedAdmin: false,
        canClaimOwner: false,
        pinEnabled: false,
        pinLockedUntil: null,
      });
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const loadAnalyticsOnly = useCallback(async (preset: string) => {
    try {
      const res = await authFetch(`/api/admin/analytics?preset=${preset}`);
      if (res.ok) setAnalytics(await res.json());
    } catch {
      // Keep previous stats cleanly
    }
  }, []);

  const loadAllAdminData = useCallback(async () => {
    try {
      const [
        analyticsRes,
        bkRes,
        rmRes,
        menuRes,
        cntRes,
        medRes,
        setRes,
        notRes,
        audRes,
      ] = await Promise.all([
        authFetch(`/api/admin/analytics?preset=${analyticsPreset}`),
        authFetch('/api/admin/reservations'),
        authFetch('/api/admin/rooms'),
        authFetch('/api/admin/menu'),
        authFetch('/api/admin/content'),
        authFetch('/api/admin/media'),
        authFetch('/api/admin/settings'),
        authFetch('/api/admin/notifications'),
        authFetch('/api/admin/audit-logs'),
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
        setContentSections(d.sections || []);
        setVersions(d.versions || []);
      }
      if (medRes.ok) setMedia((await medRes.json()).assets || []);
      if (setRes.ok) {
        const d = await setRes.json();
        setSettings(d.settings || null);
        setSecurityInfo(d.security || null);
        setOwnerLabelInput(d.security?.ownerAdminLabel || 'SOUNDARYA ADMIN');
      }
      if (notRes.ok) {
        const d = await notRes.json();
        setNotifications(d.notifications || []);
        setUnreadCount(d.unreadCount || 0);
      }
      if (audRes.ok) setAuditLogs((await audRes.json()).logs || []);
    } catch (err) {
      console.error('Admin data load failed:', err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unlocked = Boolean(
    authStatus?.authenticated &&
      authStatus.isAuthorizedAdmin &&
      (!authStatus.pinEnabled || pinVerified),
  );

  useEffect(() => {
    if (unlocked) {
      loadAllAdminData();
    }
  }, [unlocked, loadAllAdminData]);

  useEffect(() => {
    if (unlocked) {
      loadAnalyticsOnly(analyticsPreset);
    }
  }, [unlocked, analyticsPreset, loadAnalyticsOnly]);

  async function refreshBoth() {
    await loadAllAdminData();
    await onPublicDataChanged();
  }

  async function saveBusinessSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    try {
      const res = await authFetch('/api/admin/settings', {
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
          googleReviewsUrl: settings.googleReviewsUrl,
          canonicalSiteUrl: settings.canonicalSiteUrl || null,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        notify(d.error || 'Failed to save settings.', 'err');
        return;
      }
      notify('Business settings saved & published.', 'ok');
      await refreshBoth();
    } catch {
      notify('Network error.', 'err');
    }
  }

  async function saveContentSection(mode: 'draft' | 'publish') {
    if (!editingSection) return;
    try {
      const res = await authFetch(`/api/admin/content/${editingSection.sectionKey}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: secTitle,
          subtitle: secSubtitle,
          body: secBody,
          imageUrl: secImage || null,
          isIllustrative: false,
          mode,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        notify(d.error || 'Save failed.', 'err');
        return;
      }
      notify(mode === 'publish' ? 'Content published live.' : 'Draft saved.', 'ok');
      setEditingSection(null);
      await refreshBoth();
    } catch {
      notify('Network error.', 'err');
    }
  }

  async function restoreVersion(versionId: number) {
    try {
      const res = await authFetch(`/api/admin/versions/${versionId}/restore`, { method: 'POST' });
      if (!res.ok) {
        notify('Restore failed.', 'err');
        return;
      }
      notify('Previous version restored.', 'ok');
      await refreshBoth();
    } catch {
      notify('Network error.', 'err');
    }
  }

  async function saveSecuritySettings(e: FormEvent) {
    e.preventDefault();
    try {
      const body: Record<string, unknown> = { ownerAdminLabel: ownerLabelInput.toUpperCase() };
      if (newPin.trim()) body.newPin = newPin.trim();
      const res = await authFetch('/api/admin/security', {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      const d = await res.json();
      if (!res.ok) {
        notify(d.error || 'Could not update security settings.', 'err');
        return;
      }
      setNewPin('');
      notify('Security profile updated.', 'ok');
      await refreshAuthStatus();
      await loadAllAdminData();
    } catch {
      notify('Network error.', 'err');
    }
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-[#101010] text-[#B7B0A4] flex items-center justify-center text-sm">
        Verifying session…
      </div>
    );
  }

  if (!unlocked) {
    return (
      <AdminAuthGate
        status={authStatus}
        pinVerified={pinVerified}
        onRefreshStatus={refreshAuthStatus}
        onPinVerified={() => setPinVerified(true)}
        onClose={onExit}
      />
    );
  }

  const navTabs: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'overview', label: 'Overview & Insights', icon: BarChart3 },
    { id: 'bookings', label: 'Booking Requests', icon: ClipboardList },
    { id: 'rooms', label: 'Rooms & Calendar', icon: BedDouble },
    { id: 'menu', label: 'Menu & QR Code', icon: UtensilsCrossed },
    { id: 'content', label: 'Homepage & CMS', icon: FileText },
    { id: 'media', label: 'Media Library', icon: ImageIcon },
    { id: 'business', label: 'Business & Hours', icon: Settings },
    { id: 'notifications', label: `Notifications (${unreadCount})`, icon: Bell },
    { id: 'security', label: 'Security & Audit', icon: Shield },
  ];

  const filteredLogs = auditSearch
    ? auditLogs.filter(
        (l) =>
          l.summary.toLowerCase().includes(auditSearch.toLowerCase()) ||
          l.actorLabel.toLowerCase().includes(auditSearch.toLowerCase()) ||
          l.eventType.toLowerCase().includes(auditSearch.toLowerCase()),
      )
    : auditLogs;

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F0E6] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-[#171614] border-b lg:border-b-0 lg:border-r border-[#39342C] flex flex-col shrink-0">
        <div className="p-6 border-b border-[#39342C] flex items-center justify-between gap-2">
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
            View Public Site
          </button>
          <button
            type="button"
            onClick={async () => {
              await logOut();
              setPinVerified(false);
              await refreshAuthStatus();
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-2 text-xs text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-5 sm:p-8 lg:p-10 space-y-8 overflow-y-auto">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#39342C]">
          <div>
            <p className="text-xs tracking-[0.2em] text-[#C6A66B]">Soundarya Control Centre</p>
            <h1 className="font-editorial text-3xl sm:text-4xl text-[#F5F0E6] mt-1">
              {navTabs.find((t) => t.id === activeTab)?.label}
            </h1>
            <p className="text-xs text-[#B7B0A4] mt-1">
              Your Business. Your Control. Your Digital Command Centre.
            </p>
          </div>
          {activeTab === 'overview' && (
            <div className="inline-flex border border-[#39342C] bg-[#171614] p-1 gap-1 self-start">
              {[
                ['today', 'Today'],
                ['7d', '7 Days'],
                ['30d', '30 Days'],
                ['month', 'This Month'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAnalyticsPreset(key)}
                  className={`px-3 py-1.5 text-xs cursor-pointer ${
                    analyticsPreset === key
                      ? 'bg-[#C6A66B] text-[#101010] font-medium'
                      : 'text-[#B7B0A4] hover:text-[#F5F0E6]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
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

        {/* OVERVIEW & INSIGHTS */}
        {activeTab === 'overview' && analytics && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-l border-[#39342C]">
              {[
                { label: 'Total Rooms', value: analytics.lodge.totalRooms },
                { label: 'Occupied Today', value: `${analytics.lodge.todayOccupiedRooms} (${analytics.lodge.occupancyPercentToday}%)` },
                { label: 'Available Today', value: analytics.lodge.todayAvailableRooms },
                { label: 'Maintenance / Blocked', value: analytics.lodge.todayMaintenanceRooms },
                { label: 'Pending Requests', value: analytics.lodge.pendingRequestsInRange },
                { label: 'Confirmed in Range', value: analytics.lodge.confirmedReservationsInRange },
                { label: "Today's Check-ins", value: analytics.lodge.todayCheckIns },
                { label: 'Published Menu Items', value: analytics.restaurant.totalPublishedItems },
              ].map((stat) => (
                <div key={stat.label} className="p-6 bg-[#171614] border-r border-b border-[#39342C]">
                  <p className="text-[11px] text-[#B7B0A4]">{stat.label}</p>
                  <p className="font-editorial text-3xl text-[#F5F0E6] mt-1 tabular">{stat.value}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-6 bg-[#171614] border border-[#39342C] space-y-4">
                <h2 className="font-editorial text-2xl text-[#F5F0E6]">
                  Booking Activity ({analytics.range.label})
                </h2>
                {analytics.bookings.dailyTrend.length === 0 ? (
                  <p className="text-xs text-[#B7B0A4] py-12 text-center">
                    No reservation requests recorded in this date range yet.
                  </p>
                ) : (
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.bookings.dailyTrend}>
                        <CartesianGrid stroke="#39342C" strokeDasharray="3 3" />
                        <XAxis dataKey="date" stroke="#B7B0A4" fontSize={11} />
                        <YAxis stroke="#B7B0A4" fontSize={11} allowDecimals={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#101010',
                            border: '1px solid #39342C',
                            color: '#F5F0E6',
                            fontSize: 12,
                          }}
                        />
                        <Bar dataKey="requests" name="Requests" fill="#C6A66B" />
                        <Bar dataKey="confirmed" name="Confirmed" fill="#34d399" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="p-6 bg-[#171614] border border-[#39342C] space-y-4">
                <h2 className="font-editorial text-2xl text-[#F5F0E6]">Menu Distribution</h2>
                <div className="space-y-3 pt-2">
                  {analytics.restaurant.categoryDistribution.map((c) => (
                    <div key={c.category} className="flex items-center justify-between text-sm border-b border-[#39342C]/60 pb-2 tabular">
                      <span className="text-[#B7B0A4]">{c.category}</span>
                      <span className="font-mono text-[#C6A66B]">{c.count} published</span>
                    </div>
                  ))}
                  <p className="text-[11px] text-[#B7B0A4] pt-2">
                    Revenue charts are intentionally omitted until an online ordering and payment system is connected.
                  </p>
                </div>
                <div className="pt-4 border-t border-[#39342C] flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('bookings')}
                    className="px-3.5 py-2 bg-[#C6A66B] text-[#101010] text-xs font-medium cursor-pointer"
                  >
                    Pending Bookings
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('menu')}
                    className="px-3.5 py-2 border border-[#39342C] text-xs text-[#F5F0E6] cursor-pointer"
                  >
                    Add Menu Item
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('media')}
                    className="px-3.5 py-2 border border-[#39342C] text-xs text-[#F5F0E6] cursor-pointer"
                  >
                    Upload Photo
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'bookings' && (
          <AdminBookingsTab reservations={reservations} onRefresh={refreshBoth} onNotify={notify} />
        )}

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

        {activeTab === 'menu' && (
          <AdminMenuTab
            categories={menuCategories}
            items={menuItems}
            media={media}
            onRefresh={refreshBoth}
            onNotify={notify}
          />
        )}

        {activeTab === 'media' && (
          <AdminMediaTab assets={media} onRefresh={refreshBoth} onNotify={notify} />
        )}

        {/* CONTENT CMS & VERSION ROLLBACK */}
        {activeTab === 'content' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {contentSections.map((sec) => (
                <div key={sec.id} className="p-5 bg-[#171614] border border-[#39342C] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-[#C6A66B]">{sec.sectionKey}</span>
                    <span className="text-[#B7B0A4]">v{sec.version} · {sec.page}</span>
                  </div>
                  <p className="font-editorial text-xl text-[#F5F0E6]">{sec.title}</p>
                  <p className="text-xs text-[#B7B0A4] line-clamp-2">{sec.body}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSection(sec);
                      setSecTitle(sec.title);
                      setSecSubtitle(sec.subtitle);
                      setSecBody(sec.body);
                      setSecImage(sec.imageUrl ?? '');
                    }}
                    className="text-xs text-[#C6A66B] hover:text-[#F5F0E6] pt-1 cursor-pointer"
                  >
                    Edit / Draft / Publish →
                  </button>
                </div>
              ))}
            </div>

            {editingSection && (
              <div className="p-6 bg-[#171614] border border-[#C6A66B]/60 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-editorial text-2xl text-[#F5F0E6]">
                    Editing {editingSection.sectionKey}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingSection(null)}
                    className="text-xs text-[#B7B0A4] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <input
                  value={secTitle}
                  onChange={(e) => setSecTitle(e.target.value)}
                  placeholder="Section headline"
                  className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                />
                <input
                  value={secSubtitle}
                  onChange={(e) => setSecSubtitle(e.target.value)}
                  placeholder="Subtitle / tagline"
                  className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                />
                <textarea
                  rows={3}
                  value={secBody}
                  onChange={(e) => setSecBody(e.target.value)}
                  className="w-full p-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                />
                <select
                  value={secImage}
                  onChange={(e) => setSecImage(e.target.value)}
                  className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                >
                  <option value="">No image</option>
                  {media.map((m) => (
                    <option key={m.id} value={m.url}>{m.title}</option>
                  ))}
                </select>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => saveContentSection('draft')}
                    className="px-4 py-2.5 border border-[#39342C] text-xs text-[#F5F0E6] cursor-pointer"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => saveContentSection('publish')}
                    className="px-5 py-2.5 bg-[#C6A66B] text-[#101010] text-xs font-medium cursor-pointer"
                  >
                    Publish Live
                  </button>
                </div>
              </div>
            )}

            {versions.length > 0 && (
              <div className="p-6 bg-[#171614] border border-[#39342C] space-y-3">
                <h3 className="font-editorial text-2xl text-[#F5F0E6] flex items-center gap-2">
                  <History className="w-4 h-4 text-[#C6A66B]" />
                  Recent Content Versions
                </h3>
                <div className="divide-y divide-[#39342C]">
                  {versions.slice(0, 10).map((v) => (
                    <div key={v.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                      <span className="text-[#B7B0A4]">
                        {v.summary} · {v.createdBy} · {v.createdAt.slice(0, 10)}
                      </span>
                      <button
                        type="button"
                        onClick={() => restoreVersion(v.id)}
                        className="inline-flex items-center gap-1 text-[#C6A66B] hover:text-[#F5F0E6] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* BUSINESS INFO, HOURS, REVIEWS, CANONICAL URL */}
        {activeTab === 'business' && settings && (
          <form onSubmit={saveBusinessSettings} className="max-w-3xl p-6 sm:p-8 bg-[#171614] border border-[#39342C] space-y-5">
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
                <label className="text-xs text-[#B7B0A4]">WhatsApp Number (with country code)</label>
                <input
                  value={settings.whatsappNumber}
                  onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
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
                <label className="text-xs text-[#B7B0A4]">Displayed Rating (owner-managed)</label>
                <input
                  value={settings.displayedRating}
                  onChange={(e) => setSettings({ ...settings, displayedRating: e.target.value })}
                  className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] tabular"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#B7B0A4]">Displayed Review Count</label>
                <input
                  type="number"
                  value={settings.displayedReviewCount}
                  onChange={(e) =>
                    setSettings({ ...settings, displayedReviewCount: Number(e.target.value) })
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs text-[#B7B0A4]">Official Google Maps URL</label>
                <input
                  value={settings.googleMapsUrl}
                  onChange={(e) => setSettings({ ...settings, googleMapsUrl: e.target.value })}
                  className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#B7B0A4]">Canonical Public Site URL (for printed QR)</label>
                <input
                  value={settings.canonicalSiteUrl ?? ''}
                  onChange={(e) => setSettings({ ...settings, canonicalSiteUrl: e.target.value })}
                  placeholder="https://your-final-domain.com"
                  className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-6 py-3 bg-[#C6A66B] text-[#101010] text-xs font-medium cursor-pointer"
            >
              Save &amp; Publish Business Settings
            </button>
          </form>
        )}

        {/* NOTIFICATIONS */}
        {activeTab === 'notifications' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={async () => {
                  await authFetch('/api/admin/notifications/mark-read', { method: 'POST' });
                  await loadAllAdminData();
                }}
                className="px-4 py-2 text-xs border border-[#39342C] text-[#C6A66B] cursor-pointer"
              >
                Mark all read
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="p-8 bg-[#171614] border border-[#39342C] text-xs text-[#B7B0A4] text-center">
                No notifications yet.
              </p>
            ) : (
              <div className="divide-y divide-[#39342C] border border-[#39342C] bg-[#171614]">
                {notifications.map((n) => (
                  <div key={n.id} className={`p-4 text-xs ${n.isRead ? 'opacity-70' : ''}`}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[#F5F0E6] font-medium">{n.title}</p>
                      <span className="text-[11px] text-[#B7B0A4] tabular">
                        {n.createdAt.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    <p className="text-[#B7B0A4] mt-1">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SECURITY & AUDIT HISTORY */}
        {activeTab === 'security' && (
          <div className="space-y-8">
            <form onSubmit={saveSecuritySettings} className="max-w-xl p-6 bg-[#171614] border border-[#39342C] space-y-4">
              <h2 className="font-editorial text-2xl text-[#F5F0E6]">Administrator Identity &amp; PIN</h2>
              <div className="space-y-1">
                <label className="text-xs text-[#B7B0A4]">Administrator Display Name (uppercase)</label>
                <input
                  value={ownerLabelInput}
                  onChange={(e) => setOwnerLabelInput(e.target.value.toUpperCase())}
                  className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs font-mono uppercase text-[#F5F0E6]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#B7B0A4]">
                  Set / Rotate Optional 5-Digit Secondary PIN (currently {securityInfo?.pinEnabled ? 'Enabled' : 'Disabled'})
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={5}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                  placeholder="Leave blank to keep unchanged"
                  className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs font-mono tracking-[0.2em] text-[#F5F0E6]"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#C6A66B] text-[#101010] text-xs font-medium cursor-pointer"
              >
                Save Security Profile
              </button>
            </form>

            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-editorial text-2xl text-[#F5F0E6]">Administrative Audit History</h2>
                <input
                  placeholder="Filter activity logs…"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="h-9 px-3 bg-[#171614] border border-[#39342C] text-xs text-[#F5F0E6] w-full sm:w-64"
                />
              </div>
              <div className="overflow-x-auto border border-[#39342C] bg-[#171614]">
                <table className="w-full text-left text-xs min-w-[680px]">
                  <thead className="bg-[#101010] border-b border-[#39342C] text-[#B7B0A4]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Time</th>
                      <th className="py-2.5 px-4 font-medium">Actor</th>
                      <th className="py-2.5 px-4 font-medium">Event</th>
                      <th className="py-2.5 px-4 font-medium">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#39342C] tabular">
                    {filteredLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 px-4 text-[#B7B0A4] whitespace-nowrap">
                          {log.createdAt.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#C6A66B]">{log.actorLabel}</td>
                        <td className="py-2.5 px-4 text-[#F5F0E6]">{log.eventType}</td>
                        <td className="py-2.5 px-4 text-[#B7B0A4]">{log.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
