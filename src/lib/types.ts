export type HoodieCategory = 'Heavyweight' | 'Oversized' | 'Zip-Up' | 'Essential';

export type HoodieSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';

export type OrderStatus = 'Pending' | 'Confirmed' | 'Dispatched' | 'Delivered';

export type PaymentMethod = 'COD' | 'JazzCash' | 'Easypaisa';

export interface HoodieVariant {
  id: string;
  colorName: string;
  swatchHex: string;
  secondaryHex?: string;
  imageUrl: string;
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
  videoUrl?: string;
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
  colorName: string;
  imageUrl: string;
  size: HoodieSize;
  pricePkr: number;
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

export interface OrderRecord {
  id: string;
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  customer: CheckoutFormInput;
  items: CartItem[];
  subtotalPkr: number;
  discountPkr?: number;
  promoCode?: string;
  shippingPkr: number;
  totalPkr: number;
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
  deliveryEstimateText: string;
  returnPolicyText: string;
  promoCode: string;
  promoDiscountPct: number;
  promoActive: boolean;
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

export interface StoreData {
  products: HoodieProduct[];
  collections: HeroCollection[];
  orders: OrderRecord[];
  subscribers: string[];
  settings?: StoreSettings;
  adminAuth?: AdminAuthRecord;
}
