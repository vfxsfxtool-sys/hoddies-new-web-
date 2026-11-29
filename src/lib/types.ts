export type HoodieCategory = 'Heavyweight' | 'Oversized' | 'Zip-Up' | 'Essential';

export type StandardHoodieSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';
export type HoodieSize = StandardHoodieSize | (string & {});

export type SizeStockStatus = 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Disabled';

export interface VariantSizeInventory {
  size: HoodieSize;
  stock: number;
  available: boolean;
  sku?: string;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Dispatched'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod = 'COD' | 'JazzCash' | 'Easypaisa';

export interface HoodieVariant {
  id: string;
  colorName: string;
  swatchHex: string;
  secondaryHex?: string;
  imageUrl: string;
  images?: string[];
  videoUrl?: string;
  sku?: string;
  stock?: number;
  sizeInventory?: VariantSizeInventory[];
  pricePkr?: number;
  compareAtPkr?: number;
}

export interface HeroCollection {
  id: string;
  name: string;
  heroWord: string;
  productId: string;
  tagline: string;
}

export interface HoodieProduct {
  id: string;
  slug: string;
  name: string;
  heroWord: string;
  category: HoodieCategory;
  collectionId?: string;
  pricePkr: number;
  compareAtPkr?: number;
  gsm: number;
  fabricComposition: string;
  fitLabel: string;
  shortDescription: string;
  editorialNote: string;
  badge?: 'Best seller' | 'New' | 'Limited Run' | 'Sale';
  featuredInHero: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  stock: number;
  sizes: HoodieSize[];
  variants: HoodieVariant[];
  defaultVariantId?: string;
  primaryImageUrl?: string;
  images?: string[];
  videoUrl?: string;
  videos?: string[];
  specs: {
    weight: string;
    cotton: string;
    shrinkage: string;
  };
}

export interface CartItem {
  key: string;
  productId: string;
  productName: string;
  category: HoodieCategory;
  variantId: string;
  sku?: string;
  colorName: string;
  imageUrl: string;
  size: HoodieSize;
  pricePkr: number;
  compareAtPkr?: number;
  quantity: number;
}

export interface CheckoutFormInput {
  fullName: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  postalCode: string;
  paymentMethod: PaymentMethod;
  promoCode?: string;
  notes?: string;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  at: string;
  actor: 'customer' | 'admin' | 'system';
  note?: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  customer: CheckoutFormInput;
  items: CartItem[];
  subtotalPkr: number;
  discountPkr?: number;
  discountPct?: number;
  discountType?: 'threshold' | 'promo';
  discountedSubtotalPkr?: number;
  thresholdMinSubtotalPkr?: number;
  promoCode?: string;
  shippingPkr: number;
  totalPkr: number;
  trackingToken?: string;
  cancelledAt?: string;
  cancelledBy?: 'customer' | 'admin';
  cancellationReason?: string;
  stockRestored?: boolean;
  statusHistory?: OrderStatusHistoryEntry[];
}

export interface StoreSettings {
  brandName: string;
  heroOriginLine1: string;
  heroOriginLine2: string;
  heroAutoRotate: boolean;
  announcementActive: boolean;
  announcementText: string;
  showBrandStatement: boolean;
  showNewArrivals: boolean;
  showCollectionsCampaign: boolean;
  showCraftBreakdown: boolean;
  showBestSellers: boolean;
  showAtelierSection: boolean;
  showWhatsappHelpline: boolean;
  newArrivalsSubtitle: string;
  exploreCollectionsSubtitle: string;
  wornAllDaySubtitle: string;
  bestSellersSubtitle: string;
  atelierStory: string;
  craftFeaturedProductId: string;
  wornAllDayProductId: string;
  brandStatementImage1: string;
  brandStatementImage2: string;
  collectionCard1Image: string;
  collectionCard2Image: string;
  collectionCard3Image: string;
  atelierMainImage: string;
  atelierDetailImage: string;
  freeShippingThresholdPkr: number;
  standardShippingPkr: number;
  lowStockThreshold: number;
  deliveryEstimateText: string;
  returnPolicyText: string;
  promoCode: string;
  promoDiscountPct: number;
  promoActive: boolean;
  thresholdDiscountActive: boolean;
  thresholdDiscountMinSubtotalPkr: number;
  thresholdDiscountPct: number;
  thresholdDiscountMaxPkr?: number;
  thresholdDiscountMessage?: string;
  enableCod: boolean;
  enableJazzCash: boolean;
  enableEasypaisa: boolean;
  paymentAccountHolder: string;
  paymentAccountNumber: string;
  whatsappNumber: string;
  supportHours: string;
  footerTagline: string;
  footerCopyright: string;
}

export interface AdminAuthRecord {
  email: string;
  salt: string;
  passwordHash: string;
}

export interface CustomerAccountRecord {
  id: string;
  email: string;
  fullName: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

export interface CustomerUser {
  id: string;
  email: string;
  fullName: string;
}

export interface WishlistItem {
  id: string;
  productId: string;
  variantId?: string;
  size?: HoodieSize;
  addedAt: string;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export interface ProductReview {
  id: string;
  orderId: string;
  orderNumber: string;
  productId: string;
  productName: string;
  variantId?: string;
  colorName?: string;
  size?: HoodieSize;
  customerName: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  createdAt: string;
  moderatedAt?: string;
}

export interface StoreData {
  products: HoodieProduct[];
  collections: HeroCollection[];
  orders: OrderRecord[];
  subscribers: string[];
  settings?: StoreSettings;
  adminAuth?: AdminAuthRecord;
  customers?: CustomerAccountRecord[];
  wishlists?: Record<string, WishlistItem[]>;
  reviews?: ProductReview[];
}
