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

export type ProductStatus = 'Active' | 'Draft' | 'Archived';

export interface HoodieProduct {
  id: string;
  slug: string;
  name: string;
  heroWord: string;
  category: HoodieCategory;
  collectionId?: string;
  status?: ProductStatus;
  showOnStorefront?: boolean;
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
  assignedTo?: string;
  internalNote?: string;
}

export interface SavedDeliveryAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  postalCode: string;
  isDefault?: boolean;
  updatedAt: string;
}

export type WhatsappOrderTemplates = Record<OrderStatus, string>;

export interface StoreSettings {
  brandName: string;
  heroOriginLine1: string;
  heroOriginLine2: string;
  heroAutoRotate: boolean;
  announcementActive: boolean;
  announcementText: string;
  announcementBar?: AnnouncementBarSettings;
  newsletterPopup?: NewsletterPopupSettings;
  socialProof?: SocialProofSettings;
  navigationMenu?: NavMenuItem[];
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
  whatsappOrderTemplates?: Partial<WhatsappOrderTemplates>;
  supportHours: string;
  footerTagline: string;
  footerCopyright: string;
}

export type DeviceVisibility = 'both' | 'mobile' | 'desktop';

export interface AnnouncementMessageItem {
  id: string;
  text: string;
  icon?: string;
  linkUrl?: string;
  enabled: boolean;
}

export type AnnouncementDirection = 'left' | 'right' | 'up' | 'down';

export interface AnnouncementBarSettings {
  enabled: boolean;
  visible: boolean;
  messages: AnnouncementMessageItem[];
  direction: AnnouncementDirection;
  speedSeconds: number;
  backgroundColor: string;
  textColor: string;
  fontSizePx: number;
  fontWeight: '400' | '500' | '600' | '700';
  startDate?: string;
  endDate?: string;
  visibility: DeviceVisibility;
  dismissible?: boolean;
}

export type PopupFrequencyRule =
  | 'once_per_session'
  | 'once_per_day'
  | 'once_per_week'
  | 'always';

export interface NewsletterPopupSettings {
  enabled: boolean;
  delaySeconds: number;
  frequency: PopupFrequencyRule;
  visibility: DeviceVisibility;
  heading: string;
  description: string;
  imageUrl?: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  buttonText: string;
  inputPlaceholder: string;
  closeLabel: string;
  privacyText: string;
}

export type SocialProofMode =
  | 'verified_only'
  | 'verified_with_promo_fallback'
  | 'promo_only';

export type SocialProofPosition = 'bottom-left' | 'bottom-right';

export type SocialProofAnimation = 'slide' | 'fade' | 'rise';

export type SocialProofTimeAgoMode = 'random_minutes' | 'order_timestamp';

export interface SocialProofSettings {
  enabled: boolean;
  mode: SocialProofMode;
  position: SocialProofPosition;
  animation: SocialProofAnimation;
  visibility: DeviceVisibility;
  intervalSeconds?: number;
  minIntervalSeconds: number;
  maxIntervalSeconds: number;
  intervalMinutes?: number;
  sequentialRotation?: boolean;
  displayDurationSeconds: number;
  maxOrderAgeHours: number;
  timeAgoMode?: SocialProofTimeAgoMode;
  displayTimeMinutes?: number[];
  rotateCitiesRandomly?: boolean;
  approvedCities: string[];
  promoTemplates: string[];
  verifiedPrefix?: string;
  promoPrefix?: string;
  showEyeIcon?: boolean;
  showTimeAndCity?: boolean;
  backgroundColor?: string;
  textColor?: string;
  accentColor?: string;
}

export type NavMenuItemType = 'page' | 'section' | 'category' | 'url';

export interface NavMenuItem {
  id: string;
  label: string;
  type: NavMenuItemType;
  target: string;
  enabled: boolean;
  subtitle?: string;
}

export type SubscriberStatus = 'subscribed' | 'unsubscribed';

export type SubscriberSource = 'popup' | 'homepage' | 'footer' | 'admin' | 'legacy';

export interface SubscriberRecord {
  email: string;
  status: SubscriberStatus;
  source: SubscriberSource;
  subscribedAt: string;
  unsubscribedAt?: string;
  consentAccepted: boolean;
  unsubscribeToken: string;
}

export type EmailCampaignAudience = 'all_active' | 'recent_30d' | 'selected';

export type EmailCampaignStatus =
  | 'draft'
  | 'scheduled'
  | 'sending'
  | 'sent'
  | 'partial'
  | 'failed';

export interface EmailCampaignRecipientLog {
  email: string;
  status: 'sent' | 'failed';
  messageId?: string;
  error?: string;
  at: string;
}

export interface EmailCampaign {
  id: string;
  name: string;
  subject: string;
  preheader?: string;
  bodyText: string;
  ctaLabel?: string;
  ctaUrl?: string;
  featuredProductId?: string;
  audience: EmailCampaignAudience;
  selectedEmails?: string[];
  status: EmailCampaignStatus;
  scheduledAt?: string;
  createdAt: string;
  sentAt?: string;
  recipientCount: number;
  deliveredCount: number;
  failedCount: number;
  lastError?: string;
  logs: EmailCampaignRecipientLog[];
}

export interface EmailProviderStatus {
  configured: boolean;
  provider: 'resend' | 'sendgrid' | 'none';
  fromEmail: string;
  missingEnvVars: string[];
  setupHint: string;
}

export interface PublicSocialProofEvent {
  id: string;
  kind: 'verified_purchase' | 'promo';
  label: string;
  productId: string;
  productName: string;
  productImageUrl: string;
  city: string;
  timestampIso?: string;
  timeAgoLabel: string;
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
  title?: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  verified?: boolean;
  isAdminCreated?: boolean;
  photoUrls?: string[];
  createdAt: string;
  moderatedAt?: string;
}

export interface StoreData {
  products: HoodieProduct[];
  collections: HeroCollection[];
  orders: OrderRecord[];
  subscribers: string[];
  subscriberRecords?: SubscriberRecord[];
  emailCampaigns?: EmailCampaign[];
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
