import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_COLLECTIONS,
  INITIAL_HOODIES,
  INITIAL_ORDERS,
} from './src/lib/catalog';
import {
  getTotalProductStock,
  normalizeProducts,
  normalizeStoreSettings,
  sanitizeProductRecommendationsConfig,
} from './src/lib/commerce';
import {
  AdminActivityLogEntry,
  AdminAuthRecord,
  AdminRole,
  AdminSessionRecord,
  AdminTeamMember,
  CartOrderRewardSnapshot,
  CustomerAccountRecord,
  EmailCampaign,
  HeroCollection,
  HoodieProduct,
  ManagerStatus,
  OrderRecord,
  OrderStatusHistoryEntry,
  ProductRecommendationsConfig,
  ProductReview,
  ProductStatus,
  ReviewStatus,
  StoreData,
  StoreSettings,
  SubscriberRecord,
  WishlistItem,
} from './src/lib/types';

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';

function getSupabaseConfig(): { url: string; key: string; bucket: string } | null {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();
  const bucket = (process.env.SUPABASE_STORAGE_BUCKET || 'zorvique-media').trim() || 'zorvique-media';

  if (!url || !key) {
    return null;
  }
  return { url, key, bucket };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function getSupabaseBucketName(): string {
  return getSupabaseConfig()?.bucket || 'zorvique-media';
}

function getClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const sig = `${cfg.url}::${cfg.key.slice(0, 12)}`;
  if (!cachedClient || cachedSignature !== sig) {
    cachedClient = createClient(cfg.url, cfg.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedSignature = sig;
  }
  return cachedClient;
}

interface CollectionRow {
  id: string;
  name: string;
  hero_word: string;
  tagline: string;
  product_id: string;
  sort_order: number;
}

interface ProductMediaMeta {
  images?: string[];
  videos?: string[];
  primaryImageUrl?: string;
  defaultVariantId?: string;
  weightValue?: number | null;
  weightUnit?: 'GSM' | 'g' | 'kg';
  recommendations?: ProductRecommendationsConfig;
  status?: ProductStatus;
  showOnStorefront?: boolean;
}

interface ProductRow {
  id: string;
  slug: string;
  name: string;
  hero_word: string;
  category: HoodieProduct['category'];
  collection_id: string | null;
  price_pkr: number;
  compare_at_pkr: number | null;
  gsm: number;
  fabric_composition: string;
  fit_label: string;
  short_description: string;
  editorial_note: string;
  badge: HoodieProduct['badge'] | null;
  featured_in_hero: boolean;
  is_new_arrival: boolean;
  is_best_seller: boolean;
  stock: number;
  sizes: HoodieProduct['sizes'];
  specs: HoodieProduct['specs'] & { __media?: ProductMediaMeta };
  variants: HoodieProduct['variants'];
  video_url: string | null;
  sort_order: number;
  // Optional migrated columns
  images?: string[];
  videos?: string[];
  primary_image_url?: string | null;
  default_variant_id?: string | null;
  recommendations?: ProductRecommendationsConfig | null;
  status?: ProductStatus | null;
  show_on_storefront?: boolean | null;
}

interface OrderMeta {
  trackingToken?: string;
  cancelledAt?: string;
  cancelledBy?: 'customer' | 'admin';
  cancellationReason?: string;
  stockRestored?: boolean;
  statusHistory?: OrderStatusHistoryEntry[];
  discountPct?: number;
  discountType?: 'threshold' | 'promo' | 'fixed';
  discountedSubtotalPkr?: number;
  thresholdMinSubtotalPkr?: number;
  rewardSnapshot?: CartOrderRewardSnapshot;
  assignedTo?: string;
  internalNote?: string;
}

interface OrderRow {
  id: string;
  order_number: string;
  created_at: string;
  status: OrderRecord['status'];
  customer: OrderRecord['customer'] & { _meta?: OrderMeta };
  items: OrderRecord['items'];
  subtotal_pkr: number;
  discount_pkr: number | null;
  promo_code: string | null;
  shipping_pkr: number;
  total_pkr: number;
  // Optional migrated columns
  discount_pct?: number | null;
  discount_type?: 'threshold' | 'promo' | 'fixed' | null;
  discounted_subtotal_pkr?: number | null;
  threshold_min_subtotal_pkr?: number | null;
  reward_snapshot?: CartOrderRewardSnapshot | null;
  tracking_token?: string | null;
  cancelled_at?: string | null;
  cancelled_by?: 'customer' | 'admin' | null;
  cancellation_reason?: string | null;
  stock_restored?: boolean | null;
  status_history?: OrderStatusHistoryEntry[] | null;
}

function mapCollectionFromRow(row: CollectionRow): HeroCollection {
  return {
    id: row.id,
    name: row.name,
    heroWord: row.hero_word,
    tagline: row.tagline || '',
    productId: row.product_id,
  };
}

function mapCollectionToRow(col: HeroCollection, sortOrder: number): CollectionRow {
  return {
    id: col.id,
    name: col.name,
    hero_word: col.heroWord,
    tagline: col.tagline || '',
    product_id: col.productId,
    sort_order: sortOrder,
  };
}

function mapProductFromRow(row: ProductRow): HoodieProduct {
  const rawSpecs = row.specs && typeof row.specs === 'object' ? row.specs : undefined;
  const mediaMeta = rawSpecs?.__media;
  const numericGsm =
    row.gsm !== undefined && row.gsm !== null && Number.isFinite(Number(row.gsm))
      ? Math.max(0, Number(row.gsm))
      : 480;
  const cleanSpecs = {
    weight:
      typeof rawSpecs?.weight === 'string'
        ? rawSpecs.weight.trim()
        : numericGsm > 0
          ? `${numericGsm} GSM`
          : '',
    cotton:
      typeof rawSpecs?.cotton === 'string'
        ? rawSpecs.cotton.trim()
        : typeof row.fabric_composition === 'string'
          ? row.fabric_composition.trim()
          : '100% Cotton',
    shrinkage: rawSpecs?.shrinkage || 'Pre-shrunk',
  };

  const images =
    Array.isArray(row.images) && row.images.length > 0
      ? row.images
      : Array.isArray(mediaMeta?.images) && mediaMeta.images.length > 0
        ? mediaMeta.images
        : undefined;
  const videos =
    Array.isArray(row.videos) && row.videos.length > 0
      ? row.videos
      : Array.isArray(mediaMeta?.videos) && mediaMeta.videos.length > 0
        ? mediaMeta.videos
        : undefined;
  const primaryImageUrl = row.primary_image_url || mediaMeta?.primaryImageUrl || undefined;
  const defaultVariantId = row.default_variant_id || mediaMeta?.defaultVariantId || undefined;
  const weightValue =
    mediaMeta && 'weightValue' in mediaMeta ? mediaMeta.weightValue : undefined;
  const weightUnit = mediaMeta?.weightUnit;
  const rawRec =
    row.recommendations && typeof row.recommendations === 'object'
      ? row.recommendations
      : mediaMeta?.recommendations && typeof mediaMeta.recommendations === 'object'
        ? mediaMeta.recommendations
        : undefined;
  const recommendations = rawRec
    ? sanitizeProductRecommendationsConfig(rawRec, row.id)
    : undefined;

  const base: HoodieProduct = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    heroWord: row.hero_word,
    category: row.category,
    collectionId: row.collection_id || undefined,
    pricePkr: Number(row.price_pkr),
    ...(row.compare_at_pkr !== null && row.compare_at_pkr !== undefined
      ? { compareAtPkr: Number(row.compare_at_pkr) }
      : {}),
    gsm: numericGsm,
    ...(weightValue !== undefined ? { weightValue } : {}),
    ...(weightUnit ? { weightUnit } : {}),
    fabricComposition: row.fabric_composition ?? '',
    fitLabel: row.fit_label,
    shortDescription: row.short_description,
    editorialNote: row.editorial_note,
    ...(row.badge ? { badge: row.badge } : {}),
    featuredInHero: Boolean(row.featured_in_hero),
    isNewArrival: Boolean(row.is_new_arrival),
    isBestSeller: Boolean(row.is_best_seller),
    stock: Math.max(0, Number(row.stock) || 0),
    sizes: Array.isArray(row.sizes) ? row.sizes : ['S', 'M', 'L', 'XL'],
    specs: cleanSpecs,
    variants: Array.isArray(row.variants) ? row.variants : [],
    ...(defaultVariantId ? { defaultVariantId } : {}),
    ...(primaryImageUrl ? { primaryImageUrl } : {}),
    ...(images ? { images } : {}),
    ...(row.video_url ? { videoUrl: row.video_url } : {}),
    ...(videos ? { videos } : {}),
    ...(recommendations ? { recommendations } : {}),
    status:
      row.status === 'Draft' || row.status === 'Archived' || row.status === 'Active'
        ? row.status
        : mediaMeta?.status === 'Draft' ||
            mediaMeta?.status === 'Archived' ||
            mediaMeta?.status === 'Active'
          ? mediaMeta.status
          : 'Active',
    showOnStorefront:
      typeof row.show_on_storefront === 'boolean'
        ? row.show_on_storefront
        : typeof mediaMeta?.showOnStorefront === 'boolean'
          ? mediaMeta.showOnStorefront
          : true,
  };

  return {
    ...base,
    stock: getTotalProductStock(base),
  };
}

function isMissingColumnOrSchemaError(message?: string): boolean {
  if (!message) return false;
  return /column .* does not exist|could not find the .* column|schema cache/i.test(message);
}

function mapProductToRow(
  prod: HoodieProduct,
  sortOrder: number,
  includeExtendedColumns = true
): ProductRow {
  const sanitizedRec = prod.recommendations
    ? sanitizeProductRecommendationsConfig(prod.recommendations, prod.id)
    : undefined;
  const mediaMeta: ProductMediaMeta = {
    ...(Array.isArray(prod.images) && prod.images.length > 0 ? { images: prod.images } : {}),
    ...(Array.isArray(prod.videos) && prod.videos.length > 0 ? { videos: prod.videos } : {}),
    ...(prod.primaryImageUrl ? { primaryImageUrl: prod.primaryImageUrl } : {}),
    ...(prod.defaultVariantId ? { defaultVariantId: prod.defaultVariantId } : {}),
    ...(prod.weightValue !== undefined ? { weightValue: prod.weightValue } : {}),
    ...(prod.weightUnit ? { weightUnit: prod.weightUnit } : {}),
    ...(sanitizedRec ? { recommendations: sanitizedRec } : {}),
    ...(prod.status ? { status: prod.status } : {}),
    ...(typeof prod.showOnStorefront === 'boolean' ? { showOnStorefront: prod.showOnStorefront } : {}),
  };
  const hasMediaMeta = Object.keys(mediaMeta).length > 0;
  const resolvedImages = Array.isArray(prod.images) ? prod.images : [];
  const resolvedVideos = Array.isArray(prod.videos) ? prod.videos : [];
  const resolvedPrimary = prod.primaryImageUrl || resolvedImages[0] || prod.variants[0]?.imageUrl || null;
  const resolvedDefaultVariant = prod.defaultVariantId || prod.variants[0]?.id || null;

  return {
    id: prod.id,
    slug: prod.slug,
    name: prod.name,
    hero_word: prod.heroWord,
    category: prod.category,
    collection_id: prod.collectionId || null,
    price_pkr: Math.round(prod.pricePkr),
    compare_at_pkr:
      prod.compareAtPkr && prod.compareAtPkr > prod.pricePkr
        ? Math.round(prod.compareAtPkr)
        : null,
    gsm: Math.round(prod.gsm),
    fabric_composition: prod.fabricComposition,
    fit_label: prod.fitLabel,
    short_description: prod.shortDescription,
    editorial_note: prod.editorialNote,
    badge: prod.badge || null,
    featured_in_hero: Boolean(prod.featuredInHero),
    is_new_arrival: Boolean(prod.isNewArrival),
    is_best_seller: Boolean(prod.isBestSeller),
    stock: Math.max(0, Math.round(getTotalProductStock(prod))),
    sizes: prod.sizes,
    specs: hasMediaMeta ? { ...prod.specs, __media: mediaMeta } : prod.specs,
    variants: prod.variants,
    video_url: prod.videoUrl || prod.videos?.[0] || null,
    sort_order: sortOrder,
    ...(includeExtendedColumns
      ? {
          images: resolvedImages,
          videos: resolvedVideos,
          primary_image_url: resolvedPrimary,
          default_variant_id: resolvedDefaultVariant,
          recommendations:
            sanitizedRec || {
              betterDealEnabled: true,
              similarProductsEnabled: true,
              betterDealProductIds: [],
              similarProductIds: [],
            },
          status:
            prod.status === 'Draft' || prod.status === 'Archived' ? prod.status : 'Active',
          show_on_storefront: prod.showOnStorefront !== false,
        }
      : {}),
  };
}

function mapOrderFromRow(row: OrderRow): OrderRecord {
  const rawCustomer = (row.customer || {}) as OrderRecord['customer'] & { _meta?: OrderMeta };
  const { _meta, ...cleanCustomer } = rawCustomer;

  const trackingToken = row.tracking_token || _meta?.trackingToken;
  const cancelledAt = row.cancelled_at || _meta?.cancelledAt;
  const cancelledBy = row.cancelled_by || _meta?.cancelledBy;
  const cancellationReason = row.cancellation_reason || _meta?.cancellationReason;
  const stockRestored =
    row.stock_restored !== undefined && row.stock_restored !== null
      ? Boolean(row.stock_restored)
      : Boolean(_meta?.stockRestored);
  const statusHistory =
    Array.isArray(row.status_history) && row.status_history.length > 0
      ? row.status_history
      : Array.isArray(_meta?.statusHistory)
        ? _meta.statusHistory
        : undefined;
  const discountPct =
    row.discount_pct !== undefined && row.discount_pct !== null
      ? Number(row.discount_pct)
      : _meta?.discountPct;
  const discountType = row.discount_type || _meta?.discountType;
  const discountedSubtotalPkr =
    row.discounted_subtotal_pkr !== undefined && row.discounted_subtotal_pkr !== null
      ? Number(row.discounted_subtotal_pkr)
      : _meta?.discountedSubtotalPkr;
  const thresholdMinSubtotalPkr =
    row.threshold_min_subtotal_pkr !== undefined && row.threshold_min_subtotal_pkr !== null
      ? Number(row.threshold_min_subtotal_pkr)
      : _meta?.thresholdMinSubtotalPkr;
  const rewardSnapshot =
    row.reward_snapshot && typeof row.reward_snapshot === 'object'
      ? row.reward_snapshot
      : _meta?.rewardSnapshot;
  const assignedTo = typeof _meta?.assignedTo === 'string' ? _meta.assignedTo : undefined;
  const internalNote = typeof _meta?.internalNote === 'string' ? _meta.internalNote : undefined;

  return {
    id: row.id,
    orderNumber: row.order_number,
    createdAt: row.created_at,
    status: row.status,
    customer: cleanCustomer,
    items: Array.isArray(row.items) ? row.items : [],
    subtotalPkr: Number(row.subtotal_pkr),
    ...(row.discount_pkr ? { discountPkr: Number(row.discount_pkr) } : {}),
    ...(discountPct ? { discountPct } : {}),
    ...(discountType ? { discountType } : {}),
    ...(discountedSubtotalPkr !== undefined ? { discountedSubtotalPkr } : {}),
    ...(thresholdMinSubtotalPkr ? { thresholdMinSubtotalPkr } : {}),
    ...(rewardSnapshot ? { rewardSnapshot } : {}),
    ...(row.promo_code ? { promoCode: row.promo_code } : {}),
    shippingPkr: Number(row.shipping_pkr),
    totalPkr: Number(row.total_pkr),
    ...(trackingToken ? { trackingToken } : {}),
    ...(cancelledAt ? { cancelledAt } : {}),
    ...(cancelledBy ? { cancelledBy } : {}),
    ...(cancellationReason ? { cancellationReason } : {}),
    ...(stockRestored ? { stockRestored } : {}),
    ...(statusHistory ? { statusHistory } : {}),
    ...(assignedTo ? { assignedTo } : {}),
    ...(internalNote ? { internalNote } : {}),
  };
}

function mapOrderToRow(order: OrderRecord, includeExtendedColumns = true): OrderRow {
  const meta: OrderMeta = {
    ...(order.trackingToken ? { trackingToken: order.trackingToken } : {}),
    ...(order.cancelledAt ? { cancelledAt: order.cancelledAt } : {}),
    ...(order.cancelledBy ? { cancelledBy: order.cancelledBy } : {}),
    ...(order.cancellationReason ? { cancellationReason: order.cancellationReason } : {}),
    ...(order.stockRestored ? { stockRestored: true } : {}),
    ...(order.discountPct ? { discountPct: Math.round(order.discountPct) } : {}),
    ...(order.discountType ? { discountType: order.discountType } : {}),
    ...(order.discountedSubtotalPkr !== undefined
      ? { discountedSubtotalPkr: Math.round(order.discountedSubtotalPkr) }
      : {}),
    ...(order.thresholdMinSubtotalPkr
      ? { thresholdMinSubtotalPkr: Math.round(order.thresholdMinSubtotalPkr) }
      : {}),
    ...(order.rewardSnapshot ? { rewardSnapshot: order.rewardSnapshot } : {}),
    ...(order.assignedTo ? { assignedTo: order.assignedTo } : {}),
    ...(order.internalNote ? { internalNote: order.internalNote } : {}),
    ...(Array.isArray(order.statusHistory) && order.statusHistory.length > 0
      ? { statusHistory: order.statusHistory }
      : {}),
  };
  const hasMeta = Object.keys(meta).length > 0;

  return {
    id: order.id,
    order_number: order.orderNumber,
    created_at: order.createdAt,
    status: order.status,
    customer: hasMeta ? { ...order.customer, _meta: meta } : order.customer,
    items: order.items,
    subtotal_pkr: Math.round(order.subtotalPkr),
    discount_pkr: order.discountPkr ? Math.round(order.discountPkr) : null,
    promo_code: order.promoCode || null,
    shipping_pkr: Math.round(order.shippingPkr),
    total_pkr: Math.round(order.totalPkr),
    ...(includeExtendedColumns
      ? {
          discount_pct: order.discountPct ? Math.round(order.discountPct) : null,
          discount_type: order.discountType || null,
          discounted_subtotal_pkr:
            order.discountedSubtotalPkr !== undefined
              ? Math.round(order.discountedSubtotalPkr)
              : null,
          threshold_min_subtotal_pkr: order.thresholdMinSubtotalPkr
            ? Math.round(order.thresholdMinSubtotalPkr)
            : null,
          reward_snapshot: order.rewardSnapshot || null,
          tracking_token: order.trackingToken || null,
          cancelled_at: order.cancelledAt || null,
          cancelled_by: order.cancelledBy || null,
          cancellation_reason: order.cancellationReason || null,
          stock_restored: Boolean(order.stockRestored),
          status_history: Array.isArray(order.statusHistory) ? order.statusHistory : [],
        }
      : {}),
  };
}

export async function loadStoreFromSupabase(seedSource?: StoreData): Promise<StoreData | null> {
  const client = getClient();
  if (!client) return null;

  try {
    const [colRes, prodRes, orderRes, settingsRes, subRes, authRes] = await Promise.all([
      client.from('store_collections').select('*').order('sort_order', { ascending: true }),
      client.from('store_products').select('*').order('sort_order', { ascending: true }),
      client.from('store_orders').select('*').order('created_at', { ascending: false }),
      client.from('store_settings').select('*').eq('id', 'default').maybeSingle(),
      client.from('store_subscribers').select('email').order('created_at', { ascending: true }),
      client.from('store_admin_auth').select('*').eq('id', 'primary').maybeSingle(),
    ]);

    const firstError =
      colRes.error || prodRes.error || orderRes.error || settingsRes.error || subRes.error || authRes.error;
    if (firstError) {
      console.warn('[Supabase] Read error (falling back to local store):', firstError.message);
      return null;
    }

    const existingCollections = (colRes.data || []) as CollectionRow[];
    const existingProducts = (prodRes.data || []) as ProductRow[];

    // Seed initial catalog into empty Supabase tables on first run
    if (existingCollections.length === 0 && existingProducts.length === 0 && !settingsRes.data) {
      const seed: StoreData = seedSource || {
        products: INITIAL_HOODIES,
        collections: INITIAL_COLLECTIONS,
        orders: INITIAL_ORDERS,
        subscribers: [],
        settings: { ...DEFAULT_STORE_SETTINGS },
      };
      await seedStoreToSupabase(seed);
      return seed;
    }

    const collections =
      existingCollections.length > 0
        ? existingCollections.map(mapCollectionFromRow)
        : INITIAL_COLLECTIONS;

    const rawProducts = existingProducts.map(mapProductFromRow).map((prod) => {
      if (prod.collectionId) return prod;
      const seededMatch = INITIAL_HOODIES.find((h) => h.id === prod.id);
      return {
        ...prod,
        collectionId: seededMatch?.collectionId || collections[0]?.id || 'col-daily-wear',
      };
    });
    const products = normalizeProducts(rawProducts, INITIAL_HOODIES);

    const settings = normalizeStoreSettings(
      (settingsRes.data?.settings as Partial<StoreSettings>) || {},
      DEFAULT_STORE_SETTINGS
    );

    const orders = ((orderRes.data || []) as OrderRow[]).map(mapOrderFromRow);
    const subscribers = ((subRes.data || []) as Array<{ email: string }>).map((r) => r.email);
    const adminAuth: AdminAuthRecord | undefined =
      authRes.data && authRes.data.email && authRes.data.salt && authRes.data.password_hash
        ? {
            email: authRes.data.email,
            salt: authRes.data.salt,
            passwordHash: authRes.data.password_hash,
          }
        : undefined;

    // Best-effort load customer_accounts, customer_wishlists & product_reviews (preserve local fallback if un-migrated)
    let customers: CustomerAccountRecord[] = seedSource?.customers ? [...seedSource.customers] : [];
    let wishlists: Record<string, WishlistItem[]> = seedSource?.wishlists
      ? { ...seedSource.wishlists }
      : {};
    let reviews: ProductReview[] = Array.isArray(seedSource?.reviews) ? [...seedSource.reviews] : [];
    try {
      const [custRes, wishRes, revRes] = await Promise.all([
        client.from('customer_accounts').select('*').order('created_at', { ascending: true }),
        client.from('customer_wishlists').select('*').order('added_at', { ascending: false }),
        client.from('product_reviews').select('*').order('created_at', { ascending: false }),
      ]);
      if (!custRes.error && Array.isArray(custRes.data)) {
        customers = custRes.data.map((row) => ({
          id: String(row.id),
          email: String(row.email),
          fullName: String(row.full_name || ''),
          salt: String(row.salt),
          passwordHash: String(row.password_hash),
          createdAt: String(row.created_at || new Date().toISOString()),
        }));
      }
      if (!wishRes.error && Array.isArray(wishRes.data)) {
        const grouped: Record<string, WishlistItem[]> = {};
        for (const row of wishRes.data) {
          const cid = String(row.customer_id);
          if (!grouped[cid]) grouped[cid] = [];
          grouped[cid].push({
            id: String(row.id),
            productId: String(row.product_id),
            ...(row.variant_id ? { variantId: String(row.variant_id) } : {}),
            ...(row.size ? { size: String(row.size) } : {}),
            addedAt: String(row.added_at || new Date().toISOString()),
          });
        }
        wishlists = grouped;
      }
      if (!revRes.error && Array.isArray(revRes.data)) {
        const seedReviewsById = new Map(
          (Array.isArray(seedSource?.reviews) ? seedSource.reviews : []).map((sr) => [sr.id, sr])
        );
        reviews = revRes.data.map((row) => {
          const seeded = seedReviewsById.get(String(row.id));
          const rowPhotoUrls = Array.isArray(row.photo_urls)
            ? row.photo_urls.filter((u: unknown): u is string => typeof u === 'string' && u.length > 0)
            : seeded?.photoUrls;
          return {
            id: String(row.id),
            orderId: String(row.order_id),
            orderNumber: String(row.order_number || ''),
            productId: String(row.product_id),
            productName: String(row.product_name || ''),
            ...(row.variant_id ? { variantId: String(row.variant_id) } : {}),
            ...(row.color_name ? { colorName: String(row.color_name) } : {}),
            ...(row.size ? { size: String(row.size) } : {}),
            customerName: String(row.customer_name || 'Verified Customer'),
            ...(row.title ? { title: String(row.title) } : seeded?.title ? { title: seeded.title } : {}),
            rating: Math.max(1, Math.min(5, Math.round(Number(row.rating) || 5))),
            comment: String(row.comment || ''),
            status: (['pending', 'approved', 'rejected'].includes(String(row.status))
              ? String(row.status)
              : 'pending') as ReviewStatus,
            ...(rowPhotoUrls && rowPhotoUrls.length > 0 ? { photoUrls: rowPhotoUrls } : {}),
            createdAt: String(row.created_at || new Date().toISOString()),
            ...(row.moderated_at ? { moderatedAt: String(row.moderated_at) } : {}),
          };
        });
      }
    } catch {
      // Tables may not exist yet before migration — fallback seamlessly to local store customers/wishlists/reviews
    }

    // Best-effort load team RBAC tables (preserve local fallback if un-migrated)
    let teamMembers: AdminTeamMember[] = Array.isArray(seedSource?.teamMembers)
      ? [...seedSource.teamMembers]
      : [];
    let adminSessions: AdminSessionRecord[] = Array.isArray(seedSource?.adminSessions)
      ? [...seedSource.adminSessions]
      : [];
    let adminActivityLogs: AdminActivityLogEntry[] = Array.isArray(seedSource?.adminActivityLogs)
      ? [...seedSource.adminActivityLogs]
      : [];
    try {
      const [teamRes, sessRes, logRes] = await Promise.all([
        client.from('admin_team_members').select('*').order('invited_at', { ascending: false }),
        client.from('admin_sessions').select('*').order('last_active_at', { ascending: false }),
        client.from('admin_activity_logs').select('*').order('created_at', { ascending: false }).limit(200),
      ]);
      if (!teamRes.error && Array.isArray(teamRes.data)) {
        teamMembers = teamRes.data.map((row) => ({
          id: String(row.id),
          email: String(row.email).toLowerCase(),
          name: String(row.name || 'Store Manager'),
          role: 'manager',
          status: (['pending', 'active', 'deactivated', 'removed'].includes(String(row.status))
            ? String(row.status)
            : 'pending') as ManagerStatus,
          ...(row.supabase_user_id ? { supabaseUserId: String(row.supabase_user_id) } : {}),
          ...(row.salt ? { salt: String(row.salt) } : {}),
          ...(row.password_hash ? { passwordHash: String(row.password_hash) } : {}),
          ...(row.invite_token_hash ? { inviteTokenHash: String(row.invite_token_hash) } : {}),
          ...(row.invite_expires_at ? { inviteExpiresAt: String(row.invite_expires_at) } : {}),
          invitedBy: String(row.invited_by || ''),
          invitedAt: String(row.invited_at || new Date().toISOString()),
          ...(row.joined_at ? { joinedAt: String(row.joined_at) } : {}),
          ...(row.last_active_at ? { lastActiveAt: String(row.last_active_at) } : {}),
          tokenVersion: Math.max(1, Number(row.token_version) || 1),
          ...(row.revoked_at ? { revokedAt: String(row.revoked_at) } : {}),
          ...(row.revoked_by ? { revokedBy: String(row.revoked_by) } : {}),
        }));
      }
      if (!sessRes.error && Array.isArray(sessRes.data)) {
        adminSessions = sessRes.data.map((row) => ({
          id: String(row.id),
          memberId: String(row.member_id),
          email: String(row.email).toLowerCase(),
          role: (row.role === 'owner' ? 'owner' : 'manager') as AdminRole,
          tokenVersion: Math.max(1, Number(row.token_version) || 1),
          createdAt: String(row.created_at || new Date().toISOString()),
          lastActiveAt: String(row.last_active_at || row.created_at || new Date().toISOString()),
          expiresAt: String(row.expires_at || new Date().toISOString()),
          ...(row.disconnected_at ? { disconnectedAt: String(row.disconnected_at) } : {}),
          ...(row.revoked_at ? { revokedAt: String(row.revoked_at) } : {}),
          ...(row.user_agent ? { userAgent: String(row.user_agent) } : {}),
        }));
      }
      if (!logRes.error && Array.isArray(logRes.data)) {
        adminActivityLogs = logRes.data.map((row) => ({
          id: String(row.id),
          actorId: String(row.actor_id),
          actorEmail: String(row.actor_email),
          actorRole: (row.actor_role === 'owner' ? 'owner' : 'manager') as AdminRole,
          action: String(row.action),
          ...(row.target_type
            ? {
                targetType: String(row.target_type) as AdminActivityLogEntry['targetType'],
              }
            : {}),
          ...(row.target_id ? { targetId: String(row.target_id) } : {}),
          summary: String(row.summary || ''),
          createdAt: String(row.created_at || new Date().toISOString()),
        }));
      }
    } catch {
      // Tables may not exist yet before migration — fallback seamlessly to local store team state
    }

    // Best-effort load rich subscriber records & email campaigns
    let subscriberRecords: SubscriberRecord[] = Array.isArray(seedSource?.subscriberRecords)
      ? [...seedSource.subscriberRecords]
      : [];
    let emailCampaigns: EmailCampaign[] = Array.isArray(seedSource?.emailCampaigns)
      ? [...seedSource.emailCampaigns]
      : [];
    try {
      const subRichRes = await client
        .from('store_subscribers')
        .select('email,status,source,subscribed_at,unsubscribed_at,consent_accepted,unsubscribe_token,created_at');
      if (!subRichRes.error && Array.isArray(subRichRes.data)) {
        subscriberRecords = subRichRes.data.map((row) => ({
          email: String(row.email).toLowerCase(),
          status: row.status === 'unsubscribed' ? 'unsubscribed' : 'subscribed',
          source: (['popup', 'homepage', 'footer', 'admin', 'legacy'].includes(String(row.source))
            ? String(row.source)
            : 'legacy') as SubscriberRecord['source'],
          subscribedAt: String(row.subscribed_at || row.created_at || new Date().toISOString()),
          ...(row.unsubscribed_at ? { unsubscribedAt: String(row.unsubscribed_at) } : {}),
          consentAccepted: row.consent_accepted !== false,
          unsubscribeToken: String(row.unsubscribe_token || ''),
        }));
      }
      const campRes = await client
        .from('email_campaigns')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (!campRes.error && Array.isArray(campRes.data)) {
        emailCampaigns = campRes.data.map((row) => ({
          id: String(row.id),
          name: String(row.subject || 'Campaign'),
          subject: String(row.subject),
          ...(row.preview_text ? { preheader: String(row.preview_text) } : {}),
          bodyText: String(row.body_text || ''),
          ...(row.cta_label ? { ctaLabel: String(row.cta_label) } : {}),
          ...(row.cta_url ? { ctaUrl: String(row.cta_url) } : {}),
          ...(row.featured_product_id ? { featuredProductId: String(row.featured_product_id) } : {}),
          audience: (['all_active', 'recent_30d', 'selected'].includes(String(row.audience))
            ? String(row.audience)
            : 'all_active') as EmailCampaign['audience'],
          selectedEmails: Array.isArray(row.selected_emails)
            ? row.selected_emails.map((e: unknown) => String(e).toLowerCase())
            : [],
          status: (['draft', 'scheduled', 'sending', 'sent', 'partial', 'failed'].includes(String(row.status))
            ? String(row.status)
            : 'draft') as EmailCampaign['status'],
          ...(row.scheduled_at ? { scheduledAt: String(row.scheduled_at) } : {}),
          ...(row.sent_at ? { sentAt: String(row.sent_at) } : {}),
          createdAt: String(row.created_at || new Date().toISOString()),
          recipientCount: Number(row.total_recipients) || 0,
          deliveredCount: Number(row.sent_count) || 0,
          failedCount: Number(row.failed_count) || 0,
          ...(row.error_summary ? { lastError: String(row.error_summary) } : {}),
          logs: Array.isArray(row.logs) ? row.logs : [],
        }));
      }
    } catch {
      // Tables/columns may not exist yet before migration
    }

    return {
      products,
      collections,
      orders,
      subscribers,
      subscriberRecords,
      emailCampaigns,
      settings,
      customers,
      wishlists,
      reviews,
      teamMembers,
      adminSessions,
      adminActivityLogs,
      ...(adminAuth ? { adminAuth } : {}),
    };
  } catch (err) {
    console.warn(
      '[Supabase] Unexpected connection error (falling back to local store):',
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

export async function seedStoreToSupabase(store: StoreData): Promise<void> {
  const client = getClient();
  if (!client) return;

  if (store.collections.length > 0) {
    await client
      .from('store_collections')
      .upsert(store.collections.map((c, idx) => mapCollectionToRow(c, idx)), { onConflict: 'id' });
  }
  if (store.products.length > 0) {
    const { error: pErr } = await client
      .from('store_products')
      .upsert(store.products.map((p, idx) => mapProductToRow(p, idx, true)), { onConflict: 'id' });
    if (pErr && isMissingColumnOrSchemaError(pErr.message)) {
      await client
        .from('store_products')
        .upsert(store.products.map((p, idx) => mapProductToRow(p, idx, false)), { onConflict: 'id' });
    }
    for (const p of store.products) {
      await syncNormalizedProductRelations(client, p);
    }
  }
  if (store.orders.length > 0) {
    const { error: oErr } = await client
      .from('store_orders')
      .upsert(store.orders.map((o) => mapOrderToRow(o, true)), { onConflict: 'id' });
    if (oErr && isMissingColumnOrSchemaError(oErr.message)) {
      await client
        .from('store_orders')
        .upsert(store.orders.map((o) => mapOrderToRow(o, false)), { onConflict: 'id' });
    }
  }
  await client.from('store_settings').upsert(
    {
      id: 'default',
      settings: store.settings || DEFAULT_STORE_SETTINGS,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (store.subscribers.length > 0) {
    await client
      .from('store_subscribers')
      .upsert(
        store.subscribers.map((email) => ({ email })),
        { onConflict: 'email' }
      );
  }
  if (store.adminAuth) {
    await client.from('store_admin_auth').upsert(
      {
        id: 'primary',
        email: store.adminAuth.email,
        salt: store.adminAuth.salt,
        password_hash: store.adminAuth.passwordHash,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  }
}

export async function upsertSupabaseSettings(settings: StoreSettings): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  const { error } = await client.from('store_settings').upsert(
    { id: 'default', settings, updated_at: new Date().toISOString() },
    { onConflict: 'id' }
  );
  if (error) {
    console.warn('[Supabase] saveSettings error:', error.message);
    return false;
  }
  return true;
}

export async function saveSupabaseAdminAuth(auth: AdminAuthRecord): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  const { error } = await client.from('store_admin_auth').upsert(
    {
      id: 'primary',
      email: auth.email,
      salt: auth.salt,
      password_hash: auth.passwordHash,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) {
    console.warn('[Supabase] saveAdminAuth error:', error.message);
    return false;
  }
  return true;
}

export async function upsertSupabaseCollection(col: HeroCollection, sortOrder: number): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  const { error } = await client
    .from('store_collections')
    .upsert({ ...mapCollectionToRow(col, sortOrder), updated_at: new Date().toISOString() }, { onConflict: 'id' });
  if (error) {
    console.warn('[Supabase] upsertCollection error:', error.message);
    return false;
  }
  return true;
}

async function syncNormalizedProductRelations(
  client: SupabaseClient,
  prod: HoodieProduct
): Promise<void> {
  try {
    const nowIso = new Date().toISOString();
    const variants = Array.isArray(prod.variants) ? prod.variants : [];
    const activeVariantIds = new Set(variants.map((v) => v.id));

    if (variants.length > 0) {
      const variantRows = variants.map((v, vIdx) => ({
        id: v.id,
        product_id: prod.id,
        color_name: v.colorName,
        swatch_hex: v.swatchHex || '#EDEBE4',
        secondary_hex: v.secondaryHex || null,
        sku: v.sku || null,
        stock: Math.max(0, Math.round(Number(v.stock) || 0)),
        price_pkr: v.pricePkr ? Math.round(v.pricePkr) : null,
        compare_at_pkr: v.compareAtPkr ? Math.round(v.compareAtPkr) : null,
        primary_image_url: v.imageUrl || v.images?.[0] || null,
        images: Array.isArray(v.images) ? v.images : [],
        video_url: v.videoUrl || null,
        is_default: (prod.defaultVariantId || variants[0]?.id) === v.id,
        sort_order: vIdx,
        updated_at: nowIso,
      }));
      const { error: varErr } = await client
        .from('product_variants')
        .upsert(variantRows, { onConflict: 'id' });
      if (varErr) return;

      // Remove any stale variants that were deleted when editing this product
      const { data: existingVarRows } = await client
        .from('product_variants')
        .select('id')
        .eq('product_id', prod.id);
      if (Array.isArray(existingVarRows)) {
        const staleIds = existingVarRows
          .map((r) => String(r.id))
          .filter((id) => !activeVariantIds.has(id));
        if (staleIds.length > 0) {
          await client.from('product_variants').delete().in('id', staleIds);
        }
      }

      const sizeRows: Array<Record<string, unknown>> = [];
      for (const v of variants) {
        if (!Array.isArray(v.sizeInventory)) continue;
        v.sizeInventory.forEach((s, sIdx) => {
          sizeRows.push({
            id: `${v.id}::${s.size}`,
            product_id: prod.id,
            variant_id: v.id,
            size: s.size,
            stock: Math.max(0, Math.round(Number(s.stock) || 0)),
            available: s.available !== false,
            sku: s.sku || null,
            sort_order: sIdx,
            updated_at: nowIso,
          });
        });
      }
      await client.from('product_variant_sizes').delete().eq('product_id', prod.id);
      if (sizeRows.length > 0) {
        await client
          .from('product_variant_sizes')
          .upsert(sizeRows, { onConflict: 'variant_id,size' });
      }
    }

    // Sync product_images (product-level gallery + variant-level galleries)
    const imageRows: Array<Record<string, unknown>> = [];
    const prodImgs = Array.isArray(prod.images) ? prod.images : [];
    const primaryUrl = prod.primaryImageUrl || prodImgs[0] || '';
    prodImgs.forEach((url, idx) => {
      if (!url) return;
      imageRows.push({
        id: `${prod.id}::img::${idx}`,
        product_id: prod.id,
        variant_id: null,
        image_url: url,
        is_primary: primaryUrl ? url === primaryUrl : idx === 0,
        sort_order: idx,
        created_at: nowIso,
      });
    });
    for (const v of variants) {
      const vImgs = Array.isArray(v.images) ? v.images : [];
      vImgs.forEach((url, idx) => {
        if (!url) return;
        imageRows.push({
          id: `${v.id}::img::${idx}`,
          product_id: prod.id,
          variant_id: v.id,
          image_url: url,
          is_primary: idx === 0,
          sort_order: idx,
          created_at: nowIso,
        });
      });
    }
    await client.from('product_images').delete().eq('product_id', prod.id);
    if (imageRows.length > 0) {
      await client.from('product_images').upsert(imageRows, { onConflict: 'id' });
    }

    // Sync product_videos (product-level + variant-level)
    const videoRows: Array<Record<string, unknown>> = [];
    const prodVids = Array.isArray(prod.videos) && prod.videos.length > 0
      ? prod.videos
      : prod.videoUrl
        ? [prod.videoUrl]
        : [];
    prodVids.forEach((url, idx) => {
      if (!url) return;
      videoRows.push({
        id: `${prod.id}::vid::${idx}`,
        product_id: prod.id,
        variant_id: null,
        video_url: url,
        sort_order: idx,
        created_at: nowIso,
      });
    });
    variants.forEach((v) => {
      if (!v.videoUrl) return;
      videoRows.push({
        id: `${v.id}::vid::0`,
        product_id: prod.id,
        variant_id: v.id,
        video_url: v.videoUrl,
        sort_order: 0,
        created_at: nowIso,
      });
    });
    await client.from('product_videos').delete().eq('product_id', prod.id);
    if (videoRows.length > 0) {
      await client.from('product_videos').upsert(videoRows, { onConflict: 'id' });
    }

    // Sync product_recommendations join table (best-effort; non-blocking before SQL migration)
    const recCfg = sanitizeProductRecommendationsConfig(prod.recommendations, prod.id);
    const recRows: Array<Record<string, unknown>> = [];
    (recCfg.betterDealProductIds || []).forEach((recId, idx) => {
      recRows.push({
        id: `${prod.id}::better_deal::${recId}`,
        product_id: prod.id,
        recommended_product_id: recId,
        section: 'better_deal',
        sort_order: idx,
        updated_at: nowIso,
      });
    });
    (recCfg.similarProductIds || []).forEach((recId, idx) => {
      recRows.push({
        id: `${prod.id}::similar::${recId}`,
        product_id: prod.id,
        recommended_product_id: recId,
        section: 'similar',
        sort_order: idx,
        updated_at: nowIso,
      });
    });
    await client.from('product_recommendations').delete().eq('product_id', prod.id);
    if (recRows.length > 0) {
      await client
        .from('product_recommendations')
        .upsert(recRows, { onConflict: 'product_id,section,recommended_product_id' });
    }
  } catch {
    // Graceful no-op if normalized tables are not yet migrated in Supabase
  }
}

export async function upsertSupabaseProduct(prod: HoodieProduct, sortOrder: number): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  const nowIso = new Date().toISOString();
  let { error } = await client
    .from('store_products')
    .upsert({ ...mapProductToRow(prod, sortOrder, true), updated_at: nowIso }, { onConflict: 'id' });
  if (error && isMissingColumnOrSchemaError(error.message)) {
    const retry = await client
      .from('store_products')
      .upsert({ ...mapProductToRow(prod, sortOrder, false), updated_at: nowIso }, { onConflict: 'id' });
    error = retry.error;
  }
  if (error) {
    console.warn('[Supabase] upsertProduct error:', error.message);
    return false;
  }
  await syncNormalizedProductRelations(client, prod);
  return true;
}

export async function deleteSupabaseProduct(productId: string): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  const { error } = await client.from('store_products').delete().eq('id', productId);
  if (error) {
    console.warn('[Supabase] deleteProduct error:', error.message);
    return false;
  }
  return true;
}

async function syncOrderStatusHistory(client: SupabaseClient, order: OrderRecord): Promise<void> {
  if (!Array.isArray(order.statusHistory) || order.statusHistory.length === 0) return;
  try {
    const rows = order.statusHistory.map((entry, idx) => ({
      id: `${order.id}::hist::${idx}`,
      order_id: order.id,
      status: entry.status,
      actor: entry.actor || 'system',
      note: entry.note || null,
      created_at: entry.at || order.createdAt || new Date().toISOString(),
    }));
    await client.from('order_status_history').upsert(rows, { onConflict: 'id' });
  } catch {
    // Graceful no-op before order_status_history migration
  }
}

export async function insertSupabaseOrder(order: OrderRecord): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  let { error } = await client.from('store_orders').insert(mapOrderToRow(order, true));
  if (error && isMissingColumnOrSchemaError(error.message)) {
    const retry = await client.from('store_orders').insert(mapOrderToRow(order, false));
    error = retry.error;
  }
  if (error) {
    console.warn('[Supabase] insertOrder error:', error.message);
    return false;
  }
  await syncOrderStatusHistory(client, order);
  return true;
}

export async function updateSupabaseOrder(order: OrderRecord): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  const extRow = mapOrderToRow(order, true);
  let { error } = await client
    .from('store_orders')
    .update({
      status: extRow.status,
      customer: extRow.customer,
      items: extRow.items,
      tracking_token: extRow.tracking_token,
      cancelled_at: extRow.cancelled_at,
      cancelled_by: extRow.cancelled_by,
      cancellation_reason: extRow.cancellation_reason,
      stock_restored: extRow.stock_restored,
      status_history: extRow.status_history,
    })
    .eq('id', order.id);
  if (error && isMissingColumnOrSchemaError(error.message)) {
    const coreRow = mapOrderToRow(order, false);
    const retry = await client
      .from('store_orders')
      .update({
        status: coreRow.status,
        customer: coreRow.customer,
        items: coreRow.items,
      })
      .eq('id', order.id);
    error = retry.error;
  }
  if (error) {
    console.warn('[Supabase] updateOrder error:', error.message);
    return false;
  }
  await syncOrderStatusHistory(client, order);
  return true;
}

export async function updateSupabaseOrderStatus(orderId: string, status: OrderRecord['status']): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  const { error } = await client.from('store_orders').update({ status }).eq('id', orderId);
  if (error) {
    console.warn('[Supabase] updateOrderStatus error:', error.message);
    return false;
  }
  return true;
}

export async function updateSupabaseProductStock(
  productId: string,
  stock: number,
  variants?: HoodieProduct['variants']
): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  const payload: Record<string, unknown> = {
    stock: Math.max(0, Math.round(stock)),
    updated_at: new Date().toISOString(),
  };
  if (Array.isArray(variants)) {
    payload.variants = variants;
  }
  const { error } = await client
    .from('store_products')
    .update(payload)
    .eq('id', productId);
  if (error) {
    console.warn('[Supabase] updateProductStock error:', error.message);
    return false;
  }
  if (Array.isArray(variants)) {
    try {
      const nowIso = new Date().toISOString();
      for (const v of variants) {
        await client
          .from('product_variants')
          .update({ stock: Math.max(0, Math.round(Number(v.stock) || 0)), updated_at: nowIso })
          .eq('id', v.id);
        if (Array.isArray(v.sizeInventory)) {
          for (const s of v.sizeInventory) {
            await client
              .from('product_variant_sizes')
              .update({
                stock: Math.max(0, Math.round(Number(s.stock) || 0)),
                available: s.available !== false,
                updated_at: nowIso,
              })
              .eq('variant_id', v.id)
              .eq('size', s.size);
          }
        }
      }
    } catch {
      // Ignore if migration not yet executed
    }
  }
  return true;
}

export async function upsertSupabaseCustomer(customer: CustomerAccountRecord): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client.from('customer_accounts').upsert(
      {
        id: customer.id,
        email: customer.email,
        full_name: customer.fullName,
        salt: customer.salt,
        password_hash: customer.passwordHash,
        created_at: customer.createdAt,
      },
      { onConflict: 'id' }
    );
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

export async function upsertSupabaseWishlistItem(
  customerId: string,
  item: WishlistItem
): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client.from('customer_wishlists').upsert(
      {
        id: item.id,
        customer_id: customerId,
        product_id: item.productId,
        variant_id: item.variantId || null,
        size: item.size || null,
        added_at: item.addedAt,
      },
      { onConflict: 'customer_id,product_id' }
    );
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

export async function deleteSupabaseWishlistItem(
  customerId: string,
  productId: string
): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client
      .from('customer_wishlists')
      .delete()
      .eq('customer_id', customerId)
      .eq('product_id', productId);
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

export async function upsertSupabaseReview(review: ProductReview): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const basePayload = {
      id: review.id,
      order_id: review.orderId,
      order_number: review.orderNumber,
      product_id: review.productId,
      product_name: review.productName,
      variant_id: review.variantId || null,
      color_name: review.colorName || null,
      size: review.size || null,
      customer_name: review.customerName,
      rating: Math.max(1, Math.min(5, Math.round(review.rating))),
      comment: review.comment,
      status: review.status,
      created_at: review.createdAt,
      moderated_at: review.moderatedAt || null,
    };
    const extPayload = {
      ...basePayload,
      title: review.title || null,
      photo_urls: Array.isArray(review.photoUrls) ? review.photoUrls : [],
    };
    let { error } = await client.from('product_reviews').upsert(extPayload, { onConflict: 'id' });
    if (error && isMissingColumnOrSchemaError(error.message)) {
      const retry = await client.from('product_reviews').upsert(basePayload, { onConflict: 'id' });
      error = retry.error;
    }
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

export async function deleteSupabaseReview(reviewId: string): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client.from('product_reviews').delete().eq('id', reviewId);
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

export async function upsertSupabaseTeamMember(member: AdminTeamMember): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client.from('admin_team_members').upsert(
      {
        id: member.id,
        email: member.email.toLowerCase(),
        name: member.name,
        role: member.role,
        status: member.status,
        supabase_user_id: member.supabaseUserId || null,
        salt: member.salt || null,
        password_hash: member.passwordHash || null,
        invite_token_hash: member.inviteTokenHash || null,
        invite_expires_at: member.inviteExpiresAt || null,
        invited_by: member.invitedBy,
        invited_at: member.invitedAt,
        joined_at: member.joinedAt || null,
        last_active_at: member.lastActiveAt || null,
        token_version: member.tokenVersion,
        revoked_at: member.revokedAt || null,
        revoked_by: member.revokedBy || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

export async function upsertSupabaseAdminSession(session: AdminSessionRecord): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client.from('admin_sessions').upsert(
      {
        id: session.id,
        member_id: session.memberId,
        email: session.email.toLowerCase(),
        role: session.role,
        token_version: session.tokenVersion,
        created_at: session.createdAt,
        last_active_at: session.lastActiveAt,
        expires_at: session.expiresAt,
        disconnected_at: session.disconnectedAt || null,
        revoked_at: session.revokedAt || null,
        user_agent: session.userAgent || null,
      },
      { onConflict: 'id' }
    );
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

export async function revokeSupabaseMemberSessions(
  memberId: string,
  revokedAt: string
): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client
      .from('admin_sessions')
      .update({ revoked_at: revokedAt })
      .eq('member_id', memberId)
      .is('revoked_at', null);
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

export async function insertSupabaseActivityLog(entry: AdminActivityLogEntry): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client.from('admin_activity_logs').upsert(
      {
        id: entry.id,
        actor_id: entry.actorId,
        actor_email: entry.actorEmail,
        actor_role: entry.actorRole,
        action: entry.action,
        target_type: entry.targetType || null,
        target_id: entry.targetId || null,
        summary: entry.summary,
        created_at: entry.createdAt,
      },
      { onConflict: 'id' }
    );
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

export async function inviteSupabaseManagerUser(
  email: string,
  name: string,
  redirectTo: string
): Promise<{ ok: boolean; supabaseUserId?: string; emailSent: boolean; error?: string }> {
  const client = getClient();
  if (!client) {
    return { ok: false, emailSent: false };
  }
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await client.auth.admin.inviteUserByEmail(normalizedEmail, {
      redirectTo,
      data: { role: 'manager', name },
    });
    if (!error && data?.user?.id) {
      await client.auth.admin
        .updateUserById(data.user.id, {
          ban_duration: 'none',
          user_metadata: { role: 'manager', name },
          app_metadata: { role: 'manager' },
        })
        .catch(() => null);
      return { ok: true, supabaseUserId: data.user.id, emailSent: true };
    }
    // Check if user already exists in Supabase Auth
    const { data: listData } = await client.auth.admin.listUsers({ page: 1, perPage: 200 });
    const existing = (listData?.users || []).find(
      (u) => String(u.email || '').toLowerCase() === normalizedEmail
    );
    if (existing) {
      await client.auth.admin
        .updateUserById(existing.id, {
          ban_duration: 'none',
          user_metadata: { role: 'manager', name },
          app_metadata: { role: 'manager' },
        })
        .catch(() => null);
      return {
        ok: true,
        supabaseUserId: existing.id,
        emailSent: false,
      };
    }
    // Create placeholder Auth user cleanly if SMTP invite failed/throttled
    const { data: createdData } = await client.auth.admin.createUser({
      email: normalizedEmail,
      email_confirm: true,
      user_metadata: { role: 'manager', name },
      app_metadata: { role: 'manager' },
    });
    if (createdData?.user?.id) {
      return {
        ok: true,
        supabaseUserId: createdData.user.id,
        emailSent: false,
      };
    }
    return { ok: false, emailSent: false, error: error?.message };
  } catch (err) {
    return {
      ok: false,
      emailSent: false,
      error: err instanceof Error ? err.message : 'Supabase invite failed.',
    };
  }
}

export async function upsertSupabaseDirectManagerUser(
  email: string,
  password: string,
  name: string
): Promise<{ ok: boolean; supabaseUserId?: string; error?: string }> {
  const client = getClient();
  if (!client) return { ok: false };
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const { data: created, error } = await client.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: { role: 'manager', name },
      app_metadata: { role: 'manager' },
    });
    if (!error && created?.user?.id) {
      return { ok: true, supabaseUserId: created.user.id };
    }
    const { data: listData } = await client.auth.admin.listUsers({ page: 1, perPage: 200 });
    const existing = (listData?.users || []).find(
      (u) => String(u.email || '').toLowerCase() === normalizedEmail
    );
    if (existing) {
      const { error: updateErr } = await client.auth.admin.updateUserById(existing.id, {
        password,
        email_confirm: true,
        ban_duration: 'none',
        user_metadata: { role: 'manager', name },
        app_metadata: { role: 'manager' },
      });
      if (!updateErr) {
        return { ok: true, supabaseUserId: existing.id };
      }
      return { ok: false, error: updateErr.message };
    }
    return { ok: false, error: error?.message };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to provision Supabase Manager user.',
    };
  }
}

export async function lookupSupabaseManagerByEmail(
  email: string
): Promise<{ id: string; email: string; name: string; banned: boolean } | null> {
  const client = getClient();
  if (!client) return null;
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const { data: listData, error } = await client.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (error) return null;
    const match = (listData?.users || []).find(
      (u) => String(u.email || '').toLowerCase() === normalizedEmail
    );
    if (!match) return null;
    const appRole = String((match.app_metadata as Record<string, unknown> | undefined)?.role || '');
    const userRole = String((match.user_metadata as Record<string, unknown> | undefined)?.role || '');
    if (appRole !== 'manager' && userRole !== 'manager') return null;
    const bannedUntil = (match as { banned_until?: string | null }).banned_until;
    const banned = Boolean(bannedUntil && Date.parse(bannedUntil) > Date.now());
    const name = String((match.user_metadata as Record<string, unknown> | undefined)?.name || 'Store Manager');
    return {
      id: match.id,
      email: normalizedEmail,
      name,
      banned,
    };
  } catch {
    return null;
  }
}

export async function getSupabaseUserByAccessToken(
  accessToken: string
): Promise<{ id: string; email: string } | null> {
  const client = getClient();
  if (!client || !accessToken) return null;
  try {
    const { data, error } = await client.auth.getUser(accessToken);
    if (error || !data?.user?.email) return null;
    return {
      id: data.user.id,
      email: data.user.email.trim().toLowerCase(),
    };
  } catch {
    return null;
  }
}

export async function updateSupabaseManagerPassword(
  userId: string,
  password: string
): Promise<boolean> {
  const client = getClient();
  if (!client || !userId) return false;
  try {
    const { error } = await client.auth.admin.updateUserById(userId, {
      password,
      email_confirm: true,
      ban_duration: 'none',
    });
    return !error;
  } catch {
    return false;
  }
}

export async function verifySupabaseUserPassword(
  email: string,
  password: string
): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  const apiKey = (process.env.SUPABASE_ANON_KEY || cfg.key).trim();
  try {
    const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function setSupabaseManagerBanState(
  userId: string,
  banned: boolean
): Promise<boolean> {
  const client = getClient();
  if (!client || !userId) return false;
  try {
    const { error } = await client.auth.admin.updateUserById(userId, {
      ban_duration: banned ? '876000h' : 'none',
    });
    if (banned) {
      await client.auth.admin.signOut(userId, 'global').catch(() => null);
    }
    return !error;
  } catch {
    return false;
  }
}

export async function addSupabaseSubscriber(email: string): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  const { error } = await client
    .from('store_subscribers')
    .upsert({ email }, { onConflict: 'email' });
  if (error) {
    console.warn('[Supabase] addSubscriber error:', error.message);
    return false;
  }
  return true;
}

export async function upsertSupabaseSubscriberRecord(record: SubscriberRecord): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client.from('store_subscribers').upsert(
      {
        email: record.email.toLowerCase(),
        status: record.status,
        source: record.source,
        subscribed_at: record.subscribedAt,
        unsubscribed_at: record.unsubscribedAt || null,
        consent_accepted: Boolean(record.consentAccepted),
        unsubscribe_token: record.unsubscribeToken || null,
      },
      { onConflict: 'email' }
    );
    if (error && isMissingColumnOrSchemaError(error.message)) {
      return addSupabaseSubscriber(record.email.toLowerCase());
    }
    return !error;
  } catch {
    return false;
  }
}

export async function deleteSupabaseSubscriber(email: string): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client
      .from('store_subscribers')
      .delete()
      .eq('email', email.toLowerCase());
    return !error;
  } catch {
    return false;
  }
}

export async function upsertSupabaseEmailCampaign(campaign: EmailCampaign): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client.from('email_campaigns').upsert(
      {
        id: campaign.id,
        subject: campaign.subject,
        preview_text: campaign.preheader || '',
        body_text: campaign.bodyText,
        cta_label: campaign.ctaLabel || null,
        cta_url: campaign.ctaUrl || null,
        featured_product_id: campaign.featuredProductId || null,
        audience: campaign.audience,
        selected_emails: campaign.selectedEmails || [],
        status: campaign.status,
        scheduled_at: campaign.scheduledAt || null,
        sent_at: campaign.sentAt || null,
        created_at: campaign.createdAt,
        updated_at: new Date().toISOString(),
        created_by: 'owner',
        total_recipients: campaign.recipientCount,
        sent_count: campaign.deliveredCount,
        failed_count: campaign.failedCount,
        provider_name: 'server',
        error_summary: campaign.lastError || null,
        logs: campaign.logs || [],
      },
      { onConflict: 'id' }
    );
    if (error) return false;
    if (Array.isArray(campaign.logs) && campaign.logs.length > 0) {
      const logRows = campaign.logs.map((entry, idx) => ({
        id: `${campaign.id}::${idx}::${entry.email.replace(/[^a-z0-9]/gi, '_')}`,
        campaign_id: campaign.id,
        email: entry.email,
        status: entry.status,
        provider_message_id: entry.messageId || null,
        error: entry.error || null,
        sent_at: entry.at,
      }));
      await client.from('email_campaign_logs').upsert(logRows, { onConflict: 'id' });
    }
    return true;
  } catch {
    return false;
  }
}

export async function deleteSupabaseEmailCampaign(campaignId: string): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client.from('email_campaigns').delete().eq('id', campaignId);
    return !error;
  } catch {
    return false;
  }
}

export async function uploadMediaToSupabase(
  fileName: string,
  buffer: Buffer,
  mimeType: string
): Promise<string | null> {
  const client = getClient();
  if (!client) return null;
  const bucket = getSupabaseBucketName();
  const objectPath = `uploads/${fileName}`;

  let { error } = await client.storage.from(bucket).upload(objectPath, buffer, {
    contentType: mimeType,
    upsert: false,
  });

  if (error && /bucket.*not found/i.test(error.message)) {
    await client.storage.createBucket(bucket, { public: true }).catch(() => null);
    const retry = await client.storage.from(bucket).upload(objectPath, buffer, {
      contentType: mimeType,
      upsert: false,
    });
    error = retry.error;
  }

  if (error) {
    console.warn('[Supabase] Storage upload error (falling back to local disk):', error.message);
    return null;
  }

  const { data } = client.storage.from(bucket).getPublicUrl(objectPath);
  return data?.publicUrl || null;
}

export interface SupabaseSchemaAudit {
  migrationComplete: boolean;
  missingTables: string[];
  missingColumns: string[];
  presentTables: string[];
  bucketPublic: boolean;
}

export async function checkSupabaseHealth(): Promise<{
  configured: boolean;
  tablesReady: boolean;
  storageReady: boolean;
  productCount: number;
  collectionCount: number;
  orderCount: number;
  schemaAudit?: SupabaseSchemaAudit;
  error?: string;
}> {
  const client = getClient();
  if (!client) {
    return {
      configured: false,
      tablesReady: false,
      storageReady: false,
      productCount: 0,
      collectionCount: 0,
      orderCount: 0,
      error: 'SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not configured.',
    };
  }

  try {
    const [colRes, prodRes, ordRes, setRes, subRes, authRes] = await Promise.all([
      client.from('store_collections').select('id', { count: 'exact', head: true }),
      client.from('store_products').select('id', { count: 'exact', head: true }),
      client.from('store_orders').select('id', { count: 'exact', head: true }),
      client.from('store_settings').select('id', { count: 'exact', head: true }),
      client.from('store_subscribers').select('email', { count: 'exact', head: true }),
      client.from('store_admin_auth').select('id', { count: 'exact', head: true }),
    ]);

    const bucketName = getSupabaseBucketName();
    let bucketRes = await client.storage.getBucket(bucketName);
    if (bucketRes.error && /not found/i.test(bucketRes.error.message)) {
      await client.storage.createBucket(bucketName, { public: true }).catch(() => null);
      bucketRes = await client.storage.getBucket(bucketName);
    }

    const upgradeTableNames = [
      'product_variants',
      'product_variant_sizes',
      'product_images',
      'product_videos',
      'product_recommendations',
      'order_status_history',
      'customer_accounts',
      'customer_wishlists',
      'product_reviews',
      'admin_team_members',
      'admin_sessions',
      'admin_activity_logs',
    ] as const;

    const [
      upgradeTableResults,
      prodColImagesRes,
      prodColVideosRes,
      prodColPrimaryRes,
      prodColDefVarRes,
      prodColRecommendationsRes,
      ordColTokenRes,
      ordColCancelledAtRes,
      ordColCancelledByRes,
      ordColCancelReasonRes,
      ordColRestoredRes,
      ordColHistoryRes,
      ordColDiscPctRes,
      ordColDiscTypeRes,
      ordColDiscSubRes,
      ordColThreshMinRes,
      ordColRewardSnapshotRes,
    ] = await Promise.all([
      Promise.all(
        upgradeTableNames.map(async (tbl) => {
          const res = await client.from(tbl).select('id').limit(1);
          return { tbl, ok: !res.error && res.status < 400 };
        })
      ),
      client.from('store_products').select('images').limit(1),
      client.from('store_products').select('videos').limit(1),
      client.from('store_products').select('primary_image_url').limit(1),
      client.from('store_products').select('default_variant_id').limit(1),
      client.from('store_products').select('recommendations').limit(1),
      client.from('store_orders').select('tracking_token').limit(1),
      client.from('store_orders').select('cancelled_at').limit(1),
      client.from('store_orders').select('cancelled_by').limit(1),
      client.from('store_orders').select('cancellation_reason').limit(1),
      client.from('store_orders').select('stock_restored').limit(1),
      client.from('store_orders').select('status_history').limit(1),
      client.from('store_orders').select('discount_pct').limit(1),
      client.from('store_orders').select('discount_type').limit(1),
      client.from('store_orders').select('discounted_subtotal_pkr').limit(1),
      client.from('store_orders').select('threshold_min_subtotal_pkr').limit(1),
      client.from('store_orders').select('reward_snapshot').limit(1),
    ]);

    const presentTables = [
      !colRes.error && colRes.status < 400 ? 'store_collections' : '',
      !prodRes.error && prodRes.status < 400 ? 'store_products' : '',
      !ordRes.error && ordRes.status < 400 ? 'store_orders' : '',
      !setRes.error && setRes.status < 400 ? 'store_settings' : '',
      !subRes.error && subRes.status < 400 ? 'store_subscribers' : '',
      !authRes.error && authRes.status < 400 ? 'store_admin_auth' : '',
      ...upgradeTableResults.filter((r) => r.ok).map((r) => r.tbl),
    ].filter(Boolean);

    const missingTables = upgradeTableResults.filter((r) => !r.ok).map((r) => r.tbl);
    const missingColumns: string[] = [];
    if (prodColImagesRes.error || prodColImagesRes.status >= 400) missingColumns.push('store_products.images');
    if (prodColVideosRes.error || prodColVideosRes.status >= 400) missingColumns.push('store_products.videos');
    if (prodColPrimaryRes.error || prodColPrimaryRes.status >= 400) missingColumns.push('store_products.primary_image_url');
    if (prodColDefVarRes.error || prodColDefVarRes.status >= 400) missingColumns.push('store_products.default_variant_id');
    if (prodColRecommendationsRes.error || prodColRecommendationsRes.status >= 400) missingColumns.push('store_products.recommendations');
    if (ordColTokenRes.error || ordColTokenRes.status >= 400) missingColumns.push('store_orders.tracking_token');
    if (ordColCancelledAtRes.error || ordColCancelledAtRes.status >= 400) missingColumns.push('store_orders.cancelled_at');
    if (ordColCancelledByRes.error || ordColCancelledByRes.status >= 400) missingColumns.push('store_orders.cancelled_by');
    if (ordColCancelReasonRes.error || ordColCancelReasonRes.status >= 400) missingColumns.push('store_orders.cancellation_reason');
    if (ordColRestoredRes.error || ordColRestoredRes.status >= 400) missingColumns.push('store_orders.stock_restored');
    if (ordColHistoryRes.error || ordColHistoryRes.status >= 400) missingColumns.push('store_orders.status_history');
    if (ordColDiscPctRes.error || ordColDiscPctRes.status >= 400) missingColumns.push('store_orders.discount_pct');
    if (ordColDiscTypeRes.error || ordColDiscTypeRes.status >= 400) missingColumns.push('store_orders.discount_type');
    if (ordColDiscSubRes.error || ordColDiscSubRes.status >= 400) missingColumns.push('store_orders.discounted_subtotal_pkr');
    if (ordColThreshMinRes.error || ordColThreshMinRes.status >= 400) missingColumns.push('store_orders.threshold_min_subtotal_pkr');
    if (ordColRewardSnapshotRes.error || ordColRewardSnapshotRes.status >= 400) missingColumns.push('store_orders.reward_snapshot');

    const tableErr =
      colRes.error || prodRes.error || ordRes.error || setRes.error || subRes.error || authRes.error;
    const tablesReady = !tableErr;
    const storageReady = !bucketRes.error && Boolean(bucketRes.data);
    const bucketPublic = Boolean(bucketRes.data?.public);
    const errParts = [
      tableErr ? `Tables: ${tableErr.message}` : '',
      bucketRes.error ? `Storage: ${bucketRes.error.message}` : '',
    ].filter(Boolean);

    return {
      configured: true,
      tablesReady,
      storageReady,
      productCount: prodRes.count ?? 0,
      collectionCount: colRes.count ?? 0,
      orderCount: ordRes.count ?? 0,
      schemaAudit: {
        migrationComplete:
          tablesReady && storageReady && missingTables.length === 0 && missingColumns.length === 0,
        missingTables,
        missingColumns,
        presentTables,
        bucketPublic,
      },
      ...(errParts.length > 0 ? { error: errParts.join(' | ') } : {}),
    };
  } catch (err) {
    return {
      configured: true,
      tablesReady: false,
      storageReady: false,
      productCount: 0,
      collectionCount: 0,
      orderCount: 0,
      error: err instanceof Error ? err.message : 'Supabase check failed.',
    };
  }
}
