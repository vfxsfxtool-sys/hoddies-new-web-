import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  ImagePlus,
  Layers,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { CAMPAIGN_IMAGES, DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import {
  buildAdminOrderWhatsAppUrl,
  buildDefaultCartRewardMilestones,
  computeAdminStats,
  DEFAULT_WHATSAPP_ORDER_TEMPLATES,
  formatPKR,
  formatProductWeight,
  formatRewardShortLabel,
  getDefaultVariant,
  getEffectiveVariantPricing,
  getPrimaryProductImage,
  getProductVideos,
  getTotalProductStock,
  hasVariantLevelStock,
  hasVariantSizeInventory,
  isLowStockProduct,
  normalizeCartRewardMilestones,
  normalizeWhatsappOrderTemplates,
  renderOrderWhatsAppMessage,
  sanitizeReviewPhotoUrls,
} from '../lib/commerce';
import { normalizeAnnouncementBarSettings } from '../lib/marketing';
import { AdminPortalTab, getAllowedTabsForRole } from '../lib/team';
import {
  AdminRole,
  CartRewardMilestone,
  CartRewardType,
  HeroCollection,
  HoodieCategory,
  HoodieProduct,
  OrderRecord,
  OrderStatus,
  ProductReview,
  ReviewStatus,
  StoreSettings,
} from '../lib/types';
import { AdminMarketingView } from './AdminMarketingView';
import { AdminOrderDetailModal } from './AdminOrderDetailModal';
import { AdminProductFormModal } from './AdminProductFormModal';
import { AdminSalesReportView } from './AdminSalesReportView';
import { AdminTeamManagementView } from './AdminTeamManagementView';
import { CartRewardsProgress } from './CartRewardsProgress';
import { CustomerGrowthChart } from './CustomerGrowthChart';
import { MasonryProductGrid } from './MasonryProductGrid';
import { SafeImage } from './SafeImage';

interface AdminPortalViewProps {
  adminToken: string | null;
  adminRole?: AdminRole;
  adminUserEmail?: string;
  adminMemberName?: string;
  portalMode?: 'admin' | 'manager';
  sessionNotice?: string | null;
  onSwitchPortal?: (target: 'admin' | 'manager') => void;
  onAuthenticated: (auth: {
    token: string;
    role: AdminRole;
    email: string;
    name: string;
  }) => void;
  onSignOut: (reason?: string) => void;
  hoodies: HoodieProduct[];
  collections: HeroCollection[];
  orders: OrderRecord[];
  subscribers: string[];
  reviews?: ProductReview[];
  settings: StoreSettings;
  onBackHome: () => void;
  onSyncStore: () => Promise<void>;
  onUpdateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    cancellationReason?: string
  ) => Promise<void>;
  onUpdateOrderWorkflow?: (
    orderId: string,
    updates: { assignedTo?: string; internalNote?: string }
  ) => Promise<OrderRecord | void>;
  onBulkUpdateStock?: (
    adjustments: Array<{ productId: string; delta?: number; setStock?: number }>
  ) => Promise<void>;
  onCreateProduct: (input: Partial<HoodieProduct>) => Promise<HoodieProduct | void>;
  onUpdateProduct: (productId: string, updates: Partial<HoodieProduct>) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onUpdateCollection: (
    collectionId: string,
    updates: { name: string; productId: string; tagline?: string }
  ) => Promise<void>;
  onUpdateSettings: (updates: Partial<StoreSettings>) => Promise<void>;
  onCreateReview?: (payload: {
    productId: string;
    customerName: string;
    title?: string;
    rating: number;
    comment: string;
    photoUrls?: string[];
    status: ReviewStatus;
    verified: boolean;
    createdAt?: string;
  }) => Promise<void>;
  onUpdateReview?: (
    reviewId: string,
    updates: Partial<{
      productId: string;
      customerName: string;
      title: string;
      rating: number;
      comment: string;
      photoUrls: string[];
      status: ReviewStatus;
      verified: boolean;
      createdAt: string;
    }>
  ) => Promise<void>;
  onModerateReview?: (reviewId: string, status: ReviewStatus) => Promise<void>;
  onDeleteReview?: (reviewId: string) => Promise<void>;
  onUploadMedia?: (file: File) => Promise<string>;
}

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Dispatched',
  'Delivered',
  'Cancelled',
];
const CATEGORIES: HoodieCategory[] = ['Heavyweight', 'Oversized', 'Zip-Up', 'Essential'];

type AdminTab = AdminPortalTab;
type SettingsSection =
  | 'hero'
  | 'sections'
  | 'media'
  | 'shipping'
  | 'rewards'
  | 'payments'
  | 'promo';

const TAB_LABELS: Record<AdminTab, string> = {
  report: 'Report',
  dashboard: 'Dashboard',
  products: 'Products',
  orders: 'Orders',
  reviews: 'Reviews',
  marketing: 'Marketing & Conversion',
  team: 'Team',
  settings: 'Settings',
};

const SETTINGS_SECTIONS: { id: SettingsSection; label: string }[] = [
  { id: 'hero', label: 'Hero & Storefront' },
  { id: 'sections', label: 'Sections & Copy' },
  { id: 'media', label: 'Campaign Media' },
  { id: 'shipping', label: 'Shipping & Delivery' },
  { id: 'rewards', label: 'Cart Rewards & Promotions' },
  { id: 'payments', label: 'Payments & Checkout' },
  { id: 'promo', label: 'Promo Codes & Footer' },
];

export const AdminPortalView: React.FC<AdminPortalViewProps> = ({
  adminToken,
  adminRole = 'owner',
  adminUserEmail,
  adminMemberName,
  portalMode = 'admin',
  sessionNotice,
  onSwitchPortal,
  onAuthenticated,
  onSignOut,
  hoodies,
  collections,
  orders,
  subscribers,
  reviews = [],
  settings,
  onBackHome,
  onSyncStore,
  onUpdateOrderStatus,
  onUpdateOrderWorkflow,
  onBulkUpdateStock,
  onCreateProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateCollection,
  onUpdateSettings,
  onCreateReview,
  onUpdateReview,
  onModerateReview,
  onDeleteReview,
  onUploadMedia,
}) => {
  const allowedTabs = useMemo(() => getAllowedTabsForRole(adminRole), [adminRole]);
  const [activeTab, setActiveTab] = useState<AdminTab>(() =>
    adminRole === 'owner' ? 'report' : 'products'
  );
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [adminEmail, setAdminEmail] = useState('vfxsfxtool@gmail.com');

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Manager Invitation Acceptance State (?invite=... or Supabase #access_token=...&type=invite)
  const [inviteTokenParam, setInviteTokenParam] = useState<string | null>(null);
  const [supabaseInviteAccessToken, setSupabaseInviteAccessToken] = useState<string | null>(null);
  const [inviteInfo, setInviteInfo] = useState<{ email: string; name: string } | null>(null);
  const [inviteCheckLoading, setInviteCheckLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteNameInput, setInviteNameInput] = useState('Store Manager');
  const [invitePasswordInput, setInvitePasswordInput] = useState('');
  const [inviteConfirmInput, setInviteConfirmInput] = useState('');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);

  const [syncing, setSyncing] = useState(false);

  // Products Filters & Form Modal State
  const [productSearch, setProductSearch] = useState('');
  const [productCollectionFilter, setProductCollectionFilter] = useState('all');
  const [productStockFilter, setProductStockFilter] = useState<'all' | 'low'>('all');
  const [productStatusFilter, setProductStatusFilter] = useState<'all' | 'Active' | 'Draft' | 'Archived'>('all');
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<HoodieProduct | null>(null);

  // Orders Filters & Detail Modal
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'All'>('All');
  const [selectedOrderDetail, setSelectedOrderDetail] = useState<OrderRecord | null>(null);

  // Reviews Filter & Moderation State
  const [reviewFilter, setReviewFilter] = useState<'all' | ReviewStatus>('all');
  const [moderatingReviewId, setModeratingReviewId] = useState<string | null>(null);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [editingReview, setEditingReview] = useState<ProductReview | null>(null);
  const [reviewFormProductId, setReviewFormProductId] = useState('');
  const [reviewFormName, setReviewFormName] = useState('');
  const [reviewFormTitle, setReviewFormTitle] = useState('');
  const [reviewFormRating, setReviewFormRating] = useState(5);
  const [reviewFormComment, setReviewFormComment] = useState('');
  const [reviewFormDate, setReviewFormDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [reviewFormStatus, setReviewFormStatus] = useState<ReviewStatus>('approved');
  const [reviewFormVerified, setReviewFormVerified] = useState(false);
  const [reviewFormPhotoUrls, setReviewFormPhotoUrls] = useState<string[]>([]);
  const [reviewFormUploadingPhoto, setReviewFormUploadingPhoto] = useState(false);
  const [reviewFormError, setReviewFormError] = useState<string | null>(null);
  const [reviewFormSaving, setReviewFormSaving] = useState(false);

  const [bulkRestockBusy, setBulkRestockBusy] = useState(false);
  const [bulkStockNotice, setBulkStockNotice] = useState<string | null>(null);
  const [teamAssigneeOptions, setTeamAssigneeOptions] = useState<string[]>([]);

  useEffect(() => {
    if (!adminToken || adminRole !== 'owner') {
      setTeamAssigneeOptions(adminMemberName ? [adminMemberName] : []);
      return;
    }
    let active = true;
    fetch('/api/admin/team', { headers: { Authorization: `Bearer ${adminToken}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.members)) return;
        const names = data.members
          .filter((m: { status?: string; name?: string; email?: string }) => m.status === 'active')
          .map((m: { name?: string; email?: string }) => String(m.name || m.email || '').trim())
          .filter(Boolean);
        setTeamAssigneeOptions(names);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [adminToken, adminRole, adminMemberName]);

  const openCreateReviewModal = () => {
    setEditingReview(null);
    setReviewFormProductId(hoodies[0]?.id || '');
    setReviewFormName('');
    setReviewFormTitle('');
    setReviewFormRating(5);
    setReviewFormComment('');
    setReviewFormDate(new Date().toISOString().slice(0, 10));
    setReviewFormStatus('approved');
    setReviewFormVerified(false);
    setReviewFormPhotoUrls([]);
    setReviewFormUploadingPhoto(false);
    setReviewFormError(null);
    setReviewModalOpen(true);
  };

  const openEditReviewModal = (rev: ProductReview) => {
    setEditingReview(rev);
    setReviewFormProductId(rev.productId);
    setReviewFormName(rev.customerName);
    setReviewFormTitle(rev.title || '');
    setReviewFormRating(rev.rating);
    setReviewFormComment(rev.comment);
    const iso = rev.createdAt && !Number.isNaN(Date.parse(rev.createdAt))
      ? new Date(rev.createdAt).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    setReviewFormDate(iso);
    setReviewFormStatus(rev.status);
    setReviewFormVerified(
      rev.verified === true ||
        (rev.verified === undefined && Boolean(rev.orderNumber && rev.orderNumber !== 'ADMIN'))
    );
    setReviewFormPhotoUrls(sanitizeReviewPhotoUrls(rev.photoUrls));
    setReviewFormUploadingPhoto(false);
    setReviewFormError(null);
    setReviewModalOpen(true);
  };

  const handleSaveReviewForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewFormError(null);
    if (!reviewFormProductId) {
      setReviewFormError('Please select a product.');
      return;
    }
    if (reviewFormName.trim().length < 2) {
      setReviewFormError('Customer name must be at least 2 characters.');
      return;
    }
    if (reviewFormComment.trim().length < 5) {
      setReviewFormError('Review text must be at least 5 characters.');
      return;
    }
    setReviewFormSaving(true);
    try {
      const createdAtIso = reviewFormDate
        ? new Date(`${reviewFormDate}T12:00:00Z`).toISOString()
        : new Date().toISOString();
      if (editingReview && onUpdateReview) {
        await onUpdateReview(editingReview.id, {
          productId: reviewFormProductId,
          customerName: reviewFormName.trim(),
          title: reviewFormTitle.trim(),
          rating: reviewFormRating,
          comment: reviewFormComment.trim(),
          photoUrls: reviewFormPhotoUrls,
          status: reviewFormStatus,
          verified: reviewFormVerified,
          createdAt: createdAtIso,
        });
      } else if (onCreateReview) {
        await onCreateReview({
          productId: reviewFormProductId,
          customerName: reviewFormName.trim(),
          title: reviewFormTitle.trim() || undefined,
          rating: reviewFormRating,
          comment: reviewFormComment.trim(),
          photoUrls: reviewFormPhotoUrls,
          status: reviewFormStatus,
          verified: reviewFormVerified,
          createdAt: createdAtIso,
        });
      }
      setReviewModalOpen(false);
    } catch (err) {
      setReviewFormError(err instanceof Error ? err.message : 'Could not save review.');
    } finally {
      setReviewFormSaving(false);
    }
  };

  // Quick Promo Voucher State (Dashboard)
  const [quickPromoCode, setQuickPromoCode] = useState(settings.promoCode);
  const [quickPromoPct, setQuickPromoPct] = useState(String(settings.promoDiscountPct));
  const [quickPromoActive, setQuickPromoActive] = useState(settings.promoActive);
  const [savingQuickPromo, setSavingQuickPromo] = useState(false);
  const [quickPromoSaved, setQuickPromoSaved] = useState(false);

  // Full Store Settings Form State (Settings Tab)
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('hero');
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedNotice, setSettingsSavedNotice] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [uploadingCampaignKey, setUploadingCampaignKey] = useState<string | null>(null);
  const [rewardsPreviewSubtotalPkr, setRewardsPreviewSubtotalPkr] = useState(9800);

  // Inline "+ Add Hero Article" Form State inside Hero Section Hoodies & Collections
  const [heroArticleOpen, setHeroArticleOpen] = useState(false);
  const [heroArtCollectionId, setHeroArtCollectionId] = useState(
    collections[0]?.id || 'col-daily-wear'
  );
  const [heroArtName, setHeroArtName] = useState('');
  const [heroArtCategory, setHeroArtCategory] = useState<HoodieCategory>('Heavyweight');
  const [heroArtPrice, setHeroArtPrice] = useState('9800');
  const [heroArtGsm, setHeroArtGsm] = useState('480');
  const [heroArtStock, setHeroArtStock] = useState('25');
  const [heroArtColor, setHeroArtColor] = useState('Chalk / Raw');
  const [heroArtImageUrl, setHeroArtImageUrl] = useState('');
  const [heroArtVideoUrl, setHeroArtVideoUrl] = useState('');
  const [heroArtDesc, setHeroArtDesc] = useState('');
  const [heroArtUploadingImg, setHeroArtUploadingImg] = useState(false);
  const [heroArtUploadingVid, setHeroArtUploadingVid] = useState(false);
  const [heroArtSaving, setHeroArtSaving] = useState(false);
  const [heroArtError, setHeroArtError] = useState<string | null>(null);
  const [heroArtSuccess, setHeroArtSuccess] = useState<string | null>(null);

  useEffect(() => {
    setQuickPromoCode(settings.promoCode);
    setQuickPromoPct(String(settings.promoDiscountPct));
    setQuickPromoActive(settings.promoActive);
    setSettingsForm(settings);
  }, [settings]);

  useEffect(() => {
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab(adminRole === 'owner' ? 'report' : 'products');
    }
  }, [adminRole, allowedTabs, activeTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const inviteToken = params.get('invite');
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const sbAccessToken = hashParams.get('access_token');
    const sbType = hashParams.get('type');

    if (inviteToken) {
      setInviteTokenParam(inviteToken);
      setSupabaseInviteAccessToken(null);
      setInviteCheckLoading(true);
      setInviteError(null);
      fetch(`/api/admin/manager/invite/validate?token=${encodeURIComponent(inviteToken)}`)
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Invalid invitation link.');
          }
          setInviteInfo({ email: data.email, name: data.name || 'Store Manager' });
          setInviteNameInput(data.name || 'Store Manager');
        })
        .catch((err) => {
          setInviteError(err instanceof Error ? err.message : 'Invalid invitation link.');
        })
        .finally(() => {
          setInviteCheckLoading(false);
        });
    } else if (sbAccessToken && (sbType === 'invite' || sbType === 'recovery' || sbType === 'signup')) {
      setSupabaseInviteAccessToken(sbAccessToken);
      setInviteTokenParam(null);
      setInviteInfo({ email: 'Invited Manager', name: 'Store Manager' });
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadAuthStatus = async () => {
      setAuthStatusLoading(true);
      try {
        const res = await fetch('/api/admin/auth/status');
        if (res.ok) {
          const data = await res.json();
          if (active) {
            setConfigured(Boolean(data.configured));
            if (typeof data.adminEmail === 'string' && data.adminEmail) {
              setAdminEmail(data.adminEmail);
            }
          }
        }
      } catch {
        // Keep defaults
      } finally {
        if (active) setAuthStatusLoading(false);
      }
    };
    void loadAuthStatus();
    return () => {
      active = false;
    };
  }, [adminToken]);

  const lowThreshold = settings.lowStockThreshold ?? 5;
  const hasAnyLowOrEmptySize = (prod: HoodieProduct): boolean =>
    prod.variants.some(
      (v) =>
        Array.isArray(v.sizeInventory) &&
        v.sizeInventory.some((s) => s.available && s.stock < lowThreshold)
    );

  const stats = useMemo(() => computeAdminStats(hoodies, orders), [hoodies, orders]);
  const lowStockHoodies = useMemo(
    () =>
      hoodies.filter(
        (h) =>
          getTotalProductStock(h) === 0 ||
          isLowStockProduct(getTotalProductStock(h), lowThreshold) ||
          hasAnyLowOrEmptySize(h)
      ),
    [hoodies, lowThreshold]
  );
  const totalInventoryUnits = useMemo(
    () => hoodies.reduce((sum, h) => sum + getTotalProductStock(h), 0),
    [hoodies]
  );

  const filteredHoodies = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return hoodies.filter((product) => {
      if (productCollectionFilter !== 'all' && product.collectionId !== productCollectionFilter) {
        return false;
      }
      if (productStatusFilter !== 'all' && (product.status || 'Active') !== productStatusFilter) {
        return false;
      }
      if (
        productStockFilter === 'low' &&
        !(
          getTotalProductStock(product) === 0 ||
          isLowStockProduct(getTotalProductStock(product), lowThreshold) ||
          hasAnyLowOrEmptySize(product)
        )
      ) {
        return false;
      }
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        product.slug.toLowerCase().includes(q) ||
        product.variants.some(
          (v) =>
            v.colorName.toLowerCase().includes(q) ||
            (v.sku && v.sku.toLowerCase().includes(q))
        )
      );
    });
  }, [hoodies, productSearch, productCollectionFilter, productStockFilter, productStatusFilter, lowThreshold]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (orderStatusFilter !== 'All' && order.status !== orderStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.customer.fullName.toLowerCase().includes(q) ||
        order.customer.phone.toLowerCase().includes(q) ||
        order.customer.city.toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const pendingReviewsCount = useMemo(
    () => reviews.filter((r) => r.status === 'pending').length,
    [reviews]
  );

  const filteredReviews = useMemo(() => {
    if (reviewFilter === 'all') return reviews;
    return reviews.filter((r) => r.status === reviewFilter);
  }, [reviews, reviewFilter]);

  const openAddProductForm = () => {
    setEditingProduct(null);
    setProductFormOpen(true);
  };

  const openEditProductForm = (product: HoodieProduct) => {
    setEditingProduct(product);
    setProductFormOpen(true);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const isManagerPortal = portalMode === 'manager';
    if (!isManagerPortal && !configured && passwordInput !== confirmPasswordInput) {
      setAuthError('Passcodes do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint =
        isManagerPortal || configured ? '/api/admin/auth/login' : '/api/admin/auth/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailInput.trim(),
          password: passwordInput,
          ...(isManagerPortal || configured ? { portal: portalMode } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setPasswordInput('');
      setConfirmPasswordInput('');
      if (!isManagerPortal) {
        setConfigured(true);
      }
      const resolvedRole: AdminRole = data.role === 'manager' ? 'manager' : 'owner';
      setActiveTab(resolvedRole === 'owner' ? 'report' : 'products');
      onAuthenticated({
        token: data.token,
        role: resolvedRole,
        email: data.email || emailInput.trim().toLowerCase(),
        name: data.name || (resolvedRole === 'owner' ? 'Store Owner' : 'Store Manager'),
      });
    } catch {
      setAuthError('Could not connect to server.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAcceptInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    if (invitePasswordInput.length < 8) {
      setInviteError('Password must be at least 8 characters long.');
      return;
    }
    if (invitePasswordInput !== inviteConfirmInput) {
      setInviteError('Passwords do not match.');
      return;
    }

    setInviteSubmitting(true);
    try {
      const res = await fetch('/api/admin/manager/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(inviteTokenParam ? { token: inviteTokenParam } : {}),
          ...(supabaseInviteAccessToken ? { supabaseAccessToken: supabaseInviteAccessToken } : {}),
          password: invitePasswordInput,
          name: inviteNameInput.trim() || 'Store Manager',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInviteError(data.error || 'Could not accept invitation.');
        return;
      }

      setInvitePasswordInput('');
      setInviteConfirmInput('');
      setInviteTokenParam(null);
      setSupabaseInviteAccessToken(null);
      setInviteInfo(null);
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/admin');
      }
      setActiveTab('products');
      onAuthenticated({
        token: data.token,
        role: 'manager',
        email: data.email,
        name: data.name || 'Store Manager',
      });
    } catch {
      setInviteError('Could not connect to server.');
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleSaveQuickPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQuickPromo(true);
    setQuickPromoSaved(false);
    try {
      await onUpdateSettings({
        promoCode: quickPromoCode.trim().toUpperCase() || 'ZORVIQUE15',
        promoDiscountPct: Math.max(0, Math.min(80, Number(quickPromoPct) || 0)),
        promoActive: quickPromoActive,
      });
      setQuickPromoSaved(true);
      window.setTimeout(() => setQuickPromoSaved(false), 2000);
    } finally {
      setSavingQuickPromo(false);
    }
  };

  const handleCampaignMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: keyof Pick<
      StoreSettings,
      | 'brandStatementImage1'
      | 'brandStatementImage2'
      | 'collectionCard1Image'
      | 'collectionCard2Image'
      | 'collectionCard3Image'
      | 'atelierMainImage'
      | 'atelierDetailImage'
    >
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadMedia) return;
    setSettingsError(null);
    setUploadingCampaignKey(field);
    try {
      const uploadedUrl = await onUploadMedia(file);
      setSettingsForm((prev) => ({ ...prev, [field]: uploadedUrl }));
      setSettingsSavedNotice('Image uploaded — click Save Store Settings to publish to storefront.');
      window.setTimeout(() => setSettingsSavedNotice(null), 3000);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Failed to upload campaign image.');
    } finally {
      setUploadingCampaignKey(null);
    }
  };

  const handleHeroArticleMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'video'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadMedia) return;
    setHeroArtError(null);
    if (kind === 'image') setHeroArtUploadingImg(true);
    else setHeroArtUploadingVid(true);
    try {
      const uploadedUrl = await onUploadMedia(file);
      if (kind === 'image') setHeroArtImageUrl(uploadedUrl);
      else setHeroArtVideoUrl(uploadedUrl);
    } catch (err) {
      setHeroArtError(err instanceof Error ? err.message : `Failed to upload ${kind}.`);
    } finally {
      if (kind === 'image') setHeroArtUploadingImg(false);
      else setHeroArtUploadingVid(false);
    }
  };

  const handleCreateHeroArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    setHeroArtError(null);
    setHeroArtSuccess(null);
    if (!heroArtName.trim() || Number(heroArtPrice) <= 0) {
      setHeroArtError('Enter an article name and valid PKR price.');
      return;
    }

    const targetCol =
      collections.find((c) => c.id === heroArtCollectionId) || collections[0];
    if (!targetCol) {
      setHeroArtError('Select a target Hero Section tab.');
      return;
    }

    setHeroArtSaving(true);
    try {
      const created = await onCreateProduct({
        name: heroArtName.trim(),
        category: heroArtCategory,
        collectionId: targetCol.id,
        pricePkr: Math.round(Number(heroArtPrice)),
        gsm: Math.round(Number(heroArtGsm)) || 480,
        stock: Math.max(0, Math.round(Number(heroArtStock) || 0)),
        featuredInHero: true,
        isNewArrival: true,
        isBestSeller: false,
        ...(heroArtVideoUrl.trim() ? { videoUrl: heroArtVideoUrl.trim() } : {}),
        shortDescription:
          heroArtDesc.trim() ||
          `A ${Number(heroArtGsm) || 480} GSM heavyweight hoodie knitted in Faisalabad.`,
        variants: [
          {
            id: `var-${Date.now().toString(36)}`,
            colorName: heroArtColor.trim() || 'Chalk / Raw',
            swatchHex: '#EDEBE4',
            imageUrl: heroArtImageUrl || CAMPAIGN_IMAGES.koraChalk,
          },
        ],
      });

      if (created && created.id) {
        await onUpdateCollection(targetCol.id, {
          name: targetCol.name,
          productId: created.id,
        });
      }

      setHeroArtSuccess(
        `Added "The ${heroArtName.trim()}" and assigned it to Hero tab "${targetCol.name}".`
      );
      setHeroArtName('');
      setHeroArtImageUrl('');
      setHeroArtVideoUrl('');
      setHeroArtDesc('');
      setHeroArticleOpen(false);
      window.setTimeout(() => setHeroArtSuccess(null), 4000);
    } catch (err) {
      setHeroArtError(err instanceof Error ? err.message : 'Failed to create hero article.');
    } finally {
      setHeroArtSaving(false);
    }
  };

  const resolvedRewardMilestones = useMemo(
    () => normalizeCartRewardMilestones(settingsForm.cartRewardMilestones, settingsForm),
    [settingsForm]
  );

  const syncMilestonesIntoSettings = (
    rawMilestones: CartRewardMilestone[],
    base: StoreSettings
  ): StoreSettings => {
    const normalized = normalizeCartRewardMilestones(rawMilestones, base);
    const lowestFreeShip = normalized.find(
      (m) => m.enabled && m.rewardType === 'free_shipping'
    );
    const firstDiscount = normalized.find(
      (m) =>
        m.enabled &&
        (m.rewardType === 'percentage_discount' || m.rewardType === 'fixed_discount')
    );
    const firstPctDiscount = normalized.find(
      (m) => m.enabled && m.rewardType === 'percentage_discount'
    );

    return {
      ...base,
      cartRewardMilestones: normalized,
      freeShippingThresholdPkr: lowestFreeShip
        ? lowestFreeShip.targetSubtotalPkr
        : base.freeShippingThresholdPkr,
      thresholdDiscountActive: Boolean(firstDiscount),
      thresholdDiscountMinSubtotalPkr: firstPctDiscount
        ? firstPctDiscount.targetSubtotalPkr
        : base.thresholdDiscountMinSubtotalPkr,
      thresholdDiscountPct: firstPctDiscount
        ? firstPctDiscount.discountPct ?? base.thresholdDiscountPct
        : base.thresholdDiscountPct,
      thresholdDiscountMaxPkr: firstPctDiscount
        ? firstPctDiscount.maxDiscountPkr ?? 0
        : base.thresholdDiscountMaxPkr,
      thresholdDiscountMessage:
        firstPctDiscount?.message ?? base.thresholdDiscountMessage,
    };
  };

  const updateRewardMilestone = (
    milestoneId: string,
    patch: Partial<CartRewardMilestone>
  ) => {
    setSettingsForm((prev) => {
      const current = normalizeCartRewardMilestones(prev.cartRewardMilestones, prev);
      const updated = current.map((m) => (m.id === milestoneId ? { ...m, ...patch } : m));
      return syncMilestonesIntoSettings(updated, prev);
    });
  };

  const handleAddRewardMilestone = () => {
    setSettingsForm((prev) => {
      const current = normalizeCartRewardMilestones(prev.cartRewardMilestones, prev);
      const highestTarget = current.reduce(
        (max, m) => Math.max(max, m.targetSubtotalPkr),
        10000
      );
      const nextTarget = highestTarget + 5000;
      const newMilestone: CartRewardMilestone = {
        id: `rw-${Date.now().toString(36)}`,
        enabled: true,
        targetSubtotalPkr: nextTarget,
        rewardType: 'percentage_discount',
        discountPct: 10,
        maxDiscountPkr: 0,
        title: '10% OFF',
        message: 'Congratulations! You unlocked {pct}% OFF automatically.',
        order: current.length,
      };
      return syncMilestonesIntoSettings([...current, newMilestone], prev);
    });
  };

  const handleDeleteRewardMilestone = (milestoneId: string) => {
    setSettingsForm((prev) => {
      const current = normalizeCartRewardMilestones(prev.cartRewardMilestones, prev);
      const filtered = current.filter((m) => m.id !== milestoneId);
      return syncMilestonesIntoSettings(filtered, prev);
    });
  };

  const handleMoveRewardMilestone = (milestoneId: string, direction: -1 | 1) => {
    setSettingsForm((prev) => {
      const current = normalizeCartRewardMilestones(prev.cartRewardMilestones, prev);
      const idx = current.findIndex((m) => m.id === milestoneId);
      const swapIdx = idx + direction;
      if (idx === -1 || swapIdx < 0 || swapIdx >= current.length) return prev;
      const reordered = [...current];
      const tempTarget = reordered[idx].targetSubtotalPkr;
      const targetOther = reordered[swapIdx].targetSubtotalPkr;
      // Swap display order indices (and if targets differ cleanly, preserve relative order or swap targets)
      reordered[idx] = {
        ...reordered[idx],
        order: swapIdx,
        targetSubtotalPkr: targetOther === tempTarget ? tempTarget : targetOther,
      };
      reordered[swapIdx] = {
        ...reordered[swapIdx],
        order: idx,
        targetSubtotalPkr: targetOther === tempTarget ? targetOther : tempTarget,
      };
      return syncMilestonesIntoSettings(reordered, prev);
    });
  };

  const handleLoadStarterRewards = () => {
    setSettingsForm((prev) => {
      const starter = buildDefaultCartRewardMilestones({
        ...prev,
        freeShippingThresholdPkr: prev.freeShippingThresholdPkr || 12000,
        thresholdDiscountActive: true,
        thresholdDiscountMinSubtotalPkr: 15000,
        thresholdDiscountPct: 10,
      }).map((m) => ({ ...m, enabled: true }));
      return {
        ...syncMilestonesIntoSettings(starter, prev),
        cartRewardsEnabled: true,
        cartRewardsRotatingMessagesEnabled: true,
      };
    });
  };

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError(null);
    setSettingsSavedNotice(null);
    if (
      !settingsForm.enableCod &&
      !settingsForm.enableJazzCash &&
      !settingsForm.enableEasypaisa
    ) {
      setSettingsError('At least one checkout payment method must remain enabled.');
      return;
    }
    setSavingSettings(true);
    try {
      await onUpdateSettings(settingsForm);
      setSettingsSavedNotice('All store settings saved and live on storefront.');
      window.setTimeout(() => setSettingsSavedNotice(null), 2600);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Failed to save store settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  if (!adminToken) {
    const isInviteFlow = Boolean(inviteTokenParam || supabaseInviteAccessToken);
    if (isInviteFlow) {
      return (
        <section
          aria-label="ZORVIQUE Manager Invitation Setup"
          className="w-full min-h-screen bg-[#0B0B0A] text-[#F5F5F2] flex flex-col justify-center px-5 py-12"
        >
          <div className="max-w-md w-full mx-auto bg-[#141413] rounded-3xl border border-[#262624] p-7 sm:p-9 shadow-2xl space-y-6">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setInviteTokenParam(null);
                  setSupabaseInviteAccessToken(null);
                  setInviteError(null);
                  if (typeof window !== 'undefined') {
                    window.history.replaceState({}, '', '/admin');
                  }
                }}
                className="inline-flex items-center gap-2 text-[12px] font-medium text-[#A1A19A] hover:text-[#FFFFFF] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Sign In Instead</span>
              </button>
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#FF7300]">
                Manager Invite
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#FF7300] text-[#0D0D0C] font-display font-extrabold text-lg">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#FFFFFF]">
                Accept Manager Invitation
              </h1>
              <p className="text-[13px] text-[#A1A19A] leading-relaxed">
                {inviteInfo?.email
                  ? `Set your personal password for ${inviteInfo.email} to activate your restricted Store Manager access.`
                  : 'Create your Manager password to activate Store Console access.'}
              </p>
            </div>

            {inviteCheckLoading ? (
              <div className="py-6 text-center text-[13px] text-[#A1A19A]">
                Verifying invitation link...
              </div>
            ) : inviteError && !inviteInfo ? (
              <div className="space-y-4">
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#3B1816] border border-[#991B1B]/60 text-[12px] text-[#FCA5A5]"
                >
                  {inviteError}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInviteTokenParam(null);
                    setSupabaseInviteAccessToken(null);
                    setInviteError(null);
                    if (typeof window !== 'undefined') {
                      window.history.replaceState({}, '', '/admin');
                    }
                  }}
                  className="w-full py-2.5 rounded-full bg-[#1C1C1A] border border-[#2D2D2A] text-[13px] font-semibold text-[#FFFFFF]"
                >
                  Return to Admin Sign In
                </button>
              </div>
            ) : (
              <form onSubmit={handleAcceptInviteSubmit} className="space-y-4">
                {inviteError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-[#3B1816] border border-[#991B1B]/60 text-[12px] text-[#FCA5A5]"
                  >
                    {inviteError}
                  </div>
                )}

                {inviteInfo?.email && (
                  <div>
                    <label className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5">
                      Invited Email
                    </label>
                    <input
                      type="email"
                      readOnly
                      value={inviteInfo.email}
                      className="w-full px-4 py-2.5 text-[14px] font-mono bg-[#181816] border border-[#2D2D2A] rounded-xl text-[#A1A19A]"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="invite-manager-name-input"
                    className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5"
                  >
                    Your Name
                  </label>
                  <input
                    id="invite-manager-name-input"
                    type="text"
                    required
                    value={inviteNameInput}
                    onChange={(e) => setInviteNameInput(e.target.value)}
                    placeholder="Store Manager"
                    className="w-full px-4 py-2.5 text-[14px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="invite-manager-password"
                    className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5"
                  >
                    Create Password (min 8 chars)
                  </label>
                  <input
                    id="invite-manager-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={invitePasswordInput}
                    onChange={(e) => setInvitePasswordInput(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Enter new password"
                    className="w-full px-4 py-2.5 text-[14px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="invite-manager-password-confirm"
                    className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="invite-manager-password-confirm"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={inviteConfirmInput}
                    onChange={(e) => setInviteConfirmInput(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Confirm password"
                    className="w-full px-4 py-2.5 text-[14px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={inviteSubmitting}
                  className="w-full py-3 rounded-full bg-[#FF7300] text-[#0D0D0C] text-[13px] font-bold hover:bg-[#FF851F] disabled:opacity-50 transition-colors"
                >
                  {inviteSubmitting ? 'Activating Account...' : 'Activate Manager Access'}
                </button>
              </form>
            )}
          </div>
        </section>
      );
    }

    const isManagerPortal = portalMode === 'manager';
    const isSetupMode = !isManagerPortal && !configured;

    return (
      <section
        aria-label={isManagerPortal ? 'ZORVIQUE Manager Sign In' : 'ZORVIQUE Admin Sign In'}
        className="w-full min-h-screen bg-[#0B0B0A] text-[#F5F5F2] flex flex-col justify-center px-5 py-12"
      >
        <div className="max-w-md w-full mx-auto bg-[#141413] rounded-3xl border border-[#262624] p-7 sm:p-9 shadow-2xl space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 text-[12px] font-medium text-[#A1A19A] hover:text-[#FFFFFF] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Storefront</span>
            </button>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#FF7300]">
              {isManagerPortal ? 'Manager Portal' : 'Store Console'}
            </span>
          </div>

          <div className="space-y-2.5">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#FF7300] text-[#0D0D0C] font-display font-extrabold text-lg">
              {isSetupMode ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#FFFFFF]">
              {isManagerPortal
                ? 'ZORVIQUE Manager Sign In'
                : isSetupMode
                  ? 'Claim ZORVIQUE Admin Access'
                  : 'ZORVIQUE Admin Sign In'}
            </h1>
            <p className="text-[13px] text-[#A1A19A] leading-relaxed">
              {isManagerPortal
                ? 'Sign in with your Store Manager email and password to manage product inventory, fulfill orders, and view reports.'
                : isSetupMode
                  ? 'One-time setup: enter your authorized Owner email and create a private passcode to manage products, hero hoodies, orders, and store settings.'
                  : 'Enter your Store Owner or Manager email and password to access the Store Console.'}
            </p>
          </div>

          {sessionNotice && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#3B1816] border border-[#991B1B]/60 text-[12px] text-[#FCA5A5]"
            >
              {sessionNotice}
            </div>
          )}

          {!isManagerPortal && authStatusLoading ? (
            <div className="py-6 text-center text-[13px] text-[#A1A19A]">
              Checking console access...
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#3B1816] border border-[#991B1B]/60 text-[12px] text-[#FCA5A5]"
                >
                  {authError}
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5"
                >
                  {isManagerPortal ? 'Manager Email' : 'Account Email'}
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  autoComplete="email"
                  placeholder={isManagerPortal ? 'tempmails47001@gmail.com' : 'Enter Owner or Manager email'}
                  className="w-full px-4 py-2.5 text-[14px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5"
                >
                  {isSetupMode ? 'Create Admin Passcode (min 8 chars)' : 'Password / Passcode'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isSetupMode ? 8 : 1}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                    placeholder={isManagerPortal ? 'Enter manager password' : 'Enter password'}
                    className="w-full pl-4 pr-11 py-2.5 text-[14px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide passcode' : 'Show passcode'}
                    aria-pressed={showPassword}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#A1A19A] hover:text-[#FFFFFF] hover:bg-[#2A2A27] transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={2} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={2} />
                    )}
                  </button>
                </div>
              </div>

              {isSetupMode && (
                <div>
                  <label
                    htmlFor="admin-password-confirm"
                    className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5"
                  >
                    Confirm Passcode
                  </label>
                  <div className="relative">
                    <input
                      id="admin-password-confirm"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Confirm passcode"
                      className="w-full pl-4 pr-11 py-2.5 text-[14px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword ? 'Hide confirm passcode' : 'Show confirm passcode'
                      }
                      aria-pressed={showConfirmPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#A1A19A] hover:text-[#FFFFFF] hover:bg-[#2A2A27] transition-colors"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" strokeWidth={2} />
                      ) : (
                        <Eye className="w-4 h-4" strokeWidth={2} />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 rounded-full bg-[#FF7300] text-[#0D0D0C] text-[13px] font-bold hover:bg-[#FF851F] disabled:bg-[#52524E] disabled:text-[#A1A19A] transition-colors"
              >
                {authSubmitting
                  ? 'Verifying...'
                  : isManagerPortal
                    ? 'Unlock Manager Console'
                    : isSetupMode
                      ? 'Set Passcode & Enter Studio'
                      : 'Unlock Admin Studio'}
              </button>

              {onSwitchPortal && !isManagerPortal && (
                <div className="pt-2 border-t border-[#222220] flex items-center justify-between text-[12px] text-[#8E8E87]">
                  <span>Store Manager account?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      onSwitchPortal('manager');
                    }}
                    className="font-mono text-[#FF9D4D] hover:text-[#FFFFFF] underline underline-offset-2"
                  >
                    Manager Login (/manager)
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="w-full min-h-screen bg-[#0B0B0A] text-[#F5F5F2] flex flex-col md:flex-row">
      {/* Clean Vertical Sidebar (Only 4 Core Navigation Buttons) */}
      <aside className="w-full md:w-64 bg-[#121211] border-b md:border-b-0 md:border-r border-[#242422] flex flex-col justify-between shrink-0">
        <div className="p-5 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FF7300] text-[#0D0D0C] font-display font-extrabold text-base flex items-center justify-center shrink-0">
                Z
              </div>
              <div>
                <span className="font-display text-[15px] font-bold tracking-[0.06em] text-[#FFFFFF] block leading-tight">
                  ZORVIQUE
                </span>
                <p className="text-[11px] text-[#8E8E87]">Store Console</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Open storefront"
              className="w-8 h-8 rounded-lg bg-[#1A1A18] border border-[#2B2B28] text-[#A1A19A] hover:text-[#FFFFFF] inline-flex items-center justify-center transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          <nav aria-label="Admin Navigation" className="space-y-1.5">
            {allowedTabs.map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-[13px] font-medium rounded-xl transition-colors ${
                    active
                      ? 'bg-[#FF7300] text-[#0D0D0C] font-semibold'
                      : 'text-[#B5B5AE] hover:bg-[#1C1C1A] hover:text-[#FFFFFF]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    {tab === 'marketing' && <Megaphone className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{TAB_LABELS[tab]}</span>
                  </span>
                  {tab === 'products' && lowStockHoodies.length > 0 && (
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-full ${
                        active
                          ? 'bg-[#0D0D0C]/20 text-[#0D0D0C]'
                          : 'bg-[#33240C] text-[#FCD34D] border border-[#92400E]/60'
                      }`}
                    >
                      {lowStockHoodies.length}
                    </span>
                  )}
                  {tab === 'reviews' && adminRole === 'owner' && pendingReviewsCount > 0 && (
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-full ${
                        active
                          ? 'bg-[#0D0D0C]/20 text-[#0D0D0C]'
                          : 'bg-[#271B10] text-[#FF9D4D] border border-[#4D3016]'
                      }`}
                    >
                      {pendingReviewsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-[#242422] space-y-3">
          <div className="px-1">
            <p className="text-[12px] font-semibold text-[#FFFFFF] truncate">
              {adminUserEmail || adminEmail}
            </p>
            <p className="text-[11px] text-[#FF7300]">
              {adminRole === 'owner'
                ? 'Store Admin (Owner)'
                : `${adminMemberName || 'Store Manager'} · Manager`}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] font-medium rounded-xl bg-[#271B10] text-[#FF9D4D] border border-[#4D3016] hover:bg-[#332314] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Storefront</span>
            </button>
            <button
              type="button"
              onClick={() => onSignOut()}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] font-medium rounded-xl bg-[#1A1A18] text-[#D4D4CE] border border-[#2C2C29] hover:bg-[#252522] hover:text-[#FFFFFF] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Console Bar */}
        <header className="h-16 px-6 md:px-10 border-b border-[#242422] bg-[#0B0B0A] flex items-center justify-between gap-4 shrink-0">
          <p className="text-[13px] text-[#A1A19A] font-medium">
            Zorvique <span className="text-[#52524E] mx-1">/</span>{' '}
            <span className="text-[#F5F5F2]">{TAB_LABELS[activeTab]}</span>
            {adminRole === 'manager' && (
              <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-[#1C1C1A] text-[#FF9D4D] border border-[#2D2D2A]">
                Manager Access
              </span>
            )}
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium rounded-full bg-[#161614] text-[#F5F5F2] border border-[#2B2B28] hover:border-[#44443F] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Store</span>
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={async () => {
                setSyncing(true);
                try {
                  await onSyncStore();
                } finally {
                  setSyncing(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium rounded-full bg-[#161614] text-[#F5F5F2] border border-[#2B2B28] hover:border-[#44443F] disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing' : 'Sync'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 md:p-10 max-w-[1320px] w-full mx-auto overflow-y-auto space-y-8">
          {/* Report Tab (Owner & Manager Sales & Order Reports) */}
          {activeTab === 'report' && allowedTabs.includes('report') && (
            <AdminSalesReportView
              orders={orders}
              products={hoodies}
              onOpenOrdersWithFilter={(status) => {
                setOrderStatusFilter(status);
                setActiveTab('orders');
              }}
              onSelectOrder={(order) => setSelectedOrderDetail(order)}
            />
          )}

          {/* Dashboard Tab (Owner Only) */}
          {activeTab === 'dashboard' && adminRole === 'owner' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[12px] text-[#A1A19A]">Total Sales Revenue</p>
                    <span className="w-8 h-8 rounded-xl bg-[#FF7300] text-[#0D0D0C] inline-flex items-center justify-center">
                      <Wallet className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF] tabular-nums">
                    {formatPKR(stats.totalRevenuePkr)}
                  </p>
                  <p className="text-[12px] text-[#8E8E87]">Across {stats.totalOrders} orders</p>
                </div>

                <div className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[12px] text-[#A1A19A]">Active Orders</p>
                    <span className="w-8 h-8 rounded-xl bg-[#271B10] text-[#FF7300] border border-[#4D3016] inline-flex items-center justify-center">
                      <ShoppingBag className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF] tabular-nums">
                    {stats.pendingOrders}
                  </p>
                  <p className="text-[12px] text-[#8E8E87]">Pending &amp; confirmed dispatch</p>
                </div>

                <div className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[12px] text-[#A1A19A]">Subscribers &amp; Contacts</p>
                    <span className="w-8 h-8 rounded-xl bg-[#1F1F1D] text-[#D4D4CE] border border-[#2E2E2A] inline-flex items-center justify-center">
                      <Users className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF] tabular-nums">
                    {subscribers.length}
                  </p>
                  <p className="text-[12px] text-[#8E8E87]">Inner circle newsletter signups</p>
                </div>

                <div className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[12px] text-[#A1A19A]">Stock &amp; Inventory</p>
                    <span className="w-8 h-8 rounded-xl bg-[#33240C] text-[#FCD34D] border border-[#92400E]/60 inline-flex items-center justify-center">
                      <AlertTriangle className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF] tabular-nums">
                    {totalInventoryUnits}
                  </p>
                  <p className="text-[12px] text-[#8E8E87]">
                    {stats.totalSkus} SKUs ·{' '}
                    <span className={lowStockHoodies.length > 0 ? 'text-[#FCD34D] font-medium' : ''}>
                      {lowStockHoodies.length} stock alert{lowStockHoodies.length === 1 ? '' : 's'}
                    </span>
                  </p>
                </div>
              </div>

              <CustomerGrowthChart
                adminToken={adminToken}
                ordersCount={orders.length}
                onSessionExpired={() =>
                  onSignOut('Your session expired or was revoked. Please sign in again.')
                }
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left: Low Stock & Recent Orders Snapshot */}
                <div className="lg:col-span-7 bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                        Store Activity &amp; Inventory Watch
                      </h2>
                      <p className="text-[12px] text-[#8E8E87]">
                        Live overview of low-stock hoodies/sizes (&lt;{lowThreshold} units) and recent customer orders
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('products')}
                      className="px-3.5 py-1.5 text-[12px] font-medium rounded-full bg-[#1C1C1A] text-[#F5F5F2] border border-[#2D2D2A] hover:border-[#FF7300] transition-colors"
                    >
                      Manage Products
                    </button>
                  </div>

                  {lowStockHoodies.length > 0 && (
                    <div className="rounded-xl bg-[#241A0C] border border-[#92400E]/50 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-[12px] font-semibold text-[#FCD34D]">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>Low / Out-of-Stock Size Warning (&lt;{lowThreshold} units)</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {lowStockHoodies.map((h) => (
                          <span
                            key={h.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#141413] text-[#FDE68A] border border-[#92400E]/50"
                          >
                            {h.name}: {getTotalProductStock(h)} total
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {orders.slice(0, 4).map((order) => (
                      <div
                        key={order.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1A1A18] border border-[#262624]"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#FFFFFF] truncate">
                            {order.orderNumber} · {order.customer.fullName}
                          </p>
                          <p className="text-[11px] text-[#8E8E87]">
                            {order.customer.city} · {order.customer.paymentMethod}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-[13px] font-semibold text-[#FFFFFF] tabular-nums">
                            {formatPKR(order.totalPkr)}
                          </p>
                          <span className="text-[11px] font-mono text-[#FF9D4D]">{order.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Quick Promo Voucher (Matching Reference Console) */}
                <form
                  onSubmit={handleSaveQuickPromo}
                  className="lg:col-span-5 bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-4 self-start"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                        Quick Promo Voucher
                      </h2>
                      <p className="text-[12px] text-[#8E8E87]">
                        Activate a live checkout discount code
                      </p>
                    </div>
                    <Tag className="w-4 h-4 text-[#FF7300]" />
                  </div>

                  <div>
                    <label
                      htmlFor="dash-promo-code"
                      className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5"
                    >
                      Promo Code
                    </label>
                    <input
                      id="dash-promo-code"
                      type="text"
                      value={quickPromoCode}
                      onChange={(e) => setQuickPromoCode(e.target.value.toUpperCase())}
                      placeholder="ZORVIQUE15"
                      className="w-full px-3.5 py-2.5 text-[13px] font-mono uppercase bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="dash-promo-pct"
                        className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5"
                      >
                        Discount %
                      </label>
                      <input
                        id="dash-promo-pct"
                        type="number"
                        min={0}
                        max={80}
                        value={quickPromoPct}
                        onChange={(e) => setQuickPromoPct(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div className="flex flex-col justify-end">
                      <button
                        type="button"
                        onClick={() => setQuickPromoActive((prev) => !prev)}
                        aria-pressed={quickPromoActive}
                        className={`w-full py-2.5 px-3 text-[12px] font-semibold rounded-xl border transition-colors ${
                          quickPromoActive
                            ? 'bg-[#0E3323] text-[#6EE7B7] border-[#065F46]'
                            : 'bg-[#1C1C1A] text-[#A1A19A] border-[#2D2D2A]'
                        }`}
                      >
                        {quickPromoActive ? 'Promo Active' : 'Promo Paused'}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    {quickPromoSaved ? (
                      <span className="text-[12px] text-[#6EE7B7]">Updated checkout promo</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveTab('settings')}
                        className="text-[12px] text-[#A1A19A] hover:text-[#FFFFFF] underline underline-offset-4"
                      >
                        All Store Settings
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={savingQuickPromo}
                      className="px-5 py-2 text-[12px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
                    >
                      {savingQuickPromo ? 'Saving...' : 'Save Voucher'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Products Tab */}
          {activeTab === 'products' && (
            <div className="space-y-6">
              {/* Top Action Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <h1 className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF] tracking-tight">
                      Products Inventory
                    </h1>
                    {lowStockHoodies.length > 0 && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#33240C] text-[#FCD34D] border border-[#92400E]/60">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {lowStockHoodies.length} stock alerts (&lt;{lowThreshold})
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-[#FF9D4D] mt-1 font-mono tabular-nums">
                    {hoodies.length} SKUs · {totalInventoryUnits} Total Units
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    productFormOpen ? setProductFormOpen(false) : openAddProductForm()
                  }
                  className="inline-flex items-center gap-2 px-5 py-3 text-[13px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] transition-colors self-start sm:self-auto"
                >
                  {productFormOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>{productFormOpen ? 'Close Form' : 'Add New Hoodie SKU'}</span>
                </button>
              </div>

              {/* Add / Edit Hoodie Form Panel */}
              <AdminProductFormModal
                open={productFormOpen}
                editingProduct={editingProduct}
                allProducts={hoodies}
                collections={collections}
                lowStockThreshold={lowThreshold}
                onClose={() => {
                  setProductFormOpen(false);
                  setEditingProduct(null);
                }}
                onCreateProduct={onCreateProduct}
                onUpdateProduct={onUpdateProduct}
                onUploadMedia={onUploadMedia}
              />

              {/* Search & Filter Toolbar + Bulk Inventory Actions */}
              <div className="space-y-3">
                <div className="bg-[#141413] rounded-2xl border border-[#262624] p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#8E8E87] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search by name, SKU, category, or colorway..."
                      className="w-full pl-10 pr-4 py-2 text-[13px] bg-[#1C1C1A] border border-[#2B2B28] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
                    />
                  </div>
                  <select
                    aria-label="Filter by stock status"
                    value={productStockFilter}
                    onChange={(e) => setProductStockFilter(e.target.value as 'all' | 'low')}
                    className="px-3.5 py-2 text-[13px] bg-[#1C1C1A] border border-[#2B2B28] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                  >
                    <option value="all">All Stock Levels</option>
                    <option value="low">Low / Out-of-Stock (&lt;{lowThreshold})</option>
                  </select>
                  <select
                    aria-label="Filter by product status"
                    value={productStatusFilter}
                    onChange={(e) =>
                      setProductStatusFilter(
                        e.target.value as 'all' | 'Active' | 'Draft' | 'Archived'
                      )
                    }
                    className="px-3.5 py-2 text-[13px] bg-[#1C1C1A] border border-[#2B2B28] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                  >
                    <option value="all">All Statuses</option>
                    <option value="Active">Active</option>
                    <option value="Draft">Draft</option>
                    <option value="Archived">Archived</option>
                  </select>
                  <select
                    aria-label="Filter by collection"
                    value={productCollectionFilter}
                    onChange={(e) => setProductCollectionFilter(e.target.value)}
                    className="px-3.5 py-2 text-[13px] bg-[#1C1C1A] border border-[#2B2B28] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                  >
                    <option value="all">All Collections</option>
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Bulk Inventory Operations Bar */}
                <div
                  data-testid="admin-bulk-inventory-bar"
                  className="bg-[#141413] rounded-2xl border border-[#262624] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="font-mono uppercase tracking-wider text-[#8E8E87]">
                      Bulk Inventory
                    </span>
                    {bulkStockNotice && (
                      <span className="text-[#6EE7B7] font-mono text-[11px]">
                        · {bulkStockNotice}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onBulkUpdateStock && (
                      <button
                        type="button"
                        disabled={bulkRestockBusy || lowStockHoodies.length === 0}
                        onClick={async () => {
                          setBulkRestockBusy(true);
                          setBulkStockNotice(null);
                          try {
                            await onBulkUpdateStock(
                              lowStockHoodies.map((h) => ({ productId: h.id, delta: 5 }))
                            );
                            setBulkStockNotice(
                              `Restocked ${lowStockHoodies.length} low-stock SKU(s) (+5 units)`
                            );
                          } catch (err) {
                            setBulkStockNotice(
                              err instanceof Error ? err.message : 'Bulk restock failed.'
                            );
                          } finally {
                            setBulkRestockBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-semibold rounded-full bg-[#271B10] text-[#FF9D4D] border border-[#FF7300]/50 hover:bg-[#FF7300] hover:text-[#0D0D0C] disabled:opacity-45 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {bulkRestockBusy
                            ? 'Restocking...'
                            : `Restock Low Stock (+5 · ${lowStockHoodies.length})`}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const rows = [
                          ['ID', 'Name', 'Category', 'Status', 'Price_PKR', 'Total_Stock'],
                          ...hoodies.map((p) => [
                            p.id,
                            `"${String(p.name || '').replace(/"/g, '""')}"`,
                            p.category,
                            p.status || 'Active',
                            String(p.pricePkr),
                            String(getTotalProductStock(p)),
                          ]),
                        ];
                        const csv = rows.map((r) => r.join(',')).join('\n');
                        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement('a');
                        link.href = url;
                        link.download = 'zorvique-inventory.csv';
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        URL.revokeObjectURL(url);
                        setBulkStockNotice(`Exported ${hoodies.length} SKUs to CSV`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-semibold rounded-full bg-[#1C1C1A] text-[#F5F5F2] border border-[#2D2D2A] hover:border-[#FF7300] transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Inventory CSV</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Dark Product Cards Grid (Adaptive natural aspect masonry + <5 Warning Badges) */}
              <MasonryProductGrid
                items={filteredHoodies}
                getKey={(product) => product.id}
                cols={{ base: 1, md: 2, lg: 2, xl: 3 }}
                gapClassName="gap-5"
                renderItem={(product) => (
                  <AdminProductCard
                    product={product}
                    collections={collections}
                    lowStockThreshold={lowThreshold}
                    onSave={async (pricePkr, stock, collectionId) => {
                      const currentTotal = getTotalProductStock(product);
                      const updates: Partial<HoodieProduct> = {
                        pricePkr,
                        stock,
                        collectionId,
                      };
                      if (
                        hasVariantLevelStock(product) &&
                        stock !== currentTotal &&
                        product.variants.length > 0
                      ) {
                        const def = getDefaultVariant(product) || product.variants[0];
                        const diff = stock - currentTotal;
                        const nextVariants = product.variants.map((v) => {
                          if (v.id !== def.id) return v;
                          if (hasVariantSizeInventory(v)) {
                            const updatedSizeInv = v.sizeInventory!.map((s, idx) =>
                              idx === 0 && s.available
                                ? { ...s, stock: Math.max(0, s.stock + diff) }
                                : s
                            );
                            const vStock = updatedSizeInv.reduce(
                              (sum, s) => (s.available ? sum + s.stock : sum),
                              0
                            );
                            return { ...v, sizeInventory: updatedSizeInv, stock: vStock };
                          }
                          return { ...v, stock: Math.max(0, (v.stock ?? 0) + diff) };
                        });
                        updates.variants = nextVariants;
                        updates.stock = getTotalProductStock({ ...product, variants: nextVariants });
                      }
                      await onUpdateProduct(product.id, updates);
                    }}
                    onEdit={() => openEditProductForm(product)}
                    onDelete={() => onDeleteProduct(product.id)}
                  />
                )}
              />
            </div>
          )}

          {/* Orders Tab */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF]">
                    Orders Management
                  </h1>
                  <p className="text-[13px] text-[#8E8E87] mt-1 font-mono tabular-nums">
                    {orders.length} total orders · {stats.pendingOrders} awaiting dispatch
                    {stats.cancelledOrders > 0 ? ` · ${stats.cancelledOrders} cancelled` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(['All', ...ORDER_STATUSES] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setOrderStatusFilter(status)}
                      className={`px-3.5 py-1.5 text-[12px] font-medium rounded-full border transition-colors ${
                        orderStatusFilter === status
                          ? 'bg-[#FF7300] text-[#0D0D0C] border-[#FF7300] font-semibold'
                          : 'bg-[#141413] text-[#A1A19A] border-[#262624] hover:text-[#FFFFFF]'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#141413] rounded-2xl border border-[#262624] overflow-hidden">
                <div className="p-4 border-b border-[#242422] flex items-center gap-3">
                  <Search className="w-4 h-4 text-[#8E8E87]" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order #, customer name, phone, or city..."
                    className="w-full bg-transparent text-[13px] text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none"
                  />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#242422] text-[11px] font-mono uppercase text-[#8E8E87]">
                        <th className="py-3.5 px-6">Order ID</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">City</th>
                        <th className="py-3.5 px-4">Payment</th>
                        <th className="py-3.5 px-4">Total</th>
                        <th className="py-3.5 px-6">Status &amp; Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#242422] text-[13px]">
                      {filteredOrders.map((order) => {
                        const whatsappUrl = buildAdminOrderWhatsAppUrl(
                          order.customer.phone,
                          order.orderNumber,
                          renderOrderWhatsAppMessage(order, settings)
                        );
                        return (
                          <tr key={order.id} className="hover:bg-[#1A1A18]">
                            <td className="py-3.5 px-6 font-mono font-semibold text-[#FFFFFF]">
                              <button
                                type="button"
                                onClick={() => setSelectedOrderDetail(order)}
                                className="hover:text-[#FF9D4D] underline underline-offset-4 decoration-[#44443F] text-left"
                              >
                                {order.orderNumber}
                              </button>
                              {order.assignedTo && (
                                <span className="block mt-1 text-[10px] font-mono text-[#FF9D4D]">
                                  Assignee: {order.assignedTo}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-medium text-[#FFFFFF]">{order.customer.fullName}</p>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                <span className="text-[11px] text-[#A1A19A] font-mono">
                                  {order.customer.phone}
                                </span>
                                <a
                                  href={whatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Contact ${order.customer.fullName} on WhatsApp about ${order.orderNumber}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#25D366] text-[#0B1410] hover:bg-[#20BD5A] transition-colors"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>WhatsApp</span>
                                </a>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-[#D4D4CE]">{order.customer.city}</td>
                            <td className="py-3.5 px-4 text-[#D4D4CE]">
                              <span>{order.customer.paymentMethod}</span>
                              {order.promoCode && (
                                <span className="ml-2 px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#271B10] text-[#FF9D4D]">
                                  {order.promoCode}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-[#FFFFFF]">
                              {formatPKR(order.totalPkr)}
                            </td>
                            <td className="py-3.5 px-6">
                              <div className="flex items-center gap-2">
                                {adminRole === 'owner' || adminRole === 'manager' ? (
                                  <>
                                    <label htmlFor={`status-${order.id}`} className="sr-only">
                                      Status for {order.orderNumber}
                                    </label>
                                    <select
                                      id={`status-${order.id}`}
                                      value={order.status}
                                      disabled={order.status === 'Cancelled'}
                                      onChange={(e) =>
                                        void onUpdateOrderStatus(order.id, e.target.value as OrderStatus)
                                      }
                                      className={`px-3 py-1.5 text-[12px] font-medium border rounded-lg focus:outline-none focus:border-[#FF7300] ${
                                        order.status === 'Cancelled'
                                          ? 'bg-[#3B1816]/60 border-[#991B1B]/60 text-[#FCA5A5] cursor-not-allowed'
                                          : 'bg-[#1C1C1A] border-[#2D2D2A] text-[#FFFFFF]'
                                      }`}
                                    >
                                      {ORDER_STATUSES.map((st) => (
                                        <option key={st} value={st}>
                                          {st}
                                        </option>
                                      ))}
                                    </select>
                                  </>
                                ) : (
                                  <span
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-mono border ${
                                      order.status === 'Cancelled'
                                        ? 'bg-[#3B1816]/60 border-[#991B1B]/60 text-[#FCA5A5]'
                                        : 'bg-[#271B10] border-[#4D3016] text-[#FF9D4D]'
                                    }`}
                                  >
                                    {order.status}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setSelectedOrderDetail(order)}
                                  className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-[#1C1C1A] text-[#D4D4CE] border border-[#2D2D2A] hover:text-[#FFFFFF] hover:border-[#44443F] transition-colors"
                                >
                                  Details
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Reviews Moderation Tab (Owner Only) */}
          {activeTab === 'reviews' && adminRole === 'owner' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF]">
                    Customer Reviews
                  </h1>
                  <p className="text-[13px] text-[#8E8E87] mt-1 font-mono tabular-nums">
                    {reviews.length} total · {pendingReviewsCount} pending moderation
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'pending', label: 'Pending' },
                      { id: 'approved', label: 'Approved' },
                      { id: 'rejected', label: 'Rejected' },
                    ] as const
                  ).map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setReviewFilter(filter.id)}
                      className={`px-3.5 py-1.5 text-[12px] font-medium rounded-full border transition-colors ${
                        reviewFilter === filter.id
                          ? 'bg-[#FF7300] text-[#0D0D0C] border-[#FF7300] font-semibold'
                          : 'bg-[#141413] text-[#A1A19A] border-[#262624] hover:text-[#FFFFFF]'
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                  {onCreateReview && (
                    <button
                      type="button"
                      data-testid="admin-add-review-button"
                      onClick={openCreateReviewModal}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px] font-bold rounded-full bg-[#FFFFFF] text-[#0D0D0C] hover:bg-[#EFEFEA] transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Review</span>
                    </button>
                  )}
                </div>
              </div>

              {filteredReviews.length === 0 ? (
                <div className="bg-[#141413] rounded-2xl border border-[#262624] p-10 text-center space-y-2">
                  <Star className="w-7 h-7 text-[#8E8E87] mx-auto" />
                  <p className="font-display text-base font-semibold text-[#FFFFFF]">
                    No reviews in this view
                  </p>
                  <p className="text-[13px] text-[#8E8E87]">
                    Verified buyer reviews submitted from Order Confirmation appear here for approval, or add a review manually above.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {filteredReviews.map((rev) => {
                    const busy = moderatingReviewId === rev.id;
                    const isVerified =
                      rev.verified === true ||
                      (rev.verified === undefined &&
                        Boolean(rev.orderNumber && rev.orderNumber !== 'ADMIN'));
                    return (
                      <article
                        key={rev.id}
                        data-testid={`admin-review-card-${rev.id}`}
                        className="bg-[#141413] rounded-2xl border border-[#262624] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#1C1C1A] border border-[#2D2D2A] text-[#FFFFFF]">
                              {rev.orderNumber}
                            </span>
                            {isVerified && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-[#FFFFFF] text-[#0D0D0C]">
                                <Check className="w-2.5 h-2.5" strokeWidth={3} />
                                Verified
                              </span>
                            )}
                            <span
                              className={`text-[11px] font-mono uppercase px-2.5 py-0.5 rounded-full border ${
                                rev.status === 'approved'
                                  ? 'bg-[#0E3323] text-[#6EE7B7] border-[#065F46]'
                                  : rev.status === 'rejected'
                                    ? 'bg-[#3B1816] text-[#FCA5A5] border-[#991B1B]/60'
                                    : 'bg-[#33240C] text-[#FCD34D] border-[#92400E]/60'
                              }`}
                            >
                              {rev.status}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-[#FF7300]">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-3.5 h-3.5 ${
                                    i < rev.rating ? 'fill-current' : 'text-[#363632]'
                                  }`}
                                />
                              ))}
                            </span>
                          </div>
                          <div>
                            <p className="text-[14px] font-semibold text-[#FFFFFF]">
                              {rev.productName}
                              {rev.colorName || rev.size
                                ? ` · ${[rev.colorName, rev.size].filter(Boolean).join(', ')}`
                                : ''}
                            </p>
                            <p className="text-[12px] text-[#A1A19A]">
                              By {rev.customerName} · {new Date(rev.createdAt).toLocaleDateString('en-GB')}
                            </p>
                          </div>
                          {rev.title && (
                            <p className="text-[13px] font-semibold text-[#F5F5F2]">
                              {rev.title}
                            </p>
                          )}
                          <p className="text-[13px] text-[#D4D4CE] leading-relaxed">
                            “{rev.comment}”
                          </p>
                          {sanitizeReviewPhotoUrls(rev.photoUrls).length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {sanitizeReviewPhotoUrls(rev.photoUrls).map((pUrl, pIdx) => (
                                <SafeImage
                                  key={`${rev.id}-adm-p-${pIdx}`}
                                  src={pUrl}
                                  alt={`Review photo ${pIdx + 1}`}
                                  className="w-12 h-12 rounded-lg object-cover border border-[#2D2D2A]"
                                />
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {onUpdateReview && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openEditReviewModal(rev)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold rounded-full bg-[#1C1C1A] text-[#FFFFFF] border border-[#2D2D2A] hover:border-[#44443F] disabled:opacity-50 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                          )}
                          {rev.status !== 'approved' && onModerateReview && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setModeratingReviewId(rev.id);
                                try {
                                  await onModerateReview(rev.id, 'approved');
                                } finally {
                                  setModeratingReviewId(null);
                                }
                              }}
                              className="px-4 py-2 text-[12px] font-bold rounded-full bg-[#0E3323] text-[#6EE7B7] border border-[#065F46] hover:bg-[#144731] disabled:opacity-50 transition-colors"
                            >
                              Approve
                            </button>
                          )}
                          {rev.status !== 'rejected' && onModerateReview && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setModeratingReviewId(rev.id);
                                try {
                                  await onModerateReview(rev.id, 'rejected');
                                } finally {
                                  setModeratingReviewId(null);
                                }
                              }}
                              className="px-4 py-2 text-[12px] font-semibold rounded-full bg-[#1C1C1A] text-[#D4D4CE] border border-[#2D2D2A] hover:border-[#44443F] disabled:opacity-50 transition-colors"
                            >
                              Reject
                            </button>
                          )}
                          {onDeleteReview && (
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Delete review by ${rev.customerName}`}
                              onClick={async () => {
                                setModeratingReviewId(rev.id);
                                try {
                                  await onDeleteReview(rev.id);
                                } finally {
                                  setModeratingReviewId(null);
                                }
                              }}
                              className="p-2 rounded-full bg-[#3B1816]/60 text-[#FCA5A5] border border-[#991B1B]/60 hover:bg-[#3B1816] disabled:opacity-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Marketing & Conversion Tab (Owner Only) */}
          {activeTab === 'marketing' && adminRole === 'owner' && (
            <AdminMarketingView
              adminToken={adminToken}
              settings={settings}
              hoodies={hoodies}
              onUpdateSettings={onUpdateSettings}
              onUploadMedia={onUploadMedia}
              onSessionExpired={() =>
                onSignOut('Your session expired or was revoked. Please sign in again.')
              }
            />
          )}

          {/* Team Management Tab (Owner Only) */}
          {activeTab === 'team' && adminRole === 'owner' && (
            <AdminTeamManagementView
              adminToken={adminToken}
              ownerEmail={adminEmail}
              onSessionExpired={() =>
                onSignOut('Your session expired or was revoked. Please sign in again.')
              }
            />
          )}

          {/* Settings Tab: Shopify-Style Full Storefront Control (Owner Only) */}
          {activeTab === 'settings' && adminRole === 'owner' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF]">
                    Store Settings &amp; Full Website Control
                  </h1>
                  <p className="text-[13px] text-[#8E8E87] mt-1">
                    Manage Hero hoodies &amp; articles, homepage visibility, campaign media, shipping, payments, promos, and subscribers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsForm(DEFAULT_STORE_SETTINGS)}
                  className="text-[12px] text-[#A1A19A] hover:text-[#FFFFFF] underline underline-offset-4 self-start md:self-auto"
                >
                  Reset Defaults
                </button>
              </div>

              {/* Shopify-style Settings Category Sub-Navigation */}
              <div
                role="tablist"
                aria-label="Store Settings Categories"
                className="flex items-center gap-2 overflow-x-auto pb-1"
              >
                {SETTINGS_SECTIONS.map((sec) => {
                  const active = settingsSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSettingsSection(sec.id)}
                      className={`px-4 py-2 text-[12px] font-semibold rounded-full border whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[#FF7300] text-[#0D0D0C] border-[#FF7300]'
                          : 'bg-[#141413] text-[#B5B5AE] border-[#262624] hover:border-[#44443F] hover:text-[#FFFFFF]'
                      }`}
                    >
                      {sec.label}
                    </button>
                  );
                })}
              </div>

              {settingsError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#3B1816] border border-[#991B1B]/60 text-[12px] text-[#FCA5A5]"
                >
                  {settingsError}
                </div>
              )}
              {settingsSavedNotice && (
                <div className="p-3 rounded-xl bg-[#0E3323] border border-[#065F46] text-[12px] text-[#6EE7B7] inline-flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>{settingsSavedNotice}</span>
                </div>
              )}

              {/* Section 1: Hero & Storefront */}
              {settingsSection === 'hero' && (
                <div className="space-y-6">
                  {/* Hero Section Hoodies & Collections + Add Hero Article */}
                  <div className="bg-[#141413] rounded-2xl border border-[#262624] overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#242422] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Layers className="w-4 h-4 text-[#FF7300]" />
                          <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                            Hero Section Hoodies &amp; Collections
                          </h2>
                        </div>
                        <p className="text-[12px] text-[#8E8E87] mt-0.5">
                          Only hoodies selected here or marked Hero Eligible appear in the storefront Hero section.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setHeroArtError(null);
                          setHeroArticleOpen((prev) => !prev);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] transition-colors self-start sm:self-auto"
                      >
                        {heroArticleOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>{heroArticleOpen ? 'Close Article Form' : 'Add Hero Article'}</span>
                      </button>
                    </div>

                    {heroArtSuccess && (
                      <div className="mx-6 mt-4 p-3 rounded-xl bg-[#0E3323] border border-[#065F46] text-[12px] text-[#6EE7B7] inline-flex items-center gap-2">
                        <Check className="w-4 h-4" />
                        <span>{heroArtSuccess}</span>
                      </div>
                    )}

                    {/* Inline "+ Add Hero Article" Form with Photo & Video Upload */}
                    {heroArticleOpen && (
                      <form
                        onSubmit={handleCreateHeroArticle}
                        className="p-6 bg-[#181816] border-b border-[#262624] space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-[15px] font-bold text-[#FFFFFF]">
                            New Hero Section Article (Creates Hoodie &amp; Assigns to Hero Tab)
                          </h3>
                        </div>

                        {heroArtError && (
                          <div
                            role="alert"
                            className="p-3 rounded-xl bg-[#3B1816] border border-[#991B1B]/60 text-[12px] text-[#FCA5A5]"
                          >
                            {heroArtError}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                          <div>
                            <label htmlFor="hero-art-name" className="block text-[11px] font-medium text-[#D4D4CE] mb-1">
                              Article Name
                            </label>
                            <input
                              id="hero-art-name"
                              type="text"
                              value={heroArtName}
                              onChange={(e) => setHeroArtName(e.target.value)}
                              placeholder="e.g. Obsidian 520"
                              className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                            />
                          </div>
                          <div>
                            <label htmlFor="hero-art-col" className="block text-[11px] font-medium text-[#D4D4CE] mb-1">
                              Assign to Hero Tab
                            </label>
                            <select
                              id="hero-art-col"
                              value={heroArtCollectionId}
                              onChange={(e) => setHeroArtCollectionId(e.target.value)}
                              className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                            >
                              {collections.map((c, idx) => (
                                <option key={c.id} value={c.id}>
                                  0{idx + 1} · {c.name} ({c.heroWord})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="hero-art-cat" className="block text-[11px] font-medium text-[#D4D4CE] mb-1">
                              Category
                            </label>
                            <select
                              id="hero-art-cat"
                              value={heroArtCategory}
                              onChange={(e) => setHeroArtCategory(e.target.value as HoodieCategory)}
                              className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                            >
                              {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="hero-art-color" className="block text-[11px] font-medium text-[#D4D4CE] mb-1">
                              Colorway
                            </label>
                            <input
                              id="hero-art-color"
                              type="text"
                              value={heroArtColor}
                              onChange={(e) => setHeroArtColor(e.target.value)}
                              className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          <div>
                            <label htmlFor="hero-art-price" className="block text-[11px] font-medium text-[#D4D4CE] mb-1">
                              Price (PKR)
                            </label>
                            <input
                              id="hero-art-price"
                              type="number"
                              min={500}
                              value={heroArtPrice}
                              onChange={(e) => setHeroArtPrice(e.target.value)}
                              className="w-full px-3 py-2 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                            />
                          </div>
                          <div>
                            <label htmlFor="hero-art-gsm" className="block text-[11px] font-medium text-[#D4D4CE] mb-1">
                              Fleece GSM
                            </label>
                            <input
                              id="hero-art-gsm"
                              type="number"
                              min={250}
                              max={700}
                              value={heroArtGsm}
                              onChange={(e) => setHeroArtGsm(e.target.value)}
                              className="w-full px-3 py-2 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                            />
                          </div>
                          <div>
                            <label htmlFor="hero-art-stock" className="block text-[11px] font-medium text-[#D4D4CE] mb-1">
                              Stock Units
                            </label>
                            <input
                              id="hero-art-stock"
                              type="number"
                              min={0}
                              value={heroArtStock}
                              onChange={(e) => setHeroArtStock(e.target.value)}
                              className="w-full px-3 py-2 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="p-3.5 rounded-xl bg-[#141413] border border-[#262624] space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[12px] font-medium text-[#FFFFFF]">
                                Hero Article Photo
                              </span>
                              <label
                                htmlFor="hero-art-photo-upload"
                                className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] cursor-pointer"
                              >
                                <ImagePlus className="w-3.5 h-3.5" />
                                <span>{heroArtUploadingImg ? 'Uploading...' : 'Upload Photo'}</span>
                              </label>
                              <input
                                id="hero-art-photo-upload"
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleHeroArticleMediaUpload(e, 'image')}
                                className="sr-only"
                              />
                            </div>
                            <input
                              type="text"
                              value={heroArtImageUrl}
                              onChange={(e) => setHeroArtImageUrl(e.target.value)}
                              placeholder="Or paste photo URL..."
                              className="w-full px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                            />
                            {heroArtImageUrl && (
                              <div className="w-fit max-w-[112px] rounded-lg overflow-hidden border border-[#2D2D2A] bg-[#0B0B0A]">
                                <SafeImage
                                  src={heroArtImageUrl}
                                  alt="Hero article preview"
                                  className="h-20 w-auto max-w-full block"
                                />
                              </div>
                            )}
                          </div>

                          <div className="p-3.5 rounded-xl bg-[#141413] border border-[#262624] space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[12px] font-medium text-[#FFFFFF]">
                                Hero Article Video (Optional)
                              </span>
                              <label
                                htmlFor="hero-art-video-upload"
                                className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-full bg-[#242422] text-[#FFFFFF] border border-[#363632] hover:border-[#FF7300] cursor-pointer"
                              >
                                <Video className="w-3.5 h-3.5" />
                                <span>{heroArtUploadingVid ? 'Uploading...' : 'Upload Video'}</span>
                              </label>
                              <input
                                id="hero-art-video-upload"
                                type="file"
                                accept="video/mp4,video/webm,video/quicktime"
                                onChange={(e) => handleHeroArticleMediaUpload(e, 'video')}
                                className="sr-only"
                              />
                            </div>
                            <input
                              type="text"
                              value={heroArtVideoUrl}
                              onChange={(e) => setHeroArtVideoUrl(e.target.value)}
                              placeholder="Or paste MP4/WebM video URL..."
                              className="w-full px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                          <div className="flex-1">
                            <label htmlFor="hero-art-desc" className="block text-[11px] font-medium text-[#D4D4CE] mb-1">
                              Short Description
                            </label>
                            <input
                              id="hero-art-desc"
                              type="text"
                              value={heroArtDesc}
                              onChange={(e) => setHeroArtDesc(e.target.value)}
                              placeholder="Optional quick fit & fleece summary..."
                              className="w-full px-3 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={heroArtSaving || heroArtUploadingImg || heroArtUploadingVid}
                            className="px-6 py-2.5 text-[12px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 transition-colors shrink-0"
                          >
                            {heroArtSaving ? 'Publishing to Hero...' : 'Publish & Set as Hero'}
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="divide-y divide-[#242422]">
                      {collections.map((collection, index) => (
                        <AdminCollectionRow
                          key={collection.id}
                          index={index}
                          collection={collection}
                          hoodies={hoodies}
                          onSave={onUpdateCollection}
                          onUploadMedia={onUploadMedia}
                          onUpdateProduct={onUpdateProduct}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Brand Name, Announcement Bar & Hero Copy */}
                  <form
                    onSubmit={handleSaveStoreSettings}
                    className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-5"
                  >
                    <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                      Brand, Announcement Bar &amp; Hero Copy
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="set-brand-name" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                          Store Brand Name
                        </label>
                        <input
                          id="set-brand-name"
                          type="text"
                          value={settingsForm.brandName}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, brandName: e.target.value }))
                          }
                          className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                        />
                      </div>

                      <div className="flex flex-col justify-end">
                        <label className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] cursor-pointer">
                          <span className="text-[12px] font-medium text-[#D4D4CE]">
                            Show Top Announcement Bar
                          </span>
                          <input
                            type="checkbox"
                            checked={
                              settingsForm.announcementActive &&
                              (settingsForm.announcementBar?.enabled ?? settingsForm.announcementActive)
                            }
                            onChange={(e) => {
                              const nextEnabled = e.target.checked;
                              setSettingsForm((s) => {
                                const baseBar = normalizeAnnouncementBarSettings(
                                  s.announcementBar,
                                  nextEnabled,
                                  s.announcementText
                                );
                                return {
                                  ...s,
                                  announcementActive: nextEnabled,
                                  announcementBar: {
                                    ...baseBar,
                                    enabled: nextEnabled,
                                    visible: true,
                                  },
                                };
                              });
                            }}
                            className="accent-[#FF7300]"
                          />
                        </label>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="set-announce-text" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Announcement Bar Banner Text
                      </label>
                      <input
                        id="set-announce-text"
                        type="text"
                        value={settingsForm.announcementText}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, announcementText: e.target.value }))
                        }
                        placeholder="Free nationwide shipping on orders over PKR 15,000..."
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label htmlFor="set-hero-l1" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                          Hero Origin Line 1
                        </label>
                        <input
                          id="set-hero-l1"
                          type="text"
                          value={settingsForm.heroOriginLine1}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, heroOriginLine1: e.target.value }))
                          }
                          className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                        />
                      </div>
                      <div>
                        <label htmlFor="set-hero-l2" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                          Hero Origin Line 2
                        </label>
                        <input
                          id="set-hero-l2"
                          type="text"
                          value={settingsForm.heroOriginLine2}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, heroOriginLine2: e.target.value }))
                          }
                          className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                        />
                      </div>
                      <div className="flex flex-col justify-end">
                        <label className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] cursor-pointer">
                          <span className="text-[12px] font-medium text-[#D4D4CE]">
                            Hero Auto-Cycle Showcase
                          </span>
                          <input
                            type="checkbox"
                            checked={settingsForm.heroAutoRotate}
                            onChange={(e) =>
                              setSettingsForm((s) => ({
                                ...s,
                                heroAutoRotate: e.target.checked,
                              }))
                            }
                            className="accent-[#FF7300]"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="px-6 py-2.5 text-[13px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
                      >
                        {savingSettings ? 'Saving Settings...' : 'Save Store Settings'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Section 2: Homepage Sections Visibility, Copy & Featured Products */}
              {settingsSection === 'sections' && (
                <form
                  onSubmit={handleSaveStoreSettings}
                  className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-6"
                >
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                      Homepage Sections, Visibility &amp; Editorial Copy
                    </h2>
                    <p className="text-[12px] text-[#8E8E87] mt-0.5">
                      Show or hide any storefront section, edit headlines, and assign featured hoodies.
                    </p>
                  </div>

                  {/* Section Visibility Toggles */}
                  <div className="space-y-2">
                    <p className="text-[12px] font-medium text-[#D4D4CE]">
                      Storefront Section Visibility
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {(
                        [
                          { key: 'showBrandStatement', label: 'Brand Statement Banner' },
                          { key: 'showNewArrivals', label: 'New Arrivals Grid' },
                          { key: 'showCollectionsCampaign', label: 'Collections & Worn All Day' },
                          { key: 'showCraftBreakdown', label: 'Craft & GSM Breakdown' },
                          { key: 'showInstagramFeed', label: 'Instagram Community Feed' },
                          { key: 'showBestSellers', label: 'Best Sellers Row' },
                          { key: 'showAtelierSection', label: 'Faisalabad Atelier Story' },
                          { key: 'showWhatsappHelpline', label: 'Floating WhatsApp Helpline' },
                        ] as const
                      ).map((toggle) => {
                        const enabled = settingsForm[toggle.key];
                        return (
                          <button
                            key={toggle.key}
                            type="button"
                            onClick={() =>
                              setSettingsForm((s) => ({ ...s, [toggle.key]: !s[toggle.key] }))
                            }
                            className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-colors ${
                              enabled
                                ? 'bg-[#1F1A14] border-[#FF7300]/70 text-[#FFFFFF]'
                                : 'bg-[#1A1A18] border-[#2B2B28] text-[#8E8E87]'
                            }`}
                          >
                            <span className="text-[12px] font-medium">{toggle.label}</span>
                            <span
                              className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full ${
                                enabled
                                  ? 'bg-[#FF7300] text-[#0D0D0C] font-bold'
                                  : 'bg-[#262624] text-[#8E8E87]'
                              }`}
                            >
                              {enabled ? 'Visible' : 'Hidden'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Featured Product Assignments */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="set-craft-prod" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Craft Breakdown Featured Hoodie
                      </label>
                      <select
                        id="set-craft-prod"
                        value={settingsForm.craftFeaturedProductId}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            craftFeaturedProductId: e.target.value,
                          }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      >
                        {hoodies.map((h) => (
                          <option key={h.id} value={h.id}>
                            The {h.name} ({[formatProductWeight(h), formatPKR(h.pricePkr)].filter(Boolean).join(' · ')})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="set-worn-prod" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Worn All Day Campaign Hoodie
                      </label>
                      <select
                        id="set-worn-prod"
                        value={settingsForm.wornAllDayProductId}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            wornAllDayProductId: e.target.value,
                          }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      >
                        {hoodies.map((h) => (
                          <option key={h.id} value={h.id}>
                            The {h.name} ({[formatProductWeight(h), formatPKR(h.pricePkr)].filter(Boolean).join(' · ')})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Subtitles & Story Copy */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="set-new-sub" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        New Arrivals Subtitle
                      </label>
                      <input
                        id="set-new-sub"
                        type="text"
                        value={settingsForm.newArrivalsSubtitle}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, newArrivalsSubtitle: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-col-sub" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Explore Collections Subtitle
                      </label>
                      <input
                        id="set-col-sub"
                        type="text"
                        value={settingsForm.exploreCollectionsSubtitle}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            exploreCollectionsSubtitle: e.target.value,
                          }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-worn-sub" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Worn All Day Subtitle
                      </label>
                      <input
                        id="set-worn-sub"
                        type="text"
                        value={settingsForm.wornAllDaySubtitle}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, wornAllDaySubtitle: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-best-sub" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Best Sellers Subtitle
                      </label>
                      <input
                        id="set-best-sub"
                        type="text"
                        value={settingsForm.bestSellersSubtitle}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, bestSellersSubtitle: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="set-atelier-story" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                      Faisalabad Atelier Story Paragraph
                    </label>
                    <textarea
                      id="set-atelier-story"
                      rows={3}
                      value={settingsForm.atelierStory}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, atelierStory: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="px-6 py-2.5 text-[13px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
                    >
                      {savingSettings ? 'Saving Settings...' : 'Save Store Settings'}
                    </button>
                  </div>
                </form>
              )}

              {/* Section 3: Campaign & Editorial Media Uploads */}
              {settingsSection === 'media' && (
                <form
                  onSubmit={handleSaveStoreSettings}
                  className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-6"
                >
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                      Homepage Campaign &amp; Atelier Images
                    </h2>
                    <p className="text-[12px] text-[#8E8E87] mt-0.5">
                      Upload new photography for the Brand Statement, Explore Collections cards, and Faisalabad Atelier sections.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {(
                      [
                        { field: 'brandStatementImage1', label: 'Brand Statement · Left Portrait' },
                        { field: 'brandStatementImage2', label: 'Brand Statement · Right Detail' },
                        { field: 'collectionCard1Image', label: 'Collection Card 1 · Heavyweight' },
                        { field: 'collectionCard2Image', label: 'Collection Card 2 · Oversized' },
                        { field: 'collectionCard3Image', label: 'Collection Card 3 · Zip-Up' },
                        { field: 'atelierMainImage', label: 'Atelier · Main Portrait' },
                        { field: 'atelierDetailImage', label: 'Atelier · Fabric Detail' },
                      ] as const
                    ).map((slot) => (
                      <div
                        key={slot.field}
                        className="p-4 rounded-xl bg-[#1A1A18] border border-[#262624] space-y-3"
                      >
                        <div className="w-fit max-w-full mx-auto rounded-lg overflow-hidden bg-[#141413] border border-[#2D2D2A]">
                          <SafeImage
                            src={settingsForm[slot.field]}
                            alt={slot.label}
                            className="block w-auto max-w-full h-auto max-h-60"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-medium text-[#FFFFFF] truncate">
                            {slot.label}
                          </span>
                          <label
                            htmlFor={`upload-${slot.field}`}
                            className="inline-flex items-center gap-1 px-3 py-1 text-[11px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] cursor-pointer shrink-0"
                          >
                            <ImagePlus className="w-3 h-3" />
                            <span>
                              {uploadingCampaignKey === slot.field ? 'Uploading...' : 'Upload'}
                            </span>
                          </label>
                          <input
                            id={`upload-${slot.field}`}
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleCampaignMediaUpload(e, slot.field)}
                            className="sr-only"
                          />
                        </div>
                        <input
                          type="text"
                          value={settingsForm[slot.field]}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, [slot.field]: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-[11px] font-mono bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#D4D4CE]"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="px-6 py-2.5 text-[13px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
                    >
                      {savingSettings ? 'Saving Settings...' : 'Save Campaign Media'}
                    </button>
                  </div>
                </form>
              )}

              {/* Section 4: Shipping & Delivery */}
              {settingsSection === 'shipping' && (
                <form
                  onSubmit={handleSaveStoreSettings}
                  className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-5"
                >
                  <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                    Shipping Rates, Threshold &amp; Returns
                  </h2>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="set-free-ship" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Free Shipping Over (PKR)
                      </label>
                      <input
                        id="set-free-ship"
                        type="number"
                        min={0}
                        value={settingsForm.freeShippingThresholdPkr}
                        onChange={(e) => {
                          const nextVal = Math.max(0, Number(e.target.value) || 0);
                          setSettingsForm((s) => {
                            const current = normalizeCartRewardMilestones(
                              s.cartRewardMilestones,
                              s
                            );
                            const freeShipIdx = current.findIndex(
                              (m) => m.rewardType === 'free_shipping'
                            );
                            const nextMilestones =
                              freeShipIdx >= 0
                                ? current.map((m, idx) =>
                                    idx === freeShipIdx
                                      ? {
                                          ...m,
                                          targetSubtotalPkr: Math.max(1, nextVal || 1),
                                          enabled: nextVal > 0 ? m.enabled : false,
                                        }
                                      : m
                                  )
                                : nextVal > 0
                                  ? [
                                      {
                                        id: 'rw-free-shipping',
                                        enabled: true,
                                        targetSubtotalPkr: nextVal,
                                        rewardType: 'free_shipping' as const,
                                        title: 'FREE SHIPPING',
                                        message:
                                          'Free Nationwide Delivery unlocked across Pakistan.',
                                        order: 0,
                                      },
                                      ...current,
                                    ]
                                  : current;
                            return {
                              ...s,
                              freeShippingThresholdPkr: nextVal,
                              cartRewardMilestones: normalizeCartRewardMilestones(
                                nextMilestones,
                                { ...s, freeShippingThresholdPkr: nextVal }
                              ),
                            };
                          });
                        }}
                        className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-ship-fee" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Standard Delivery Fee (PKR)
                      </label>
                      <input
                        id="set-ship-fee"
                        type="number"
                        min={0}
                        value={settingsForm.standardShippingPkr}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            standardShippingPkr: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-delivery-est" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Checkout Delivery Estimate Line
                      </label>
                      <input
                        id="set-delivery-est"
                        type="text"
                        value={settingsForm.deliveryEstimateText}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, deliveryEstimateText: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-return-policy" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Return &amp; Exchange Policy Badge
                      </label>
                      <input
                        id="set-return-policy"
                        type="text"
                        value={settingsForm.returnPolicyText}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, returnPolicyText: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-low-stock" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Low Stock Alert Threshold (Units per Size)
                      </label>
                      <input
                        id="set-low-stock"
                        type="number"
                        min={1}
                        max={100}
                        value={settingsForm.lowStockThreshold ?? 5}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            lowStockThreshold: Math.max(1, Math.min(100, Number(e.target.value) || 5)),
                          }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="px-6 py-2.5 text-[13px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
                    >
                      {savingSettings ? 'Saving Settings...' : 'Save Shipping Settings'}
                    </button>
                  </div>
                </form>
              )}

              {/* Section 5: Cart Rewards & Promotions */}
              {settingsSection === 'rewards' && (
                <form onSubmit={handleSaveStoreSettings} className="space-y-6">
                  {/* Master Controls + Interactive Live Preview */}
                  <div className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <Gift className="w-4 h-4 text-[#FF7300]" />
                          <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                            Cart Rewards &amp; Promotions
                          </h2>
                        </div>
                        <p className="text-[12px] text-[#8E8E87] mt-0.5 max-w-2xl">
                          Configure multi-tier shopping cart incentives (Free Shipping, Percentage Off, or Fixed PKR Off). Free shipping combines with discounts, while discount tiers never stack—customers automatically receive the single highest saving.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-pressed={settingsForm.cartRewardsEnabled !== false}
                          onClick={() =>
                            setSettingsForm((s) => ({
                              ...s,
                              cartRewardsEnabled: s.cartRewardsEnabled === false,
                            }))
                          }
                          className={`px-4 py-2 text-[12px] font-semibold rounded-full border transition-colors ${
                            settingsForm.cartRewardsEnabled !== false
                              ? 'bg-[#0E3323] text-[#6EE7B7] border-[#065F46]'
                              : 'bg-[#1C1C1A] text-[#A1A19A] border-[#2D2D2A]'
                          }`}
                        >
                          {settingsForm.cartRewardsEnabled !== false
                            ? 'Rewards System Enabled'
                            : 'Rewards System Disabled'}
                        </button>

                        <button
                          type="button"
                          aria-pressed={settingsForm.cartRewardsRotatingMessagesEnabled !== false}
                          onClick={() =>
                            setSettingsForm((s) => ({
                              ...s,
                              cartRewardsRotatingMessagesEnabled:
                                s.cartRewardsRotatingMessagesEnabled === false,
                            }))
                          }
                          className={`px-4 py-2 text-[12px] font-semibold rounded-full border transition-colors ${
                            settingsForm.cartRewardsRotatingMessagesEnabled !== false
                              ? 'bg-[#271B10] text-[#FF9D4D] border-[#FF7300]'
                              : 'bg-[#1C1C1A] text-[#A1A19A] border-[#2D2D2A]'
                          }`}
                        >
                          {settingsForm.cartRewardsRotatingMessagesEnabled !== false
                            ? 'Rotating Prompts On'
                            : 'Rotating Prompts Off'}
                        </button>
                      </div>
                    </div>

                    {/* Interactive Live Customer Cart Bar Preview */}
                    <div className="rounded-2xl bg-[#1A1A18] border border-[#2D2D2A] p-4 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-[#FF7300]" />
                          <span className="text-[12px] font-semibold text-[#FFFFFF]">
                            Live Shopping Bag Preview
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[0, 9800, 12000, 15000, 20000, 25000].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setRewardsPreviewSubtotalPkr(amt)}
                              className={`px-2.5 py-1 text-[10px] font-mono rounded-full border transition-colors ${
                                rewardsPreviewSubtotalPkr === amt
                                  ? 'bg-[#FF7300] text-[#0D0D0C] border-[#FF7300] font-bold'
                                  : 'bg-[#141413] text-[#B5B5AE] border-[#2D2D2A] hover:border-[#555550]'
                              }`}
                            >
                              {amt === 0 ? 'PKR 0' : `${amt / 1000}k`}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <label
                          htmlFor="admin-rewards-preview-slider"
                          className="text-[11px] text-[#A1A19A] shrink-0"
                        >
                          Test Subtotal:
                        </label>
                        <input
                          id="admin-rewards-preview-slider"
                          type="range"
                          min={0}
                          max={35000}
                          step={200}
                          value={rewardsPreviewSubtotalPkr}
                          onChange={(e) => setRewardsPreviewSubtotalPkr(Number(e.target.value))}
                          className="flex-1 accent-[#FF7300] cursor-pointer"
                        />
                        <span className="font-mono text-[12px] font-semibold text-[#FFFFFF] w-24 text-right">
                          {formatPKR(rewardsPreviewSubtotalPkr)}
                        </span>
                      </div>

                      <div
                        data-testid="admin-rewards-live-preview"
                        className="max-w-md mx-auto rounded-2xl overflow-hidden border border-[#2D2D2A] bg-[#F7F7F5] shadow-lg"
                      >
                        <CartRewardsProgress
                          subtotalPkr={rewardsPreviewSubtotalPkr}
                          settings={settingsForm}
                          previewMode
                        />
                      </div>
                    </div>
                  </div>

                  {/* Configurable Milestones List */}
                  <div className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-bold text-[#FFFFFF]">
                          Reward Milestones ({resolvedRewardMilestones.length})
                        </h3>
                        <p className="text-[12px] text-[#8E8E87] mt-0.5">
                          Milestones sort automatically from lowest to highest target subtotal. Add as many tiers as needed.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleLoadStarterRewards}
                          className="px-3.5 py-2 text-[11px] font-semibold rounded-full bg-[#1C1C1A] border border-[#2D2D2A] text-[#D4D4CE] hover:border-[#FF7300] hover:text-[#FFFFFF] transition-colors"
                        >
                          Load 3-Tier Starter (12k / 15k / 20k)
                        </button>
                        <button
                          type="button"
                          onClick={handleAddRewardMilestone}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Milestone</span>
                        </button>
                      </div>
                    </div>

                    {resolvedRewardMilestones.length === 0 ? (
                      <div className="p-6 rounded-xl bg-[#1A1A18] border border-dashed border-[#333330] text-center space-y-2">
                        <p className="text-[13px] text-[#D4D4CE]">
                          No reward milestones configured yet.
                        </p>
                        <p className="text-[11px] text-[#8E8E87]">
                          Click “Add Milestone” or “Load 3-Tier Starter” above to configure Free Shipping and automatic order discounts.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {resolvedRewardMilestones.map((milestone, idx) => {
                          const shortLabel = formatRewardShortLabel(milestone);
                          return (
                            <div
                              key={milestone.id}
                              data-testid={`admin-milestone-card-${milestone.id}`}
                              className={`p-4 rounded-xl border transition-colors space-y-4 ${
                                milestone.enabled
                                  ? 'bg-[#191917] border-[#2F2F2B]'
                                  : 'bg-[#141412] border-[#242422] opacity-75'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#262624]">
                                <div className="flex items-center gap-2.5">
                                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] px-2.5 py-1 rounded-full bg-[#242422] text-[#D4D4CE]">
                                    Tier {idx + 1}
                                  </span>
                                  <span className="text-[13px] font-bold text-[#FFFFFF]">
                                    {shortLabel}
                                  </span>
                                  <span className="font-mono text-[11px] text-[#FF9D4D]">
                                    at {formatPKR(milestone.targetSubtotalPkr)}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    aria-label={`Move tier ${idx + 1} up`}
                                    disabled={idx === 0}
                                    onClick={() => handleMoveRewardMilestone(milestone.id, -1)}
                                    className="p-1.5 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A] text-[#B5B5AE] hover:text-[#FFFFFF] disabled:opacity-35 transition-colors"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Move tier ${idx + 1} down`}
                                    disabled={idx === resolvedRewardMilestones.length - 1}
                                    onClick={() => handleMoveRewardMilestone(milestone.id, 1)}
                                    className="p-1.5 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A] text-[#B5B5AE] hover:text-[#FFFFFF] disabled:opacity-35 transition-colors"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-pressed={milestone.enabled}
                                    onClick={() =>
                                      updateRewardMilestone(milestone.id, {
                                        enabled: !milestone.enabled,
                                      })
                                    }
                                    className={`px-3 py-1 text-[11px] font-semibold rounded-full border transition-colors ${
                                      milestone.enabled
                                        ? 'bg-[#0E3323] text-[#6EE7B7] border-[#065F46]'
                                        : 'bg-[#1C1C1A] text-[#8E8E87] border-[#2D2D2A]'
                                    }`}
                                  >
                                    {milestone.enabled ? 'Enabled' : 'Disabled'}
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete tier ${idx + 1}`}
                                    onClick={() => handleDeleteRewardMilestone(milestone.id)}
                                    className="p-1.5 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A] text-[#A1A19A] hover:text-[#FCA5A5] hover:border-[#7F1D1D] transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                                <div>
                                  <label
                                    htmlFor={`rw-target-${milestone.id}`}
                                    className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                                  >
                                    Target Subtotal (PKR)
                                  </label>
                                  <input
                                    id={`rw-target-${milestone.id}`}
                                    type="number"
                                    min={1}
                                    value={milestone.targetSubtotalPkr}
                                    onChange={(e) =>
                                      updateRewardMilestone(milestone.id, {
                                        targetSubtotalPkr: Math.max(
                                          1,
                                          Math.round(Number(e.target.value) || 1)
                                        ),
                                      })
                                    }
                                    className="w-full px-3 py-2 text-[12px] font-mono bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                                  />
                                </div>

                                <div>
                                  <label
                                    htmlFor={`rw-type-${milestone.id}`}
                                    className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                                  >
                                    Reward Type
                                  </label>
                                  <select
                                    id={`rw-type-${milestone.id}`}
                                    value={milestone.rewardType}
                                    onChange={(e) => {
                                      const nextType = e.target.value as CartRewardType;
                                      if (nextType === 'free_shipping') {
                                        updateRewardMilestone(milestone.id, {
                                          rewardType: 'free_shipping',
                                          title: 'FREE SHIPPING',
                                          message:
                                            'Free Nationwide Delivery unlocked across Pakistan.',
                                        });
                                      } else if (nextType === 'percentage_discount') {
                                        const pct = milestone.discountPct || 10;
                                        updateRewardMilestone(milestone.id, {
                                          rewardType: 'percentage_discount',
                                          discountPct: pct,
                                          title: `${pct}% OFF`,
                                          message:
                                            'Congratulations! You unlocked {pct}% OFF automatically.',
                                        });
                                      } else {
                                        const amt =
                                          milestone.discountAmountPkr !== undefined
                                            ? Math.max(0, milestone.discountAmountPkr)
                                            : 1500;
                                        updateRewardMilestone(milestone.id, {
                                          rewardType: 'fixed_discount',
                                          discountAmountPkr: amt,
                                          title: `${formatPKR(amt)} OFF`,
                                          message:
                                            'Congratulations! {amount} OFF unlocked automatically.',
                                        });
                                      }
                                    }}
                                    className="w-full px-3 py-2 text-[12px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                                  >
                                    <option value="free_shipping">Free Shipping</option>
                                    <option value="percentage_discount">Percentage Discount (%)</option>
                                    <option value="fixed_discount">Fixed Amount Discount (PKR)</option>
                                  </select>
                                </div>

                                {milestone.rewardType === 'percentage_discount' && (
                                  <>
                                    <div>
                                      <label
                                        htmlFor={`rw-pct-${milestone.id}`}
                                        className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                                      >
                                        Discount (%)
                                      </label>
                                      <input
                                        id={`rw-pct-${milestone.id}`}
                                        type="number"
                                        min={1}
                                        max={80}
                                        value={milestone.discountPct ?? 10}
                                        onChange={(e) => {
                                          const pct = Math.max(
                                            1,
                                            Math.min(80, Math.round(Number(e.target.value) || 1))
                                          );
                                          const autoOldTitle = `${milestone.discountPct ?? 10}% OFF`;
                                          updateRewardMilestone(milestone.id, {
                                            discountPct: pct,
                                            ...(milestone.title === autoOldTitle || !milestone.title
                                              ? { title: `${pct}% OFF` }
                                              : {}),
                                          });
                                        }}
                                        className="w-full px-3 py-2 text-[12px] font-mono bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                                      />
                                    </div>
                                    <div>
                                      <label
                                        htmlFor={`rw-cap-${milestone.id}`}
                                        className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                                      >
                                        Max Cap (PKR, 0 = none)
                                      </label>
                                      <input
                                        id={`rw-cap-${milestone.id}`}
                                        type="number"
                                        min={0}
                                        value={milestone.maxDiscountPkr ?? 0}
                                        onChange={(e) =>
                                          updateRewardMilestone(milestone.id, {
                                            maxDiscountPkr: Math.max(
                                              0,
                                              Math.round(Number(e.target.value) || 0)
                                            ),
                                          })
                                        }
                                        className="w-full px-3 py-2 text-[12px] font-mono bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                                      />
                                    </div>
                                  </>
                                )}

                                {milestone.rewardType === 'fixed_discount' && (
                                  <div>
                                    <label
                                      htmlFor={`rw-fixed-${milestone.id}`}
                                      className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                                    >
                                      Fixed Discount (PKR)
                                    </label>
                                    <input
                                      id={`rw-fixed-${milestone.id}`}
                                      type="number"
                                      min={0}
                                      value={milestone.discountAmountPkr ?? 0}
                                      onChange={(e) => {
                                        const rawVal = e.target.value;
                                        const parsed =
                                          rawVal.trim() === '' ? 0 : Math.round(Number(rawVal));
                                        const amt = Number.isFinite(parsed)
                                          ? Math.max(0, parsed)
                                          : 0;
                                        const prevAmt = milestone.discountAmountPkr ?? 0;
                                        const autoOldTitle = `${formatPKR(prevAmt)} OFF`;
                                        const autoDefaultTitle = `${formatPKR(1500)} OFF`;
                                        updateRewardMilestone(milestone.id, {
                                          discountAmountPkr: amt,
                                          ...(milestone.title === autoOldTitle ||
                                          milestone.title === autoDefaultTitle ||
                                          !milestone.title
                                            ? { title: `${formatPKR(amt)} OFF` }
                                            : {}),
                                        });
                                      }}
                                      className="w-full px-3 py-2 text-[12px] font-mono bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                                    />
                                  </div>
                                )}

                                <div>
                                  <label
                                    htmlFor={`rw-title-${milestone.id}`}
                                    className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                                  >
                                    Display Badge Title
                                  </label>
                                  <input
                                    id={`rw-title-${milestone.id}`}
                                    type="text"
                                    maxLength={36}
                                    value={milestone.title ?? ''}
                                    onChange={(e) =>
                                      updateRewardMilestone(milestone.id, {
                                        title: e.target.value,
                                      })
                                    }
                                    placeholder={shortLabel}
                                    className="w-full px-3 py-2 text-[12px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                                  />
                                </div>
                              </div>

                              <div>
                                <label
                                  htmlFor={`rw-msg-${milestone.id}`}
                                  className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                                >
                                  Unlocked Celebration Message (supports {'{pct}'}, {'{amount}'}, {'{reward}'})
                                </label>
                                <input
                                  id={`rw-msg-${milestone.id}`}
                                  type="text"
                                  maxLength={180}
                                  value={milestone.message ?? ''}
                                  onChange={(e) =>
                                    updateRewardMilestone(milestone.id, {
                                      message: e.target.value,
                                    })
                                  }
                                  placeholder="Congratulations! You unlocked {reward} automatically."
                                  className="w-full px-3 py-2 text-[12px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex justify-end pt-2 border-t border-[#242422]">
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="px-6 py-2.5 text-[13px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
                      >
                        {savingSettings ? 'Saving Settings...' : 'Save Cart Rewards & Promotions'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Section 6: Payments & Checkout */}
              {settingsSection === 'payments' && (
                <form
                  onSubmit={handleSaveStoreSettings}
                  className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-5"
                >
                  <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                    Checkout Payment Methods &amp; Wallet Accounts
                  </h2>

                  <div>
                    <span className="block text-[12px] font-medium text-[#D4D4CE] mb-2">
                      Enabled Checkout Payment Methods
                    </span>
                    <div className="flex flex-wrap gap-3">
                      {[
                        { key: 'enableCod' as const, label: 'Cash on Delivery (COD)' },
                        { key: 'enableJazzCash' as const, label: 'JazzCash' },
                        { key: 'enableEasypaisa' as const, label: 'Easypaisa' },
                      ].map((item) => {
                        const enabled = settingsForm[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() =>
                              setSettingsForm((s) => ({ ...s, [item.key]: !s[item.key] }))
                            }
                            className={`px-4 py-2 text-[12px] font-semibold rounded-full border transition-colors ${
                              enabled
                                ? 'bg-[#271B10] text-[#FF9D4D] border-[#FF7300]'
                                : 'bg-[#1C1C1A] text-[#8E8E87] border-[#2D2D2A]'
                            }`}
                          >
                            {enabled ? '✓ ' : ''}
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="set-acc-holder" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        JazzCash / Easypaisa Account Title
                      </label>
                      <input
                        id="set-acc-holder"
                        type="text"
                        value={settingsForm.paymentAccountHolder}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            paymentAccountHolder: e.target.value,
                          }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-acc-num" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        JazzCash / Easypaisa Account Number
                      </label>
                      <input
                        id="set-acc-num"
                        type="text"
                        value={settingsForm.paymentAccountNumber}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            paymentAccountNumber: e.target.value,
                          }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="px-6 py-2.5 text-[13px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
                    >
                      {savingSettings ? 'Saving Settings...' : 'Save Payment Settings'}
                    </button>
                  </div>
                </form>
              )}

              {/* Section 7: Promo Codes, Support Contact, Footer & Newsletter */}
              {settingsSection === 'promo' && (
                <div className="space-y-6">
                  {/* Single Source of Truth Banner pointing to Cart Rewards & Promotions */}
                  <div className="bg-[#141413] rounded-2xl border border-[#262624] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <Gift className="w-4 h-4 text-[#FF7300]" />
                        <h2 className="font-display text-base font-bold text-[#FFFFFF]">
                          Automatic Cart Threshold Discounts Moved to Cart Rewards
                        </h2>
                      </div>
                      <p className="text-[12px] text-[#8E8E87] mt-0.5">
                        {resolvedRewardMilestones.filter((m) => m.enabled).length} active reward milestone(s) configured. Manage Free Shipping tiers and automatic percentage/fixed discounts in Cart Rewards &amp; Promotions.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSettingsSection('rewards')}
                      className="px-4 py-2 text-[12px] font-bold rounded-full bg-[#271B10] text-[#FF9D4D] border border-[#FF7300] hover:bg-[#FF7300] hover:text-[#0D0D0C] transition-colors shrink-0 self-start sm:self-auto"
                    >
                      Open Cart Rewards &amp; Promotions
                    </button>
                  </div>

                  <form
                    onSubmit={handleSaveStoreSettings}
                    className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-5"
                  >
                    <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                      Promo Code, Support Contact &amp; Footer Copy
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label htmlFor="set-promo-code" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                          Checkout Promo Code
                        </label>
                        <input
                          id="set-promo-code"
                          type="text"
                          value={settingsForm.promoCode}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              promoCode: e.target.value.toUpperCase(),
                            }))
                          }
                          className="w-full px-3.5 py-2.5 text-[13px] font-mono uppercase bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                        />
                      </div>
                      <div>
                        <label htmlFor="set-promo-pct" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                          Promo Discount % &amp; Status
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id="set-promo-pct"
                            type="number"
                            min={0}
                            max={80}
                            value={settingsForm.promoDiscountPct}
                            onChange={(e) =>
                              setSettingsForm((s) => ({
                                ...s,
                                promoDiscountPct: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-20 px-3 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSettingsForm((s) => ({ ...s, promoActive: !s.promoActive }))
                            }
                            className={`flex-1 py-2.5 px-3 text-[12px] font-semibold rounded-xl border transition-colors ${
                              settingsForm.promoActive
                                ? 'bg-[#0E3323] text-[#6EE7B7] border-[#065F46]'
                                : 'bg-[#1C1C1A] text-[#A1A19A] border-[#2D2D2A]'
                            }`}
                          >
                            {settingsForm.promoActive ? 'Active' : 'Paused'}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label htmlFor="set-whatsapp" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                          WhatsApp Helpline (with 92)
                        </label>
                        <input
                          id="set-whatsapp"
                          type="text"
                          value={settingsForm.whatsappNumber}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, whatsappNumber: e.target.value }))
                          }
                          className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="set-support-hours" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                          Support Hours Label
                        </label>
                        <input
                          id="set-support-hours"
                          type="text"
                          value={settingsForm.supportHours}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, supportHours: e.target.value }))
                          }
                          className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                        />
                      </div>
                      <div>
                        <label htmlFor="set-footer-copy" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                          Footer Copyright Line
                        </label>
                        <input
                          id="set-footer-copy"
                          type="text"
                          value={settingsForm.footerCopyright}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, footerCopyright: e.target.value }))
                          }
                          className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="set-footer-tagline" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Footer Brand Tagline
                      </label>
                      <input
                        id="set-footer-tagline"
                        type="text"
                        value={settingsForm.footerTagline}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, footerTagline: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="px-6 py-2.5 text-[13px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
                      >
                        {savingSettings ? 'Saving Settings...' : 'Save Promo & Footer Settings'}
                      </button>
                    </div>
                  </form>

                  {/* Newsletter Subscribers */}
                  <div className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Mail className="w-4 h-4 text-[#FF7300]" />
                        <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                          Newsletter Subscribers
                        </h2>
                      </div>
                      <span className="font-mono text-[12px] text-[#8E8E87] tabular-nums">
                        {subscribers.length} total
                      </span>
                    </div>
                    {subscribers.length === 0 ? (
                      <p className="text-[13px] text-[#8E8E87]">
                        No email signups yet. Footer newsletter signups appear here automatically.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {subscribers.map((email) => (
                          <span
                            key={email}
                            className="px-3 py-1.5 rounded-full text-[12px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] text-[#F5F5F2]"
                          >
                            {email}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Automated WhatsApp Order Message Templates */}
                  <form
                    onSubmit={handleSaveStoreSettings}
                    data-testid="admin-whatsapp-templates-card"
                    className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <MessageCircle className="w-4 h-4 text-[#25D366]" />
                          <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                            Automated WhatsApp Order Templates
                          </h2>
                        </div>
                        <p className="text-[12px] text-[#8E8E87] mt-0.5">
                          Customize messages sent from Order Details for each dispatch stage. Variables:{' '}
                          <span className="font-mono text-[#FF9D4D]">
                            {'{customerName} {orderNumber} {total} {items} {city} {paymentMethod}'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsForm((s) => ({
                            ...s,
                            whatsappOrderTemplates: { ...DEFAULT_WHATSAPP_ORDER_TEMPLATES },
                          }))
                        }
                        className="px-3.5 py-1.5 text-[11px] font-semibold rounded-full bg-[#1C1C1A] text-[#D4D4CE] border border-[#2D2D2A] hover:border-[#FF7300]"
                      >
                        Reset Defaults
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {ORDER_STATUSES.map((statusKey) => {
                        const currentTemplates = normalizeWhatsappOrderTemplates(
                          settingsForm.whatsappOrderTemplates
                        );
                        return (
                          <div key={statusKey} className="space-y-1.5">
                            <label
                              htmlFor={`wa-tpl-${statusKey}`}
                              className="block text-[11px] font-mono uppercase tracking-wider text-[#D4D4CE]"
                            >
                              {statusKey} Status Template
                            </label>
                            <textarea
                              id={`wa-tpl-${statusKey}`}
                              rows={3}
                              value={currentTemplates[statusKey]}
                              onChange={(e) =>
                                setSettingsForm((s) => ({
                                  ...s,
                                  whatsappOrderTemplates: {
                                    ...normalizeWhatsappOrderTemplates(s.whatsappOrderTemplates),
                                    [statusKey]: e.target.value,
                                  },
                                }))
                              }
                              className="w-full px-3.5 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                            />
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="px-6 py-2.5 text-[13px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
                      >
                        {savingSettings ? 'Saving...' : 'Save WhatsApp Templates'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <AdminOrderDetailModal
        order={selectedOrderDetail}
        settings={settings}
        teamAssigneeOptions={teamAssigneeOptions}
        canEditStatus={adminRole === 'owner' || adminRole === 'manager'}
        onClose={() => setSelectedOrderDetail(null)}
        onUpdateStatus={onUpdateOrderStatus}
        onUpdateWorkflow={
          onUpdateOrderWorkflow
            ? async (orderId, updates) => {
                const updated = await onUpdateOrderWorkflow(orderId, updates);
                if (updated) {
                  setSelectedOrderDetail(updated);
                }
              }
            : undefined
        }
      />

      {reviewModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingReview ? 'Edit review' : 'Add customer review'}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveReviewForm}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#141413] border border-[#2D2D2A] shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#242422]">
              <div>
                <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                  {editingReview ? 'Edit Review' : 'Add Customer Review'}
                </h2>
                <p className="text-[12px] text-[#8E8E87]">
                  Displayed on the product page in the clean verified review layout.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                aria-label="Close review modal"
                className="w-8 h-8 rounded-full bg-[#1C1C1A] border border-[#2D2D2A] text-[#A1A19A] hover:text-[#FFFFFF] inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reviewFormError && (
              <div className="rounded-xl bg-[#3B1816] border border-[#991B1B]/60 px-3.5 py-2.5 text-[12px] text-[#FCA5A5]">
                {reviewFormError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#A1A19A] mb-1.5">
                  Product
                </label>
                <select
                  value={reviewFormProductId}
                  onChange={(e) => setReviewFormProductId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  {hoodies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#A1A19A] mb-1.5">
                  Customer Name
                </label>
                <input
                  type="text"
                  required
                  value={reviewFormName}
                  onChange={(e) => setReviewFormName(e.target.value)}
                  placeholder="e.g. Hamza Tariq"
                  className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#A1A19A] mb-1.5">
                  Date
                </label>
                <input
                  type="date"
                  value={reviewFormDate}
                  onChange={(e) => setReviewFormDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#A1A19A] mb-1.5">
                  Rating
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewFormRating(star)}
                      aria-label={`Set rating to ${star} stars`}
                      className="p-1.5 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A] hover:border-[#FF7300] transition-colors"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= reviewFormRating
                            ? 'fill-[#FF7300] text-[#FF7300]'
                            : 'text-[#4A4A45]'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="font-mono text-[12px] text-[#A1A19A] ml-1">
                    {reviewFormRating}/5
                  </span>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#A1A19A] mb-1.5">
                  Review Title (Optional)
                </label>
                <input
                  type="text"
                  value={reviewFormTitle}
                  onChange={(e) => setReviewFormTitle(e.target.value)}
                  placeholder="e.g. Best fabric quality"
                  className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#A1A19A] mb-1.5">
                  Review Comment
                </label>
                <textarea
                  rows={3}
                  required
                  value={reviewFormComment}
                  onChange={(e) => setReviewFormComment(e.target.value)}
                  placeholder="Write customer feedback here..."
                  className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] resize-none"
                />
              </div>

              <div className="sm:col-span-2 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[#A1A19A]">
                    Customer Review Photos (Optional · max 3)
                  </label>
                  <span className="font-mono text-[11px] text-[#8E8E87]">
                    {reviewFormPhotoUrls.length} / 3
                  </span>
                </div>
                {reviewFormPhotoUrls.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {reviewFormPhotoUrls.map((pUrl, idx) => (
                      <div
                        key={`${pUrl}-${idx}`}
                        className="relative w-14 h-14 rounded-lg overflow-hidden border border-[#2D2D2A]"
                      >
                        <SafeImage
                          src={pUrl}
                          alt={`Review photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          aria-label={`Remove review photo ${idx + 1}`}
                          onClick={() =>
                            setReviewFormPhotoUrls((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white inline-flex items-center justify-center"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {onUploadMedia && reviewFormPhotoUrls.length < 3 && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1C1C1A] border border-dashed border-[#3D3D38] text-[12px] text-[#D4D4CE] hover:border-[#FF7300] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#FF7300]" />
                    <span>
                      {reviewFormUploadingPhoto ? 'Uploading...' : 'Upload Customer Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={reviewFormUploadingPhoto}
                      onChange={async (e) => {
                        const files = e.target.files;
                        if (!files || !files.length || !onUploadMedia) return;
                        setReviewFormUploadingPhoto(true);
                        try {
                          const slots = Math.max(0, 3 - reviewFormPhotoUrls.length);
                          const uploaded: string[] = [];
                          for (const file of Array.from(files).slice(0, slots)) {
                            const url = await onUploadMedia(file);
                            if (url) uploaded.push(url);
                          }
                          setReviewFormPhotoUrls((prev) => [...prev, ...uploaded].slice(0, 3));
                        } catch (err) {
                          setReviewFormError(
                            err instanceof Error ? err.message : 'Photo upload failed.'
                          );
                        } finally {
                          setReviewFormUploadingPhoto(false);
                          e.target.value = '';
                        }
                      }}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#A1A19A] mb-1.5">
                  Visibility Status
                </label>
                <select
                  value={reviewFormStatus}
                  onChange={(e) => setReviewFormStatus(e.target.value as ReviewStatus)}
                  className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF]"
                >
                  <option value="approved">Approved (Visible)</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected (Hidden)</option>
                </select>
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={reviewFormVerified}
                    onChange={(e) => setReviewFormVerified(e.target.checked)}
                    className="mt-0.5 accent-[#FF7300] w-4 h-4 rounded"
                  />
                  <span className="text-[12px] text-[#E5E5DF] leading-snug">
                    Show <strong className="text-[#FFFFFF]">Verified</strong> badge
                    <span className="block text-[11px] text-[#8E8E87]">
                      Enable only for genuine verified purchases.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#242422]">
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                className="px-4 py-2 text-[12px] font-semibold rounded-full bg-[#1C1C1A] text-[#D4D4CE] border border-[#2D2D2A] hover:text-[#FFFFFF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewFormSaving}
                className="px-5 py-2 text-[12px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-50 transition-colors"
              >
                {reviewFormSaving
                  ? 'Saving...'
                  : editingReview
                    ? 'Save Changes'
                    : 'Add Review'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

interface AdminCollectionRowProps {
  index: number;
  collection: HeroCollection;
  hoodies: HoodieProduct[];
  onSave: (
    collectionId: string,
    updates: { name: string; productId: string; tagline?: string }
  ) => Promise<void>;
  onUploadMedia?: (file: File) => Promise<string>;
  onUpdateProduct: (productId: string, updates: Partial<HoodieProduct>) => Promise<void>;
}

const AdminCollectionRow: React.FC<AdminCollectionRowProps> = ({
  index,
  collection,
  hoodies,
  onSave,
  onUploadMedia,
  onUpdateProduct,
}) => {
  const [name, setName] = useState(collection.name);
  const [productId, setProductId] = useState(collection.productId);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setName(collection.name);
    setProductId(collection.productId);
  }, [collection.name, collection.productId]);

  const trimmed = name.trim();
  const changed = trimmed !== collection.name || productId !== collection.productId;
  const linkedCount = hoodies.filter(
    (h) => (h.featuredInHero === true && h.collectionId === collection.id) || h.id === productId
  ).length;
  const selectedHoodie = hoodies.find((h) => h.id === productId);

  const handleSave = async () => {
    setError(null);
    setSavedNotice(null);
    if (trimmed.length < 2 || trimmed.length > 32) {
      setError('Name must be 2–32 characters.');
      return;
    }
    setSaving(true);
    try {
      await onSave(collection.id, { name: trimmed, productId });
      setSavedNotice('Saved to storefront');
      window.setTimeout(() => setSavedNotice(null), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update collection.');
    } finally {
      setSaving(false);
    }
  };

  const handleDirectPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadMedia || !selectedHoodie) return;
    setError(null);
    setSavedNotice(null);
    setUploadingPhoto(true);
    try {
      const uploadedUrl = await onUploadMedia(file);
      const nextVariants =
        selectedHoodie.variants.length > 0
          ? selectedHoodie.variants.map((v, idx) =>
              idx === 0
                ? {
                    ...v,
                    imageUrl: uploadedUrl,
                    images: [
                      uploadedUrl,
                      ...(Array.isArray(v.images)
                        ? v.images.filter((u) => u !== uploadedUrl)
                        : []),
                    ],
                  }
                : v
            )
          : [
              {
                id: `var-${Date.now().toString(36)}`,
                colorName: 'Chalk / Raw',
                swatchHex: '#EDEBE4',
                imageUrl: uploadedUrl,
                images: [uploadedUrl],
              },
            ];
      await onUpdateProduct(selectedHoodie.id, {
        variants: nextVariants,
        primaryImageUrl: uploadedUrl,
      });
      setSavedNotice('Hero photo updated');
      window.setTimeout(() => setSavedNotice(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload Hero photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const previewUrl = selectedHoodie ? getPrimaryProductImage(selectedHoodie) : '';

  return (
    <div className="px-6 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="font-mono text-[11px] text-[#8E8E87] w-6 shrink-0">
          0{index + 1}
        </span>
        {selectedHoodie && previewUrl && (
          <div className="h-12 w-auto max-w-[64px] rounded-xl overflow-hidden bg-[#1C1C1A] border border-[#2D2D2A] shrink-0">
            <SafeImage
              src={previewUrl}
              alt={selectedHoodie.name}
              className="h-12 w-auto max-w-full block"
            />
          </div>
        )}
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#A1A19A]">
            Hero Wordmark: {collection.heroWord} · {linkedCount}{' '}
            {linkedCount === 1 ? 'hoodie' : 'hoodies'}
          </p>
          {error && <p className="text-[12px] text-[#FCA5A5] mt-0.5">{error}</p>}
          {savedNotice && <p className="text-[12px] text-[#6EE7B7] mt-0.5">{savedNotice}</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2">
          <label htmlFor={`col-name-${collection.id}`} className="text-[11px] text-[#8E8E87]">
            Tab Name
          </label>
          <input
            id={`col-name-${collection.id}`}
            type="text"
            maxLength={32}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-36 px-3 py-1.5 text-[13px] font-medium bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={`col-prod-${collection.id}`} className="text-[11px] text-[#8E8E87]">
            Hero Hoodie
          </label>
          <select
            id={`col-prod-${collection.id}`}
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="px-3 py-1.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
          >
            {hoodies.map((h) => {
              const weightLabel = formatProductWeight(h);
              return (
                <option key={h.id} value={h.id}>
                  {h.name}{weightLabel ? ` (${weightLabel})` : ''}
                </option>
              );
            })}
          </select>
        </div>

        {onUploadMedia && selectedHoodie && (
          <>
            <label
              htmlFor={`hero-row-photo-${collection.id}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-full bg-[#1C1C1A] text-[#FFFFFF] border border-[#2D2D2A] hover:border-[#FF7300] cursor-pointer transition-colors"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[#FF7300]" />
              <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
            </label>
            <input
              id={`hero-row-photo-${collection.id}`}
              type="file"
              accept="image/*"
              onChange={handleDirectPhotoUpload}
              className="sr-only"
            />
          </>
        )}

        <button
          type="button"
          disabled={!changed || saving}
          onClick={handleSave}
          className="px-4 py-1.5 text-[12px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] disabled:bg-[#242422] disabled:text-[#6E6E68] transition-colors"
        >
          {saving ? 'Saving' : 'Save'}
        </button>
      </div>
    </div>
  );
};

interface AdminProductCardProps {
  product: HoodieProduct;
  collections: HeroCollection[];
  lowStockThreshold?: number;
  onSave: (pricePkr: number, stock: number, collectionId: string) => Promise<void>;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}

const AdminProductCard: React.FC<AdminProductCardProps> = ({
  product,
  collections,
  lowStockThreshold = 5,
  onSave,
  onEdit,
  onDelete,
}) => {
  const totalStock = getTotalProductStock(product);
  const defaultVariant = getDefaultVariant(product);
  const pricing = getEffectiveVariantPricing(product, defaultVariant);
  const primaryImg = getPrimaryProductImage(product);
  const videos = getProductVideos(product, defaultVariant);

  const [price, setPrice] = useState(String(product.pricePkr));
  const [stock, setStock] = useState(String(totalStock));
  const [collectionId, setCollectionId] = useState(
    product.collectionId || collections[0]?.id || 'col-daily-wear'
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPrice(String(product.pricePkr));
    setStock(String(totalStock));
    setCollectionId(product.collectionId || collections[0]?.id || 'col-daily-wear');
  }, [product.pricePkr, totalStock, product.collectionId, collections]);

  const hasLowSize = product.variants.some(
    (v) =>
      Array.isArray(v.sizeInventory) &&
      v.sizeInventory.some((s) => s.available && s.stock < lowStockThreshold)
  );
  const isOutOfStock = totalStock === 0;
  const isLowStock = (totalStock > 0 && totalStock < lowStockThreshold) || hasLowSize;

  const changed =
    Number(price) !== product.pricePkr ||
    Number(stock) !== totalStock ||
    collectionId !== (product.collectionId || collections[0]?.id);

  const collectionName =
    collections.find((c) => c.id === product.collectionId)?.name || product.category;

  return (
    <article
      className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-colors ${
        isOutOfStock
          ? 'bg-[#191313] border-[#7F1D1D]/70'
          : isLowStock
            ? 'bg-[#181611] border-[#92400E]/70'
            : 'bg-[#141413] border-[#262624]'
      }`}
    >
      {/* Top Studio Media Area (Natural aspect edge-to-edge fit, zero crop & zero blank bars) */}
      <div className="relative w-full bg-[#111110] overflow-hidden">
        <SafeImage
          src={primaryImg}
          alt={product.name}
          className="w-full h-auto block"
        />

        <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border backdrop-blur-xs ${
              (product.status || 'Active') === 'Active' && product.showOnStorefront !== false
                ? 'bg-[#064E3B]/90 text-[#6EE7B7] border-[#059669]/40'
                : (product.status || 'Active') === 'Draft'
                  ? 'bg-[#33240C]/90 text-[#FCD34D] border-[#92400E]/50'
                  : 'bg-[#262624]/90 text-[#D4D4CE] border-[#52524E]/50'
            }`}
          >
            {product.status || 'Active'}
            {product.showOnStorefront === false ? ' · Hidden' : ''}
          </span>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#271B10]/90 text-[#FF9D4D] border border-[#FF7300]/40 backdrop-blur-xs">
            {collectionName}
          </span>
          {videos.length > 0 && (
            <span className="px-2 py-1 rounded-full text-[10px] font-mono bg-black/75 text-[#FFFFFF] border border-white/15 inline-flex items-center gap-1">
              <Video className="w-3 h-3" />
              {videos.length > 1 ? `${videos.length} Videos` : 'Video'}
            </span>
          )}
        </div>

        <div className="absolute top-3 right-3">
          {isOutOfStock ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#3B1816]/95 text-[#FCA5A5] border border-[#991B1B]/70 backdrop-blur-xs">
              <AlertTriangle className="w-3 h-3" />
              Out of stock
            </span>
          ) : isLowStock ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#33240C]/95 text-[#FCD34D] border border-[#92400E]/70 backdrop-blur-xs">
              <AlertTriangle className="w-3 h-3" />
              Low stock · {totalStock} left
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-black/75 text-[#F5F5F2] border border-white/15 backdrop-blur-xs">
              Stock: {totalStock}
            </span>
          )}
        </div>
      </div>

      {/* Card Body & Quick Controls */}
      <div className="p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-[17px] font-bold text-[#FFFFFF] truncate">
              The {product.name}
            </h3>
            <p className="text-[12px] text-[#8E8E87]">
              {[
                product.category,
                formatProductWeight(product),
                `${product.variants.length} color${product.variants.length === 1 ? '' : 's'}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {defaultVariant && hasVariantSizeInventory(defaultVariant) && (
              <p className="text-[10px] font-mono text-[#A1A19A] mt-1 truncate">
                {defaultVariant.sizeInventory!
                  .map((s) => `${s.size}:${s.available ? s.stock : 'off'}`)
                  .join(' · ')}
              </p>
            )}
          </div>
          <div className="text-right shrink-0">
            <span className="font-mono text-[13px] font-bold text-[#FF9D4D] tabular-nums block">
              {formatPKR(pricing.pricePkr)}
            </span>
            {pricing.compareAtPkr && (
              <span className="font-mono text-[11px] text-[#8E8E87] line-through tabular-nums block">
                {formatPKR(pricing.compareAtPkr)}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label htmlFor={`price-${product.id}`} className="block text-[10px] text-[#8E8E87] mb-1">
              PKR Price
            </label>
            <input
              id={`price-${product.id}`}
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full px-2.5 py-1.5 text-[12px] font-mono tabular-nums bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
            />
          </div>
          <div>
            <label htmlFor={`stock-${product.id}`} className="block text-[10px] text-[#8E8E87] mb-1">
              Stock
            </label>
            <input
              id={`stock-${product.id}`}
              type="number"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              aria-label={`${product.name} stock`}
              className={`w-full px-2.5 py-1.5 text-[12px] font-mono tabular-nums border rounded-lg ${
                totalStock < 5
                  ? 'bg-[#33240C]/60 border-[#92400E] text-[#FCD34D]'
                  : 'bg-[#1C1C1A] border-[#2D2D2A] text-[#FFFFFF]'
              }`}
            />
          </div>
          <div>
            <label htmlFor={`col-${product.id}`} className="block text-[10px] text-[#8E8E87] mb-1">
              Collection
            </label>
            <select
              id={`col-${product.id}`}
              value={collectionId}
              onChange={(e) => setCollectionId(e.target.value)}
              className="w-full px-2 py-1.5 text-[11px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
            >
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#242422]">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium rounded-lg bg-[#1C1C1A] text-[#D4D4CE] border border-[#2D2D2A] hover:text-[#FFFFFF] hover:border-[#44443F] transition-colors"
          >
            <Pencil className="w-3 h-3" />
            <span>Edit / Media</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!changed || saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onSave(Number(price), Number(stock), collectionId);
                } finally {
                  setSaving(false);
                }
              }}
              className="px-3.5 py-1.5 text-[11px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] disabled:bg-[#242422] disabled:text-[#6E6E68] transition-colors"
            >
              {saving ? 'Saving' : 'Save'}
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Delete ${product.name}`}
              className="p-1.5 text-[#8E8E87] hover:text-[#FCA5A5] rounded-lg hover:bg-[#3B1816]/60 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
