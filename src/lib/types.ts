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

export type WeightUnit = 'GSM' | 'g' | 'kg';

export interface ProductRecommendationsConfig {
  betterDealEnabled?: boolean;
  similarProductsEnabled?: boolean;
  betterDealProductIds?: string[];
  similarProductIds?: string[];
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
  weightValue?: number | null;
  weightUnit?: WeightUnit;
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
  recommendations?: ProductRecommendationsConfig;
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

export type CartRewardType = 'free_shipping' | 'percentage_discount' | 'fixed_discount';

export interface CartRewardMilestone {
  id: string;
  enabled: boolean;
  targetSubtotalPkr: number;
  rewardType: CartRewardType;
  discountPct?: number;
  discountAmountPkr?: number;
  maxDiscountPkr?: number;
  title?: string;
  message?: string;
  order?: number;
}

export interface CartOrderRewardSnapshot {
  freeShippingUnlocked: boolean;
  freeShippingMilestoneId?: string;
  discountMilestoneId?: string;
  discountRewardType?: CartRewardType;
  discountTitle?: string;
  discountTargetSubtotalPkr?: number;
  discountPct?: number;
  discountAmountPkr?: number;
  unlockedMilestoneIds: string[];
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
  discountType?: 'threshold' | 'promo' | 'fixed';
  discountedSubtotalPkr?: number;
  thresholdMinSubtotalPkr?: number;
  rewardSnapshot?: CartOrderRewardSnapshot;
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
  showInstagramFeed?: boolean;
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
  cartRewardsEnabled?: boolean;
  cartRewardsRotatingMessagesEnabled?: boolean;
  cartRewardMilestones?: CartRewardMilestone[];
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

export type AdminRole = 'owner' | 'manager';

export type ManagerStatus = 'pending' | 'active' | 'deactivated' | 'removed';

export interface AdminTeamMember {
  id: string;
  email: string;
  name: string;
  role: 'manager';
  status: ManagerStatus;
  supabaseUserId?: string;
  salt?: string;
  passwordHash?: string;
  inviteTokenHash?: string;
  inviteExpiresAt?: string;
  invitedBy: string;
  invitedAt: string;
  joinedAt?: string;
  lastActiveAt?: string;
  tokenVersion: number;
  revokedAt?: string;
  revokedBy?: string;
}

export interface AdminSessionRecord {
  id: string;
  memberId: string;
  email: string;
  role: AdminRole;
  tokenVersion: number;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  disconnectedAt?: string;
  revokedAt?: string;
  userAgent?: string;
}

export interface AdminActivityLogEntry {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: AdminRole;
  action: string;
  targetType?: 'product' | 'order' | 'team' | 'session' | 'media';
  targetId?: string;
  summary: string;
  createdAt: string;
}

export interface PublicTeamMemberView {
  id: string;
  email: string;
  name: string;
  role: 'manager';
  status: ManagerStatus;
  invitedBy: string;
  invitedAt: string;
  joinedAt?: string;
  lastActiveAt?: string;
  revokedAt?: string;
  revokedBy?: string;
  isOnline: boolean;
  presenceLabel: 'Online' | 'Offline' | 'Invite Pending' | 'Deactivated' | 'Removed';
  activeSessionsCount: number;
  activeSessionInfo?: {
    sessionId: string;
    lastActiveAt: string;
    createdAt: string;
    userAgent?: string;
  };
  inviteExpiresAt?: string;
}

export interface AdminSessionPrincipal {
  authenticated: boolean;
  role: AdminRole;
  memberId: string;
  email: string;
  name: string;
  sessionId: string;
}

export interface CustomerGrowthTrendPoint {
  key: string;
  label: string;
  newCustomers: number;
  cumulativeCustomers: number;
  repeatCustomers: number;
  ordersCount: number;
}

export interface CustomerGrowthAnalytics {
  range: '30d' | '6m' | '12m' | 'all';
  totalUniqueCustomers: number;
  newCustomersLast30d: number;
  repeatCustomersCount: number;
  repeatCustomerRatePct: number;
  trends: CustomerGrowthTrendPoint[];
  generatedAtIso: string;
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
  teamMembers?: AdminTeamMember[];
  adminSessions?: AdminSessionRecord[];
  adminActivityLogs?: AdminActivityLogEntry[];
}

export type SocialFeedCategory = 'all' | 'street' | 'atelier';

export interface InstagramPost {
  id: string;
  handle: string;
  city: string;
  category: 'street' | 'atelier';
  imageUrl: string;
  alt: string;
  caption: string;
  postedAtLabel: string;
  likesCount: number;
  productId: string;
  productName?: string;
  productPricePkr?: number;
  variantLabel?: string;
}

export interface SocialFeedResponse {
  handle: string;
  instagramUrl: string;
  posts: InstagramPost[];
  source: 'api' | 'fallback';
}
