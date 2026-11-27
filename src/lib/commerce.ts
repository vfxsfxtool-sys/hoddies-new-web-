import {
  CartItem,
  CheckoutFormInput,
  HeroCollection,
  HoodieCategory,
  HoodieProduct,
  HoodieSize,
  OrderRecord,
  StoreSettings,
} from './types';

export const FREE_SHIPPING_THRESHOLD_PKR = 12000;
export const STANDARD_SHIPPING_PKR = 350;

export function formatPKR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `PKR ${safeAmount.toLocaleString('en-PK')}`;
}

export const LOW_STOCK_THRESHOLD = 5;

export function isLowStockProduct(stock: number): boolean {
  return Number.isFinite(stock) && stock < LOW_STOCK_THRESHOLD;
}

export interface CartTotals {
  subtotalPkr: number;
  discountPkr: number;
  shippingPkr: number;
  freeShippingRemainingPkr: number;
  freeShippingProgressPct: number;
  totalPkr: number;
  itemCount: number;
}

export function calculateCartTotals(
  items: CartItem[],
  thresholdPkr: number = FREE_SHIPPING_THRESHOLD_PKR,
  standardShippingPkr: number = STANDARD_SHIPPING_PKR,
  promoDiscountPct: number = 0
): CartTotals {
  const subtotalPkr = items.reduce(
    (sum, item) => sum + Math.max(0, item.pricePkr) * Math.max(0, item.quantity),
    0
  );
  const clampedPct = Math.max(0, Math.min(80, Number.isFinite(promoDiscountPct) ? promoDiscountPct : 0));
  const discountPkr = Math.round((subtotalPkr * clampedPct) / 100);
  const discountedSubtotal = Math.max(0, subtotalPkr - discountPkr);
  const itemCount = items.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
  const shippingPkr =
    discountedSubtotal === 0 || discountedSubtotal >= thresholdPkr ? 0 : standardShippingPkr;
  const freeShippingRemainingPkr = Math.max(0, thresholdPkr - discountedSubtotal);
  const freeShippingProgressPct =
    thresholdPkr > 0 ? Math.min(100, Math.round((discountedSubtotal / thresholdPkr) * 100)) : 100;

  return {
    subtotalPkr,
    discountPkr,
    shippingPkr,
    freeShippingRemainingPkr,
    freeShippingProgressPct,
    totalPkr: discountedSubtotal + shippingPkr,
    itemCount,
  };
}

export interface CheckoutValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof CheckoutFormInput, string>>;
}

export function normalizePakistanPhone(raw: string): string {
  return raw.replace(/[\s\-()]/g, '');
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
        ...p.variants.map((v) => v.colorName),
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
  const totalRevenuePkr = orders.reduce((sum, o) => sum + o.totalPkr, 0);
  const totalOrders = orders.length;
  const pendingOrders = orders.filter(
    (o) => o.status === 'Pending' || o.status === 'Confirmed'
  ).length;
  const totalSkus = products.length;
  const lowStockCount = products.filter((p) => p.stock <= 20).length;

  return {
    totalRevenuePkr,
    totalOrders,
    pendingOrders,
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

const VALID_SIZES: ReadonlySet<HoodieSize> = new Set(['XS', 'S', 'M', 'L', 'XL', 'XXL']);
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
      const size: HoodieSize =
        item.size && VALID_SIZES.has(item.size) ? item.size : 'L';
      const category: HoodieCategory =
        item.category && VALID_CATEGORIES.has(item.category)
          ? item.category
          : 'Heavyweight';
      validItems.push({
        key: item.key,
        productId: item.productId,
        productName: item.productName,
        category,
        variantId: item.variantId,
        colorName: item.colorName,
        imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : '',
        size,
        pricePkr: Math.round(pricePkr),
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
    deliveryEstimateText: str(raw.deliveryEstimateText, defaults.deliveryEstimateText),
    returnPolicyText: str(raw.returnPolicyText, defaults.returnPolicyText),
    promoCode: str(raw.promoCode, defaults.promoCode),
    promoDiscountPct: num(raw.promoDiscountPct, defaults.promoDiscountPct, 0, 80),
    promoActive: bool(raw.promoActive, defaults.promoActive),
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
    .filter((item): item is HoodieProduct => Boolean(item && typeof item === 'object' && typeof (item as HoodieProduct).id === 'string' && typeof (item as HoodieProduct).name === 'string'))
    .map((prod) => ({
      ...prod,
      pricePkr: Number.isFinite(Number(prod.pricePkr)) ? Math.max(0, Number(prod.pricePkr)) : 9800,
      gsm: Number.isFinite(Number(prod.gsm)) ? Math.max(200, Number(prod.gsm)) : 480,
      stock: Number.isFinite(Number(prod.stock)) ? Math.max(0, Number(prod.stock)) : 0,
      sizes: Array.isArray(prod.sizes) && prod.sizes.length > 0 ? prod.sizes : (['S', 'M', 'L', 'XL'] as HoodieSize[]),
      variants:
        Array.isArray(prod.variants) && prod.variants.length > 0
          ? prod.variants
          : [fallbackVariant],
    }));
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
