import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  ImagePlus,
  Mail,
  Megaphone,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  buildSubscribersCsv,
  DEFAULT_ANNOUNCEMENT_BAR,
  DEFAULT_NAV_MENU,
  DEFAULT_NEWSLETTER_POPUP,
  DEFAULT_SOCIAL_PROOF,
  DEFAULT_SOCIAL_PROOF_TIME_MINUTES,
  formatCityWithCountry,
  formatMinutesAgoLabel,
  normalizeAnnouncementBarSettings,
  normalizeAnnouncementDirection,
  normalizeNavigationMenu,
  normalizeNewsletterPopupSettings,
  normalizeSocialProofSettings,
  resolveVerticalHoldMs,
  sanitizeHexColor,
  stepAnnouncementIndex,
  SUPPORTED_PAKISTAN_CITIES,
} from '../lib/marketing';
import {
  AnnouncementBarSettings,
  AnnouncementDirection,
  AnnouncementMessageItem,
  DeviceVisibility,
  EmailCampaign,
  EmailCampaignAudience,
  EmailProviderStatus,
  HoodieProduct,
  NavMenuItem,
  NavMenuItemType,
  NewsletterPopupSettings,
  PopupFrequencyRule,
  SocialProofAnimation,
  SocialProofMode,
  SocialProofPosition,
  SocialProofSettings,
  SocialProofTimeAgoMode,
  StoreSettings,
  SubscriberRecord,
} from '../lib/types';
import { SafeImage } from './SafeImage';

interface AdminMarketingViewProps {
  adminToken: string | null;
  settings: StoreSettings;
  hoodies: HoodieProduct[];
  onUpdateSettings: (updates: Partial<StoreSettings>) => Promise<void>;
  onUploadMedia?: (file: File) => Promise<string>;
  onSessionExpired: () => void;
}

type MarketingSubTab =
  | 'ticker'
  | 'popup'
  | 'subscribers'
  | 'campaigns'
  | 'social_proof'
  | 'navigation';

type SafeSubscriberView = Omit<SubscriberRecord, 'unsubscribeToken'>;

const SUB_TABS: { id: MarketingSubTab; label: string; icon: React.ReactNode }[] = [
  { id: 'ticker', label: 'Announcement Bar', icon: <Megaphone className="w-3.5 h-3.5" /> },
  { id: 'popup', label: 'Newsletter Popup', icon: <Mail className="w-3.5 h-3.5" /> },
  { id: 'subscribers', label: 'Subscribers', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'campaigns', label: 'Email Campaigns', icon: <Send className="w-3.5 h-3.5" /> },
  { id: 'social_proof', label: 'Social Proof', icon: <Bell className="w-3.5 h-3.5" /> },
  { id: 'navigation', label: 'Navigation Menu', icon: <Menu className="w-3.5 h-3.5" /> },
];

export const AdminMarketingView: React.FC<AdminMarketingViewProps> = ({
  adminToken,
  settings,
  hoodies,
  onUpdateSettings,
  onUploadMedia,
  onSessionExpired,
}) => {
  const [subTab, setSubTab] = useState<MarketingSubTab>('ticker');
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Local editable settings drafts
  const [tickerDraft, setTickerDraft] = useState<AnnouncementBarSettings>(() =>
    normalizeAnnouncementBarSettings(settings.announcementBar || DEFAULT_ANNOUNCEMENT_BAR)
  );
  const [popupDraft, setPopupDraft] = useState<NewsletterPopupSettings>(() =>
    normalizeNewsletterPopupSettings(settings.newsletterPopup || DEFAULT_NEWSLETTER_POPUP)
  );
  const [spDraft, setSpDraft] = useState<SocialProofSettings>(() =>
    normalizeSocialProofSettings(settings.socialProof || DEFAULT_SOCIAL_PROOF)
  );
  const [navDraft, setNavDraft] = useState<NavMenuItem[]>(() =>
    normalizeNavigationMenu(settings.navigationMenu)
  );
  const [popupUploading, setPopupUploading] = useState(false);
  const [newCityInput, setNewCityInput] = useState('');
  const [newMinuteInput, setNewMinuteInput] = useState('');
  const [spVerifiedCount, setSpVerifiedCount] = useState<number | null>(null);
  const [previewCycleIdx, setPreviewCycleIdx] = useState(0);
  const [tickerPreviewIdx, setTickerPreviewIdx] = useState(0);

  // Subscribers state
  const [subscribers, setSubscribers] = useState<SafeSubscriberView[]>([]);
  const [subStats, setSubStats] = useState({ total: 0, active: 0, unsubscribed: 0 });
  const [subLoading, setSubLoading] = useState(false);
  const [subSearch, setSubSearch] = useState('');
  const [subStatusFilter, setSubStatusFilter] = useState<'all' | 'subscribed' | 'unsubscribed'>('all');
  const [newSubEmail, setNewSubEmail] = useState('');

  // Campaigns state
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [providerStatus, setProviderStatus] = useState<EmailProviderStatus | null>(null);
  const [campLoading, setCampLoading] = useState(false);
  const [campSubject, setCampSubject] = useState('');
  const [campPreview, setCampPreview] = useState('');
  const [campBody, setCampBody] = useState('');
  const [campCtaLabel, setCampCtaLabel] = useState('Shop Drop');
  const [campCtaUrl, setCampCtaUrl] = useState('/');
  const [campProductId, setCampProductId] = useState('');
  const [campAudience, setCampAudience] = useState<EmailCampaignAudience>('all_active');
  const [campSelectedEmails, setCampSelectedEmails] = useState<string[]>([]);
  const [campScheduleAt, setCampScheduleAt] = useState('');
  const [testEmailAddr, setTestEmailAddr] = useState('');
  const [campSubmitting, setCampSubmitting] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  useEffect(() => {
    setTickerDraft(normalizeAnnouncementBarSettings(settings.announcementBar));
    setPopupDraft(normalizeNewsletterPopupSettings(settings.newsletterPopup));
    setSpDraft(normalizeSocialProofSettings(settings.socialProof));
    setNavDraft(normalizeNavigationMenu(settings.navigationMenu));
  }, [
    settings.announcementBar,
    settings.newsletterPopup,
    settings.socialProof,
    settings.navigationMenu,
  ]);

  useEffect(() => {
    if (subTab !== 'social_proof') return;
    let active = true;
    fetch('/api/social-proof')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && typeof data?.verifiedCount === 'number') {
          setSpVerifiedCount(data.verifiedCount);
        }
      })
      .catch(() => {
        // Ignore network errors for informational count
      });
    return () => {
      active = false;
    };
  }, [subTab, settings.socialProof]);

  useEffect(() => {
    if (subTab !== 'ticker') return;
    if (tickerDraft.direction !== 'up' && tickerDraft.direction !== 'down') return;
    const enabledCount = tickerDraft.messages.filter((m) => m.enabled && m.text.trim()).length;
    if (enabledCount <= 1) return;
    const holdMs = resolveVerticalHoldMs(tickerDraft.speedSeconds);
    const id = window.setInterval(() => {
      setTickerPreviewIdx((curr) => stepAnnouncementIndex(curr, enabledCount, 1));
    }, holdMs);
    return () => window.clearInterval(id);
  }, [subTab, tickerDraft.direction, tickerDraft.speedSeconds, tickerDraft.messages]);

  const showFlash = (kind: 'success' | 'error', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  };

  const authHeaders = useCallback(
    (json = true): HeadersInit => ({
      ...(json ? { 'Content-Type': 'application/json' } : {}),
      ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
    }),
    [adminToken]
  );

  const loadSubscribers = useCallback(async () => {
    if (!adminToken) return;
    setSubLoading(true);
    try {
      const res = await fetch('/api/admin/marketing/subscribers', {
        headers: authHeaders(false),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (res.ok && Array.isArray(data.subscribers)) {
        setSubscribers(data.subscribers);
        setSubStats({
          total: Number(data.totalCount) || data.subscribers.length,
          active: Number(data.activeCount) || 0,
          unsubscribed: Number(data.unsubscribedCount) || 0,
        });
      }
    } catch {
      showFlash('error', 'Failed to load subscribers list.');
    } finally {
      setSubLoading(false);
    }
  }, [adminToken, authHeaders, onSessionExpired]);

  const loadCampaigns = useCallback(async () => {
    if (!adminToken) return;
    setCampLoading(true);
    try {
      const res = await fetch('/api/admin/marketing/campaigns', {
        headers: authHeaders(false),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (res.ok) {
        if (Array.isArray(data.campaigns)) setCampaigns(data.campaigns);
        if (data.provider) setProviderStatus(data.provider as EmailProviderStatus);
      }
    } catch {
      showFlash('error', 'Failed to load email campaigns.');
    } finally {
      setCampLoading(false);
    }
  }, [adminToken, authHeaders, onSessionExpired]);

  useEffect(() => {
    if (subTab === 'subscribers' || subTab === 'campaigns') {
      void loadSubscribers();
    }
    if (subTab === 'campaigns') {
      void loadCampaigns();
    }
  }, [subTab, loadSubscribers, loadCampaigns]);

  const filteredSubscribers = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return subscribers.filter((s) => {
      if (subStatusFilter !== 'all' && s.status !== subStatusFilter) return false;
      if (!q) return true;
      return s.email.toLowerCase().includes(q) || s.source.toLowerCase().includes(q);
    });
  }, [subscribers, subSearch, subStatusFilter]);

  const activeProducts = useMemo(
    () => hoodies.filter((p) => (p.status || 'Active') === 'Active'),
    [hoodies]
  );

  // Save helpers
  const saveTicker = async (override?: Partial<AnnouncementBarSettings>) => {
    setSavingSettings(true);
    try {
      const nextBar = normalizeAnnouncementBarSettings(
        override ? { ...tickerDraft, ...override } : tickerDraft
      );
      setTickerDraft(nextBar);
      await onUpdateSettings({ announcementBar: nextBar, announcementActive: nextBar.enabled });
      showFlash(
        'success',
        nextBar.enabled
          ? 'Announcement bar enabled, saved, and live on storefront.'
          : 'Announcement bar settings saved (currently hidden on storefront).'
      );
    } catch (err) {
      showFlash('error', err instanceof Error ? err.message : 'Could not save announcement bar.');
    } finally {
      setSavingSettings(false);
    }
  };

  const savePopup = async () => {
    setSavingSettings(true);
    try {
      await onUpdateSettings({ newsletterPopup: popupDraft });
      showFlash('success', 'Newsletter popup settings saved and live.');
    } catch (err) {
      showFlash('error', err instanceof Error ? err.message : 'Could not save popup settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const saveSocialProof = async () => {
    setSavingSettings(true);
    try {
      const cleanSec = Math.max(
        1,
        Math.min(3600, Math.round(Number(spDraft.intervalSeconds ?? spDraft.minIntervalSeconds) || 6))
      );
      const cleanDisplaySec = Math.max(
        1,
        Math.min(60, Math.round(Number(spDraft.displayDurationSeconds) || 5))
      );
      const payload: SocialProofSettings = {
        ...spDraft,
        intervalSeconds: cleanSec,
        minIntervalSeconds: cleanSec,
        maxIntervalSeconds: cleanSec,
        intervalMinutes: 0,
        displayDurationSeconds: cleanDisplaySec,
      };
      await onUpdateSettings({ socialProof: payload });
      setSpDraft(normalizeSocialProofSettings(payload));
      showFlash('success', 'Social proof notification settings saved.');
    } catch (err) {
      showFlash('error', err instanceof Error ? err.message : 'Could not save social proof settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const availableCategories = useMemo(() => {
    const base = new Set<string>(['All', 'Heavyweight', 'Oversized', 'Zip-Up', 'Essential']);
    for (const p of hoodies) {
      if (p.category) base.add(p.category);
    }
    return Array.from(base);
  }, [hoodies]);

  const addNavItem = () => {
    const nextItem: NavMenuItem = {
      id: `nav-${Date.now().toString(36)}`,
      label: 'New Section',
      subtitle: 'Browse collection',
      type: 'category',
      target: 'All',
      enabled: true,
    };
    setNavDraft((prev) => (prev.length >= 20 ? prev : [...prev, nextItem]));
  };

  const updateNavItem = (id: string, patch: Partial<NavMenuItem>) => {
    setNavDraft((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const merged = { ...item, ...patch };
        if (patch.type && patch.type !== item.type) {
          merged.target =
            patch.type === 'page'
              ? 'shop'
              : patch.type === 'category'
                ? 'All'
                : patch.type === 'url'
                  ? '/'
                  : 'new-arrivals';
        }
        return merged;
      })
    );
  };

  const moveNavItem = (idx: number, dir: -1 | 1) => {
    setNavDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const deleteNavItem = (id: string) => {
    setNavDraft((prev) => prev.filter((item) => item.id !== id));
  };

  const saveNavigationMenu = async () => {
    setSavingSettings(true);
    try {
      const cleaned = normalizeNavigationMenu(navDraft);
      await onUpdateSettings({ navigationMenu: cleaned });
      setNavDraft(cleaned);
      showFlash('success', 'Navigation menu updated for mobile and desktop.');
    } catch (err) {
      showFlash(
        'error',
        err instanceof Error ? err.message : 'Could not save navigation menu.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  // Ticker message helpers
  const addTickerMessage = () => {
    const nextItem: AnnouncementMessageItem = {
      id: `ann-${Date.now().toString(36)}`,
      text: 'New Drop — Shop Heavyweight Hoodies Now',
      icon: '🔥',
      linkUrl: '',
      enabled: true,
    };
    setTickerDraft((prev) => ({ ...prev, messages: [...prev.messages, nextItem] }));
  };

  const updateTickerMessage = (id: string, patch: Partial<AnnouncementMessageItem>) => {
    setTickerDraft((prev) => ({
      ...prev,
      messages: prev.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const moveTickerMessage = (idx: number, dir: -1 | 1) => {
    setTickerDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.messages.length) return prev;
      const copy = [...prev.messages];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return { ...prev, messages: copy };
    });
  };

  const deleteTickerMessage = (id: string) => {
    setTickerDraft((prev) => ({
      ...prev,
      messages: prev.messages.filter((m) => m.id !== id),
    }));
  };

  // Popup image upload
  const handlePopupImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadMedia) return;
    setPopupUploading(true);
    try {
      const url = await onUploadMedia(file);
      setPopupDraft((prev) => ({ ...prev, imageUrl: url }));
      showFlash('success', 'Popup image uploaded.');
    } catch (err) {
      showFlash('error', err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setPopupUploading(false);
      e.target.value = '';
    }
  };

  // Subscriber CRUD
  const handleAddSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSubEmail.trim().toLowerCase();
    if (!clean) return;
    try {
      const res = await fetch('/api/admin/marketing/subscribers', {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ email: clean }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        showFlash('error', data.error || 'Could not add subscriber.');
        return;
      }
      setNewSubEmail('');
      showFlash('success', `${clean} added to subscriber list.`);
      void loadSubscribers();
    } catch {
      showFlash('error', 'Network error adding subscriber.');
    }
  };

  const handleToggleSubStatus = async (email: string, current: SubscriberRecord['status']) => {
    const nextStatus = current === 'subscribed' ? 'unsubscribed' : 'subscribed';
    try {
      const res = await fetch(`/api/admin/marketing/subscribers/${encodeURIComponent(email)}`, {
        method: 'PATCH',
        headers: authHeaders(true),
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (!res.ok) {
        showFlash('error', 'Could not update subscriber status.');
        return;
      }
      showFlash('success', `${email} marked as ${nextStatus}.`);
      void loadSubscribers();
    } catch {
      showFlash('error', 'Network error updating subscriber.');
    }
  };

  const handleDeleteSubscriber = async (email: string) => {
    try {
      const res = await fetch(`/api/admin/marketing/subscribers/${encodeURIComponent(email)}`, {
        method: 'DELETE',
        headers: authHeaders(false),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (!res.ok) {
        showFlash('error', 'Could not remove subscriber.');
        return;
      }
      showFlash('success', `${email} removed.`);
      void loadSubscribers();
    } catch {
      showFlash('error', 'Network error deleting subscriber.');
    }
  };

  const handleExportCsv = () => {
    const csv = buildSubscribersCsv(
      filteredSubscribers.map((s) => ({ ...s, unsubscribeToken: '' }))
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zorvique-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Campaign actions
  const handlePrefillFromProduct = (productId: string) => {
    setCampProductId(productId);
    const prod = hoodies.find((p) => p.id === productId);
    if (!prod) return;
    setCampSubject(`New Drop: ${prod.name} is Now Live`);
    setCampPreview(`Shop ${prod.name} — PKR ${Math.round(prod.pricePkr).toLocaleString('en-US')}`);
    setCampBody(
      `The ${prod.name} just landed in limited stock.\n\n${prod.shortDescription || 'Crafted in Faisalabad with heavyweight cotton fleece.'}\n\nOrder now with Cash on Delivery across Pakistan.`
    );
    setCampCtaLabel(`Shop ${prod.name}`);
    setCampCtaUrl('/');
  };

  const handleSendTestEmail = async () => {
    setCampSubmitting(true);
    try {
      const res = await fetch('/api/admin/marketing/campaigns/test', {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          toEmail: testEmailAddr.trim(),
          subject: campSubject,
          preheader: campPreview,
          bodyText: campBody,
          ctaLabel: campCtaLabel,
          ctaUrl: campCtaUrl,
          featuredProductId: campProductId || undefined,
        }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        showFlash('error', data.error || 'Could not send test email.');
        return;
      }
      showFlash('success', `Test email sent to ${data.toEmail}.`);
    } catch {
      showFlash('error', 'Failed to send test email.');
    } finally {
      setCampSubmitting(false);
    }
  };

  const handleSaveOrSendCampaign = async (mode: 'draft' | 'schedule' | 'send_now') => {
    setCampSubmitting(true);
    try {
      const res = await fetch('/api/admin/marketing/campaigns', {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          subject: campSubject,
          preheader: campPreview,
          bodyText: campBody,
          ctaLabel: campCtaLabel,
          ctaUrl: campCtaUrl,
          featuredProductId: campProductId || undefined,
          audience: campAudience,
          selectedEmails: campSelectedEmails,
          mode,
          scheduledAt: mode === 'schedule' ? campScheduleAt : undefined,
        }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        showFlash('error', data.error || 'Could not process campaign.');
        void loadCampaigns();
        return;
      }
      showFlash(
        'success',
        mode === 'send_now'
          ? `Campaign processed: ${data.campaign?.deliveredCount || 0} sent, ${data.campaign?.failedCount || 0} failed.`
          : mode === 'schedule'
            ? 'Campaign scheduled successfully.'
            : 'Campaign saved as draft.'
      );
      setCampSubject('');
      setCampPreview('');
      setCampBody('');
      setCampProductId('');
      setCampScheduleAt('');
      void loadCampaigns();
    } catch {
      showFlash('error', 'Network error saving campaign.');
    } finally {
      setCampSubmitting(false);
    }
  };

  const handleTriggerCampaignSend = async (campaignId: string) => {
    setCampSubmitting(true);
    try {
      const res = await fetch(`/api/admin/marketing/campaigns/${campaignId}/send`, {
        method: 'POST',
        headers: authHeaders(true),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        showFlash('error', data.error || 'Could not send campaign.');
        void loadCampaigns();
        return;
      }
      showFlash(
        'success',
        `Campaign sent: ${data.campaign?.deliveredCount || 0} delivered, ${data.campaign?.failedCount || 0} failed.`
      );
      void loadCampaigns();
    } catch {
      showFlash('error', 'Network error sending campaign.');
    } finally {
      setCampSubmitting(false);
    }
  };

  const handleDeleteCampaign = async (campaignId: string) => {
    try {
      const res = await fetch(`/api/admin/marketing/campaigns/${campaignId}`, {
        method: 'DELETE',
        headers: authHeaders(false),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (res.ok) {
        setCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
        showFlash('success', 'Campaign deleted.');
      }
    } catch {
      showFlash('error', 'Could not delete campaign.');
    }
  };

  const activeTickerPreviewMsgs = tickerDraft.messages.filter((m) => m.enabled && m.text.trim());

  return (
    <div className="space-y-6" data-testid="admin-marketing-view">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF] tracking-tight">
            Storefront Marketing &amp; Conversion
          </h1>
          <p className="text-[13px] text-[#8E8E87] mt-1">
            Control the scrolling announcement bar, newsletter popup, subscriber database, email campaigns, and live social proof notifications.
          </p>
        </div>
      </div>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`p-3.5 rounded-xl border text-[13px] flex items-center justify-between gap-3 ${
            notice.kind === 'success'
              ? 'bg-[#064E3B]/40 border-[#059669]/60 text-[#6EE7B7]'
              : 'bg-[#3B1816] border-[#991B1B]/60 text-[#FCA5A5]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 bg-[#141413] border border-[#262624] p-2 rounded-2xl">
        {SUB_TABS.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              data-testid={`marketing-tab-${t.id}`}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-[12px] font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#FF7300] text-[#0D0D0C]'
                  : 'text-[#B5B5AE] hover:bg-[#1C1C1A] hover:text-[#FFFFFF]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================================================================ */}
      {/* A. ANNOUNCEMENT BAR / NEWS TICKER                                */}
      {/* ================================================================ */}
      {subTab === 'ticker' && (
        <div className="space-y-5">
          {!tickerDraft.enabled && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-[12px] text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div>
                  <p className="font-semibold text-amber-100">
                    Announcement Bar is currently OFF on your live storefront
                  </p>
                  <p className="text-amber-200/80 mt-0.5">
                    It is hidden from customers after refresh because Enable Announcement Bar is turned off.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void saveTicker({ enabled: true, visible: true })}
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12px] font-bold bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{savingSettings ? 'Enabling...' : 'Enable & Save Now'}</span>
              </button>
            </div>
          )}

          {/* Live Preview */}
          <div className="bg-[#141413] rounded-2xl border border-[#262624] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-[#8E8E87]">
              <span>Live Ticker Preview</span>
              <span className={tickerDraft.enabled ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {tickerDraft.enabled ? 'Live on Storefront' : 'Hidden on Storefront'}
              </span>
            </div>
            <div
              className="w-full overflow-hidden rounded-lg border border-white/10"
              style={{
                backgroundColor: sanitizeHexColor(tickerDraft.backgroundColor, '#111111'),
                color: sanitizeHexColor(tickerDraft.textColor, '#F7F7F5'),
                fontSize: `${tickerDraft.fontSizePx}px`,
                fontWeight: tickerDraft.fontWeight,
              }}
            >
              {activeTickerPreviewMsgs.length === 0 ? (
                <p className="py-2 text-center opacity-70 text-[11px]">
                  Add and enable at least one message to preview the ticker.
                </p>
              ) : tickerDraft.direction === 'up' || tickerDraft.direction === 'down' ? (
                <div className="relative h-9 flex items-center justify-center overflow-hidden px-9">
                  {activeTickerPreviewMsgs.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setTickerPreviewIdx((c) =>
                          stepAnnouncementIndex(c, activeTickerPreviewMsgs.length, -1)
                        )
                      }
                      aria-label="Previous preview announcement"
                      className="absolute left-2 top-1/2 -translate-y-1/2 opacity-75 hover:opacity-100"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}
                  {(() => {
                    const msg =
                      activeTickerPreviewMsgs[tickerPreviewIdx % activeTickerPreviewMsgs.length];
                    const cls =
                      tickerDraft.direction === 'down'
                        ? 'animate-ticker-in-down'
                        : 'animate-ticker-in-up';
                    return (
                      <div
                        key={`prev-${msg.id}-${tickerPreviewIdx}-${tickerDraft.direction}`}
                        className={`inline-flex items-center gap-2 whitespace-nowrap truncate ${cls}`}
                      >
                        {msg.icon && <span>{msg.icon}</span>}
                        <span className="truncate">{msg.text}</span>
                      </div>
                    );
                  })()}
                  {activeTickerPreviewMsgs.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setTickerPreviewIdx((c) =>
                          stepAnnouncementIndex(c, activeTickerPreviewMsgs.length, 1)
                        )
                      }
                      aria-label="Next preview announcement"
                      className="absolute right-2 top-1/2 -translate-y-1/2 opacity-75 hover:opacity-100"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="h-9 flex items-center overflow-hidden">
                  <div
                    className={`${tickerDraft.direction === 'right' ? 'animate-marquee-right' : 'animate-marquee'} items-center uppercase tracking-[0.04em]`}
                    style={{ animationDuration: `${tickerDraft.speedSeconds}s` }}
                  >
                    {[...activeTickerPreviewMsgs, ...activeTickerPreviewMsgs, ...activeTickerPreviewMsgs, ...activeTickerPreviewMsgs].map((m, idx) => (
                      <span key={`${m.id}-${idx}`} className="inline-flex items-center gap-2 whitespace-nowrap px-5">
                        {m.icon && <span>{m.icon}</span>}
                        <span>{m.text}</span>
                        <span className="ml-3 w-1 h-1 rounded-full bg-current opacity-40" />
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-[#141413] rounded-2xl border border-[#262624] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-[13px] font-medium text-[#FFFFFF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tickerDraft.enabled}
                    onChange={(e) => setTickerDraft((p) => ({ ...p, enabled: e.target.checked }))}
                    className="accent-[#FF7300] w-4 h-4"
                  />
                  <span>Enable Announcement Bar</span>
                </label>
                <label className="inline-flex items-center gap-2 text-[13px] text-[#D4D4CE] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tickerDraft.dismissible}
                    onChange={(e) => setTickerDraft((p) => ({ ...p, dismissible: e.target.checked }))}
                    className="accent-[#FF7300] w-4 h-4"
                  />
                  <span>Allow customers to dismiss</span>
                </label>
              </div>
              <button
                type="button"
                onClick={() => void saveTicker()}
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-bold bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>{savingSettings ? 'Saving...' : 'Save Ticker'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Scroll Direction</label>
                <select
                  data-testid="ticker-direction-select"
                  value={tickerDraft.direction}
                  onChange={(e) => {
                    const nextDir: AnnouncementDirection = normalizeAnnouncementDirection(e.target.value);
                    setTickerPreviewIdx(0);
                    setTickerDraft((p) => ({
                      ...p,
                      direction: nextDir,
                    }));
                  }}
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  <option value="left">Right → Left (Horizontal)</option>
                  <option value="right">Left → Right (Horizontal)</option>
                  <option value="up">Bottom → Top (Vertical Slide)</option>
                  <option value="down">Top → Bottom (Vertical Slide)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">
                  {tickerDraft.direction === 'up' || tickerDraft.direction === 'down'
                    ? `Speed (${(resolveVerticalHoldMs(tickerDraft.speedSeconds) / 1000).toFixed(1)}s per message)`
                    : `Speed (${tickerDraft.speedSeconds}s loop)`}
                </label>
                <input
                  type="range"
                  min={10}
                  max={80}
                  value={tickerDraft.speedSeconds}
                  onChange={(e) =>
                    setTickerDraft((p) => ({ ...p, speedSeconds: Number(e.target.value) }))
                  }
                  className="w-full accent-[#FF7300] mt-2"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Device Visibility</label>
                <select
                  value={tickerDraft.visibility}
                  onChange={(e) =>
                    setTickerDraft((p) => ({
                      ...p,
                      visibility: e.target.value as DeviceVisibility,
                    }))
                  }
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  <option value="both">Mobile &amp; Desktop</option>
                  <option value="mobile">Mobile Only</option>
                  <option value="desktop">Desktop Only</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">Bg Color</label>
                  <input
                    type="color"
                    value={sanitizeHexColor(tickerDraft.backgroundColor, '#111111')}
                    onChange={(e) =>
                      setTickerDraft((p) => ({ ...p, backgroundColor: e.target.value }))
                    }
                    className="w-full h-9 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A] cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">Text Color</label>
                  <input
                    type="color"
                    value={sanitizeHexColor(tickerDraft.textColor, '#F7F7F5')}
                    onChange={(e) =>
                      setTickerDraft((p) => ({ ...p, textColor: e.target.value }))
                    }
                    className="w-full h-9 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Font Size (px)</label>
                <input
                  type="number"
                  min={10}
                  max={18}
                  value={tickerDraft.fontSizePx}
                  onChange={(e) =>
                    setTickerDraft((p) => ({
                      ...p,
                      fontSizePx: Math.max(10, Math.min(18, Number(e.target.value) || 11)),
                    }))
                  }
                  className="w-full px-3 py-2 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Font Weight</label>
                <select
                  value={tickerDraft.fontWeight}
                  onChange={(e) =>
                    setTickerDraft((p) => ({
                      ...p,
                      fontWeight: e.target.value as AnnouncementBarSettings['fontWeight'],
                    }))
                  }
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  <option value="400">Regular (400)</option>
                  <option value="500">Medium (500)</option>
                  <option value="600">SemiBold (600)</option>
                  <option value="700">Bold (700)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Start Date (optional)</label>
                <input
                  type="datetime-local"
                  value={tickerDraft.startDate ? tickerDraft.startDate.slice(0, 16) : ''}
                  onChange={(e) =>
                    setTickerDraft((p) => ({
                      ...p,
                      startDate: e.target.value ? new Date(e.target.value).toISOString() : '',
                    }))
                  }
                  className="w-full px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">End Date (optional)</label>
                <input
                  type="datetime-local"
                  value={tickerDraft.endDate ? tickerDraft.endDate.slice(0, 16) : ''}
                  onChange={(e) =>
                    setTickerDraft((p) => ({
                      ...p,
                      endDate: e.target.value ? new Date(e.target.value).toISOString() : '',
                    }))
                  }
                  className="w-full px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
            </div>

            {/* Messages List */}
            <div className="space-y-3 pt-2 border-t border-[#242422]">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-[#FFFFFF]">
                  Ticker Messages ({tickerDraft.messages.length})
                </h3>
                <button
                  type="button"
                  onClick={addTickerMessage}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-[#262624] text-[#FFFFFF] hover:bg-[#333330]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Message</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {tickerDraft.messages.map((msg, idx) => (
                  <div
                    key={msg.id}
                    className="p-3 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                  >
                    <input
                      type="text"
                      value={msg.icon || ''}
                      onChange={(e) => updateTickerMessage(msg.id, { icon: e.target.value })}
                      placeholder="🔥"
                      maxLength={8}
                      aria-label="Message icon or emoji"
                      className="md:col-span-1 px-2 py-2 text-center text-[13px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                    />
                    <input
                      type="text"
                      value={msg.text}
                      onChange={(e) => updateTickerMessage(msg.id, { text: e.target.value })}
                      placeholder="Announcement text..."
                      aria-label="Announcement text"
                      className="md:col-span-5 px-3 py-2 text-[13px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                    />
                    <input
                      type="text"
                      value={msg.linkUrl || ''}
                      onChange={(e) => updateTickerMessage(msg.id, { linkUrl: e.target.value })}
                      placeholder="Optional link (/ or https://...)"
                      aria-label="Announcement optional link"
                      className="md:col-span-3 px-3 py-2 text-[12px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                    />
                    <div className="md:col-span-3 flex items-center justify-end gap-1.5">
                      <label className="inline-flex items-center gap-1 text-[11px] text-[#B5B5AE] mr-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={msg.enabled}
                          onChange={(e) =>
                            updateTickerMessage(msg.id, { enabled: e.target.checked })
                          }
                          className="accent-[#FF7300]"
                        />
                        <span>On</span>
                      </label>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTickerMessage(idx, -1)}
                        className="p-1.5 text-[#A1A19A] hover:text-white disabled:opacity-30"
                        aria-label="Move message up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === tickerDraft.messages.length - 1}
                        onClick={() => moveTickerMessage(idx, 1)}
                        className="p-1.5 text-[#A1A19A] hover:text-white disabled:opacity-30"
                        aria-label="Move message down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTickerMessage(msg.id)}
                        className="p-1.5 text-[#A1A19A] hover:text-[#FCA5A5]"
                        aria-label="Delete message"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* B. NEWSLETTER POPUP                                              */}
      {/* ================================================================ */}
      {subTab === 'popup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-[#141413] rounded-2xl border border-[#262624] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#FFFFFF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={popupDraft.enabled}
                  onChange={(e) => setPopupDraft((p) => ({ ...p, enabled: e.target.checked }))}
                  className="accent-[#FF7300] w-4 h-4"
                />
                <span>Enable Newsletter Popup</span>
              </label>
              <button
                type="button"
                onClick={savePopup}
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-bold bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>{savingSettings ? 'Saving...' : 'Save Popup'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Delay (seconds)</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={popupDraft.delaySeconds}
                  onChange={(e) =>
                    setPopupDraft((p) => ({ ...p, delaySeconds: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full px-3 py-2 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Frequency</label>
                <select
                  value={popupDraft.frequency}
                  onChange={(e) =>
                    setPopupDraft((p) => ({ ...p, frequency: e.target.value as PopupFrequencyRule }))
                  }
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  <option value="once_per_session">Once per session</option>
                  <option value="once_per_day">Once per day</option>
                  <option value="once_per_week">Once per week</option>
                  <option value="always">Every visit (testing)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Device Visibility</label>
                <select
                  value={popupDraft.visibility}
                  onChange={(e) =>
                    setPopupDraft((p) => ({ ...p, visibility: e.target.value as DeviceVisibility }))
                  }
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  <option value="both">Mobile &amp; Desktop</option>
                  <option value="mobile">Mobile Only</option>
                  <option value="desktop">Desktop Only</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#A1A19A] mb-1">Heading</label>
              <input
                type="text"
                value={popupDraft.heading}
                onChange={(e) => setPopupDraft((p) => ({ ...p, heading: e.target.value }))}
                className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#A1A19A] mb-1">Description</label>
              <textarea
                rows={2}
                value={popupDraft.description}
                onChange={(e) => setPopupDraft((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Email Placeholder</label>
                <input
                  type="text"
                  value={popupDraft.inputPlaceholder}
                  onChange={(e) => setPopupDraft((p) => ({ ...p, inputPlaceholder: e.target.value }))}
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Submit Button</label>
                <input
                  type="text"
                  value={popupDraft.buttonText}
                  onChange={(e) => setPopupDraft((p) => ({ ...p, buttonText: e.target.value }))}
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Close Label</label>
                <input
                  type="text"
                  value={popupDraft.closeLabel}
                  onChange={(e) => setPopupDraft((p) => ({ ...p, closeLabel: e.target.value }))}
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#A1A19A] mb-1">Privacy Consent Text</label>
              <input
                type="text"
                value={popupDraft.privacyText}
                onChange={(e) => setPopupDraft((p) => ({ ...p, privacyText: e.target.value }))}
                className="w-full px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Bg Color</label>
                <input
                  type="color"
                  value={sanitizeHexColor(popupDraft.backgroundColor, '#F7F7F5')}
                  onChange={(e) => setPopupDraft((p) => ({ ...p, backgroundColor: e.target.value }))}
                  className="w-full h-9 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Text Color</label>
                <input
                  type="color"
                  value={sanitizeHexColor(popupDraft.textColor, '#111111')}
                  onChange={(e) => setPopupDraft((p) => ({ ...p, textColor: e.target.value }))}
                  className="w-full h-9 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Button Accent</label>
                <input
                  type="color"
                  value={sanitizeHexColor(popupDraft.accentColor, '#FF7300')}
                  onChange={(e) => setPopupDraft((p) => ({ ...p, accentColor: e.target.value }))}
                  className="w-full h-9 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A]"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#242422]">
              <label className="block text-[11px] text-[#A1A19A]">Popup Header Image (optional)</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={popupDraft.imageUrl || ''}
                  onChange={(e) => setPopupDraft((p) => ({ ...p, imageUrl: e.target.value || undefined }))}
                  placeholder="Paste image URL or upload..."
                  className="flex-1 min-w-[180px] px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
                {onUploadMedia && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-semibold bg-[#262624] text-[#FFFFFF] hover:bg-[#333330] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{popupUploading ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handlePopupImageUpload(e)}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Live Popup Preview */}
          <div className="lg:col-span-5 bg-[#141413] rounded-2xl border border-[#262624] p-5 flex flex-col justify-center">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#8E8E87] mb-3">
              Live Popup Preview
            </p>
            <div
              className="rounded-2xl overflow-hidden border border-black/15 shadow-xl"
              style={{
                backgroundColor: sanitizeHexColor(popupDraft.backgroundColor, '#F7F7F5'),
                color: sanitizeHexColor(popupDraft.textColor, '#111111'),
              }}
            >
              {popupDraft.imageUrl && (
                <div className="h-32 w-full overflow-hidden bg-[#1A1A18]">
                  <SafeImage
                    src={popupDraft.imageUrl}
                    alt="Popup preview"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-6 text-center space-y-3">
                <p className="text-[10px] font-mono uppercase tracking-[0.18em] opacity-65">
                  {settings.brandName || 'ZORVIQUE'}
                </p>
                <h3 className="font-display text-xl font-bold leading-tight">
                  {popupDraft.heading || 'Never Miss a Sale!'}
                </h3>
                <p className="text-[12px] opacity-75">{popupDraft.description}</p>
                <div className="px-3.5 py-2.5 rounded-xl bg-white border border-black/15 text-left text-[12px] text-[#7A7A72]">
                  {popupDraft.inputPlaceholder}
                </div>
                <div
                  className="py-2.5 rounded-full text-[12px] font-semibold"
                  style={{
                    backgroundColor: sanitizeHexColor(popupDraft.accentColor, '#FF7300'),
                    color: '#111111',
                  }}
                >
                  {popupDraft.buttonText}
                </div>
                <p className="text-[10px] opacity-60">{popupDraft.privacyText}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* C. EMAIL SUBSCRIBERS                                             */}
      {/* ================================================================ */}
      {subTab === 'subscribers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#141413] border border-[#262624] rounded-2xl p-4">
              <p className="text-[11px] font-mono uppercase text-[#8E8E87]">Total Records</p>
              <p className="text-2xl font-display font-bold text-[#FFFFFF] mt-1">{subStats.total}</p>
            </div>
            <div className="bg-[#141413] border border-[#262624] rounded-2xl p-4">
              <p className="text-[11px] font-mono uppercase text-[#6EE7B7]">Active Subscribed</p>
              <p className="text-2xl font-display font-bold text-[#6EE7B7] mt-1">{subStats.active}</p>
            </div>
            <div className="bg-[#141413] border border-[#262624] rounded-2xl p-4">
              <p className="text-[11px] font-mono uppercase text-[#FCD34D]">Unsubscribed</p>
              <p className="text-2xl font-display font-bold text-[#FCD34D] mt-1">{subStats.unsubscribed}</p>
            </div>
          </div>

          <div className="bg-[#141413] border border-[#262624] rounded-2xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <form onSubmit={handleAddSubscriber} className="flex items-center gap-2 flex-1 max-w-md">
                <input
                  type="email"
                  value={newSubEmail}
                  onChange={(e) => setNewSubEmail(e.target.value)}
                  placeholder="Add subscriber email..."
                  className="flex-1 px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12px] font-bold bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadSubscribers()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] text-[#D4D4CE] hover:text-white"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${subLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredSubscribers.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-semibold bg-[#262624] text-[#FFFFFF] hover:bg-[#333330] disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#8E8E87] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder="Search email or source..."
                  className="w-full pl-9 pr-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
              <select
                value={subStatusFilter}
                onChange={(e) => setSubStatusFilter(e.target.value as 'all' | 'subscribed' | 'unsubscribed')}
                className="px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
              >
                <option value="all">All Statuses</option>
                <option value="subscribed">Subscribed</option>
                <option value="unsubscribed">Unsubscribed</option>
              </select>
            </div>

            {filteredSubscribers.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-[#8E8E87]">
                No subscribers found matching this filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-[#262624] text-[#8E8E87] font-mono uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 pr-4">Email</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 pr-4">Source</th>
                      <th className="py-2.5 pr-4">Subscribed</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222220]">
                    {filteredSubscribers.map((sub) => (
                      <tr key={sub.email}>
                        <td className="py-3 pr-4 font-mono text-[#FFFFFF]">{sub.email}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              sub.status === 'subscribed'
                                ? 'bg-[#064E3B]/70 text-[#6EE7B7]'
                                : 'bg-[#33240C] text-[#FCD34D]'
                            }`}
                          >
                            {sub.status}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-[#B5B5AE] capitalize">{sub.source}</td>
                        <td className="py-3 pr-4 text-[#8E8E87] font-mono">
                          {new Date(sub.subscribedAt).toLocaleDateString('en-PK')}
                        </td>
                        <td className="py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void handleToggleSubStatus(sub.email, sub.status)}
                            className="text-[11px] text-[#FF9D4D] hover:underline"
                          >
                            {sub.status === 'subscribed' ? 'Unsubscribe' : 'Resubscribe'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSubscriber(sub.email)}
                            className="text-[11px] text-[#FCA5A5] hover:underline"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* D. EMAIL CAMPAIGNS                                               */}
      {/* ================================================================ */}
      {subTab === 'campaigns' && (
        <div className="space-y-5">
          {/* Provider Configuration Status Banner */}
          {providerStatus && (
            <div
              data-testid="email-provider-status"
              className={`p-4 rounded-2xl border flex items-start gap-3 ${
                providerStatus.configured
                  ? 'bg-[#064E3B]/30 border-[#059669]/50 text-[#6EE7B7]'
                  : 'bg-[#33240C]/60 border-[#B45309]/60 text-[#FCD34D]'
              }`}
            >
              {providerStatus.configured ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 text-[12px]">
                <p className="font-semibold text-[13px]">
                  {providerStatus.configured
                    ? `Email Provider Ready (${providerStatus.provider.toUpperCase()} · ${providerStatus.fromEmail})`
                    : 'Outbound Email Provider Not Configured'}
                </p>
                <p className="opacity-90 leading-relaxed">{providerStatus.setupHint}</p>
              </div>
            </div>
          )}

          {/* Composer */}
          <div className="bg-[#141413] border border-[#262624] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                Compose Email Campaign
              </h2>
              <select
                value={campProductId}
                onChange={(e) => handlePrefillFromProduct(e.target.value)}
                aria-label="Prefill campaign from product"
                className="px-3 py-1.5 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
              >
                <option value="">Prefill from Active Product...</option>
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (PKR {Math.round(p.pricePkr).toLocaleString('en-US')})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Subject Line</label>
                <input
                  type="text"
                  value={campSubject}
                  onChange={(e) => setCampSubject(e.target.value)}
                  placeholder="New Heavyweight Drop is Live"
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Preview Text</label>
                <input
                  type="text"
                  value={campPreview}
                  onChange={(e) => setCampPreview(e.target.value)}
                  placeholder="Short inbox preview line..."
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#A1A19A] mb-1">Message Body</label>
              <textarea
                rows={4}
                value={campBody}
                onChange={(e) => setCampBody(e.target.value)}
                placeholder="Write your announcement, restock alert, or sale details..."
                className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">CTA Button Label</label>
                <input
                  type="text"
                  value={campCtaLabel}
                  onChange={(e) => setCampCtaLabel(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">CTA Link URL</label>
                <input
                  type="text"
                  value={campCtaUrl}
                  onChange={(e) => setCampCtaUrl(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Target Audience</label>
                <select
                  value={campAudience}
                  onChange={(e) => setCampAudience(e.target.value as EmailCampaignAudience)}
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  <option value="all_active">All Active ({subStats.active})</option>
                  <option value="recent_30d">Joined Last 30 Days</option>
                  <option value="selected">Selected Subscribers</option>
                </select>
              </div>
            </div>

            {campAudience === 'selected' && (
              <div className="p-3 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] max-h-36 overflow-y-auto space-y-1.5">
                {subscribers.filter((s) => s.status === 'subscribed').length === 0 ? (
                  <p className="text-[12px] text-[#8E8E87]">No active subscribers available.</p>
                ) : (
                  subscribers
                    .filter((s) => s.status === 'subscribed')
                    .map((s) => {
                      const checked = campSelectedEmails.includes(s.email);
                      return (
                        <label
                          key={s.email}
                          className="flex items-center gap-2 text-[12px] font-mono text-[#D4D4CE] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCampSelectedEmails((prev) =>
                                checked ? prev.filter((e) => e !== s.email) : [...prev, s.email]
                              )
                            }
                            className="accent-[#FF7300]"
                          />
                          <span>{s.email}</span>
                        </label>
                      );
                    })
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-[#242422]">
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={testEmailAddr}
                  onChange={(e) => setTestEmailAddr(e.target.value)}
                  placeholder="Test recipient email..."
                  className="flex-1 px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
                <button
                  type="button"
                  disabled={campSubmitting}
                  onClick={() => void handleSendTestEmail()}
                  className="px-3.5 py-2 rounded-xl text-[12px] font-semibold bg-[#262624] text-[#FFFFFF] hover:bg-[#333330] disabled:opacity-50 whitespace-nowrap"
                >
                  Send Test
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  value={campScheduleAt}
                  onChange={(e) => setCampScheduleAt(e.target.value)}
                  className="flex-1 px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
                <button
                  type="button"
                  disabled={campSubmitting || !campScheduleAt}
                  onClick={() => void handleSaveOrSendCampaign('schedule')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-semibold bg-[#262624] text-[#FFFFFF] hover:bg-[#333330] disabled:opacity-50 whitespace-nowrap"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Schedule</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={campSubmitting}
                onClick={() => void handleSaveOrSendCampaign('draft')}
                className="px-4 py-2 rounded-full text-[12px] font-semibold bg-[#1C1C1A] border border-[#2D2D2A] text-[#FFFFFF] hover:bg-[#262624] disabled:opacity-50"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={campSubmitting}
                onClick={() => void handleSaveOrSendCampaign('send_now')}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-[12px] font-bold bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Campaign Now</span>
              </button>
            </div>
          </div>

          {/* Campaign History */}
          <div className="bg-[#141413] border border-[#262624] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-semibold text-[#FFFFFF]">
                Campaign History ({campaigns.length})
              </h3>
              <button
                type="button"
                onClick={() => void loadCampaigns()}
                className="text-[11px] text-[#A1A19A] hover:text-white inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${campLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {campaigns.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-[#8E8E87]">
                No email campaigns created yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {campaigns.map((camp) => (
                  <div
                    key={camp.id}
                    className="p-4 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-semibold text-[#FFFFFF]">{camp.subject}</p>
                        <p className="text-[11px] text-[#8E8E87] font-mono">
                          {camp.audience} · {camp.deliveredCount}/{camp.recipientCount} sent
                          {camp.failedCount > 0 ? ` · ${camp.failedCount} failed` : ''}
                          {camp.scheduledAt ? ` · scheduled ${new Date(camp.scheduledAt).toLocaleString()}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            camp.status === 'sent'
                              ? 'bg-[#064E3B]/70 text-[#6EE7B7]'
                              : camp.status === 'failed'
                                ? 'bg-[#3B1816] text-[#FCA5A5]'
                                : 'bg-[#262624] text-[#FCD34D]'
                          }`}
                        >
                          {camp.status}
                        </span>
                        {(camp.status === 'draft' || camp.status === 'failed') && (
                          <button
                            type="button"
                            disabled={campSubmitting}
                            onClick={() => void handleTriggerCampaignSend(camp.id)}
                            className="text-[11px] text-[#FF9D4D] hover:underline"
                          >
                            Send
                          </button>
                        )}
                        {camp.logs && camp.logs.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedLogId((prev) => (prev === camp.id ? null : camp.id))
                            }
                            className="text-[11px] text-[#A1A19A] hover:text-white"
                          >
                            {expandedLogId === camp.id ? 'Hide Logs' : 'Logs'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteCampaign(camp.id)}
                          className="text-[11px] text-[#FCA5A5] hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    {camp.lastError && (
                      <p className="text-[11px] text-[#FCA5A5]">{camp.lastError}</p>
                    )}
                    {expandedLogId === camp.id && camp.logs && camp.logs.length > 0 && (
                      <div className="pt-2 border-t border-[#2D2D2A] max-h-40 overflow-y-auto space-y-1 text-[11px] font-mono">
                        {camp.logs.map((log, i) => (
                          <div key={`${log.email}-${i}`} className="flex items-center justify-between gap-2">
                            <span className="text-[#D4D4CE] truncate">{log.email}</span>
                            <span className={log.status === 'sent' ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}>
                              {log.status}{log.error ? `: ${log.error}` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* E. SOCIAL PROOF NOTIFICATIONS                                    */}
      {/* ================================================================ */}
      {subTab === 'social_proof' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-[#141413] rounded-2xl border border-[#262624] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#FFFFFF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={spDraft.enabled}
                  onChange={(e) => setSpDraft((p) => ({ ...p, enabled: e.target.checked }))}
                  className="accent-[#FF7300] w-4 h-4"
                />
                <span>Enable Floating Activity Notifications</span>
              </label>
              <button
                type="button"
                onClick={saveSocialProof}
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-bold bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>{savingSettings ? 'Saving...' : 'Save Settings'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Notification Mode</label>
                <select
                  value={spDraft.mode}
                  onChange={(e) => setSpDraft((p) => ({ ...p, mode: e.target.value as SocialProofMode }))}
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  <option value="verified_with_promo_fallback">Verified orders + Promo fallback</option>
                  <option value="verified_only">Verified real orders ONLY</option>
                  <option value="promo_only">Promotional highlights ONLY</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Screen Position</label>
                <select
                  value={spDraft.position}
                  onChange={(e) => setSpDraft((p) => ({ ...p, position: e.target.value as SocialProofPosition }))}
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  <option value="bottom-left">Bottom-left (avoids WhatsApp)</option>
                  <option value="bottom-right">Bottom-right (above WhatsApp)</option>
                </select>
              </div>
            </div>

            {spDraft.mode === 'verified_only' && spVerifiedCount === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3.5 py-2.5 text-[11.5px] text-[#FDE68A]">
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#FBBF24]" />
                  <span>
                    0 active (non-cancelled) orders found. Notifications will stay hidden in Verified-Only mode until an active order exists or you switch to Fallback mode.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSpDraft((p) => ({ ...p, mode: 'verified_with_promo_fallback' }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#FF7300] text-[#0D0D0C] font-bold text-[11px] hover:bg-[#FF851F] shrink-0"
                >
                  Use Fallback Mode
                </button>
              </div>
            )}

            {/* Seconds-Based Interval & Display Duration */}
            <div className="space-y-3.5 pt-2 border-t border-[#242422]">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[12px] font-semibold text-[#FFFFFF]">
                    Show New Message Every (seconds)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[3, 5, 6, 10, 12, 15, 30].map((sec) => {
                      const currentSec =
                        spDraft.intervalSeconds ??
                        (spDraft.intervalMinutes && spDraft.intervalMinutes > 0
                          ? spDraft.intervalMinutes * 60
                          : spDraft.minIntervalSeconds);
                      const active = currentSec === sec && !spDraft.intervalMinutes;
                      return (
                        <button
                          key={sec}
                          type="button"
                          data-testid={`sp-interval-${sec}s`}
                          onClick={() =>
                            setSpDraft((p) => ({
                              ...p,
                              intervalMinutes: 0,
                              intervalSeconds: sec,
                              minIntervalSeconds: sec,
                              maxIntervalSeconds: sec,
                            }))
                          }
                          className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition-colors ${
                            active
                              ? 'bg-[#FF7300] text-[#0D0D0C] border-[#FF7300]'
                              : 'bg-[#1C1C1A] text-[#D4D4CE] border-[#2D2D2A] hover:text-[#FFFFFF]'
                          }`}
                        >
                          {sec}s
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-[11px] text-[#8E8E87]">
                  Gap before the next notification appears (e.g. 5s, 6s, 10s, 12s, or any custom value in seconds).
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[12px] font-semibold text-[#FFFFFF]">
                    Banner Stay Duration (seconds)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[3, 4, 5, 6, 10, 12].map((sec) => {
                      const active = spDraft.displayDurationSeconds === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          data-testid={`sp-display-${sec}s`}
                          onClick={() =>
                            setSpDraft((p) => ({ ...p, displayDurationSeconds: sec }))
                          }
                          className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition-colors ${
                            active
                              ? 'bg-[#FFFFFF] text-[#0D0D0C] border-[#FFFFFF]'
                              : 'bg-[#1C1C1A] text-[#D4D4CE] border-[#2D2D2A] hover:text-[#FFFFFF]'
                          }`}
                        >
                          {sec}s
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">
                    Interval Between Messages (s)
                  </label>
                  <input
                    type="number"
                    data-testid="sp-interval-input"
                    min={1}
                    max={3600}
                    value={
                      spDraft.intervalSeconds ??
                      (spDraft.intervalMinutes && spDraft.intervalMinutes > 0
                        ? spDraft.intervalMinutes * 60
                        : spDraft.minIntervalSeconds)
                    }
                    onChange={(e) => {
                      const sec = Math.max(1, Math.min(3600, Math.round(Number(e.target.value) || 1)));
                      setSpDraft((p) => ({
                        ...p,
                        intervalMinutes: 0,
                        intervalSeconds: sec,
                        minIntervalSeconds: sec,
                        maxIntervalSeconds: sec,
                      }));
                    }}
                    className="w-full px-3 py-2 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">
                    Banner Display Duration (s)
                  </label>
                  <input
                    type="number"
                    data-testid="sp-display-input"
                    min={1}
                    max={60}
                    value={spDraft.displayDurationSeconds}
                    onChange={(e) =>
                      setSpDraft((p) => ({
                        ...p,
                        displayDurationSeconds: Math.max(1, Math.min(60, Math.round(Number(e.target.value) || 1))),
                      }))
                    }
                    className="w-full px-3 py-2 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">Animation</label>
                  <select
                    value={spDraft.animation}
                    onChange={(e) => setSpDraft((p) => ({ ...p, animation: e.target.value as SocialProofAnimation }))}
                    className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                  >
                    <option value="slide">Slide</option>
                    <option value="rise">Rise</option>
                    <option value="fade">Fade</option>
                  </select>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-[12px] text-[#D4D4CE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={spDraft.sequentialRotation !== false}
                  onChange={(e) =>
                    setSpDraft((p) => ({ ...p, sequentialRotation: e.target.checked }))
                  }
                  className="accent-[#FF7300] w-4 h-4"
                />
                <span>Show products strictly in sequence (one notification at a time)</span>
              </label>
            </div>

            {/* Banner "Minutes Ago" Text & Random City Rotation */}
            <div className="space-y-3 pt-2 border-t border-[#242422]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">
                    Banner Time Text (&ldquo;minutes ago&rdquo;)
                  </label>
                  <select
                    data-testid="sp-time-mode-select"
                    value={spDraft.timeAgoMode || 'random_minutes'}
                    onChange={(e) =>
                      setSpDraft((p) => ({
                        ...p,
                        timeAgoMode: e.target.value as SocialProofTimeAgoMode,
                      }))
                    }
                    className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                  >
                    <option value="random_minutes">Random minutes ago (3, 4, 7, 12…)</option>
                    <option value="order_timestamp">Actual order timestamp</option>
                  </select>
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-[12px] text-[#D4D4CE] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={spDraft.rotateCitiesRandomly !== false}
                      onChange={(e) =>
                        setSpDraft((p) => ({ ...p, rotateCitiesRandomly: e.target.checked }))
                      }
                      className="accent-[#FF7300] w-4 h-4"
                    />
                    <span>Rotate cities randomly from list</span>
                  </label>
                </div>
              </div>

              {(spDraft.timeAgoMode || 'random_minutes') === 'random_minutes' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[12px] font-semibold text-[#FFFFFF]">
                      Random &ldquo;Minutes Ago&rdquo; Values ({(spDraft.displayTimeMinutes || DEFAULT_SOCIAL_PROOF_TIME_MINUTES).length})
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={newMinuteInput}
                        onChange={(e) => setNewMinuteInput(e.target.value)}
                        placeholder="e.g. 9"
                        className="w-24 px-2.5 py-1 text-[12px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = Math.round(Number(newMinuteInput));
                          if (!Number.isFinite(val) || val < 1 || val > 120) return;
                          const curr = spDraft.displayTimeMinutes || [...DEFAULT_SOCIAL_PROOF_TIME_MINUTES];
                          if (!curr.includes(val)) {
                            setSpDraft((p) => ({
                              ...p,
                              displayTimeMinutes: [...curr, val].sort((a, b) => a - b),
                            }));
                          }
                          setNewMinuteInput('');
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#262624] text-white"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(spDraft.displayTimeMinutes || DEFAULT_SOCIAL_PROOF_TIME_MINUTES).map((min) => (
                      <span
                        key={min}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] bg-[#1C1C1A] border border-[#2D2D2A] text-[#D4D4CE]"
                      >
                        <span>{min} min ago</span>
                        <button
                          type="button"
                          onClick={() => {
                            const curr = spDraft.displayTimeMinutes || [...DEFAULT_SOCIAL_PROOF_TIME_MINUTES];
                            if (curr.length <= 1) return;
                            setSpDraft((p) => ({
                              ...p,
                              displayTimeMinutes: curr.filter((m) => m !== min),
                            }));
                          }}
                          className="text-[#8E8E87] hover:text-[#FCA5A5]"
                          aria-label={`Remove ${min} minutes ago`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#8E8E87]">
                    Each popup randomly picks one minute label and one city (e.g. &ldquo;7 minutes ago from Lahore, Pakistan&rdquo;) without repeating the previous one.
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Max Verified Order Age (hours)</label>
                <input
                  type="number"
                  min={1}
                  max={8760}
                  value={spDraft.maxOrderAgeHours}
                  onChange={(e) =>
                    setSpDraft((p) => ({ ...p, maxOrderAgeHours: Math.max(1, Number(e.target.value) || 168) }))
                  }
                  className="w-full px-3 py-2 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A19A] mb-1">Device Visibility</label>
                <select
                  value={spDraft.visibility}
                  onChange={(e) => setSpDraft((p) => ({ ...p, visibility: e.target.value as DeviceVisibility }))}
                  className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  <option value="both">Mobile &amp; Desktop</option>
                  <option value="mobile">Mobile Only</option>
                  <option value="desktop">Desktop Only</option>
                </select>
              </div>
            </div>

            {/* Approved Cities */}
            <div className="space-y-2 pt-2 border-t border-[#242422]">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[12px] font-semibold text-[#FFFFFF]">
                  Approved Pakistani Cities ({spDraft.approvedCities.length})
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newCityInput}
                    onChange={(e) => setNewCityInput(e.target.value)}
                    placeholder="Add city..."
                    list="pk-city-suggestions"
                    className="w-32 px-2.5 py-1 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                  />
                  <datalist id="pk-city-suggestions">
                    {SUPPORTED_PAKISTAN_CITIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newCityInput.trim();
                      if (!clean) return;
                      if (!spDraft.approvedCities.includes(clean)) {
                        setSpDraft((p) => ({ ...p, approvedCities: [...p.approvedCities, clean] }));
                      }
                      setNewCityInput('');
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#262624] text-white"
                  >
                    + Add
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {spDraft.approvedCities.map((city) => (
                  <span
                    key={city}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] bg-[#1C1C1A] border border-[#2D2D2A] text-[#D4D4CE]"
                  >
                    <span>{city}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSpDraft((p) => ({
                          ...p,
                          approvedCities: p.approvedCities.filter((c) => c !== city),
                        }))
                      }
                      className="text-[#8E8E87] hover:text-[#FCA5A5]"
                      aria-label={`Remove ${city}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Text Labels, Toggles & Colors (Reference Video Style) */}
            <div className="space-y-3 pt-2 border-t border-[#242422]">
              <p className="text-[12px] font-semibold text-[#FFFFFF]">
                Card Text, Eye Button &amp; Colors
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">
                    Verified Order Label (top line)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={spDraft.verifiedPrefix ?? 'Someone purchased a'}
                    onChange={(e) =>
                      setSpDraft((p) => ({ ...p, verifiedPrefix: e.target.value }))
                    }
                    placeholder="Someone purchased a"
                    className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">
                    Featured Fallback Label (top line)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={spDraft.promoPrefix ?? 'Featured pick'}
                    onChange={(e) =>
                      setSpDraft((p) => ({ ...p, promoPrefix: e.target.value }))
                    }
                    placeholder="Featured pick"
                    className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-[12px] text-[#D4D4CE] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={spDraft.showEyeIcon !== false}
                    onChange={(e) =>
                      setSpDraft((p) => ({ ...p, showEyeIcon: e.target.checked }))
                    }
                    className="accent-[#FF7300] w-4 h-4"
                  />
                  <span>Show Eye Quick-View Icon</span>
                </label>
                <label className="inline-flex items-center gap-2 text-[12px] text-[#D4D4CE] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={spDraft.showTimeAndCity !== false}
                    onChange={(e) =>
                      setSpDraft((p) => ({ ...p, showTimeAndCity: e.target.checked }))
                    }
                    className="accent-[#FF7300] w-4 h-4"
                  />
                  <span>Show Time &amp; City Line</span>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">Card BG</label>
                  <div className="flex items-center gap-2 bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl px-2 py-1.5">
                    <input
                      type="color"
                      value={sanitizeHexColor(spDraft.backgroundColor, '#FFFFFF')}
                      onChange={(e) =>
                        setSpDraft((p) => ({ ...p, backgroundColor: e.target.value }))
                      }
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] font-mono text-[#D4D4CE] truncate">
                      {sanitizeHexColor(spDraft.backgroundColor, '#FFFFFF')}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">Title Color</label>
                  <div className="flex items-center gap-2 bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl px-2 py-1.5">
                    <input
                      type="color"
                      value={sanitizeHexColor(spDraft.textColor, '#111111')}
                      onChange={(e) =>
                        setSpDraft((p) => ({ ...p, textColor: e.target.value }))
                      }
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] font-mono text-[#D4D4CE] truncate">
                      {sanitizeHexColor(spDraft.textColor, '#111111')}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-[#A1A19A] mb-1">Meta Color</label>
                  <div className="flex items-center gap-2 bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl px-2 py-1.5">
                    <input
                      type="color"
                      value={sanitizeHexColor(spDraft.accentColor, '#6E6E68')}
                      onChange={(e) =>
                        setSpDraft((p) => ({ ...p, accentColor: e.target.value }))
                      }
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] font-mono text-[#D4D4CE] truncate">
                      {sanitizeHexColor(spDraft.accentColor, '#6E6E68')}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {spDraft.mode !== 'verified_only' && (
              <div className="space-y-2 pt-2 border-t border-[#242422]">
                <label className="text-[12px] font-semibold text-[#FFFFFF] block">
                  Promotional Fallback Templates (one per line, use {'{city}'})
                </label>
                <textarea
                  rows={3}
                  value={spDraft.promoTemplates.join('\n')}
                  onChange={(e) =>
                    setSpDraft((p) => ({
                      ...p,
                      promoTemplates: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                    }))
                  }
                  className="w-full px-3 py-2 text-[12px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>
            )}
            <p className="text-[11px] text-[#8E8E87]">
              In <strong className="text-[#FFFFFF]">Verified real orders ONLY</strong> mode, promotional cards (Featured pick / Popular product) are completely disabled. Only genuine non-cancelled customer orders appear, rotated one at a time in sequence.
            </p>
          </div>

          {/* Live Toast Preview (Exact Reference Layout) */}
          {(() => {
            const previewProduct =
              activeProducts.length > 0
                ? activeProducts[previewCycleIdx % activeProducts.length]
                : undefined;
            const previewMinutesList =
              spDraft.displayTimeMinutes && spDraft.displayTimeMinutes.length > 0
                ? spDraft.displayTimeMinutes
                : DEFAULT_SOCIAL_PROOF_TIME_MINUTES;
            const previewMinutes = previewMinutesList[previewCycleIdx % previewMinutesList.length];
            const previewCity =
              spDraft.approvedCities.length > 0
                ? spDraft.approvedCities[previewCycleIdx % spDraft.approvedCities.length]
                : 'Mirpur';
            const previewSec =
              spDraft.intervalSeconds ??
              (spDraft.intervalMinutes && spDraft.intervalMinutes > 0
                ? spDraft.intervalMinutes * 60
                : spDraft.minIntervalSeconds);
            const previewLabel =
              spDraft.mode === 'promo_only'
                ? spDraft.promoPrefix || spDraft.verifiedPrefix || 'Someone purchased a'
                : spDraft.verifiedPrefix || 'Someone purchased a';
            return (
              <div className="lg:col-span-5 bg-[#141413] rounded-2xl border border-[#262624] p-5 flex flex-col justify-center space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#8E8E87]">
                    Live Card Preview
                  </p>
                  <button
                    type="button"
                    onClick={() => setPreviewCycleIdx((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#1C1C1A] border border-[#2D2D2A] text-[#D4D4CE] hover:text-[#FFFFFF]"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Next Preview</span>
                  </button>
                </div>
                <div className="space-y-4">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-[#6EE7B7] mb-2">
                      {spDraft.mode === 'verified_only' ? 'Verified Real Order' : 'Notification Banner'}
                    </p>
                    <div
                      className="relative flex items-center overflow-hidden rounded-[6px] border border-black/10 shadow-[0_14px_38px_-10px_rgba(0,0,0,0.45)] max-w-[348px]"
                      style={{ backgroundColor: sanitizeHexColor(spDraft.backgroundColor, '#FFFFFF') }}
                    >
                      <div className="w-[88px] shrink-0 overflow-hidden">
                        {previewProduct?.primaryImageUrl || previewProduct?.variants[0]?.imageUrl ? (
                          <SafeImage
                            src={previewProduct.primaryImageUrl || previewProduct.variants[0].imageUrl}
                            alt={previewProduct.name}
                            className="w-full h-auto max-h-[140px] object-contain block"
                          />
                        ) : null}
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between px-3.5 py-3">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className="text-[11.5px] leading-tight truncate"
                              style={{ color: sanitizeHexColor(spDraft.accentColor, '#7A7A75') }}
                            >
                              {previewLabel}
                            </p>
                            <X
                              className="w-3.5 h-3.5 shrink-0 opacity-75"
                              strokeWidth={1.6}
                              style={{ color: sanitizeHexColor(spDraft.textColor, '#111111') }}
                            />
                          </div>
                          <p
                            className="mt-0.5 text-[15px] font-medium leading-[1.28] line-clamp-2"
                            style={{ color: sanitizeHexColor(spDraft.textColor, '#111111') }}
                          >
                            {previewProduct
                              ? previewProduct.variants[0]?.colorName
                                ? `${previewProduct.name} in ${previewProduct.variants[0].colorName}`
                                : previewProduct.name
                              : 'Kora in Chalk / Raw'}
                          </p>
                        </div>
                        <div className="mt-2 flex items-end justify-between gap-2">
                          {spDraft.showTimeAndCity !== false ? (
                            <p
                              className="text-[11px] italic leading-[1.35] line-clamp-2 flex-1 min-w-0"
                              style={{ color: sanitizeHexColor(spDraft.accentColor, '#7A7A75') }}
                            >
                              {formatMinutesAgoLabel(previewMinutes)} from {formatCityWithCountry(previewCity)}
                            </p>
                          ) : (
                            <span className="flex-1" />
                          )}
                          {spDraft.showEyeIcon !== false && (
                            <Eye
                              className="w-[18px] h-[18px] shrink-0 opacity-85"
                              strokeWidth={1.6}
                              style={{ color: sanitizeHexColor(spDraft.textColor, '#111111') }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] p-3.5 text-[11.5px] text-[#A1A19A] space-y-1">
                    <p className="text-[#FFFFFF] font-semibold">Rotation Schedule</p>
                    <p>
                      Interval:{' '}
                      <span className="font-mono text-[#FF9D4D]">Every {previewSec}s</span>{' '}
                      · Display:{' '}
                      <span className="font-mono text-[#FFFFFF]">{spDraft.displayDurationSeconds}s</span>
                    </p>
                    <p>
                      Time labels:{' '}
                      <span className="text-[#E5E5DF]">
                        {(spDraft.timeAgoMode || 'random_minutes') === 'random_minutes'
                          ? `Random (${previewMinutesList.join(', ')} min ago)`
                          : 'Actual order timestamp'}
                      </span>
                    </p>
                    <p>
                      Cities ({spDraft.approvedCities.length}):{' '}
                      <span className="text-[#E5E5DF]">
                        {spDraft.rotateCitiesRandomly !== false ? 'Randomly rotating' : 'From order'}
                      </span>{' '}
                      ({spDraft.approvedCities.slice(0, 4).join(', ')}…)
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-[#8E8E87]">
                  Hovering a notification pauses its timer. Clicking the photo, product title, or Eye icon opens the product page with smooth zoom.
                </p>
              </div>
            );
          })()}
        </div>
      )}

      {/* Navigation Menu Sub-Tab (Controls Unified Mobile + Desktop Hamburger Drawer) */}
      {subTab === 'navigation' && (
        <div className="space-y-6">
          <div className="bg-[#141413] rounded-2xl border border-[#262624] p-5 md:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#242422]">
              <div>
                <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                  Hamburger Menu Sections
                </h2>
                <p className="text-[12.5px] text-[#8E8E87] mt-0.5">
                  These items appear inside the same menu button (≡) on both mobile and laptop. Link any item to a page, homepage section, product category, or custom URL.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setNavDraft(DEFAULT_NAV_MENU.map((i) => ({ ...i })))}
                  className="px-3.5 py-2 text-[12px] font-medium rounded-full bg-[#1C1C1A] border border-[#2D2D2A] text-[#D4D4CE] hover:text-[#FFFFFF] transition-colors"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  data-testid="nav-add-item-button"
                  onClick={addNavItem}
                  disabled={navDraft.length >= 20}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold rounded-full bg-[#FFFFFF] text-[#0D0D0C] hover:bg-[#EFEFEA] disabled:opacity-50 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Section
                </button>
                <button
                  type="button"
                  data-testid="nav-save-button"
                  onClick={saveNavigationMenu}
                  disabled={savingSettings}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-50 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingSettings ? 'Saving...' : 'Save Menu'}
                </button>
              </div>
            </div>

            {navDraft.length === 0 ? (
              <div className="rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] p-8 text-center text-[13px] text-[#8E8E87]">
                No menu items yet. Click <strong className="text-[#FFFFFF]">Add Section</strong> or <strong className="text-[#FFFFFF]">Reset Defaults</strong>.
              </div>
            ) : (
              <div className="space-y-3">
                {navDraft.map((item, idx) => (
                  <div
                    key={item.id}
                    data-testid={`nav-editor-item-${idx}`}
                    className="rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) => updateNavItem(item.id, { enabled: e.target.checked })}
                          className="accent-[#FF7300] w-4 h-4 rounded"
                        />
                        <span className="text-[12px] font-medium text-[#E5E5DF]">
                          {item.enabled ? 'Visible in menu' : 'Hidden'}
                        </span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moveNavItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move ${item.label} up`}
                          className="p-1.5 rounded-lg bg-[#141413] border border-[#2D2D2A] text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-40"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveNavItem(idx, 1)}
                          disabled={idx === navDraft.length - 1}
                          aria-label={`Move ${item.label} down`}
                          className="p-1.5 rounded-lg bg-[#141413] border border-[#2D2D2A] text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-40"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteNavItem(item.id)}
                          aria-label={`Delete ${item.label}`}
                          className="p-1.5 rounded-lg bg-[#3B1816]/60 border border-[#991B1B]/60 text-[#FCA5A5] hover:bg-[#3B1816]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-wider text-[#8E8E87] mb-1">
                          Title
                        </label>
                        <input
                          type="text"
                          value={item.label}
                          maxLength={60}
                          onChange={(e) => updateNavItem(item.id, { label: e.target.value })}
                          placeholder="e.g. Hoodies"
                          className="w-full px-3 py-2 text-[12.5px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-wider text-[#8E8E87] mb-1">
                          Subtitle (Optional)
                        </label>
                        <input
                          type="text"
                          value={item.subtitle || ''}
                          maxLength={60}
                          onChange={(e) => updateNavItem(item.id, { subtitle: e.target.value })}
                          placeholder="e.g. Heavyweight fleece"
                          className="w-full px-3 py-2 text-[12.5px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-wider text-[#8E8E87] mb-1">
                          Link Type
                        </label>
                        <select
                          value={item.type}
                          onChange={(e) =>
                            updateNavItem(item.id, { type: e.target.value as NavMenuItemType })
                          }
                          className="w-full px-3 py-2 text-[12.5px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                        >
                          <option value="page">Store Page</option>
                          <option value="section">Homepage Section</option>
                          <option value="category">Product Category</option>
                          <option value="url">Custom URL / Anchor</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-wider text-[#8E8E87] mb-1">
                          Destination
                        </label>
                        {item.type === 'page' ? (
                          <select
                            value={item.target}
                            onChange={(e) => updateNavItem(item.id, { target: e.target.value })}
                            className="w-full px-3 py-2 text-[12.5px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                          >
                            <option value="home">Home</option>
                            <option value="shop">All Products (Shop)</option>
                            <option value="account">Account &amp; Orders</option>
                          </select>
                        ) : item.type === 'section' ? (
                          <select
                            value={item.target}
                            onChange={(e) => updateNavItem(item.id, { target: e.target.value })}
                            className="w-full px-3 py-2 text-[12.5px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                          >
                            <option value="collections">Collections</option>
                            <option value="new-arrivals">New Arrivals</option>
                            <option value="best-sellers">Best Sellers</option>
                            <option value="craftsmanship">About &amp; Faisalabad Mills</option>
                            <option value="newsletter-signup">Newsletter Signup</option>
                          </select>
                        ) : item.type === 'category' ? (
                          <select
                            value={item.target}
                            onChange={(e) => updateNavItem(item.id, { target: e.target.value })}
                            className="w-full px-3 py-2 text-[12.5px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                          >
                            {availableCategories.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat === 'All' ? 'All Products' : cat}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={item.target}
                            onChange={(e) => updateNavItem(item.id, { target: e.target.value })}
                            placeholder="/shop or https://..."
                            className="w-full px-3 py-2 text-[12.5px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
