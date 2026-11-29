import {
  CartItem,
  CheckoutFormInput,
  HeroCollection,
  HoodieCategory,
  HoodieProduct,
  HoodieSize,
  HoodieVariant,
  OrderRecord,
  OrderStatus,
  SizeStockStatus,
  StoreSettings,
  VariantSizeInventory,
} from './types';

export const FREE_SHIPPING_THRESHOLD_PKR = 12000;
export const STANDARD_SHIPPING_PKR = 350;
export const DEFAULT_CONFIGURABLE_SIZES: HoodieSize[] = ['S', 'M', 'L', 'XL', 'XXL'];
export const ALL_STANDARD_SIZES: HoodieSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export function formatPKR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `PKR ${safeAmount.toLocaleString('en-PK')}`;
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
  if (variant) {
    const specific = dedupeMediaUrls([
      variant.imageUrl,
      ...(Array.isArray(variant.images) ? variant.images : []),
    ]);
    if (specific.length > 0) return specific;
  }
  if (product) {
    const prodImages = dedupeMediaUrls([
      product.primaryImageUrl,
      ...(Array.isArray(product.images) ? product.images : []),
    ]);
    if (prodImages.length > 0) return prodImages;
  }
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
}

export interface CartTotals {
  subtotalPkr: number;
  discountPkr: number;
  discountPct: number;
  discountType?: 'threshold' | 'promo';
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
}

export function getThresholdDiscountOptions(
  settings?: Partial<StoreSettings> | null
): ThresholdDiscountOptions {
  if (!settings) return { active: false, minSubtotalPkr: 0, discountPct: 0, maxDiscountPkr: 0 };
  return {
    active: Boolean(settings.thresholdDiscountActive),
    minSubtotalPkr: Math.max(0, Math.round(Number(settings.thresholdDiscountMinSubtotalPkr) || 0)),
    discountPct: Math.max(0, Math.min(80, Math.round(Number(settings.thresholdDiscountPct) || 0))),
    maxDiscountPkr: Math.max(0, Math.round(Number(settings.thresholdDiscountMaxPkr) || 0)),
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

  // Automatic Cart Threshold Discount
  const minThresholdSubtotal = Math.max(
    0,
    Math.round(Number(thresholdOptions?.minSubtotalPkr) || 0)
  );
  const thresholdPct = Math.max(
    0,
    Math.min(80, Math.round(Number(thresholdOptions?.discountPct) || 0))
  );
  const maxThresholdCap = Math.max(
    0,
    Math.round(Number(thresholdOptions?.maxDiscountPkr) || 0)
  );
  const thresholdDiscountEnabled = Boolean(
    thresholdOptions?.active && thresholdPct > 0 && minThresholdSubtotal > 0
  );

  const rawThresholdQualified =
    thresholdDiscountEnabled && subtotalPkr >= minThresholdSubtotal;
  const uncappedThresholdDiscount = rawThresholdQualified
    ? Math.round((subtotalPkr * thresholdPct) / 100)
    : 0;
  const thresholdDiscountPkr = rawThresholdQualified
    ? Math.min(
        subtotalPkr,
        maxThresholdCap > 0
          ? Math.min(uncappedThresholdDiscount, maxThresholdCap)
          : uncappedThresholdDiscount
      )
    : 0;
  const thresholdDiscountRemainingPkr = thresholdDiscountEnabled
    ? Math.max(0, minThresholdSubtotal - subtotalPkr)
    : 0;
  const thresholdDiscountProgressPct =
    thresholdDiscountEnabled && minThresholdSubtotal > 0
      ? Math.min(100, Math.round((subtotalPkr / minThresholdSubtotal) * 100))
      : 0;

  // Optional Promo Code Discount (never stacked twice with threshold discount)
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
  let discountType: 'threshold' | 'promo' | undefined;
  let thresholdDiscountApplied = false;

  if (thresholdDiscountPkr > 0 || promoDiscountPkr > 0) {
    // Prevent double discounting: apply only the single highest active promotion
    if (promoDiscountPkr > thresholdDiscountPkr) {
      discountPkr = promoDiscountPkr;
      discountPct = clampedPromoPct;
      discountType = 'promo';
    } else {
      discountPkr = thresholdDiscountPkr;
      discountPct = thresholdPct;
      discountType = 'threshold';
      thresholdDiscountApplied = true;
    }
  }

  const discountedSubtotalPkr = Math.max(0, subtotalPkr - discountPkr);

  // Free shipping evaluates cleanly and independently against cart subtotal
  const shippingPkr =
    subtotalPkr === 0 || subtotalPkr >= thresholdPkr ? 0 : standardShippingPkr;
  const freeShippingRemainingPkr = Math.max(0, thresholdPkr - subtotalPkr);
  const freeShippingProgressPct =
    thresholdPkr > 0 ? Math.min(100, Math.round((subtotalPkr / thresholdPkr) * 100)) : 100;

  return {
    subtotalPkr,
    discountPkr,
    discountPct,
    ...(discountType ? { discountType } : {}),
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
    freeShippingRemainingPkr,
    freeShippingProgressPct,
    totalPkr: discountedSubtotalPkr + shippingPkr,
    itemCount,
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

export function buildAdminOrderWhatsAppUrl(phone: string, orderNumber: string): string {
  const intlPhone = formatInternationalPakistanPhone(phone);
  const cleanOrderRef = String(orderNumber || '').replace(/^#/, '').trim();
  const message = `Assalam-o-Alaikum! This is ZORVIQUE. We received your order #${cleanOrderRef}. Please confirm that you would like us to process your order.`;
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
    ...(order.discountPkr ? { discountPkr: order.discountPkr, promoCode: order.promoCode } : {}),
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
    (p) => p.collectionId === collection.id && p.id !== collection.productId
  );

  if (lead) {
    return [lead, ...assigned];
  }
  if (assigned.length > 0) {
    return assigned;
  }
  return [products[0]];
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
    return { ...defaults };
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
    showBrandStatement: bool(raw.showBrandStatement, defaults.showBrandStatement),
    showNewArrivals: bool(raw.showNewArrivals, defaults.showNewArrivals),
    showCollectionsCampaign: bool(raw.showCollectionsCampaign, defaults.showCollectionsCampaign),
    showCraftBreakdown: bool(raw.showCraftBreakdown, defaults.showCraftBreakdown),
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
    enableCod: bool(raw.enableCod, defaults.enableCod),
    enableJazzCash: bool(raw.enableJazzCash, defaults.enableJazzCash),
    enableEasypaisa: bool(raw.enableEasypaisa, defaults.enableEasypaisa),
    paymentAccountHolder: str(raw.paymentAccountHolder, defaults.paymentAccountHolder),
    paymentAccountNumber: str(raw.paymentAccountNumber, defaults.paymentAccountNumber),
    whatsappNumber: str(raw.whatsappNumber, defaults.whatsappNumber),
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
  const images = dedupeMediaUrls([
    typeof v.imageUrl === 'string' ? v.imageUrl : '',
    ...(Array.isArray(v.images) ? v.images : []),
  ]);
  const leadImage = images[0] || fallbackImageUrl;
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
    ...(images.length > 0 ? { images } : {}),
    ...(typeof v.videoUrl === 'string' && v.videoUrl.trim() ? { videoUrl: v.videoUrl.trim() } : {}),
    ...(typeof v.sku === 'string' && v.sku.trim() ? { sku: v.sku.trim().toUpperCase() } : {}),
    ...(sizeInventory ? { sizeInventory } : {}),
    ...(stock !== undefined ? { stock } : {}),
    ...(pricePkr !== undefined ? { pricePkr } : {}),
    ...(compareAtPkr !== undefined ? { compareAtPkr } : {}),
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

      const baseNormalized: HoodieProduct = {
        ...prod,
        pricePkr,
        ...(compareAtPkr ? { compareAtPkr } : { compareAtPkr: undefined }),
        gsm: Number.isFinite(Number(prod.gsm)) ? Math.max(200, Number(prod.gsm)) : 480,
        stock: Number.isFinite(Number(prod.stock)) ? Math.max(0, Number(prod.stock)) : 0,
        sizes,
        variants,
        ...(images.length > 0 ? { images, primaryImageUrl: prod.primaryImageUrl || images[0] } : {}),
        ...(videos.length > 0 ? { videos, videoUrl: prod.videoUrl || videos[0] } : {}),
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
