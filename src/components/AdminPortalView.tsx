import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  Lock,
  LogOut,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { CAMPAIGN_IMAGES, DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import { computeAdminStats, formatPKR, isLowStockProduct } from '../lib/commerce';
import {
  HeroCollection,
  HoodieCategory,
  HoodieProduct,
  OrderRecord,
  OrderStatus,
  StoreSettings,
} from '../lib/types';
import { SafeImage } from './SafeImage';

interface AdminPortalViewProps {
  adminToken: string | null;
  onAuthenticated: (token: string) => void;
  onSignOut: () => void;
  hoodies: HoodieProduct[];
  collections: HeroCollection[];
  orders: OrderRecord[];
  subscribers: string[];
  settings: StoreSettings;
  onBackHome: () => void;
  onSyncStore: () => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onCreateProduct: (input: Partial<HoodieProduct>) => Promise<HoodieProduct | void>;
  onUpdateProduct: (productId: string, updates: Partial<HoodieProduct>) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onUpdateCollection: (
    collectionId: string,
    updates: { name: string; productId: string; tagline?: string }
  ) => Promise<void>;
  onUpdateSettings: (updates: Partial<StoreSettings>) => Promise<void>;
  onUploadMedia?: (file: File) => Promise<string>;
}

const ORDER_STATUSES: OrderStatus[] = ['Pending', 'Confirmed', 'Dispatched', 'Delivered'];
const CATEGORIES: HoodieCategory[] = ['Heavyweight', 'Oversized', 'Zip-Up', 'Essential'];

type AdminTab = 'dashboard' | 'products' | 'orders' | 'settings';
type SettingsSection =
  | 'hero'
  | 'sections'
  | 'media'
  | 'shipping'
  | 'payments'
  | 'promo';

const TAB_LABELS: Record<AdminTab, string> = {
  dashboard: 'Dashboard',
  products: 'Products',
  orders: 'Orders',
  settings: 'Settings',
};

const SETTINGS_SECTIONS: { id: SettingsSection; label: string }[] = [
  { id: 'hero', label: 'Hero & Storefront' },
  { id: 'sections', label: 'Sections & Copy' },
  { id: 'media', label: 'Campaign Media' },
  { id: 'shipping', label: 'Shipping & Delivery' },
  { id: 'payments', label: 'Payments & Checkout' },
  { id: 'promo', label: 'Promo, Footer & Subscribers' },
];

export const AdminPortalView: React.FC<AdminPortalViewProps> = ({
  adminToken,
  onAuthenticated,
  onSignOut,
  hoodies,
  collections,
  orders,
  subscribers,
  settings,
  onBackHome,
  onSyncStore,
  onUpdateOrderStatus,
  onCreateProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateCollection,
  onUpdateSettings,
  onUploadMedia,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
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

  const [syncing, setSyncing] = useState(false);

  // Products Filters & Form Modal State
  const [productSearch, setProductSearch] = useState('');
  const [productCollectionFilter, setProductCollectionFilter] = useState('all');
  const [productStockFilter, setProductStockFilter] = useState<'all' | 'low'>('all');
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<HoodieProduct | null>(null);

  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<HoodieCategory>('Heavyweight');
  const [formCollectionId, setFormCollectionId] = useState<string>(
    collections[0]?.id || 'col-daily-wear'
  );
  const [formPrice, setFormPrice] = useState('9800');
  const [formGsm, setFormGsm] = useState('480');
  const [formStock, setFormStock] = useState('30');
  const [formColorName, setFormColorName] = useState('Chalk / Raw');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formVideoUrl, setFormVideoUrl] = useState('');
  const [formFeaturedHero, setFormFeaturedHero] = useState(false);
  const [formNewArrival, setFormNewArrival] = useState(true);
  const [formBestSeller, setFormBestSeller] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [formDesc, setFormDesc] = useState('');
  const [savingProductForm, setSavingProductForm] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  // Orders Filters
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'All'>('All');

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

  const stats = useMemo(() => computeAdminStats(hoodies, orders), [hoodies, orders]);
  const lowStockHoodies = useMemo(
    () => hoodies.filter((h) => isLowStockProduct(h.stock)),
    [hoodies]
  );
  const totalInventoryUnits = useMemo(
    () => hoodies.reduce((sum, h) => sum + Math.max(0, h.stock), 0),
    [hoodies]
  );

  const filteredHoodies = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return hoodies.filter((product) => {
      if (productCollectionFilter !== 'all' && product.collectionId !== productCollectionFilter) {
        return false;
      }
      if (productStockFilter === 'low' && !isLowStockProduct(product.stock)) {
        return false;
      }
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        product.slug.toLowerCase().includes(q) ||
        product.variants.some((v) => v.colorName.toLowerCase().includes(q))
      );
    });
  }, [hoodies, productSearch, productCollectionFilter, productStockFilter]);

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

  const openAddProductForm = () => {
    setEditingProduct(null);
    setFormName('');
    setFormCategory('Heavyweight');
    setFormCollectionId(collections[0]?.id || 'col-daily-wear');
    setFormPrice('9800');
    setFormGsm('480');
    setFormStock('30');
    setFormColorName('Chalk / Raw');
    setFormImageUrl('');
    setFormVideoUrl('');
    setFormFeaturedHero(false);
    setFormNewArrival(true);
    setFormBestSeller(false);
    setFormDesc('');
    setAdminError(null);
    setProductFormOpen(true);
  };

  const openEditProductForm = (product: HoodieProduct) => {
    setEditingProduct(product);
    setFormName(product.name);
    setFormCategory(product.category);
    setFormCollectionId(product.collectionId || collections[0]?.id || 'col-daily-wear');
    setFormPrice(String(product.pricePkr));
    setFormGsm(String(product.gsm));
    setFormStock(String(product.stock));
    setFormColorName(product.variants[0]?.colorName || 'Chalk / Raw');
    setFormImageUrl(product.variants[0]?.imageUrl || '');
    setFormVideoUrl(product.videoUrl || '');
    setFormFeaturedHero(product.featuredInHero);
    setFormNewArrival(product.isNewArrival);
    setFormBestSeller(product.isBestSeller);
    setFormDesc(product.shortDescription);
    setAdminError(null);
    setProductFormOpen(true);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (!configured && passwordInput !== confirmPasswordInput) {
      setAuthError('Passcodes do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = configured ? '/api/admin/auth/login' : '/api/admin/auth/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setPasswordInput('');
      setConfirmPasswordInput('');
      setConfigured(true);
      onAuthenticated(data.token);
    } catch {
      setAuthError('Could not connect to server.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'video'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadMedia) return;
    setAdminError(null);
    if (kind === 'image') setUploadingImage(true);
    else setUploadingVideo(true);
    try {
      const uploadedUrl = await onUploadMedia(file);
      if (kind === 'image') setFormImageUrl(uploadedUrl);
      else setFormVideoUrl(uploadedUrl);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : `Failed to upload ${kind}.`);
    } finally {
      if (kind === 'image') setUploadingImage(false);
      else setUploadingVideo(false);
    }
  };

  const handleProductFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    if (!formName.trim() || Number(formPrice) <= 0) {
      setAdminError('Enter a hoodie name and valid PKR price.');
      return;
    }

    setSavingProductForm(true);
    try {
      if (editingProduct) {
        const nextVariants =
          editingProduct.variants.length > 0
            ? editingProduct.variants.map((v, idx) =>
                idx === 0
                  ? {
                      ...v,
                      colorName: formColorName.trim() || v.colorName,
                      imageUrl: formImageUrl || v.imageUrl,
                    }
                  : v
              )
            : [
                {
                  id: `var-${Date.now().toString(36)}`,
                  colorName: formColorName.trim() || 'Chalk / Raw',
                  swatchHex: '#EDEBE4',
                  imageUrl: formImageUrl || CAMPAIGN_IMAGES.koraChalk,
                },
              ];

        await onUpdateProduct(editingProduct.id, {
          name: formName.trim(),
          category: formCategory,
          collectionId: formCollectionId,
          pricePkr: Math.round(Number(formPrice)),
          gsm: Math.round(Number(formGsm)) || 480,
          stock: Math.max(0, Math.round(Number(formStock) || 0)),
          featuredInHero: formFeaturedHero,
          isNewArrival: formNewArrival,
          isBestSeller: formBestSeller,
          shortDescription: formDesc.trim() || editingProduct.shortDescription,
          variants: nextVariants,
          videoUrl: formVideoUrl.trim(),
        });
      } else {
        await onCreateProduct({
          name: formName.trim(),
          category: formCategory,
          collectionId: formCollectionId,
          pricePkr: Math.round(Number(formPrice)),
          gsm: Math.round(Number(formGsm)) || 480,
          stock: Math.max(0, Math.round(Number(formStock) || 0)),
          featuredInHero: formFeaturedHero,
          isNewArrival: formNewArrival,
          isBestSeller: formBestSeller,
          ...(formVideoUrl.trim() ? { videoUrl: formVideoUrl.trim() } : {}),
          shortDescription:
            formDesc.trim() ||
            `A ${Number(formGsm) || 480} GSM heavyweight hoodie knitted in Faisalabad.`,
          variants: [
            {
              id: `var-${Date.now().toString(36)}`,
              colorName: formColorName.trim() || 'Chalk / Raw',
              swatchHex: '#EDEBE4',
              imageUrl: formImageUrl || CAMPAIGN_IMAGES.koraChalk,
            },
          ],
        });
      }
      setProductFormOpen(false);
      setEditingProduct(null);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Could not save hoodie.');
    } finally {
      setSavingProductForm(false);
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
    return (
      <section
        aria-label="ZORVIQUE Admin Sign In"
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
              Store Console
            </span>
          </div>

          <div className="space-y-2.5">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#FF7300] text-[#0D0D0C] font-display font-extrabold text-lg">
              {configured ? <Lock className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#FFFFFF]">
              {configured ? 'ZORVIQUE Admin Sign In' : 'Claim ZORVIQUE Admin Access'}
            </h1>
            <p className="text-[13px] text-[#A1A19A] leading-relaxed">
              {configured
                ? 'Enter your authorized admin email and passcode to access the Store Console.'
                : 'One-time setup: enter your authorized admin email and create a private passcode to manage products, hero hoodies, orders, and store settings.'}
            </p>
          </div>

          {authStatusLoading ? (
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
                  Admin Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  autoComplete="email"
                  placeholder="Enter admin email"
                  className="w-full px-4 py-2.5 text-[14px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5"
                >
                  {configured ? 'Passcode' : 'Create Admin Passcode (min 8 chars)'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={configured ? 1 : 8}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    autoComplete={configured ? 'current-password' : 'new-password'}
                    placeholder="Enter passcode"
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

              {!configured && (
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
                  : configured
                    ? 'Unlock Admin Studio'
                    : 'Set Passcode & Enter Studio'}
              </button>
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
            {(['dashboard', 'products', 'orders', 'settings'] as AdminTab[]).map((tab) => {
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
                  <span>{TAB_LABELS[tab]}</span>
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
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-[#242422] space-y-3">
          <div className="px-1">
            <p className="text-[12px] font-semibold text-[#FFFFFF] truncate">{adminEmail}</p>
            <p className="text-[11px] text-[#FF7300]">Store Admin (Owner)</p>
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
              onClick={onSignOut}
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
          {/* Dashboard Tab */}
          {activeTab === 'dashboard' && (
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
                      {lowStockHoodies.length} under 5 stock
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left: Low Stock & Recent Orders Snapshot */}
                <div className="lg:col-span-7 bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                        Store Activity &amp; Inventory Watch
                      </h2>
                      <p className="text-[12px] text-[#8E8E87]">
                        Live overview of low-stock hoodies (&lt;5 units) and recent customer orders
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
                        <span>Low Stock Warning (&lt;5 remaining)</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {lowStockHoodies.map((h) => (
                          <span
                            key={h.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#141413] text-[#FDE68A] border border-[#92400E]/50"
                          >
                            {h.name}: {h.stock} left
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
                        {lowStockHoodies.length} low stock (&lt;5)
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
              {productFormOpen && (
                <form
                  onSubmit={handleProductFormSubmit}
                  className="bg-[#141413] rounded-2xl border border-[#2D2D2A] p-6 space-y-5"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[#242422]">
                    <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                      {editingProduct ? `Edit Hoodie · ${editingProduct.name}` : 'Add New Hoodie SKU'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setProductFormOpen(false);
                        setEditingProduct(null);
                      }}
                      className="text-[12px] text-[#A1A19A] hover:text-[#FFFFFF]"
                    >
                      Cancel
                    </button>
                  </div>

                  {adminError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-[#3B1816] border border-[#991B1B]/60 text-[12px] text-[#FCA5A5]"
                    >
                      {adminError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                      <label htmlFor="adm-name" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Silhouette Name
                      </label>
                      <input
                        id="adm-name"
                        type="text"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        placeholder="e.g. Karak"
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-cat" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Category
                      </label>
                      <select
                        id="adm-cat"
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value as HoodieCategory)}
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="adm-col" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Collection
                      </label>
                      <select
                        id="adm-col"
                        value={formCollectionId}
                        onChange={(e) => setFormCollectionId(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      >
                        {collections.map((col) => (
                          <option key={col.id} value={col.id}>
                            {col.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="adm-color" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Colorway Name
                      </label>
                      <input
                        id="adm-color"
                        type="text"
                        value={formColorName}
                        onChange={(e) => setFormColorName(e.target.value)}
                        placeholder="e.g. Chalk / Raw"
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="adm-gsm" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        GSM
                      </label>
                      <input
                        id="adm-gsm"
                        type="number"
                        min={300}
                        max={650}
                        value={formGsm}
                        onChange={(e) => setFormGsm(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-price" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Price (PKR)
                      </label>
                      <input
                        id="adm-price"
                        type="number"
                        min={1000}
                        value={formPrice}
                        onChange={(e) => setFormPrice(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-stock" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                        Stock Units
                      </label>
                      <input
                        id="adm-stock"
                        type="number"
                        min={0}
                        value={formStock}
                        onChange={(e) => setFormStock(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                      />
                    </div>
                  </div>

                  {/* Picture & Video Uploads */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-semibold text-[#F5F5F2] inline-flex items-center gap-1.5">
                          <ImagePlus className="w-4 h-4 text-[#FF7300]" />
                          Product Photo (JPG / PNG / WebP)
                        </span>
                        {formImageUrl && (
                          <button
                            type="button"
                            onClick={() => setFormImageUrl('')}
                            aria-label="Remove product photo"
                            className="text-[#A1A19A] hover:text-[#FCA5A5]"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {formImageUrl && (
                        <div className="w-24 h-24 rounded-xl overflow-hidden border border-[#2D2D2A] bg-[#0B0B0A]">
                          <SafeImage
                            src={formImageUrl}
                            alt="Uploaded product preview"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <label className="block">
                        <span className="sr-only">Upload product photo</span>
                        <input
                          id="adm-photo-upload"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={uploadingImage}
                          onChange={(e) => void handleFileUpload(e, 'image')}
                          className="block w-full text-[12px] text-[#A1A19A] file:mr-3 file:py-1.5 file:px-3.5 file:rounded-full file:border-0 file:text-[11px] file:font-bold file:bg-[#FF7300] file:text-[#0D0D0C] hover:file:bg-[#FF851F] cursor-pointer"
                        />
                      </label>
                      {uploadingImage && (
                        <p className="text-[11px] text-[#FF9D4D]">Uploading photo...</p>
                      )}
                    </div>

                    <div className="p-4 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-semibold text-[#F5F5F2] inline-flex items-center gap-1.5">
                          <Video className="w-4 h-4 text-[#FF7300]" />
                          Product Video (MP4 / WebM / MOV)
                        </span>
                        {formVideoUrl && (
                          <button
                            type="button"
                            onClick={() => setFormVideoUrl('')}
                            aria-label="Remove product video"
                            className="text-[#A1A19A] hover:text-[#FCA5A5]"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {formVideoUrl && (
                        <video
                          src={formVideoUrl}
                          controls
                          muted
                          className="w-full h-24 rounded-xl object-cover bg-black border border-[#2D2D2A]"
                        />
                      )}
                      <label className="block">
                        <span className="sr-only">Upload product video</span>
                        <input
                          id="adm-video-upload"
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          disabled={uploadingVideo}
                          onChange={(e) => void handleFileUpload(e, 'video')}
                          className="block w-full text-[12px] text-[#A1A19A] file:mr-3 file:py-1.5 file:px-3.5 file:rounded-full file:border-0 file:text-[11px] file:font-bold file:bg-[#FF7300] file:text-[#0D0D0C] hover:file:bg-[#FF851F] cursor-pointer"
                        />
                      </label>
                      {uploadingVideo && (
                        <p className="text-[11px] text-[#FF9D4D]">Uploading video...</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="adm-desc" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
                      Short Editorial Note
                    </label>
                    <textarea
                      id="adm-desc"
                      rows={2}
                      value={formDesc}
                      onChange={(e) => setFormDesc(e.target.value)}
                      placeholder="480 GSM loop-back French terry knitted in Faisalabad..."
                      className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#D4D4CE]">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formNewArrival}
                          onChange={(e) => setFormNewArrival(e.target.checked)}
                          className="accent-[#FF7300]"
                        />
                        <span>New Arrival</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formBestSeller}
                          onChange={(e) => setFormBestSeller(e.target.checked)}
                          className="accent-[#FF7300]"
                        />
                        <span>Best Seller</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formFeaturedHero}
                          onChange={(e) => setFormFeaturedHero(e.target.checked)}
                          className="accent-[#FF7300]"
                        />
                        <span>Hero Eligible</span>
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={savingProductForm || uploadingImage || uploadingVideo}
                      className="px-6 py-2.5 text-[13px] font-bold bg-[#FF7300] text-[#0D0D0C] rounded-full hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
                    >
                      {savingProductForm
                        ? 'Saving...'
                        : editingProduct
                          ? 'Save Hoodie Changes'
                          : 'Publish to Storefront'}
                    </button>
                  </div>
                </form>
              )}

              {/* Search & Filter Toolbar (Matching Reference Console) */}
              <div className="bg-[#141413] rounded-2xl border border-[#262624] p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#8E8E87] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search by name, category, or colorway..."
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
                  <option value="low">Low Stock (&lt;5)</option>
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

              {/* Dark Product Cards Grid (Matching Reference Console + <5 Warning Badges) */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredHoodies.map((product) => (
                  <AdminProductCard
                    key={product.id}
                    product={product}
                    collections={collections}
                    onSave={async (pricePkr, stock, collectionId) => {
                      await onUpdateProduct(product.id, { pricePkr, stock, collectionId });
                    }}
                    onEdit={() => openEditProductForm(product)}
                    onDelete={() => onDeleteProduct(product.id)}
                  />
                ))}
              </div>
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
                        <th className="py-3.5 px-6">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#242422] text-[13px]">
                      {filteredOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-[#1A1A18]">
                          <td className="py-3.5 px-6 font-mono font-semibold text-[#FFFFFF]">
                            {order.orderNumber}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-[#FFFFFF]">{order.customer.fullName}</p>
                            <p className="text-[11px] text-[#8E8E87] font-mono">
                              {order.customer.phone}
                            </p>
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
                            <label htmlFor={`status-${order.id}`} className="sr-only">
                              Status for {order.orderNumber}
                            </label>
                            <select
                              id={`status-${order.id}`}
                              value={order.status}
                              onChange={(e) =>
                                onUpdateOrderStatus(order.id, e.target.value as OrderStatus)
                              }
                              className="px-3 py-1.5 text-[12px] font-medium bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
                            >
                              {ORDER_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Settings Tab: Shopify-Style Full Storefront Control */}
          {activeTab === 'settings' && (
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
                          Swap Hero hoodies, upload new Hero photos directly, or add a brand-new Hero article.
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
                              <div className="w-16 h-16 rounded-lg overflow-hidden border border-[#2D2D2A]">
                                <SafeImage
                                  src={heroArtImageUrl}
                                  alt="Hero article preview"
                                  className="w-full h-full object-cover"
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
                            checked={settingsForm.announcementActive}
                            onChange={(e) =>
                              setSettingsForm((s) => ({
                                ...s,
                                announcementActive: e.target.checked,
                              }))
                            }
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
                            The {h.name} ({h.gsm} GSM · {formatPKR(h.pricePkr)})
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
                            The {h.name} ({h.gsm} GSM · {formatPKR(h.pricePkr)})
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
                        <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#141413] border border-[#2D2D2A]">
                          <SafeImage
                            src={settingsForm[slot.field]}
                            alt={slot.label}
                            className="w-full h-full object-cover"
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
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            freeShippingThresholdPkr: Number(e.target.value) || 0,
                          }))
                        }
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

              {/* Section 5: Payments & Checkout */}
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

              {/* Section 6: Promo, Support, Footer & Subscribers */}
              {settingsSection === 'promo' && (
                <div className="space-y-6">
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
                </div>
              )}
            </div>
          )}
        </main>
      </div>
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
    (h) => h.collectionId === collection.id || h.id === productId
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
              idx === 0 ? { ...v, imageUrl: uploadedUrl } : v
            )
          : [
              {
                id: `var-${Date.now().toString(36)}`,
                colorName: 'Chalk / Raw',
                swatchHex: '#EDEBE4',
                imageUrl: uploadedUrl,
              },
            ];
      await onUpdateProduct(selectedHoodie.id, { variants: nextVariants });
      setSavedNotice('Hero photo updated');
      window.setTimeout(() => setSavedNotice(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload Hero photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="px-6 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="font-mono text-[11px] text-[#8E8E87] w-6 shrink-0">
          0{index + 1}
        </span>
        {selectedHoodie?.variants[0]?.imageUrl && (
          <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#1C1C1A] border border-[#2D2D2A] shrink-0">
            <SafeImage
              src={selectedHoodie.variants[0].imageUrl}
              alt={selectedHoodie.name}
              className="w-full h-full object-cover"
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
            {hoodies.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.gsm} GSM)
              </option>
            ))}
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
  onSave: (pricePkr: number, stock: number, collectionId: string) => Promise<void>;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}

const AdminProductCard: React.FC<AdminProductCardProps> = ({
  product,
  collections,
  onSave,
  onEdit,
  onDelete,
}) => {
  const [price, setPrice] = useState(String(product.pricePkr));
  const [stock, setStock] = useState(String(product.stock));
  const [collectionId, setCollectionId] = useState(
    product.collectionId || collections[0]?.id || 'col-daily-wear'
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPrice(String(product.pricePkr));
    setStock(String(product.stock));
    setCollectionId(product.collectionId || collections[0]?.id || 'col-daily-wear');
  }, [product.pricePkr, product.stock, product.collectionId, collections]);

  const isOutOfStock = product.stock === 0;
  const isLowStock = product.stock > 0 && product.stock < 5;

  const changed =
    Number(price) !== product.pricePkr ||
    Number(stock) !== product.stock ||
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
      {/* Top Studio Media Area (Matching Reference Console) */}
      <div className="relative aspect-[4/3] w-full bg-[#1C1C1A] overflow-hidden">
        <SafeImage
          src={product.variants[0]?.imageUrl || ''}
          alt={product.name}
          className="w-full h-full object-cover"
        />

        <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#064E3B]/90 text-[#6EE7B7] border border-[#059669]/40 backdrop-blur-xs">
            Published
          </span>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#271B10]/90 text-[#FF9D4D] border border-[#FF7300]/40 backdrop-blur-xs">
            {collectionName}
          </span>
          {product.videoUrl && (
            <span className="px-2 py-1 rounded-full text-[10px] font-mono bg-black/75 text-[#FFFFFF] border border-white/15 inline-flex items-center gap-1">
              <Video className="w-3 h-3" />
              Video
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
              Low stock · {product.stock} left
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-black/75 text-[#F5F5F2] border border-white/15 backdrop-blur-xs">
              Stock: {product.stock}
            </span>
          )}
        </div>
      </div>

      {/* Card Body & Quick Controls */}
      <div className="p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-[17px] font-bold text-[#FFFFFF] truncate">
              The {product.name}
            </h3>
            <p className="text-[12px] text-[#8E8E87]">
              {product.category} · {product.gsm} GSM · {product.variants[0]?.colorName}
            </p>
          </div>
          <span className="font-mono text-[13px] font-bold text-[#FF9D4D] tabular-nums shrink-0">
            {formatPKR(product.pricePkr)}
          </span>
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
                product.stock < 5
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
