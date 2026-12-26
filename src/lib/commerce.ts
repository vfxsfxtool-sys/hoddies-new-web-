import {
  CartItem,
  CartOrderRewardSnapshot,
  CartRewardMilestone,
  CartRewardType,
  CheckoutFormInput,
  HeroCollection,
  HoodieCategory,
  HoodieProduct,
  HoodieSize,
  HoodieVariant,
  OrderRecord,
  OrderStatus,
  ProductRecommendationsConfig,
  SavedDeliveryAddress,
  SizeStockStatus,
  StoreSettings,
  VariantSizeInventory,
  WeightUnit,
  WhatsappOrderTemplates,
} from './types';
import {
  normalizeAnnouncementBarSettings,
  normalizeNavigationMenu,
  normalizeNewsletterPopupSettings,
  normalizeProductStatus,
  normalizeSocialProofSettings,
} from './marketing';

export const FREE_SHIPPING_THRESHOLD_PKR = 12000;
export const STANDARD_SHIPPING_PKR = 350;
export const DEFAULT_CONFIGURABLE_SIZES: HoodieSize[] = ['S', 'M', 'L', 'XL', 'XXL'];
export const ALL_STANDARD_SIZES: HoodieSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export const WEIGHT_UNITS: WeightUnit[] = ['GSM', 'g', 'kg'];

export function formatPKR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `PKR ${safeAmount.toLocaleString('en-PK')}`;
}

export function splitPKR(amount: number): { currency: 'PKR'; amount: string } {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  return {
    currency: 'PKR',
    amount: safeAmount.toLocaleString('en-PK'),
  };
}

export function formatProductWeight(product?: Partial<HoodieProduct> | null): string {
  if (!product) return '';
  if (product.weightValue === null) return '';
  if (
    typeof product.weightValue === 'number' &&
    Number.isFinite(product.weightValue) &&
    product.weightValue > 0
  ) {
    const unit: WeightUnit =
      product.weightUnit === 'g' || product.weightUnit === 'kg' ? product.weightUnit : 'GSM';
    const rounded =
      unit === 'kg' ? Number(product.weightValue.toFixed(3)) : Math.round(product.weightValue * 100) / 100;
    return `${rounded} ${unit}`;
  }
  const specWeight = product.specs?.weight;
  if (typeof specWeight === 'string') {
    return specWeight.trim();
  }
  if (typeof product.gsm === 'number' && Number.isFinite(product.gsm) && product.gsm > 0) {
    return `${Math.round(product.gsm)} GSM`;
  }
  return '';
}

export function parseProductWeightFields(product?: Partial<HoodieProduct> | null): {
  weightValue: string;
  weightUnit: WeightUnit;
} {
  if (!product) return { weightValue: '480', weightUnit: 'GSM' };
  if (product.weightValue === null) {
    const fallbackUnit: WeightUnit =
      product.weightUnit === 'g' || product.weightUnit === 'kg' ? product.weightUnit : 'GSM';
    return { weightValue: '', weightUnit: fallbackUnit };
  }
  if (
    typeof product.weightValue === 'number' &&
    Number.isFinite(product.weightValue) &&
    product.weightValue > 0
  ) {
    const unit: WeightUnit =
      product.weightUnit === 'g' || product.weightUnit === 'kg' ? product.weightUnit : 'GSM';
    return { weightValue: String(product.weightValue), weightUnit: unit };
  }
  const specWeight = typeof product.specs?.weight === 'string' ? product.specs.weight.trim() : '';
  if (specWeight === '' && Number(product.gsm) === 0) {
    return { weightValue: '', weightUnit: 'GSM' };
  }
  const match = specWeight.match(/^(\d+(?:\.\d+)?)\s*(gsm|g|kg)\b/i);
  if (match) {
    const rawUnit = match[2].toLowerCase();
    const weightUnit: WeightUnit = rawUnit === 'kg' ? 'kg' : rawUnit === 'g' ? 'g' : 'GSM';
    return { weightValue: match[1], weightUnit };
  }
  if (typeof product.gsm === 'number' && Number.isFinite(product.gsm) && product.gsm > 0) {
    return { weightValue: String(Math.round(product.gsm)), weightUnit: 'GSM' };
  }
  return { weightValue: '', weightUnit: 'GSM' };
}

export const LOW_STOCK_THRESHOLD = 5;

export function isLowStockProduct(stock: number, threshold = LOW_STOCK_THRESHOLD): boolean {
  return Number.isFinite(stock) && stock > 0 && stock < threshold;
}

export function getSizeInventoryStatus(
  entry: Pick<VariantSizeInventory, 'stock' | 'available'>,
  lowStockThreshold: number = LOW_STOCK_THRESHOLD
): SizeStockStatus {
  if (!entry.available) return 'Disabled';
  const qty = Math.max(0, Math.round(Number(entry.stock) || 0));
  if (qty <= 0) return 'Out of Stock';
  const safeThreshold = Math.max(1, Math.round(Number(lowStockThreshold) || LOW_STOCK_THRESHOLD));
  if (qty < safeThreshold) return 'Low Stock';
  return 'In Stock';
}

export function dedupeMediaUrls(urls: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function normalizeSizeLabel(raw: string): HoodieSize {
  return raw.trim().toUpperCase().slice(0, 12);
}

export function dedupeSizes(sizes: HoodieSize[]): HoodieSize[] {
  const seen = new Set<string>();
  const out: HoodieSize[] = [];
  for (const raw of sizes) {
    const clean = normalizeSizeLabel(String(raw || ''));
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export function buildSizeInventoryFromTotal(
  sizes: HoodieSize[],
  totalStock: number,
  baseSku?: string
): VariantSizeInventory[] {
  const cleanSizes = dedupeSizes(sizes.length > 0 ? sizes : DEFAULT_CONFIGURABLE_SIZES);
  const safeTotal = Math.max(0, Math.round(Number(totalStock) || 0));
  const perSize = Math.floor(safeTotal / cleanSizes.length);
  let remainder = safeTotal % cleanSizes.length;
  return cleanSizes.map((size) => {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    return {
      size,
      stock: perSize + extra,
      available: true,
      ...(baseSku ? { sku: `${baseSku.toUpperCase()}-${size}` } : {}),
    };
  });
}

export function hasVariantSizeInventory(variant?: HoodieVariant | null): boolean {
  return Boolean(variant && Array.isArray(variant.sizeInventory) && variant.sizeInventory.length > 0);
}

export function getVariantImages(
  variant?: HoodieVariant | null,
  product?: HoodieProduct | null
): string[] {
  const prodImages = product
    ? dedupeMediaUrls([
        product.primaryImageUrl,
        ...(Array.isArray(product.images) ? product.images : []),
      ])
    : [];
  const prodLead = prodImages[0] || '';

  if (variant) {
    const rawExplicit = Array.isArray(variant.images) ? dedupeMediaUrls(variant.images) : [];
    const rawLead = typeof variant.imageUrl === 'string' ? variant.imageUrl.trim() : '';
    const specific =
      rawExplicit.length > 0
        ? dedupeMediaUrls([
            ...(rawLead && (!prodLead || rawLead !== prodLead || rawExplicit.includes(rawLead))
              ? [rawLead]
              : []),
            ...rawExplicit,
          ])
        : rawLead && !prodImages.includes(rawLead)
          ? [rawLead]
          : [];

    const isSingleFallbackCopy =
      specific.length === 1 && prodImages.length > 1 && Boolean(prodLead) && specific[0] === prodLead;

    if (specific.length >= 2) {
      return specific;
    }
    if (specific.length === 1 && !isSingleFallbackCopy) {
      return prodImages.length > 1 ? dedupeMediaUrls([specific[0], ...prodImages]) : specific;
    }
  }

  if (prodImages.length > 0) return prodImages;
  if (variant?.imageUrl) return dedupeMediaUrls([variant.imageUrl]);
  return [];
}

export function getProductVideos(
  product?: HoodieProduct | null,
  variant?: HoodieVariant | null
): string[] {
  const list: Array<string | undefined | null> = [];
  if (variant?.videoUrl) list.push(variant.videoUrl);
  if (product?.videoUrl) list.push(product.videoUrl);
  if (Array.isArray(product?.videos)) list.push(...product.videos);
  return dedupeMediaUrls(list);
}

export function hasVariantLevelStock(product: HoodieProduct): boolean {
  return (
    Array.isArray(product.variants) &&
    product.variants.some(
      (v) =>
        hasVariantSizeInventory(v) ||
        (typeof v.stock === 'number' && Number.isFinite(v.stock))
    )
  );
}

export function getVariantStock(variant: HoodieVariant | undefined, product: HoodieProduct): number {
  if (variant && hasVariantSizeInventory(variant)) {
    return variant.sizeInventory!.reduce((sum, entry) => {
      if (!entry.available) return sum;
      return sum + Math.max(0, Math.round(Number(entry.stock) || 0));
    }, 0);
  }
  if (variant && typeof variant.stock === 'number' && Number.isFinite(variant.stock)) {
    return Math.max(0, Math.round(variant.stock));
  }
  return Math.max(0, Math.round(Number(product.stock) || 0));
}

export function getVariantSizeEntry(
  variant: HoodieVariant | undefined,
  product: HoodieProduct,
  size: HoodieSize
): VariantSizeInventory {
  const target = normalizeSizeLabel(String(size || ''));
  if (variant && hasVariantSizeInventory(variant)) {
    const match = variant.sizeInventory!.find(
      (s) => normalizeSizeLabel(String(s.size)) === target
    );
    if (match) {
      return {
        size: match.size,
        stock: Math.max(0, Math.round(Number(match.stock) || 0)),
        available: Boolean(match.available),
        ...(match.sku ? { sku: match.sku } : {}),
      };
    }
    return { size: target, stock: 0, available: false };
  }

  const productSizes = Array.isArray(product.sizes)
    ? product.sizes.map((s) => normalizeSizeLabel(String(s)))
    : [];
  if (productSizes.includes(target)) {
    return {
      size: target,
      stock: getVariantStock(variant, product),
      available: true,
      ...(variant?.sku ? { sku: variant.sku } : {}),
    };
  }
  return { size: target, stock: 0, available: false };
}

export function getVariantSizeStock(
  variant: HoodieVariant | undefined,
  product: HoodieProduct,
  size: HoodieSize
): number {
  const entry = getVariantSizeEntry(variant, product, size);
  if (!entry.available) return 0;
  return Math.max(0, entry.stock);
}

export function isVariantSizeAvailable(
  variant: HoodieVariant | undefined,
  product: HoodieProduct,
  size: HoodieSize
): boolean {
  return getVariantSizeStock(variant, product, size) > 0;
}

export function getProductDisplaySizes(
  product: HoodieProduct,
  variant?: HoodieVariant | null
): HoodieSize[] {
  if (variant && hasVariantSizeInventory(variant)) {
    return variant.sizeInventory!.map((s) => s.size);
  }
  if (Array.isArray(product.sizes) && product.sizes.length > 0) {
    return dedupeSizes(product.sizes);
  }
  return [...DEFAULT_CONFIGURABLE_SIZES];
}

export function getFirstAvailableSize(
  variant: HoodieVariant | undefined,
  product: HoodieProduct,
  preferredSize?: HoodieSize
): HoodieSize | '' {
  const displaySizes = getProductDisplaySizes(product, variant);
  if (preferredSize) {
    const norm = normalizeSizeLabel(String(preferredSize));
    if (
      displaySizes.some((s) => normalizeSizeLabel(String(s)) === norm) &&
      isVariantSizeAvailable(variant, product, norm)
    ) {
      return norm;
    }
  }
  const firstInStock = displaySizes.find((sz) => isVariantSizeAvailable(variant, product, sz));
  return firstInStock || '';
}

export function getVariantSku(
  product: HoodieProduct,
  variant?: HoodieVariant | null,
  size?: HoodieSize
): string {
  if (size && variant && hasVariantSizeInventory(variant)) {
    const entry = getVariantSizeEntry(variant, product, size);
    if (entry.sku && entry.sku.trim()) {
      return entry.sku.trim().toUpperCase();
    }
  }
  if (variant?.sku && variant.sku.trim()) {
    return variant.sku.trim().toUpperCase();
  }
  const prodCode =
    product.name
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 4) || 'HOOD';
  const colorCode =
    (variant?.colorName || 'BASE')
      .split(/[\s/]+/)[0]
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 3) || 'VAR';
  return `ZRV-${prodCode}-${colorCode}`;
}

export function getTotalProductStock(product: HoodieProduct): number {
  if (hasVariantLevelStock(product)) {
    return product.variants.reduce((sum, v) => {
      if (hasVariantSizeInventory(v) || (typeof v.stock === 'number' && Number.isFinite(v.stock))) {
        return sum + getVariantStock(v, product);
      }
      return sum;
    }, 0);
  }
  return Math.max(0, Math.round(Number(product.stock) || 0));
}

export function getDefaultVariant(
  product: HoodieProduct,
  preferredVariantId?: string
): HoodieVariant | undefined {
  if (!Array.isArray(product.variants) || product.variants.length === 0) return undefined;
  if (preferredVariantId) {
    const preferred = product.variants.find((v) => v.id === preferredVariantId);
    if (preferred) return preferred;
  }
  if (product.defaultVariantId) {
    const byDefault = product.variants.find((v) => v.id === product.defaultVariantId);
    if (byDefault) return byDefault;
  }
  const inStock = product.variants.find((v) => getVariantStock(v, product) > 0);
  return inStock || product.variants[0];
}

export function getPrimaryProductImage(product: HoodieProduct): string {
  const def = getDefaultVariant(product);
  const defImages = getVariantImages(def, product);
  if (defImages.length > 0) return defImages[0];
  if (product.primaryImageUrl) return product.primaryImageUrl;
  if (Array.isArray(product.images) && product.images.length > 0) return product.images[0];
  return product.variants[0]?.imageUrl || '';
}

export interface EffectivePricing {
  pricePkr: number;
  compareAtPkr?: number;
  discountPct: number;
}

export function getEffectiveVariantPricing(
  product: HoodieProduct,
  variant?: HoodieVariant | null
): EffectivePricing {
  const hasVariantPrice =
    variant &&
    typeof variant.pricePkr === 'number' &&
    Number.isFinite(variant.pricePkr) &&
    variant.pricePkr > 0;

  const selling = hasVariantPrice
    ? Math.round(Number(variant.pricePkr))
    : Math.max(0, Math.round(Number(product.pricePkr) || 0));

  const rawCompareCandidate = hasVariantPrice
    ? variant?.compareAtPkr
    : variant?.compareAtPkr && Number(variant.compareAtPkr) > selling
      ? variant.compareAtPkr
      : product.compareAtPkr;

  const parsedCompare =
    rawCompareCandidate !== undefined &&
    rawCompareCandidate !== null &&
    Number.isFinite(Number(rawCompareCandidate))
      ? Math.round(Number(rawCompareCandidate))
      : undefined;

  const compareAtPkr =
    parsedCompare && parsedCompare > selling ? parsedCompare : undefined;

  const discountPct =
    compareAtPkr && compareAtPkr > selling
      ? Math.round(((compareAtPkr - selling) / compareAtPkr) * 100)
      : 0;

  return {
    pricePkr: selling,
    ...(compareAtPkr ? { compareAtPkr } : {}),
    discountPct,
  };
}

export interface ThresholdDiscountOptions {
  active?: boolean;
  minSubtotalPkr?: number;
  discountPct?: number;
  maxDiscountPkr?: number;
  cartRewardsEnabled?: boolean;
  cartRewardMilestones?: CartRewardMilestone[];
}

export interface CartRewardsEvaluation {
  rewardsEnabled: boolean;
  allMilestones: CartRewardMilestone[];
  enabledMilestones: CartRewardMilestone[];
  unlockedMilestones: CartRewardMilestone[];
  newlyEligibleDiscountMilestone: CartRewardMilestone | null;
  nextMilestone: CartRewardMilestone | null;
  freeShippingMilestone: CartRewardMilestone | null;
  freeShippingUnlocked: boolean;
  freeShippingTargetPkr: number;
  freeShippingRemainingPkr: number;
  freeShippingProgressPct: number;
  highestDiscountMilestone: CartRewardMilestone | null;
  discountPkr: number;
  discountPct: number;
  discountType?: 'threshold' | 'fixed';
  discountTitle: string;
  nextRemainingPkr: number;
  overallProgressPct: number;
  markerPositionsPct: number[];
  shippingPkr: number;
  rewardSnapshot: CartOrderRewardSnapshot;
}

export interface CartTotals {
  subtotalPkr: number;
  discountPkr: number;
  discountPct: number;
  discountType?: 'threshold' | 'promo' | 'fixed';
  discountTitle?: string;
  discountedSubtotalPkr: number;
  thresholdDiscountEnabled: boolean;
  thresholdDiscountApplied: boolean;
  thresholdDiscountMinSubtotalPkr: number;
  thresholdDiscountPct: number;
  thresholdDiscountPkr: number;
  thresholdDiscountRemainingPkr: number;
  thresholdDiscountProgressPct: number;
  promoDiscountPkr: number;
  shippingPkr: number;
  freeShippingRemainingPkr: number;
  freeShippingProgressPct: number;
  totalPkr: number;
  itemCount: number;
  rewards: CartRewardsEvaluation;
}

const VALID_REWARD_TYPES: ReadonlySet<CartRewardType> = new Set([
  'free_shipping',
  'percentage_discount',
  'fixed_discount',
]);

export function formatRewardShortLabel(
  milestone: Pick<CartRewardMilestone, 'rewardType' | 'discountPct' | 'discountAmountPkr' | 'title'>
): string {
  const customTitle = typeof milestone.title === 'string' ? milestone.title.trim() : '';
  if (customTitle) return customTitle;
  if (milestone.rewardType === 'free_shipping') {
    return 'FREE SHIPPING';
  }
  if (milestone.rewardType === 'percentage_discount') {
    const pct = Math.max(0, Math.min(80, Math.round(Number(milestone.discountPct) || 0)));
    return `${pct}% OFF`;
  }
  const amt = Math.max(0, Math.round(Number(milestone.discountAmountPkr) || 0));
  return `${formatPKR(amt)} OFF`;
}

export function formatMilestoneUnlockedMessage(milestone: CartRewardMilestone): string {
  const pct = Math.max(0, Math.min(80, Math.round(Number(milestone.discountPct) || 0)));
  const amt = Math.max(0, Math.round(Number(milestone.discountAmountPkr) || 0));
  const rewardLabel = formatRewardShortLabel(milestone);
  const raw = typeof milestone.message === 'string' ? milestone.message.trim() : '';
  if (raw) {
    return raw
      .replace(/\{pct\}/gi, String(pct))
      .replace(/\{amount\}/gi, formatPKR(amt))
      .replace(/\{reward\}/gi, rewardLabel)
      .replace(/\{(\d+(?:,\d{3})*)\}(\s*%)/g, '$1$2')
      .replace(/\{(\d+(?:,\d{3})*)\}/g, (_, num: string) =>
        milestone.rewardType === 'fixed_discount' ? `PKR ${num}` : num
      );
  }
  if (milestone.rewardType === 'free_shipping') {
    return 'Free Nationwide Delivery unlocked across Pakistan.';
  }
  if (milestone.rewardType === 'percentage_discount') {
    return `Congratulations! You unlocked ${pct}% OFF.`;
  }
  return `Congratulations! ${formatPKR(amt)} OFF unlocked.`;
}

export function computeMilestoneDiscountPkr(
  milestone: CartRewardMilestone,
  subtotalPkr: number
): number {
  const cleanSubtotal = Math.max(0, Math.round(Number(subtotalPkr) || 0));
  if (!milestone.enabled || cleanSubtotal <= 0 || cleanSubtotal < milestone.targetSubtotalPkr) {
    return 0;
  }
  if (milestone.rewardType === 'percentage_discount') {
    const pct = Math.max(0, Math.min(80, Math.round(Number(milestone.discountPct) || 0)));
    if (pct <= 0) return 0;
    const raw = Math.round((cleanSubtotal * pct) / 100);
    const cap = Math.max(0, Math.round(Number(milestone.maxDiscountPkr) || 0));
    const capped = cap > 0 ? Math.min(raw, cap) : raw;
    return Math.min(cleanSubtotal, capped);
  }
  if (milestone.rewardType === 'fixed_discount') {
    const fixedAmt = Math.max(0, Math.round(Number(milestone.discountAmountPkr) || 0));
    if (fixedAmt <= 0) return 0;
    return Math.min(cleanSubtotal, fixedAmt);
  }
  return 0;
}

export function buildDefaultCartRewardMilestones(
  settings?: Partial<StoreSettings> | null
): CartRewardMilestone[] {
  const freeShipTarget = Math.max(
    0,
    Math.round(Number(settings?.freeShippingThresholdPkr ?? FREE_SHIPPING_THRESHOLD_PKR) || 0)
  );
  const tier1Active = Boolean(settings?.thresholdDiscountActive);
  const tier1Target = Math.max(
    1,
    Math.round(Number(settings?.thresholdDiscountMinSubtotalPkr ?? 15000) || 15000)
  );
  const tier1Pct = Math.max(
    1,
    Math.min(80, Math.round(Number(settings?.thresholdDiscountPct ?? 10) || 10))
  );
  const tier1Max = Math.max(0, Math.round(Number(settings?.thresholdDiscountMaxPkr ?? 0) || 0));
  const tier1Msg =
    typeof settings?.thresholdDiscountMessage === 'string' && settings.thresholdDiscountMessage.trim()
      ? settings.thresholdDiscountMessage.trim()
      : 'Congratulations! You unlocked {pct}% OFF automatically.';

  const list: CartRewardMilestone[] = [];
  if (freeShipTarget > 0) {
    list.push({
      id: 'rw-free-shipping',
      enabled: true,
      targetSubtotalPkr: freeShipTarget,
      rewardType: 'free_shipping',
      title: 'FREE SHIPPING',
      message: 'Free Nationwide Delivery unlocked across Pakistan.',
      order: 0,
    });
  }
  list.push({
    id: 'rw-tier-1',
    enabled: tier1Active,
    targetSubtotalPkr: tier1Target,
    rewardType: 'percentage_discount',
    discountPct: tier1Pct,
    maxDiscountPkr: tier1Max,
    title: `${tier1Pct}% OFF`,
    message: tier1Msg,
    order: 1,
  });
  list.push({
    id: 'rw-tier-2',
    enabled: false,
    targetSubtotalPkr: Math.max(20000, tier1Target + 5000),
    rewardType: 'percentage_discount',
    discountPct: Math.min(80, Math.max(15, tier1Pct + 5)),
    maxDiscountPkr: 0,
    title: `${Math.min(80, Math.max(15, tier1Pct + 5))}% OFF`,
    message: 'Top Reward unlocked — 15% OFF applied automatically.',
    order: 2,
  });

  return list.sort((a, b) => a.targetSubtotalPkr - b.targetSubtotalPkr || (a.order ?? 0) - (b.order ?? 0));
}

export function normalizeCartRewardMilestones(
  rawList: unknown,
  fallbackSettings?: Partial<StoreSettings> | null
): CartRewardMilestone[] {
  if (!Array.isArray(rawList)) {
    return buildDefaultCartRewardMilestones(fallbackSettings);
  }
  const seen = new Set<string>();
  const out: CartRewardMilestone[] = [];

  rawList.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const item = rawItem as Partial<CartRewardMilestone>;
    const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `rw-${idx + 1}`;
    const id = seen.has(rawId) ? `${rawId}-${idx + 1}` : rawId;
    seen.add(id);

    const rewardType: CartRewardType =
      item.rewardType && VALID_REWARD_TYPES.has(item.rewardType)
        ? item.rewardType
        : 'percentage_discount';
    const targetSubtotalPkr = Math.max(
      1,
      Math.min(10000000, Math.round(Number(item.targetSubtotalPkr) || 1))
    );
    const enabled = item.enabled !== false;
    const order =
      item.order !== undefined && Number.isFinite(Number(item.order))
        ? Math.max(0, Math.round(Number(item.order)))
        : idx;

    const cleanTitle =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim().slice(0, 36)
        : undefined;
    const cleanMessage =
      typeof item.message === 'string' && item.message.trim()
        ? item.message.trim().slice(0, 180)
        : undefined;

    if (rewardType === 'free_shipping') {
      out.push({
        id,
        enabled,
        targetSubtotalPkr,
        rewardType,
        ...(cleanTitle ? { title: cleanTitle } : { title: 'FREE SHIPPING' }),
        ...(cleanMessage ? { message: cleanMessage } : {}),
        order,
      });
    } else if (rewardType === 'percentage_discount') {
      const discountPct = Math.max(1, Math.min(80, Math.round(Number(item.discountPct) || 10)));
      const maxDiscountPkr = Math.max(
        0,
        Math.min(10000000, Math.round(Number(item.maxDiscountPkr) || 0))
      );
      out.push({
        id,
        enabled,
        targetSubtotalPkr,
        rewardType,
        discountPct,
        maxDiscountPkr,
        ...(cleanTitle ? { title: cleanTitle } : { title: `${discountPct}% OFF` }),
        ...(cleanMessage ? { message: cleanMessage } : {}),
        order,
      });
    } else {
      const hasExplicitAmt =
        item.discountAmountPkr !== undefined &&
        item.discountAmountPkr !== null &&
        String(item.discountAmountPkr).trim() !== '';
      const parsedAmt = hasExplicitAmt ? Number(item.discountAmountPkr) : 500;
      const discountAmountPkr = Number.isFinite(parsedAmt)
        ? Math.max(0, Math.min(1000000, Math.round(parsedAmt)))
        : 0;
      out.push({
        id,
        enabled,
        targetSubtotalPkr,
        rewardType,
        discountAmountPkr,
        ...(cleanTitle ? { title: cleanTitle } : { title: `${formatPKR(discountAmountPkr)} OFF` }),
        ...(cleanMessage ? { message: cleanMessage } : {}),
        order,
      });
    }
  });

  return out.sort((a, b) => a.targetSubtotalPkr - b.targetSubtotalPkr || (a.order ?? 0) - (b.order ?? 0));
}

export function getThresholdDiscountOptions(
  settings?: Partial<StoreSettings> | null
): ThresholdDiscountOptions {
  if (!settings) {
    return {
      active: false,
      minSubtotalPkr: 0,
      discountPct: 0,
      maxDiscountPkr: 0,
      cartRewardsEnabled: true,
    };
  }
  const milestones = Array.isArray(settings.cartRewardMilestones)
    ? normalizeCartRewardMilestones(settings.cartRewardMilestones, settings)
    : undefined;
  return {
    active: Boolean(settings.thresholdDiscountActive),
    minSubtotalPkr: Math.max(0, Math.round(Number(settings.thresholdDiscountMinSubtotalPkr) || 0)),
    discountPct: Math.max(0, Math.min(80, Math.round(Number(settings.thresholdDiscountPct) || 0))),
    maxDiscountPkr: Math.max(0, Math.round(Number(settings.thresholdDiscountMaxPkr) || 0)),
    cartRewardsEnabled: settings.cartRewardsEnabled !== false,
    ...(milestones ? { cartRewardMilestones: milestones } : {}),
  };
}

export function formatThresholdUnlockedMessage(
  settings?: Partial<StoreSettings> | null,
  discountPct?: number
): string {
  const pct = Math.max(
    0,
    Math.min(80, Math.round(Number(discountPct ?? settings?.thresholdDiscountPct) || 0))
  );
  const raw = String(settings?.thresholdDiscountMessage || '').trim();
  if (raw) {
    return raw.replace(/\{pct\}/gi, String(pct));
  }
  return `Congratulations! You've unlocked ${pct}% OFF.`;
}

export function computePiecewiseRewardsProgress(
  subtotalPkr: number,
  enabledMilestones: CartRewardMilestone[]
): { overallProgressPct: number; markerPositionsPct: number[] } {
  const count = enabledMilestones.length;
  if (count === 0) {
    return { overallProgressPct: 0, markerPositionsPct: [] };
  }
  const markerPositionsPct = enabledMilestones.map((_, idx) =>
    Number((((idx + 1) / count) * 100).toFixed(2))
  );
  const cleanSubtotal = Math.max(0, subtotalPkr);
  if (cleanSubtotal <= 0) {
    return { overallProgressPct: 0, markerPositionsPct };
  }

  let prevTarget = 0;
  let prevPos = 0;
  for (let i = 0; i < count; i++) {
    const target = enabledMilestones[i].targetSubtotalPkr;
    const pos = markerPositionsPct[i];
    if (cleanSubtotal < target) {
      const span = Math.max(1, target - prevTarget);
      const ratio = Math.max(0, Math.min(1, (cleanSubtotal - prevTarget) / span));
      return {
        overallProgressPct: Number((prevPos + ratio * (pos - prevPos)).toFixed(2)),
        markerPositionsPct,
      };
    }
    prevTarget = target;
    prevPos = pos;
  }

  return { overallProgressPct: 100, markerPositionsPct };
}

export function evaluateCartRewards(
  subtotalPkr: number,
  options?: {
    freeShippingThresholdPkr?: number;
    standardShippingPkr?: number;
    thresholdOptions?: ThresholdDiscountOptions;
  }
): CartRewardsEvaluation {
  const cleanSubtotal = Math.max(0, Math.round(Number(subtotalPkr) || 0));
  const thresholdPkr = Math.max(
    0,
    Math.round(Number(options?.freeShippingThresholdPkr ?? FREE_SHIPPING_THRESHOLD_PKR) || 0)
  );
  const stdShipPkr = Math.max(
    0,
    Math.round(Number(options?.standardShippingPkr ?? STANDARD_SHIPPING_PKR) || 0)
  );
  const tOpts = options?.thresholdOptions;
  const rewardsEnabled = tOpts?.cartRewardsEnabled !== false;

  let allMilestones: CartRewardMilestone[];
  if (Array.isArray(tOpts?.cartRewardMilestones)) {
    allMilestones = normalizeCartRewardMilestones(tOpts.cartRewardMilestones, {
      freeShippingThresholdPkr: thresholdPkr,
      thresholdDiscountActive: Boolean(tOpts.active),
      thresholdDiscountMinSubtotalPkr: tOpts.minSubtotalPkr,
      thresholdDiscountPct: tOpts.discountPct,
      thresholdDiscountMaxPkr: tOpts.maxDiscountPkr,
    });
  } else {
    allMilestones = [];
    if (thresholdPkr > 0) {
      allMilestones.push({
        id: 'rw-free-shipping',
        enabled: true,
        targetSubtotalPkr: thresholdPkr,
        rewardType: 'free_shipping',
        title: 'FREE SHIPPING',
        message: 'Free Nationwide Delivery unlocked across Pakistan.',
        order: 0,
      });
    }
    const minDisc = Math.max(0, Math.round(Number(tOpts?.minSubtotalPkr) || 0));
    const discPct = Math.max(0, Math.min(80, Math.round(Number(tOpts?.discountPct) || 0)));
    if (tOpts?.active && minDisc > 0 && discPct > 0) {
      allMilestones.push({
        id: 'rw-tier-1',
        enabled: true,
        targetSubtotalPkr: minDisc,
        rewardType: 'percentage_discount',
        discountPct: discPct,
        maxDiscountPkr: Math.max(0, Math.round(Number(tOpts.maxDiscountPkr) || 0)),
        title: `${discPct}% OFF`,
        message: `Congratulations! You unlocked ${discPct}% OFF.`,
        order: 1,
      });
    }
    allMilestones.sort((a, b) => a.targetSubtotalPkr - b.targetSubtotalPkr);
  }

  const enabledMilestones = rewardsEnabled
    ? allMilestones.filter((m) => m.enabled && m.targetSubtotalPkr > 0)
    : [];

  const unlockedMilestones =
    cleanSubtotal > 0
      ? enabledMilestones.filter((m) => cleanSubtotal >= m.targetSubtotalPkr)
      : [];

  const nextMilestone =
    enabledMilestones.find((m) => cleanSubtotal < m.targetSubtotalPkr) || null;

  // Free Shipping evaluation
  const freeShippingMilestones = enabledMilestones.filter(
    (m) => m.rewardType === 'free_shipping'
  );
  const lowestFreeShipMilestone = freeShippingMilestones[0] || null;

  let freeShippingTargetPkr = 0;
  let freeShippingUnlocked = false;
  if (!rewardsEnabled) {
    freeShippingTargetPkr = thresholdPkr;
    freeShippingUnlocked = cleanSubtotal > 0 && (thresholdPkr === 0 || cleanSubtotal >= thresholdPkr);
  } else if (lowestFreeShipMilestone) {
    freeShippingTargetPkr = lowestFreeShipMilestone.targetSubtotalPkr;
    freeShippingUnlocked = cleanSubtotal > 0 && cleanSubtotal >= freeShippingTargetPkr;
  } else {
    freeShippingTargetPkr = 0;
    freeShippingUnlocked = false;
  }

  const shippingPkr =
    cleanSubtotal === 0 || freeShippingUnlocked ? 0 : stdShipPkr;
  const freeShippingRemainingPkr =
    freeShippingTargetPkr > 0 ? Math.max(0, freeShippingTargetPkr - cleanSubtotal) : 0;
  const freeShippingProgressPct =
    freeShippingTargetPkr > 0
      ? Math.min(100, Math.round((cleanSubtotal / freeShippingTargetPkr) * 100))
      : freeShippingUnlocked
        ? 100
        : 0;

  // Pick single highest saving eligible discount milestone (non-stacking between discount tiers)
  const discountMilestones = enabledMilestones.filter(
    (m) => m.rewardType === 'percentage_discount' || m.rewardType === 'fixed_discount'
  );
  let highestDiscountMilestone: CartRewardMilestone | null = null;
  let discountPkr = 0;

  if (cleanSubtotal > 0) {
    for (const m of discountMilestones) {
      if (cleanSubtotal < m.targetSubtotalPkr) continue;
      const saving = computeMilestoneDiscountPkr(m, cleanSubtotal);
      if (
        saving > discountPkr ||
        (saving > 0 &&
          saving === discountPkr &&
          highestDiscountMilestone &&
          m.targetSubtotalPkr > highestDiscountMilestone.targetSubtotalPkr)
      ) {
        discountPkr = saving;
        highestDiscountMilestone = m;
      }
    }
  }

  const discountPct =
    highestDiscountMilestone?.rewardType === 'percentage_discount'
      ? Math.max(0, Math.min(80, Math.round(Number(highestDiscountMilestone.discountPct) || 0)))
      : 0;
  const discountType: 'threshold' | 'fixed' | undefined =
    discountPkr > 0 && highestDiscountMilestone
      ? highestDiscountMilestone.rewardType === 'fixed_discount'
        ? 'fixed'
        : 'threshold'
      : undefined;
  const discountTitle = highestDiscountMilestone
    ? formatRewardShortLabel(highestDiscountMilestone)
    : '';

  const nextRemainingPkr = nextMilestone
    ? Math.max(0, nextMilestone.targetSubtotalPkr - cleanSubtotal)
    : 0;

  const { overallProgressPct, markerPositionsPct } = computePiecewiseRewardsProgress(
    cleanSubtotal,
    enabledMilestones
  );

  const rewardSnapshot: CartOrderRewardSnapshot = {
    freeShippingUnlocked,
    ...(freeShippingUnlocked && lowestFreeShipMilestone
      ? { freeShippingMilestoneId: lowestFreeShipMilestone.id }
      : {}),
    ...(highestDiscountMilestone && discountPkr > 0
      ? {
          discountMilestoneId: highestDiscountMilestone.id,
          discountRewardType: highestDiscountMilestone.rewardType,
          discountTitle,
          discountTargetSubtotalPkr: highestDiscountMilestone.targetSubtotalPkr,
          ...(discountPct > 0 ? { discountPct } : {}),
          discountAmountPkr: discountPkr,
        }
      : {}),
    unlockedMilestoneIds: unlockedMilestones.map((m) => m.id),
  };

  return {
    rewardsEnabled,
    allMilestones,
    enabledMilestones,
    unlockedMilestones,
    newlyEligibleDiscountMilestone: highestDiscountMilestone,
    nextMilestone,
    freeShippingMilestone: lowestFreeShipMilestone,
    freeShippingUnlocked,
    freeShippingTargetPkr,
    freeShippingRemainingPkr,
    freeShippingProgressPct,
    highestDiscountMilestone,
    discountPkr,
    discountPct,
    ...(discountType ? { discountType } : {}),
    discountTitle,
    nextRemainingPkr,
    overallProgressPct,
    markerPositionsPct,
    shippingPkr,
    rewardSnapshot,
  };
}

export function calculateCartTotals(
  items: CartItem[],
  thresholdPkr: number = FREE_SHIPPING_THRESHOLD_PKR,
  standardShippingPkr: number = STANDARD_SHIPPING_PKR,
  promoDiscountPct: number = 0,
  thresholdOptions?: ThresholdDiscountOptions
): CartTotals {
  const subtotalPkr = items.reduce(
    (sum, item) =>
      sum +
      Math.max(0, Math.round(Number(item.pricePkr) || 0)) *
        Math.max(0, Math.round(Number(item.quantity) || 0)),
    0
  );
  const itemCount = items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(Number(item.quantity) || 0)),
    0
  );

  const rewards = evaluateCartRewards(subtotalPkr, {
    freeShippingThresholdPkr: thresholdPkr,
    standardShippingPkr,
    thresholdOptions,
  });

  const discountMilestones = rewards.enabledMilestones.filter(
    (m) => m.rewardType === 'percentage_discount' || m.rewardType === 'fixed_discount'
  );
  const nextOrActiveDiscountMilestone =
    rewards.highestDiscountMilestone ||
    discountMilestones.find((m) => subtotalPkr < m.targetSubtotalPkr) ||
    discountMilestones[discountMilestones.length - 1] ||
    null;

  const thresholdDiscountEnabled = Boolean(
    rewards.rewardsEnabled && discountMilestones.length > 0
  );
  const minThresholdSubtotal = nextOrActiveDiscountMilestone?.targetSubtotalPkr || 0;
  const thresholdPct =
    nextOrActiveDiscountMilestone?.rewardType === 'percentage_discount'
      ? Math.max(0, Math.min(80, Math.round(Number(nextOrActiveDiscountMilestone.discountPct) || 0)))
      : rewards.discountPct;
  const thresholdDiscountPkr = rewards.discountPkr;
  const thresholdDiscountRemainingPkr = thresholdDiscountEnabled
    ? Math.max(0, minThresholdSubtotal - subtotalPkr)
    : 0;
  const thresholdDiscountProgressPct =
    thresholdDiscountEnabled && minThresholdSubtotal > 0
      ? Math.min(100, Math.round((subtotalPkr / minThresholdSubtotal) * 100))
      : 0;

  // Optional Promo Code Discount (never stacked twice with automatic reward discount)
  const clampedPromoPct = Math.max(
    0,
    Math.min(80, Number.isFinite(promoDiscountPct) ? Math.round(promoDiscountPct) : 0)
  );
  const promoDiscountPkr = Math.min(
    subtotalPkr,
    Math.round((subtotalPkr * clampedPromoPct) / 100)
  );

  let discountPkr = 0;
  let discountPct = 0;
  let discountType: 'threshold' | 'promo' | 'fixed' | undefined;
  let discountTitle = '';
  let thresholdDiscountApplied = false;

  if (thresholdDiscountPkr > 0 || promoDiscountPkr > 0) {
    // Prevent double discounting: apply only the single highest active promotion
    if (promoDiscountPkr > thresholdDiscountPkr) {
      discountPkr = promoDiscountPkr;
      discountPct = clampedPromoPct;
      discountType = 'promo';
      discountTitle = `${clampedPromoPct}% OFF Promo`;
    } else {
      discountPkr = thresholdDiscountPkr;
      discountPct = rewards.discountPct;
      discountType = rewards.discountType || 'threshold';
      discountTitle = rewards.discountTitle;
      thresholdDiscountApplied = true;
    }
  }

  const discountedSubtotalPkr = Math.max(0, subtotalPkr - discountPkr);
  const shippingPkr = rewards.shippingPkr;

  return {
    subtotalPkr,
    discountPkr,
    discountPct,
    ...(discountType ? { discountType } : {}),
    ...(discountTitle ? { discountTitle } : {}),
    discountedSubtotalPkr,
    thresholdDiscountEnabled,
    thresholdDiscountApplied,
    thresholdDiscountMinSubtotalPkr: minThresholdSubtotal,
    thresholdDiscountPct: thresholdPct,
    thresholdDiscountPkr,
    thresholdDiscountRemainingPkr,
    thresholdDiscountProgressPct,
    promoDiscountPkr,
    shippingPkr,
    freeShippingRemainingPkr: rewards.freeShippingRemainingPkr,
    freeShippingProgressPct: rewards.freeShippingProgressPct,
    totalPkr: discountedSubtotalPkr + shippingPkr,
    itemCount,
    rewards,
  };
}

export interface ReviewValidationResult {
  valid: boolean;
  errors: {
    rating?: string;
    comment?: string;
    customerName?: string;
    productId?: string;
  };
}

export function validateProductReviewInput(input: {
  rating?: unknown;
  comment?: unknown;
  customerName?: unknown;
  productId?: unknown;
}): ReviewValidationResult {
  const errors: ReviewValidationResult['errors'] = {};
  const ratingNum = Number(input.rating);
  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    errors.rating = 'Please select a rating between 1 and 5 stars.';
  }
  const cleanComment = String(input.comment || '').trim();
  if (cleanComment.length < 5) {
    errors.comment = 'Please write a short review (at least 5 characters).';
  } else if (cleanComment.length > 1000) {
    errors.comment = 'Review must be 1000 characters or fewer.';
  }
  const cleanName = String(input.customerName || '').trim();
  if (cleanName.length > 0 && cleanName.length < 2) {
    errors.customerName = 'Name must be at least 2 characters if provided.';
  }
  if (!String(input.productId || '').trim()) {
    errors.productId = 'Select the product you would like to review.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface CheckoutValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof CheckoutFormInput, string>>;
}

export function normalizePakistanPhone(raw: string): string {
  return raw.replace(/[\s\-()]/g, '');
}

export function formatInternationalPakistanPhone(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0092')) {
    return `92${digits.slice(4)}`;
  }
  if (digits.startsWith('92') && digits.length >= 11) {
    return digits;
  }
  if (digits.startsWith('03') && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  if (digits.startsWith('3') && digits.length === 10) {
    return `92${digits}`;
  }
  if (digits.startsWith('0')) {
    return `92${digits.slice(1)}`;
  }
  return digits;
}

export const DEFAULT_WHATSAPP_ORDER_TEMPLATES: WhatsappOrderTemplates = {
  Pending:
    'Assalam-o-Alaikum {customerName}! This is {brandName}. We received your order #{orderNumber} ({items}) for {total}. Please reply YES to confirm dispatch to {city}.',
  Confirmed:
    'Assalam-o-Alaikum {customerName}! Great news — your {brandName} order #{orderNumber} ({total}) is confirmed and being QC-packed at our Faisalabad studio for {city}.',
  Dispatched:
    'Assalam-o-Alaikum {customerName}! Your {brandName} parcel #{orderNumber} is dispatched to {city} ({address}). Total payable ({paymentMethod}): {total}.',
  Delivered:
    'Assalam-o-Alaikum {customerName}! Your {brandName} order #{orderNumber} has been delivered. Hope the heavyweight fleece fits perfectly — let us know if you need a size swap.',
  Cancelled:
    'Assalam-o-Alaikum {customerName}, your {brandName} order #{orderNumber} has been cancelled as requested. Message us anytime if you would like to reorder.',
};

export function normalizeWhatsappOrderTemplates(
  raw?: Partial<Record<OrderStatus, unknown>> | null
): WhatsappOrderTemplates {
  const out: WhatsappOrderTemplates = { ...DEFAULT_WHATSAPP_ORDER_TEMPLATES };
  if (!raw || typeof raw !== 'object') return out;
  const statuses: OrderStatus[] = ['Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'];
  for (const st of statuses) {
    const val = raw[st];
    if (typeof val === 'string' && val.trim().length > 0) {
      out[st] = val.trim().slice(0, 600);
    }
  }
  return out;
}

export function renderOrderWhatsAppMessage(
  order: OrderRecord,
  settings?: Partial<StoreSettings>,
  statusOverride?: OrderStatus
): string {
  const status = statusOverride || order.status || 'Pending';
  const templates = normalizeWhatsappOrderTemplates(settings?.whatsappOrderTemplates);
  const template = templates[status] || DEFAULT_WHATSAPP_ORDER_TEMPLATES.Pending;
  const cleanOrderRef = String(order.orderNumber || order.id || '').replace(/^#/, '').trim();
  const itemsText =
    (order.items || [])
      .map((item) => `The ${item.productName} (${item.colorName}, ${item.size}) ×${item.quantity}`)
      .join(', ') || 'ZORVIQUE order';
  const brandName = String(settings?.brandName || 'ZORVIQUE').trim() || 'ZORVIQUE';
  const replacements: Record<string, string> = {
    '{customerName}': order.customer?.fullName || 'Customer',
    '{orderNumber}': cleanOrderRef,
    '{total}': formatPKR(order.totalPkr || 0),
    '{items}': itemsText,
    '{city}': order.customer?.city || 'Pakistan',
    '{address}': order.customer?.address || '',
    '{paymentMethod}': order.customer?.paymentMethod || 'COD',
    '{brandName}': brandName,
  };
  let rendered = template;
  for (const [token, value] of Object.entries(replacements)) {
    rendered = rendered.split(token).join(value);
  }
  return rendered.trim();
}

export function buildAdminOrderWhatsAppUrl(
  phone: string,
  orderNumber: string,
  customMessage?: string
): string {
  const intlPhone = formatInternationalPakistanPhone(phone);
  const cleanOrderRef = String(orderNumber || '').replace(/^#/, '').trim();
  const message =
    typeof customMessage === 'string' && customMessage.trim().length > 0
      ? customMessage.trim()
      : `Assalam-o-Alaikum! This is ZORVIQUE. We received your order #${cleanOrderRef}. Please confirm that you would like us to process your order.`;
  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}

export function validatePakistanCheckout(input: CheckoutFormInput): CheckoutValidationResult {
  const errors: Partial<Record<keyof CheckoutFormInput, string>> = {};

  if (!input.fullName || input.fullName.trim().length < 3) {
    errors.fullName = 'Enter your full name (at least 3 characters).';
  }

  const normalizedPhone = normalizePakistanPhone(input.phone || '');
  const pkMobileRegex = /^(\+92|92|0)?3\d{9}$/;
  if (!pkMobileRegex.test(normalizedPhone)) {
    errors.phone = 'Enter a valid Pakistani mobile number (e.g. 03001234567).';
  }

  if (!input.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = 'Enter a valid email address for order updates.';
  }

  if (!input.city || input.city.trim().length < 2) {
    errors.city = 'Select your delivery city.';
  }

  if (!input.address || input.address.trim().length < 8) {
    errors.address = 'Enter complete street address, house number, and sector/block.';
  }

  if (!input.postalCode || !/^\d{5}$/.test(input.postalCode.trim())) {
    errors.postalCode = 'Enter a valid 5-digit Pakistan postal code.';
  }

  if (!['COD', 'JazzCash', 'Easypaisa'].includes(input.paymentMethod)) {
    errors.paymentMethod = 'Select a valid payment method.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export const CANCELLABLE_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'Pending',
  'Confirmed',
]);

export function canCancelOrder(status: OrderStatus): boolean {
  return CANCELLABLE_ORDER_STATUSES.has(status);
}

export function getCancellationIneligibleReason(status: OrderStatus): string {
  switch (status) {
    case 'Cancelled':
      return 'This order has already been cancelled.';
    case 'Dispatched':
      return 'Orders that have already been dispatched cannot be cancelled online. Please contact ZORVIQUE WhatsApp support.';
    case 'Delivered':
      return 'Delivered orders cannot be cancelled. You can request a 7-day size exchange via WhatsApp support.';
    default:
      return '';
  }
}

export function validateAndApplyOrderStock(
  products: HoodieProduct[],
  items: CartItem[]
): { ok: true; updatedProducts: HoodieProduct[]; snapshotItems: CartItem[] } | { ok: false; error: string } {
  const workingProducts = products.map((p) => ({
    ...p,
    variants: p.variants.map((v) => ({
      ...v,
      ...(Array.isArray(v.sizeInventory)
        ? { sizeInventory: v.sizeInventory.map((s) => ({ ...s })) }
        : {}),
    })),
  }));

  const requestedByKey = new Map<string, number>();
  for (const item of items) {
    const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
    if (qty <= 0) {
      return { ok: false, error: 'Cart item quantity must be at least 1.' };
    }
    const cleanSize = normalizeSizeLabel(String(item.size || ''));
    if (!cleanSize) {
      return { ok: false, error: `Select a valid size for The ${item.productName || item.productId}.` };
    }

    const product = workingProducts.find((p) => p.id === item.productId);
    if (!product) {
      return { ok: false, error: `Product "${item.productName || item.productId}" is no longer available.` };
    }
    const variant = product.variants.find((v) => v.id === item.variantId) || product.variants[0];
    if (!variant) {
      return { ok: false, error: `Selected colorway for "${product.name}" is unavailable.` };
    }

    const usesSizeStock = hasVariantSizeInventory(variant);
    const key = usesSizeStock
      ? `${product.id}::${variant.id}::${cleanSize}`
      : hasVariantLevelStock(product)
        ? `${product.id}::${variant.id}`
        : product.id;
    const nextRequested = (requestedByKey.get(key) || 0) + qty;
    requestedByKey.set(key, nextRequested);

    const sizeEntry = getVariantSizeEntry(variant, product, cleanSize);
    if (!sizeEntry.available) {
      return {
        ok: false,
        error: `Size ${cleanSize} for The ${product.name} (${variant.colorName}) is currently unavailable.`,
      };
    }

    const available = usesSizeStock ? sizeEntry.stock : getVariantStock(variant, product);
    if (available <= 0) {
      return {
        ok: false,
        error: `The ${product.name} (${variant.colorName}, Size ${cleanSize}) is currently out of stock.`,
      };
    }
    if (nextRequested > available) {
      return {
        ok: false,
        error: `Only ${available} unit${available === 1 ? '' : 's'} available for The ${product.name} (${variant.colorName}, Size ${cleanSize}).`,
      };
    }
  }

  const touchedIds = new Set<string>();
  const snapshotItems: CartItem[] = [];

  for (const item of items) {
    const qty = Math.max(1, Math.round(Number(item.quantity)));
    const cleanSize = normalizeSizeLabel(String(item.size));
    const product = workingProducts.find((p) => p.id === item.productId)!;
    const variant = product.variants.find((v) => v.id === item.variantId) || product.variants[0]!;
    const pricing = getEffectiveVariantPricing(product, variant);
    const images = getVariantImages(variant, product);
    const sizeSku = getVariantSku(product, variant, cleanSize);

    if (hasVariantSizeInventory(variant)) {
      const targetEntry = variant.sizeInventory!.find(
        (s) => normalizeSizeLabel(String(s.size)) === cleanSize
      );
      if (targetEntry) {
        targetEntry.stock = Math.max(0, Math.round(targetEntry.stock) - qty);
      }
      variant.stock = getVariantStock(variant, product);
      product.stock = getTotalProductStock(product);
    } else if (typeof variant.stock === 'number' && Number.isFinite(variant.stock)) {
      variant.stock = Math.max(0, Math.round(variant.stock) - qty);
      product.stock = getTotalProductStock(product);
    } else {
      product.stock = Math.max(0, Math.round(product.stock) - qty);
    }
    touchedIds.add(product.id);

    snapshotItems.push({
      key: `${product.id}::${variant.id}::${cleanSize}`,
      productId: product.id,
      productName: product.name,
      category: product.category,
      variantId: variant.id,
      ...(sizeSku ? { sku: sizeSku } : {}),
      colorName: variant.colorName,
      imageUrl: images[0] || item.imageUrl || '',
      size: cleanSize,
      pricePkr: pricing.pricePkr,
      ...(pricing.compareAtPkr ? { compareAtPkr: pricing.compareAtPkr } : {}),
      quantity: qty,
    });
  }

  const updatedProducts = workingProducts.filter((p) => touchedIds.has(p.id));
  return { ok: true, updatedProducts, snapshotItems };
}

export function restoreOrderStockOnce(
  products: HoodieProduct[],
  order: OrderRecord
): { restored: boolean; updatedProducts: HoodieProduct[] } {
  if (order.stockRestored) {
    return { restored: false, updatedProducts: [] };
  }

  const workingProducts = products.map((p) => ({
    ...p,
    variants: p.variants.map((v) => ({
      ...v,
      ...(Array.isArray(v.sizeInventory)
        ? { sizeInventory: v.sizeInventory.map((s) => ({ ...s })) }
        : {}),
    })),
  }));
  const touchedIds = new Set<string>();

  for (const item of order.items) {
    const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
    if (qty <= 0) continue;
    const product = workingProducts.find((p) => p.id === item.productId);
    if (!product) continue;

    const variant =
      product.variants.find((v) => v.id === item.variantId) ||
      product.variants.find(
        (v) => v.colorName.toLowerCase() === String(item.colorName || '').toLowerCase()
      );

    if (variant && hasVariantSizeInventory(variant)) {
      const cleanSize = normalizeSizeLabel(String(item.size || ''));
      const entry = variant.sizeInventory!.find(
        (s) => normalizeSizeLabel(String(s.size)) === cleanSize
      );
      if (entry) {
        entry.stock = Math.max(0, Math.round(entry.stock) + qty);
      } else if (cleanSize) {
        variant.sizeInventory!.push({
          size: cleanSize,
          stock: qty,
          available: true,
        });
      }
      variant.stock = getVariantStock(variant, product);
      product.stock = getTotalProductStock(product);
    } else if (variant && typeof variant.stock === 'number' && Number.isFinite(variant.stock)) {
      variant.stock = Math.max(0, Math.round(variant.stock) + qty);
      product.stock = getTotalProductStock(product);
    } else {
      product.stock = Math.max(0, Math.round(Number(product.stock) || 0) + qty);
    }
    touchedIds.add(product.id);
  }

  return {
    restored: true,
    updatedProducts: workingProducts.filter((p) => touchedIds.has(p.id)),
  };
}

export function phonesMatch(phoneA: string, phoneB: string): boolean {
  const digitsA = String(phoneA || '').replace(/[^\d]/g, '');
  const digitsB = String(phoneB || '').replace(/[^\d]/g, '');
  if (digitsA.length < 7 || digitsB.length < 7) return false;
  const tailA = digitsA.slice(-10);
  const tailB = digitsB.slice(-10);
  return digitsA === digitsB || tailA === tailB;
}

export function maskPhoneNumber(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length < 6) return '';
  return `${digits.slice(0, 4)}••••${digits.slice(-3)}`;
}

export function sanitizeOrderForTracking(
  order: OrderRecord,
  options?: { verified?: boolean }
): OrderRecord {
  const verified = Boolean(options?.verified);
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    status: order.status,
    customer: {
      fullName: order.customer.fullName,
      city: order.customer.city,
      paymentMethod: order.customer.paymentMethod,
      phone: verified ? maskPhoneNumber(order.customer.phone) : '',
      email: '',
      address: '',
      postalCode: '',
    },
    items: order.items,
    subtotalPkr: order.subtotalPkr,
    ...(order.discountPkr
      ? {
          discountPkr: order.discountPkr,
          ...(order.discountPct !== undefined ? { discountPct: order.discountPct } : {}),
          ...(order.discountType ? { discountType: order.discountType } : {}),
          ...(order.discountedSubtotalPkr !== undefined
            ? { discountedSubtotalPkr: order.discountedSubtotalPkr }
            : {}),
          ...(order.thresholdMinSubtotalPkr !== undefined
            ? { thresholdMinSubtotalPkr: order.thresholdMinSubtotalPkr }
            : {}),
          ...(order.rewardSnapshot ? { rewardSnapshot: order.rewardSnapshot } : {}),
          ...(order.promoCode ? { promoCode: order.promoCode } : {}),
        }
      : order.rewardSnapshot
        ? { rewardSnapshot: order.rewardSnapshot }
        : {}),
    shippingPkr: order.shippingPkr,
    totalPkr: order.totalPkr,
    ...(order.cancelledAt ? { cancelledAt: order.cancelledAt } : {}),
    ...(order.cancelledBy ? { cancelledBy: order.cancelledBy } : {}),
    ...(order.cancellationReason ? { cancellationReason: order.cancellationReason } : {}),
    ...(Array.isArray(order.statusHistory) ? { statusHistory: order.statusHistory } : {}),
  };
}

export interface HoodieFilterCriteria {
  category?: HoodieCategory | 'All';
  size?: HoodieSize | 'All';
  searchQuery?: string;
  sortBy?: 'featured' | 'price-asc' | 'price-desc' | 'gsm-desc';
}

export function filterAndSortHoodies(
  products: HoodieProduct[],
  criteria: HoodieFilterCriteria
): HoodieProduct[] {
  const query = (criteria.searchQuery || '').trim().toLowerCase();

  const filtered = products.filter((p) => {
    if (criteria.category && criteria.category !== 'All' && p.category !== criteria.category) {
      return false;
    }
    if (criteria.size && criteria.size !== 'All' && !p.sizes.includes(criteria.size)) {
      return false;
    }
    if (query) {
      const searchable = [
        p.name,
        p.category,
        p.shortDescription,
        p.fabricComposition,
        `${p.gsm} gsm`,
        ...p.variants.map((v) => `${v.colorName} ${v.sku || ''}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!searchable.includes(query)) {
        return false;
      }
    }
    return true;
  });

  const sorted = [...filtered];
  switch (criteria.sortBy) {
    case 'price-asc':
      sorted.sort((a, b) => a.pricePkr - b.pricePkr);
      break;
    case 'price-desc':
      sorted.sort((a, b) => b.pricePkr - a.pricePkr);
      break;
    case 'gsm-desc':
      sorted.sort((a, b) => b.gsm - a.gsm);
      break;
    default:
      break;
  }

  return sorted;
}

export function generateNextOrderNumber(existingOrders: OrderRecord[]): string {
  const maxNum = existingOrders.reduce((max, order) => {
    const match = order.orderNumber.match(/ZRV-(\d+)/);
    const num = match ? parseInt(match[1], 10) : 1040;
    return Number.isFinite(num) && num > max ? num : max;
  }, 1040);
  return `ZRV-${maxNum + 1}`;
}

export function computeAdminStats(products: HoodieProduct[], orders: OrderRecord[]) {
  const activeOrders = orders.filter((o) => o.status !== 'Cancelled');
  const totalRevenuePkr = activeOrders.reduce((sum, o) => sum + o.totalPkr, 0);
  const totalOrders = orders.length;
  const pendingOrders = orders.filter(
    (o) => o.status === 'Pending' || o.status === 'Confirmed'
  ).length;
  const cancelledOrders = orders.filter((o) => o.status === 'Cancelled').length;
  const totalSkus = products.length;
  const lowStockCount = products.filter((p) => getTotalProductStock(p) <= 20).length;

  return {
    totalRevenuePkr,
    totalOrders,
    pendingOrders,
    cancelledOrders,
    totalSkus,
    lowStockCount,
  };
}

export function deriveHeroWord(collectionName: string): string {
  const cleaned = collectionName
    .toUpperCase()
    .replace(/[^A-Z0-9\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 18) || 'ZORVIQUE';
}

export function resolveCollectionProducts(
  collection: HeroCollection,
  products: HoodieProduct[]
): HoodieProduct[] {
  if (products.length === 0) return [];
  const lead = products.find((p) => p.id === collection.productId);
  const assigned = products.filter(
    (p) =>
      p.featuredInHero === true &&
      p.collectionId === collection.id &&
      p.id !== collection.productId
  );

  if (lead) {
    return [lead, ...assigned];
  }
  if (assigned.length > 0) {
    return assigned;
  }
  const heroEligible = products.filter((p) => p.featuredInHero === true);
  return heroEligible.length > 0 ? [heroEligible[0]] : [products[0]];
}

const VALID_CATEGORIES: ReadonlySet<HoodieCategory> = new Set([
  'Heavyweight',
  'Oversized',
  'Zip-Up',
  'Essential',
]);

export function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validItems: CartItem[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as Partial<CartItem>;
      if (
        typeof item.key !== 'string' ||
        typeof item.productId !== 'string' ||
        typeof item.productName !== 'string' ||
        typeof item.variantId !== 'string' ||
        typeof item.colorName !== 'string' ||
        !item.key ||
        !item.productId
      ) {
        continue;
      }
      const pricePkr = Number(item.pricePkr);
      const quantity = Number(item.quantity);
      if (!Number.isFinite(pricePkr) || pricePkr < 0 || !Number.isFinite(quantity) || quantity < 1) {
        continue;
      }
      const cleanSize = item.size ? normalizeSizeLabel(String(item.size)) : 'L';
      const size: HoodieSize = cleanSize || 'L';
      const category: HoodieCategory =
        item.category && VALID_CATEGORIES.has(item.category)
          ? item.category
          : 'Heavyweight';
      const compareAt =
        item.compareAtPkr !== undefined && Number(item.compareAtPkr) > pricePkr
          ? Math.round(Number(item.compareAtPkr))
          : undefined;
      validItems.push({
        key: item.key,
        productId: item.productId,
        productName: item.productName,
        category,
        variantId: item.variantId,
        ...(typeof item.sku === 'string' && item.sku ? { sku: item.sku } : {}),
        colorName: item.colorName,
        imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : '',
        size,
        pricePkr: Math.round(pricePkr),
        ...(compareAt ? { compareAtPkr: compareAt } : {}),
        quantity: Math.max(1, Math.round(quantity)),
      });
    }
    return validItems;
  } catch {
    return [];
  }
}

export function normalizeStoreSettings(
  raw: Partial<StoreSettings> | null | undefined,
  defaults: StoreSettings
): StoreSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...defaults,
      whatsappOrderTemplates: normalizeWhatsappOrderTemplates(defaults.whatsappOrderTemplates),
      cartRewardMilestones: Array.isArray(defaults.cartRewardMilestones)
        ? defaults.cartRewardMilestones
        : buildDefaultCartRewardMilestones(defaults),
    };
  }
  const str = (val: unknown, fallback: string) =>
    typeof val === 'string' && val.trim().length > 0 ? val : fallback;
  const allowEmptyStr = (val: unknown, fallback: string) =>
    typeof val === 'string' ? val : fallback;
  const bool = (val: unknown, fallback: boolean) =>
    typeof val === 'boolean' ? val : fallback;
  const num = (val: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
  };

  return {
    brandName: str(raw.brandName, defaults.brandName),
    heroOriginLine1: str(raw.heroOriginLine1, defaults.heroOriginLine1),
    heroOriginLine2: str(raw.heroOriginLine2, defaults.heroOriginLine2),
    heroAutoRotate: bool(raw.heroAutoRotate, defaults.heroAutoRotate),
    announcementActive: bool(raw.announcementActive, defaults.announcementActive),
    announcementText: allowEmptyStr(raw.announcementText, defaults.announcementText),
    announcementBar: normalizeAnnouncementBarSettings(
      raw.announcementBar,
      bool(raw.announcementActive, defaults.announcementActive),
      allowEmptyStr(raw.announcementText, defaults.announcementText)
    ),
    newsletterPopup: normalizeNewsletterPopupSettings(raw.newsletterPopup),
    socialProof: normalizeSocialProofSettings(raw.socialProof),
    navigationMenu: normalizeNavigationMenu(raw.navigationMenu),
    showBrandStatement: bool(raw.showBrandStatement, defaults.showBrandStatement),
    showNewArrivals: bool(raw.showNewArrivals, defaults.showNewArrivals),
    showCollectionsCampaign: bool(raw.showCollectionsCampaign, defaults.showCollectionsCampaign),
    showCraftBreakdown: bool(raw.showCraftBreakdown, defaults.showCraftBreakdown),
    showInstagramFeed: bool(raw.showInstagramFeed, defaults.showInstagramFeed ?? true),
    showBestSellers: bool(raw.showBestSellers, defaults.showBestSellers),
    showAtelierSection: bool(raw.showAtelierSection, defaults.showAtelierSection),
    showWhatsappHelpline: bool(raw.showWhatsappHelpline, defaults.showWhatsappHelpline),
    newArrivalsSubtitle: str(raw.newArrivalsSubtitle, defaults.newArrivalsSubtitle),
    exploreCollectionsSubtitle: str(raw.exploreCollectionsSubtitle, defaults.exploreCollectionsSubtitle),
    wornAllDaySubtitle: str(raw.wornAllDaySubtitle, defaults.wornAllDaySubtitle),
    bestSellersSubtitle: str(raw.bestSellersSubtitle, defaults.bestSellersSubtitle),
    atelierStory: str(raw.atelierStory, defaults.atelierStory),
    craftFeaturedProductId: str(raw.craftFeaturedProductId, defaults.craftFeaturedProductId),
    wornAllDayProductId: str(raw.wornAllDayProductId, defaults.wornAllDayProductId),
    brandStatementImage1: str(raw.brandStatementImage1, defaults.brandStatementImage1),
    brandStatementImage2: str(raw.brandStatementImage2, defaults.brandStatementImage2),
    collectionCard1Image: str(raw.collectionCard1Image, defaults.collectionCard1Image),
    collectionCard2Image: str(raw.collectionCard2Image, defaults.collectionCard2Image),
    collectionCard3Image: str(raw.collectionCard3Image, defaults.collectionCard3Image),
    atelierMainImage: str(raw.atelierMainImage, defaults.atelierMainImage),
    atelierDetailImage: str(raw.atelierDetailImage, defaults.atelierDetailImage),
    freeShippingThresholdPkr: num(raw.freeShippingThresholdPkr, defaults.freeShippingThresholdPkr),
    standardShippingPkr: num(raw.standardShippingPkr, defaults.standardShippingPkr),
    lowStockThreshold: num(raw.lowStockThreshold, defaults.lowStockThreshold, 1, 100),
    deliveryEstimateText: str(raw.deliveryEstimateText, defaults.deliveryEstimateText),
    returnPolicyText: str(raw.returnPolicyText, defaults.returnPolicyText),
    promoCode: str(raw.promoCode, defaults.promoCode),
    promoDiscountPct: num(raw.promoDiscountPct, defaults.promoDiscountPct, 0, 80),
    promoActive: bool(raw.promoActive, defaults.promoActive),
    thresholdDiscountActive: bool(raw.thresholdDiscountActive, defaults.thresholdDiscountActive),
    thresholdDiscountMinSubtotalPkr: num(
      raw.thresholdDiscountMinSubtotalPkr,
      defaults.thresholdDiscountMinSubtotalPkr,
      0,
      10000000
    ),
    thresholdDiscountPct: num(raw.thresholdDiscountPct, defaults.thresholdDiscountPct, 0, 80),
    thresholdDiscountMaxPkr: num(
      raw.thresholdDiscountMaxPkr,
      defaults.thresholdDiscountMaxPkr ?? 0,
      0,
      10000000
    ),
    thresholdDiscountMessage: allowEmptyStr(
      raw.thresholdDiscountMessage,
      defaults.thresholdDiscountMessage || 'Congratulations! You unlocked {pct}% OFF.'
    ),
    cartRewardsEnabled: bool(
      raw.cartRewardsEnabled,
      defaults.cartRewardsEnabled ?? true
    ),
    cartRewardsRotatingMessagesEnabled: bool(
      raw.cartRewardsRotatingMessagesEnabled,
      defaults.cartRewardsRotatingMessagesEnabled ?? true
    ),
    cartRewardMilestones: Array.isArray(raw.cartRewardMilestones)
      ? normalizeCartRewardMilestones(raw.cartRewardMilestones, {
          freeShippingThresholdPkr: num(
            raw.freeShippingThresholdPkr,
            defaults.freeShippingThresholdPkr
          ),
          thresholdDiscountActive: bool(
            raw.thresholdDiscountActive,
            defaults.thresholdDiscountActive
          ),
          thresholdDiscountMinSubtotalPkr: num(
            raw.thresholdDiscountMinSubtotalPkr,
            defaults.thresholdDiscountMinSubtotalPkr,
            0,
            10000000
          ),
          thresholdDiscountPct: num(raw.thresholdDiscountPct, defaults.thresholdDiscountPct, 0, 80),
          thresholdDiscountMaxPkr: num(
            raw.thresholdDiscountMaxPkr,
            defaults.thresholdDiscountMaxPkr ?? 0,
            0,
            10000000
          ),
          thresholdDiscountMessage: allowEmptyStr(
            raw.thresholdDiscountMessage,
            defaults.thresholdDiscountMessage || 'Congratulations! You unlocked {pct}% OFF.'
          ),
        })
      : buildDefaultCartRewardMilestones({
          freeShippingThresholdPkr: num(
            raw.freeShippingThresholdPkr,
            defaults.freeShippingThresholdPkr
          ),
          thresholdDiscountActive: bool(
            raw.thresholdDiscountActive,
            defaults.thresholdDiscountActive
          ),
          thresholdDiscountMinSubtotalPkr: num(
            raw.thresholdDiscountMinSubtotalPkr,
            defaults.thresholdDiscountMinSubtotalPkr,
            0,
            10000000
          ),
          thresholdDiscountPct: num(raw.thresholdDiscountPct, defaults.thresholdDiscountPct, 0, 80),
          thresholdDiscountMaxPkr: num(
            raw.thresholdDiscountMaxPkr,
            defaults.thresholdDiscountMaxPkr ?? 0,
            0,
            10000000
          ),
          thresholdDiscountMessage: allowEmptyStr(
            raw.thresholdDiscountMessage,
            defaults.thresholdDiscountMessage || 'Congratulations! You unlocked {pct}% OFF.'
          ),
        }),
    enableCod: bool(raw.enableCod, defaults.enableCod),
    enableJazzCash: bool(raw.enableJazzCash, defaults.enableJazzCash),
    enableEasypaisa: bool(raw.enableEasypaisa, defaults.enableEasypaisa),
    paymentAccountHolder: str(raw.paymentAccountHolder, defaults.paymentAccountHolder),
    paymentAccountNumber: str(raw.paymentAccountNumber, defaults.paymentAccountNumber),
    whatsappNumber: str(raw.whatsappNumber, defaults.whatsappNumber),
    whatsappOrderTemplates: normalizeWhatsappOrderTemplates(
      raw.whatsappOrderTemplates ?? defaults.whatsappOrderTemplates
    ),
    supportHours: str(raw.supportHours, defaults.supportHours),
    footerTagline: str(raw.footerTagline, defaults.footerTagline),
    footerCopyright: str(raw.footerCopyright, defaults.footerCopyright),
  };
}

export function normalizeSizeInventoryList(rawList: unknown): VariantSizeInventory[] | undefined {
  if (!Array.isArray(rawList) || rawList.length === 0) return undefined;
  const seen = new Set<string>();
  const normalized: VariantSizeInventory[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<VariantSizeInventory>;
    const size = normalizeSizeLabel(String(entry.size || ''));
    if (!size || seen.has(size)) continue;
    seen.add(size);
    const stockNum = Number(entry.stock);
    const stock = Number.isFinite(stockNum) ? Math.max(0, Math.round(stockNum)) : 0;
    const available = entry.available !== false;
    const sku =
      typeof entry.sku === 'string' && entry.sku.trim()
        ? entry.sku.trim().toUpperCase()
        : undefined;
    normalized.push({
      size,
      stock,
      available,
      ...(sku ? { sku } : {}),
    });
  }
  return normalized.length > 0 ? normalized : undefined;
}

export function normalizeVariant(raw: unknown, index: number, fallbackImageUrl = ''): HoodieVariant {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<HoodieVariant>;
  const rawLead = typeof v.imageUrl === 'string' ? v.imageUrl.trim() : '';
  const hasExplicitArray = Array.isArray(v.images);
  const rawArray = hasExplicitArray ? dedupeMediaUrls(v.images as string[]) : [];
  const explicitImages = hasExplicitArray
    ? rawArray.length > 0
      ? dedupeMediaUrls([
          ...(rawLead && (rawLead !== fallbackImageUrl || rawArray.includes(rawLead))
            ? [rawLead]
            : []),
          ...rawArray,
        ])
      : []
    : rawLead && rawLead !== fallbackImageUrl
      ? [rawLead]
      : [];
  const leadImage = explicitImages[0] || rawLead || fallbackImageUrl;
  const pricePkr =
    v.pricePkr !== undefined && Number.isFinite(Number(v.pricePkr)) && Number(v.pricePkr) > 0
      ? Math.round(Number(v.pricePkr))
      : undefined;
  const compareAtPkr =
    v.compareAtPkr !== undefined &&
    Number.isFinite(Number(v.compareAtPkr)) &&
    Number(v.compareAtPkr) > 0
      ? Math.round(Number(v.compareAtPkr))
      : undefined;
  const sizeInventory = normalizeSizeInventoryList(v.sizeInventory);
  const stock = sizeInventory
    ? sizeInventory.reduce((sum, s) => (s.available ? sum + s.stock : sum), 0)
    : v.stock !== undefined && v.stock !== null && Number.isFinite(Number(v.stock))
      ? Math.max(0, Math.round(Number(v.stock)))
      : undefined;

  return {
    id: typeof v.id === 'string' && v.id.trim() ? v.id.trim() : `var-${index + 1}`,
    colorName:
      typeof v.colorName === 'string' && v.colorName.trim() ? v.colorName.trim() : 'Chalk / Raw',
    swatchHex:
      typeof v.swatchHex === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(v.swatchHex.trim())
        ? v.swatchHex.trim()
        : '#EDEBE4',
    ...(typeof v.secondaryHex === 'string' && v.secondaryHex ? { secondaryHex: v.secondaryHex } : {}),
    imageUrl: leadImage,
    ...(explicitImages.length > 0 ? { images: explicitImages } : {}),
    ...(typeof v.videoUrl === 'string' && v.videoUrl.trim() ? { videoUrl: v.videoUrl.trim() } : {}),
    ...(typeof v.sku === 'string' && v.sku.trim() ? { sku: v.sku.trim().toUpperCase() } : {}),
    ...(sizeInventory ? { sizeInventory } : {}),
    ...(stock !== undefined ? { stock } : {}),
    ...(pricePkr !== undefined ? { pricePkr } : {}),
    ...(compareAtPkr !== undefined ? { compareAtPkr } : {}),
  };
}

export function sanitizeProductRecommendationsConfig(
  raw: unknown,
  selfProductId?: string
): ProductRecommendationsConfig {
  const cfg =
    raw && typeof raw === 'object' ? (raw as Partial<ProductRecommendationsConfig>) : {};
  const dedupeIds = (list: unknown): string[] => {
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of list) {
      if (typeof item !== 'string') continue;
      const clean = item.trim();
      if (!clean || clean === selfProductId || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
    }
    return out;
  };
  const betterDealProductIds = dedupeIds(cfg.betterDealProductIds);
  const similarProductIds = dedupeIds(cfg.similarProductIds);
  return {
    betterDealEnabled: cfg.betterDealEnabled !== false,
    similarProductsEnabled: cfg.similarProductsEnabled !== false,
    betterDealProductIds,
    similarProductIds,
  };
}

export function isProductAvailableForRecommendation(
  product: HoodieProduct,
  allowOutOfStock = false
): boolean {
  if (!product || !product.id) return false;
  if (allowOutOfStock) return true;
  return getTotalProductStock(product) > 0;
}

function getEffectiveProductLowestPrice(product: HoodieProduct): {
  pricePkr: number;
  compareAtPkr?: number;
  discountPct: number;
} {
  const def = getDefaultVariant(product);
  const basePricing = getEffectiveVariantPricing(product, def);
  if (!Array.isArray(product.variants) || product.variants.length <= 1) {
    return basePricing;
  }
  let best = basePricing;
  for (const v of product.variants) {
    if (getVariantStock(v, product) <= 0) continue;
    const p = getEffectiveVariantPricing(product, v);
    if (p.pricePkr < best.pricePkr) {
      best = p;
    }
  }
  return best;
}

function tokenizeWords(input?: string): Set<string> {
  if (!input) return new Set();
  return new Set(
    input
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !['100', 'combed', 'hoodie', 'fleece', 'cotton'].includes(w))
  );
}

export function scoreProductSimilarity(
  current: HoodieProduct,
  candidate: HoodieProduct
): number {
  let score = 0;
  if (candidate.category === current.category) score += 45;
  if (candidate.collectionId && current.collectionId && candidate.collectionId === current.collectionId) {
    score += 30;
  }
  if (
    candidate.fitLabel &&
    current.fitLabel &&
    candidate.fitLabel.trim().toLowerCase() === current.fitLabel.trim().toLowerCase()
  ) {
    score += 12;
  }
  const currentFabric = tokenizeWords(current.fabricComposition || current.specs?.cotton);
  const candidateFabric = tokenizeWords(candidate.fabricComposition || candidate.specs?.cotton);
  for (const token of candidateFabric) {
    if (currentFabric.has(token)) {
      score += 8;
    }
  }
  const currentTitle = tokenizeWords(current.name);
  const candidateTitle = tokenizeWords(candidate.name);
  for (const token of candidateTitle) {
    if (currentTitle.has(token)) {
      score += 6;
    }
  }
  const currentPrice = getEffectiveProductLowestPrice(current).pricePkr;
  const candidatePrice = getEffectiveProductLowestPrice(candidate).pricePkr;
  if (currentPrice > 0 && candidatePrice > 0) {
    const ratioDiff = Math.abs(currentPrice - candidatePrice) / currentPrice;
    score += Math.max(0, Math.round((1 - Math.min(1, ratioDiff)) * 15));
  }
  if (candidate.isBestSeller) score += 4;
  if (candidate.isNewArrival) score += 3;
  return score;
}

export interface BetterDealRecommendation {
  product: HoodieProduct;
  pricePkr: number;
  compareAtPkr?: number;
  savingsPkr: number;
  savingsPct: number;
  variantDiscountPct: number;
}

export interface ResolvedProductRecommendations {
  betterDealEnabled: boolean;
  similarProductsEnabled: boolean;
  betterDealSource: 'manual' | 'auto' | 'none';
  similarSource: 'manual' | 'auto' | 'none';
  betterDeals: BetterDealRecommendation[];
  similarProducts: HoodieProduct[];
}

export function resolveProductRecommendations(
  currentProduct: HoodieProduct | null | undefined,
  allProducts: HoodieProduct[],
  options?: {
    allowOutOfStock?: boolean;
    maxBetterDeals?: number;
    maxSimilar?: number;
  }
): ResolvedProductRecommendations {
  if (!currentProduct || !Array.isArray(allProducts) || allProducts.length === 0) {
    return {
      betterDealEnabled: false,
      similarProductsEnabled: false,
      betterDealSource: 'none',
      similarSource: 'none',
      betterDeals: [],
      similarProducts: [],
    };
  }

  const allowOutOfStock = Boolean(options?.allowOutOfStock);
  const maxBetterDeals = Math.max(1, options?.maxBetterDeals ?? 2);
  const maxSimilar = Math.max(1, options?.maxSimilar ?? 8);

  const cfg = sanitizeProductRecommendationsConfig(currentProduct.recommendations, currentProduct.id);
  const betterDealEnabled = cfg.betterDealEnabled !== false;
  const similarProductsEnabled = cfg.similarProductsEnabled !== false;

  const eligibleProducts = allProducts.filter(
    (p) =>
      p &&
      p.id !== currentProduct.id &&
      isProductAvailableForRecommendation(p, allowOutOfStock)
  );
  const eligibleById = new Map(eligibleProducts.map((p) => [p.id, p]));

  const currentPrice = getEffectiveProductLowestPrice(currentProduct).pricePkr;

  const toBetterDealItem = (candidate: HoodieProduct): BetterDealRecommendation => {
    const pricing = getEffectiveProductLowestPrice(candidate);
    const savingsVsCurrent = currentPrice > pricing.pricePkr ? currentPrice - pricing.pricePkr : 0;
    const savingsVsCurrentPct =
      savingsVsCurrent > 0 && currentPrice > 0
        ? Math.round((savingsVsCurrent / currentPrice) * 100)
        : 0;
    return {
      product: candidate,
      pricePkr: pricing.pricePkr,
      ...(pricing.compareAtPkr ? { compareAtPkr: pricing.compareAtPkr } : {}),
      savingsPkr: savingsVsCurrent,
      savingsPct: savingsVsCurrentPct > 0 ? savingsVsCurrentPct : pricing.discountPct,
      variantDiscountPct: pricing.discountPct,
    };
  };

  let betterDeals: BetterDealRecommendation[] = [];
  let betterDealSource: 'manual' | 'auto' | 'none' = 'none';

  if (betterDealEnabled) {
    const manualBetterIds = cfg.betterDealProductIds || [];
    if (manualBetterIds.length > 0) {
      // Strictly ONLY manually attached items — never mix auto items
      betterDeals = manualBetterIds
        .map((id) => eligibleById.get(id))
        .filter((p): p is HoodieProduct => Boolean(p))
        .map(toBetterDealItem);
      betterDealSource = betterDeals.length > 0 ? 'manual' : 'none';
    } else {
      // Auto fallback: pick relevant lower-priced affordable alternatives
      const cheaperCandidates = eligibleProducts
        .map((candidate) => {
          const item = toBetterDealItem(candidate);
          return {
            item,
            similarity: scoreProductSimilarity(currentProduct, candidate),
          };
        })
        .filter((entry) => entry.item.savingsPkr > 0)
        .sort((a, b) => {
          const scoreA = a.similarity + Math.min(40, a.item.savingsPct);
          const scoreB = b.similarity + Math.min(40, b.item.savingsPct);
          return scoreB - scoreA || a.item.pricePkr - b.item.pricePkr;
        });

      if (cheaperCandidates.length > 0) {
        betterDeals = cheaperCandidates.slice(0, Math.min(1, maxBetterDeals)).map((e) => e.item);
        betterDealSource = 'auto';
      }
    }
  }

  let similarProducts: HoodieProduct[] = [];
  let similarSource: 'manual' | 'auto' | 'none' = 'none';

  if (similarProductsEnabled) {
    const manualSimilarIds = cfg.similarProductIds || [];
    if (manualSimilarIds.length > 0) {
      // Strictly ONLY manually attached items — never mix auto items
      similarProducts = manualSimilarIds
        .map((id) => eligibleById.get(id))
        .filter((p): p is HoodieProduct => Boolean(p));
      similarSource = similarProducts.length > 0 ? 'manual' : 'none';
    } else {
      const betterDealIds = new Set(betterDeals.map((b) => b.product.id));
      const ranked = eligibleProducts
        .map((candidate) => ({
          product: candidate,
          score:
            scoreProductSimilarity(currentProduct, candidate) +
            (betterDealIds.has(candidate.id) ? -10 : 0),
        }))
        .sort((a, b) => b.score - a.score);

      const nonDuplicate = ranked.filter((r) => !betterDealIds.has(r.product.id));
      const pool = nonDuplicate.length > 0 ? nonDuplicate : ranked;
      similarProducts = pool.slice(0, maxSimilar).map((r) => r.product);
      similarSource = similarProducts.length > 0 ? 'auto' : 'none';
    }
  }

  return {
    betterDealEnabled,
    similarProductsEnabled,
    betterDealSource,
    similarSource,
    betterDeals,
    similarProducts,
  };
}

export function normalizeProducts(
  raw: unknown,
  fallback: HoodieProduct[]
): HoodieProduct[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  const fallbackVariant = fallback[0]?.variants[0] || {
    id: 'default-chalk',
    colorName: 'Chalk / Raw',
    swatchHex: '#EDEBE4',
    imageUrl: '',
  };
  const valid = raw
    .filter(
      (item): item is HoodieProduct =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as HoodieProduct).id === 'string' &&
            typeof (item as HoodieProduct).name === 'string'
        )
    )
    .map((prod) => {
      const pricePkr = Number.isFinite(Number(prod.pricePkr))
        ? Math.max(0, Math.round(Number(prod.pricePkr)))
        : 9800;
      const rawCompare =
        prod.compareAtPkr !== undefined && prod.compareAtPkr !== null
          ? Math.round(Number(prod.compareAtPkr))
          : undefined;
      const compareAtPkr =
        rawCompare && Number.isFinite(rawCompare) && rawCompare > pricePkr ? rawCompare : undefined;
      const images = dedupeMediaUrls([
        prod.primaryImageUrl,
        ...(Array.isArray(prod.images) ? prod.images : []),
      ]);
      const videos = dedupeMediaUrls([
        prod.videoUrl,
        ...(Array.isArray(prod.videos) ? prod.videos : []),
      ]);
      const variants =
        Array.isArray(prod.variants) && prod.variants.length > 0
          ? prod.variants.map((v, idx) =>
              normalizeVariant(v, idx, images[0] || fallbackVariant.imageUrl)
            )
          : [fallbackVariant];
      const variantSizes = dedupeSizes(
        variants.flatMap((v) =>
          Array.isArray(v.sizeInventory) ? v.sizeInventory.map((s) => s.size) : []
        )
      );
      const sizes =
        variantSizes.length > 0
          ? variantSizes
          : Array.isArray(prod.sizes) && prod.sizes.length > 0
            ? dedupeSizes(prod.sizes)
            : [...DEFAULT_CONFIGURABLE_SIZES];

      const rawGsm =
        prod.gsm !== undefined && prod.gsm !== null && Number.isFinite(Number(prod.gsm))
          ? Math.max(0, Math.round(Number(prod.gsm)))
          : 480;
      const cleanUnit: WeightUnit | undefined =
        prod.weightUnit === 'GSM' || prod.weightUnit === 'g' || prod.weightUnit === 'kg'
          ? prod.weightUnit
          : undefined;
      const cleanWeightVal =
        prod.weightValue === null
          ? null
          : typeof prod.weightValue === 'number' && Number.isFinite(prod.weightValue)
            ? Math.max(0, prod.weightValue)
            : undefined;
      const rawSpecsObj = prod.specs && typeof prod.specs === 'object' ? prod.specs : undefined;
      const cleanSpecsWeight =
        typeof rawSpecsObj?.weight === 'string'
          ? rawSpecsObj.weight.trim()
          : rawGsm > 0
            ? `${rawGsm} GSM`
            : '';
      const cleanFabric =
        typeof prod.fabricComposition === 'string'
          ? prod.fabricComposition.trim()
          : '100% Combed Pakistani Cotton Fleece';
      const cleanSpecsCotton =
        typeof rawSpecsObj?.cotton === 'string'
          ? rawSpecsObj.cotton.trim()
          : cleanFabric;
      const cleanRecommendations =
        prod.recommendations && typeof prod.recommendations === 'object'
          ? sanitizeProductRecommendationsConfig(prod.recommendations, prod.id)
          : undefined;

      const baseNormalized: HoodieProduct = {
        ...prod,
        status: normalizeProductStatus(prod.status),
        showOnStorefront: prod.showOnStorefront !== false,
        pricePkr,
        ...(compareAtPkr ? { compareAtPkr } : { compareAtPkr: undefined }),
        gsm: rawGsm,
        ...(cleanWeightVal !== undefined ? { weightValue: cleanWeightVal } : {}),
        ...(cleanUnit ? { weightUnit: cleanUnit } : {}),
        fabricComposition: cleanFabric,
        specs: {
          weight: cleanSpecsWeight,
          cotton: cleanSpecsCotton,
          shrinkage: typeof rawSpecsObj?.shrinkage === 'string' && rawSpecsObj.shrinkage.trim()
            ? rawSpecsObj.shrinkage.trim()
            : 'Pre-shrunk',
        },
        stock: Number.isFinite(Number(prod.stock)) ? Math.max(0, Number(prod.stock)) : 0,
        sizes,
        variants,
        ...(images.length > 0 ? { images, primaryImageUrl: prod.primaryImageUrl || images[0] } : {}),
        ...(videos.length > 0 ? { videos, videoUrl: prod.videoUrl || videos[0] } : {}),
        ...(cleanRecommendations ? { recommendations: cleanRecommendations } : {}),
      };
      return {
        ...baseNormalized,
        stock: getTotalProductStock(baseNormalized),
      };
    });
  return valid.length > 0 ? valid : fallback;
}

export function normalizeCollections(
  raw: unknown,
  fallback: HeroCollection[]
): HeroCollection[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  const valid = raw.filter(
    (col): col is HeroCollection =>
      Boolean(
        col &&
          typeof col === 'object' &&
          typeof (col as HeroCollection).id === 'string' &&
          typeof (col as HeroCollection).name === 'string' &&
          typeof (col as HeroCollection).productId === 'string'
      )
  );
  return valid.length > 0 ? valid : fallback;
}

export function validateNewsletterEmail(
  rawEmail: string,
  existingSubscribers: string[] = []
): { ok: true; email: string } | { ok: false; error: string } {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email) {
    return { ok: false, error: 'Please enter your email address.' };
  }
  if (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Enter a valid email address (e.g. name@example.com).' };
  }
  if (existingSubscribers.some((s) => String(s).trim().toLowerCase() === email)) {
    return { ok: false, error: 'This email is already subscribed to ZORVIQUE drops.' };
  }
  return { ok: true, email };
}

export function distributeMasonryColumns<T>(items: readonly T[], columnCount: number): T[][] {
  const safeCols = Math.max(1, Math.min(6, Math.floor(columnCount) || 1));
  const columns: T[][] = Array.from({ length: safeCols }, () => []);
  for (let i = 0; i < items.length; i += 1) {
    columns[i % safeCols].push(items[i]);
  }
  return columns;
}

export function sanitizeReviewPhotoUrls(raw: unknown, maxPhotos = 3): string[] {
  if (!Array.isArray(raw)) return [];
  const cap = Math.max(1, Math.min(6, Math.round(maxPhotos)));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean || clean.length > 600) continue;
    const validPath =
      clean.startsWith('/uploads/') ||
      clean.startsWith('/assets/') ||
      clean.startsWith('/src/assets/') ||
      /^https?:\/\/\S+$/i.test(clean);
    if (!validPath || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= cap) break;
  }
  return out;
}

export interface PakistanDeliveryEstimate {
  city: string;
  minWorkingDays: number;
  maxWorkingDays: number;
  tierLabel: string;
  courierLabel: string;
  earliestDateIso: string;
  latestDateIso: string;
  estimatedRangeText: string;
}

function addWorkingDays(startDate: Date, workingDays: number): Date {
  const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  let added = 0;
  while (added < workingDays) {
    d.setDate(d.getDate() + 1);
    // Pakistan couriers (Leopards / TCS) deliver Mon-Sat (Sunday day 0 skipped)
    if (d.getDay() !== 0) {
      added += 1;
    }
  }
  return d;
}

function formatShortDeliveryDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function estimatePakistanDeliveryWindow(
  cityRaw: string,
  referenceDate: Date = new Date()
): PakistanDeliveryEstimate {
  const city = String(cityRaw || 'Lahore').trim() || 'Lahore';
  const normalized = city.toLowerCase();

  let minWorkingDays = 3;
  let maxWorkingDays = 4;
  let tierLabel = 'Major City Express';
  let courierLabel = 'TCS / Leopards Express';

  if (normalized === 'lahore' || normalized === 'faisalabad') {
    minWorkingDays = 1;
    maxWorkingDays = 2;
    tierLabel = 'Studio Hub Priority';
    courierLabel = 'Same-Hub Leopards / Rider';
  } else if (
    ['islamabad', 'rawalpindi', 'multan', 'gujranwala', 'sialkot', 'bahawalpur'].includes(
      normalized
    )
  ) {
    minWorkingDays = 2;
    maxWorkingDays = 3;
    tierLabel = 'Punjab & Capital Express';
    courierLabel = 'Leopards / TCS Overnight';
  } else if (['karachi', 'peshawar', 'hyderabad', 'abbottabad', 'mardan', 'sukkur'].includes(normalized)) {
    minWorkingDays = 3;
    maxWorkingDays = 4;
    tierLabel = 'Nationwide Air / Trunk';
    courierLabel = 'TCS / Leopards Tracked';
  } else if (normalized === 'quetta' || normalized === 'other') {
    minWorkingDays = 4;
    maxWorkingDays = 6;
    tierLabel = 'Extended Regional Route';
    courierLabel = 'TCS / Post Tracked';
  }

  // Cutoff after 4pm pushes dispatch by 1 working day
  const cutoffAdjusted =
    referenceDate.getHours() >= 16 ? addWorkingDays(referenceDate, 1) : referenceDate;
  const earliest = addWorkingDays(cutoffAdjusted, minWorkingDays);
  const latest = addWorkingDays(cutoffAdjusted, maxWorkingDays);

  return {
    city,
    minWorkingDays,
    maxWorkingDays,
    tierLabel,
    courierLabel,
    earliestDateIso: earliest.toISOString(),
    latestDateIso: latest.toISOString(),
    estimatedRangeText: `${formatShortDeliveryDate(earliest)} – ${formatShortDeliveryDate(latest)}`,
  };
}

export function normalizeSavedAddresses(raw: unknown): SavedDeliveryAddress[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: SavedDeliveryAddress[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<SavedDeliveryAddress>;
    const fullName = String(item.fullName || '').trim().slice(0, 80);
    const phone = String(item.phone || '').trim().slice(0, 24);
    const city = String(item.city || 'Lahore').trim().slice(0, 50) || 'Lahore';
    const address = String(item.address || '').trim().slice(0, 240);
    if (!fullName || !phone || !address) continue;
    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `addr-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      label: String(item.label || 'Home').trim().slice(0, 32) || 'Home',
      fullName,
      phone,
      email: String(item.email || '').trim().toLowerCase().slice(0, 140),
      city,
      address,
      postalCode: String(item.postalCode || '').trim().slice(0, 16),
      isDefault: Boolean(item.isDefault),
      updatedAt:
        typeof item.updatedAt === 'string' && item.updatedAt
          ? item.updatedAt
          : new Date().toISOString(),
    });
    if (out.length >= 8) break;
  }
  return out;
}

export function upsertSavedAddress(
  existing: SavedDeliveryAddress[],
  input: Omit<SavedDeliveryAddress, 'id' | 'updatedAt'> & { id?: string }
): SavedDeliveryAddress[] {
  const nowIso = new Date().toISOString();
  const cleanLabel = String(input.label || 'Home').trim().slice(0, 32) || 'Home';
  const cleanAddress = String(input.address || '').trim().slice(0, 240);
  const cleanCity = String(input.city || 'Lahore').trim().slice(0, 50) || 'Lahore';
  const cleanPhone = String(input.phone || '').trim().slice(0, 24);
  const cleanName = String(input.fullName || '').trim().slice(0, 80);
  const cleanEmail = String(input.email || '').trim().toLowerCase().slice(0, 140);
  const cleanPostal = String(input.postalCode || '').trim().slice(0, 16);

  if (!cleanName || !cleanPhone || !cleanAddress) return existing;

  const matchedIdx = existing.findIndex(
    (a) =>
      (input.id && a.id === input.id) ||
      (a.address.toLowerCase() === cleanAddress.toLowerCase() &&
        a.city.toLowerCase() === cleanCity.toLowerCase())
  );

  const nextId =
    matchedIdx >= 0
      ? existing[matchedIdx].id
      : input.id || `addr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const nextRecord: SavedDeliveryAddress = {
    id: nextId,
    label: cleanLabel,
    fullName: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    city: cleanCity,
    address: cleanAddress,
    postalCode: cleanPostal,
    isDefault: input.isDefault ?? existing.length === 0,
    updatedAt: nowIso,
  };

  let nextList: SavedDeliveryAddress[];
  if (matchedIdx >= 0) {
    nextList = existing.map((a, idx) => (idx === matchedIdx ? nextRecord : a));
  } else {
    nextList = [nextRecord, ...existing].slice(0, 8);
  }

  if (nextRecord.isDefault) {
    nextList = nextList.map((a) => ({ ...a, isDefault: a.id === nextRecord.id }));
  }
  return nextList;
}

export function removeSavedAddress(
  existing: SavedDeliveryAddress[],
  addressId: string
): SavedDeliveryAddress[] {
  const filtered = existing.filter((a) => a.id !== addressId);
  if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {
    filtered[0] = { ...filtered[0], isDefault: true };
  }
  return filtered;
}

export function buildRepeatOrderCartItems(
  order: OrderRecord,
  products: HoodieProduct[]
): {
  itemsToAdd: CartItem[];
  unavailableNames: string[];
  adjustedNames: string[];
} {
  const itemsToAdd: CartItem[] = [];
  const unavailableNames: string[] = [];
  const adjustedNames: string[] = [];

  for (const prevItem of order.items || []) {
    const product = products.find(
      (p) => p.id === prevItem.productId && (p.status || 'Active') === 'Active'
    );
    if (!product) {
      unavailableNames.push(`${prevItem.productName} (${prevItem.colorName}, ${prevItem.size})`);
      continue;
    }

    const variant =
      product.variants.find((v) => v.id === prevItem.variantId) ||
      product.variants.find(
        (v) => v.colorName.toLowerCase() === String(prevItem.colorName || '').toLowerCase()
      ) ||
      getDefaultVariant(product) ||
      product.variants[0];
    if (!variant) {
      unavailableNames.push(`${prevItem.productName} (${prevItem.size})`);
      continue;
    }

    const desiredSize = normalizeSizeLabel(String(prevItem.size || 'L'));
    const maxStock = getVariantSizeStock(variant, product, desiredSize);
    const availableFlag = isVariantSizeAvailable(variant, product, desiredSize);

    if (!availableFlag || maxStock <= 0) {
      unavailableNames.push(`${product.name} (${variant.colorName}, Size ${desiredSize})`);
      continue;
    }

    const requestedQty = Math.max(1, Math.round(Number(prevItem.quantity) || 1));
    const finalQty = Math.min(maxStock, requestedQty);
    if (finalQty < requestedQty) {
      adjustedNames.push(`${product.name} (${desiredSize}: qty adjusted to ${finalQty})`);
    }

    const pricing = getEffectiveVariantPricing(product, variant);
    const leadImage = getVariantImages(variant, product)[0] || variant.imageUrl || prevItem.imageUrl;
    const sku = getVariantSku(product, variant, desiredSize);

    itemsToAdd.push({
      key: `${product.id}::${variant.id}::${desiredSize}`,
      productId: product.id,
      productName: product.name,
      category: product.category,
      variantId: variant.id,
      ...(sku ? { sku } : {}),
      colorName: variant.colorName,
      imageUrl: leadImage,
      size: desiredSize,
      pricePkr: pricing.pricePkr,
      ...(pricing.compareAtPkr ? { compareAtPkr: pricing.compareAtPkr } : {}),
      quantity: finalQty,
    });
  }

  return { itemsToAdd, unavailableNames, adjustedNames };
}


