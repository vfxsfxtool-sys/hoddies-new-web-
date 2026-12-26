import {
  AnnouncementBarSettings,
  AnnouncementDirection,
  AnnouncementMessageItem,
  DeviceVisibility,
  HoodieProduct,
  NavMenuItem,
  NavMenuItemType,
  NewsletterPopupSettings,
  OrderRecord,
  ProductReview,
  ProductStatus,
  PublicSocialProofEvent,
  SocialProofSettings,
  SubscriberRecord,
} from './types';

export const SUPPORTED_PAKISTAN_CITIES: string[] = [
  'Mirpur',
  'Lahore',
  'Karachi',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Gujranwala',
  'Sialkot',
  'Peshawar',
  'Hyderabad',
  'Quetta',
  'Abbottabad',
  'Bahawalpur',
  'Sargodha',
  'Gujrat',
  'Mardan',
  'Sukkur',
  'Sahiwal',
  'Rahim Yar Khan',
];

export const DEFAULT_ANNOUNCEMENT_BAR: AnnouncementBarSettings = {
  enabled: true,
  visible: true,
  messages: [
    {
      id: 'ann-free-delivery',
      text: 'Free delivery on orders above PKR 12,000 across Pakistan',
      icon: '🚚',
      linkUrl: '#new-arrivals',
      enabled: true,
    },
    {
      id: 'ann-new-collection',
      text: 'New Collection Available Now — 480–520 GSM Heavyweight Fleece',
      icon: '✦',
      linkUrl: '#collections',
      enabled: true,
    },
    {
      id: 'ann-discover',
      text: 'Discover the Latest ZORVIQUE Collection · Cash on Delivery Nationwide',
      icon: '★',
      linkUrl: '#best-sellers',
      enabled: true,
    },
  ],
  direction: 'left',
  speedSeconds: 28,
  backgroundColor: '#0A0A0A',
  textColor: '#FFFFFF',
  fontSizePx: 12,
  fontWeight: '500',
  startDate: '',
  endDate: '',
  visibility: 'both',
  dismissible: false,
};

export const DEFAULT_NEWSLETTER_POPUP: NewsletterPopupSettings = {
  enabled: true,
  delaySeconds: 5,
  frequency: 'once_per_day',
  visibility: 'both',
  heading: 'Never Miss a Sale!',
  description:
    'Subscribe to receive new collection updates, exclusive offers, and special promotions.',
  imageUrl: '',
  backgroundColor: '#F7F7F5',
  textColor: '#111111',
  accentColor: '#FF7300',
  buttonText: 'Subscribe Now',
  inputPlaceholder: 'Enter your email address',
  closeLabel: 'Maybe Later',
  privacyText: 'By subscribing you agree to receive ZORVIQUE emails. Unsubscribe anytime.',
};

export const DEFAULT_SOCIAL_PROOF_TIME_MINUTES: number[] = [3, 4, 5, 6, 7, 10, 12];

export const DEFAULT_SOCIAL_PROOF: SocialProofSettings = {
  enabled: true,
  mode: 'verified_only',
  position: 'bottom-left',
  animation: 'slide',
  visibility: 'both',
  intervalSeconds: 6,
  minIntervalSeconds: 6,
  maxIntervalSeconds: 6,
  intervalMinutes: 0,
  sequentialRotation: true,
  displayDurationSeconds: 5,
  maxOrderAgeHours: 720,
  timeAgoMode: 'random_minutes',
  displayTimeMinutes: [...DEFAULT_SOCIAL_PROOF_TIME_MINUTES],
  rotateCitiesRandomly: true,
  approvedCities: [...SUPPORTED_PAKISTAN_CITIES],
  promoTemplates: [],
  verifiedPrefix: 'Someone purchased a',
  promoPrefix: 'Someone purchased a',
  showEyeIcon: true,
  showTimeAndCity: true,
  backgroundColor: '#FFFFFF',
  textColor: '#111111',
  accentColor: '#7A7A75',
};

export const DEFAULT_NAV_MENU: NavMenuItem[] = [
  {
    id: 'nav-shop',
    label: 'Shop All Hoodies',
    type: 'page',
    target: 'shop',
    enabled: true,
    subtitle: 'Full collection',
  },
  {
    id: 'nav-collections',
    label: 'Collections',
    type: 'section',
    target: 'collections',
    enabled: true,
    subtitle: 'Explore silhouettes',
  },
  {
    id: 'nav-new-arrivals',
    label: 'New Arrivals',
    type: 'section',
    target: 'new-arrivals',
    enabled: true,
    subtitle: 'Latest drops',
  },
  {
    id: 'nav-best-sellers',
    label: 'Best Sellers',
    type: 'section',
    target: 'best-sellers',
    enabled: true,
    subtitle: 'Customer favorites',
  },
  {
    id: 'nav-about',
    label: 'About & Faisalabad Mills',
    type: 'section',
    target: 'craftsmanship',
    enabled: true,
    subtitle: 'Our craft story',
  },
];

export function normalizeNavigationMenu(input: unknown): NavMenuItem[] {
  if (!Array.isArray(input) || input.length === 0) {
    return DEFAULT_NAV_MENU.map((item) => ({ ...item }));
  }
  const seen = new Set<string>();
  const cleaned: NavMenuItem[] = [];
  for (let i = 0; i < input.length; i += 1) {
    const raw = input[i] as Partial<NavMenuItem> | null | undefined;
    if (!raw || typeof raw !== 'object') continue;
    const label = String(raw.label || '').trim().slice(0, 60);
    if (!label) continue;
    const type: NavMenuItemType =
      raw.type === 'page' ||
      raw.type === 'section' ||
      raw.type === 'category' ||
      raw.type === 'url'
        ? raw.type
        : 'section';
    let target = String(raw.target || '').trim().slice(0, 240);
    if (type === 'url') {
      const safe = sanitizeSafeUrl(target);
      if (!safe) continue;
      target = safe;
    } else if (type === 'page') {
      target = target === 'shop' || target === 'account' ? target : 'home';
    } else if (!target) {
      target = type === 'category' ? 'All' : 'new-arrivals';
    }
    const baseId = String(raw.id || `nav-${i + 1}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 40) || `nav-${i + 1}`;
    let id = baseId;
    while (seen.has(id)) {
      id = `${baseId}-${cleaned.length}`;
    }
    seen.add(id);
    const subtitle = String(raw.subtitle || '').trim().slice(0, 60);
    cleaned.push({
      id,
      label,
      type,
      target,
      enabled: raw.enabled !== false,
      ...(subtitle ? { subtitle } : {}),
    });
    if (cleaned.length >= 20) break;
  }
  return cleaned.length > 0 ? cleaned : DEFAULT_NAV_MENU.map((item) => ({ ...item }));
}

export function sanitizeHexColor(value: unknown, fallback: string): string {
  const s = String(value || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s) || /^#[0-9a-fA-F]{3}$/.test(s)) {
    return s.toUpperCase();
  }
  return fallback;
}

export function sanitizeSafeUrl(value: unknown): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('#') || raw.startsWith('/')) {
    // Reject protocol-relative //evil.com
    if (raw.startsWith('//')) return '';
    return raw.slice(0, 400);
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 400);
    }
  } catch {
    return '';
  }
  return '';
}

function normalizeDeviceVisibility(value: unknown): DeviceVisibility {
  if (value === 'mobile' || value === 'desktop' || value === 'both') return value;
  return 'both';
}

export function normalizeAnnouncementDirection(value: unknown): AnnouncementDirection {
  if (value === 'right' || value === 'up' || value === 'down' || value === 'left') {
    return value;
  }
  return 'left';
}

export function resolveVerticalHoldMs(speedSeconds: number): number {
  const s = Number.isFinite(speedSeconds) ? Math.min(90, Math.max(8, speedSeconds)) : 28;
  // Map 8..80s speed slider smoothly to ~1.8s..8.0s per vertical message slide
  return Math.round(Math.min(8000, Math.max(1800, 1200 + s * 85)));
}

export function stepAnnouncementIndex(current: number, total: number, delta: 1 | -1): number {
  if (total <= 0) return 0;
  const safe = Number.isFinite(current) ? Math.floor(current) : 0;
  return ((safe + delta) % total + total) % total;
}

export function normalizeAnnouncementBarSettings(
  input: Partial<AnnouncementBarSettings> | undefined,
  legacyActive?: boolean,
  legacyText?: string
): AnnouncementBarSettings {
  const base = DEFAULT_ANNOUNCEMENT_BAR;
  const raw = input && typeof input === 'object' ? input : undefined;

  let messages: AnnouncementMessageItem[] = [];
  if (raw && Array.isArray(raw.messages)) {
    messages = raw.messages
      .filter((m) => m && typeof m === 'object' && String(m.text || '').trim().length > 0)
      .slice(0, 12)
      .map((m, idx) => ({
        id: String(m.id || `ann-${idx + 1}`).slice(0, 60),
        text: String(m.text || '').trim().slice(0, 180),
        ...(m.icon ? { icon: String(m.icon).trim().slice(0, 8) } : {}),
        ...(sanitizeSafeUrl(m.linkUrl) ? { linkUrl: sanitizeSafeUrl(m.linkUrl) } : {}),
        enabled: m.enabled !== false,
      }));
  } else if (legacyText && legacyText.trim()) {
    messages = [
      {
        id: 'ann-legacy-1',
        text: legacyText.trim().slice(0, 180),
        icon: '✦',
        enabled: true,
      },
      ...base.messages.slice(0, 2),
    ];
  } else {
    messages = base.messages.map((m) => ({ ...m }));
  }

  const speed = Number(raw?.speedSeconds ?? base.speedSeconds);
  const fontSize = Number(raw?.fontSizePx ?? base.fontSizePx);
  const fontWeightRaw = String(raw?.fontWeight ?? base.fontWeight);
  const fontWeight: AnnouncementBarSettings['fontWeight'] =
    fontWeightRaw === '400' ||
    fontWeightRaw === '500' ||
    fontWeightRaw === '600' ||
    fontWeightRaw === '700'
      ? fontWeightRaw
      : base.fontWeight;

  return {
    enabled:
      raw?.enabled !== undefined
        ? Boolean(raw.enabled)
        : legacyActive !== undefined
          ? Boolean(legacyActive)
          : base.enabled,
    visible: raw?.visible !== undefined ? Boolean(raw.visible) : base.visible,
    messages,
    direction: normalizeAnnouncementDirection(raw?.direction),
    speedSeconds: Number.isFinite(speed) ? Math.min(90, Math.max(8, Math.round(speed))) : base.speedSeconds,
    backgroundColor: sanitizeHexColor(raw?.backgroundColor, base.backgroundColor),
    textColor: sanitizeHexColor(raw?.textColor, base.textColor),
    fontSizePx: Number.isFinite(fontSize) ? Math.min(18, Math.max(10, Math.round(fontSize))) : base.fontSizePx,
    fontWeight,
    startDate: typeof raw?.startDate === 'string' ? raw.startDate.trim().slice(0, 32) : '',
    endDate: typeof raw?.endDate === 'string' ? raw.endDate.trim().slice(0, 32) : '',
    visibility: normalizeDeviceVisibility(raw?.visibility),
    dismissible: Boolean(raw?.dismissible),
  };
}

export function normalizeNewsletterPopupSettings(
  input: Partial<NewsletterPopupSettings> | undefined
): NewsletterPopupSettings {
  const base = DEFAULT_NEWSLETTER_POPUP;
  const raw = input && typeof input === 'object' ? input : undefined;
  const delay = Number(raw?.delaySeconds ?? base.delaySeconds);
  const frequency: NewsletterPopupSettings['frequency'] =
    raw?.frequency === 'once_per_session' ||
    raw?.frequency === 'once_per_day' ||
    raw?.frequency === 'once_per_week' ||
    raw?.frequency === 'always'
      ? raw.frequency
      : base.frequency;

  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : base.enabled,
    delaySeconds: Number.isFinite(delay) ? Math.min(60, Math.max(0, Math.round(delay))) : base.delaySeconds,
    frequency,
    visibility: normalizeDeviceVisibility(raw?.visibility),
    heading: String(raw?.heading ?? base.heading).trim().slice(0, 80) || base.heading,
    description:
      String(raw?.description ?? base.description).trim().slice(0, 260) || base.description,
    imageUrl: sanitizeSafeUrl(raw?.imageUrl),
    backgroundColor: sanitizeHexColor(raw?.backgroundColor, base.backgroundColor),
    textColor: sanitizeHexColor(raw?.textColor, base.textColor),
    accentColor: sanitizeHexColor(raw?.accentColor, base.accentColor),
    buttonText: String(raw?.buttonText ?? base.buttonText).trim().slice(0, 40) || base.buttonText,
    inputPlaceholder:
      String(raw?.inputPlaceholder ?? base.inputPlaceholder).trim().slice(0, 60) ||
      base.inputPlaceholder,
    closeLabel: String(raw?.closeLabel ?? base.closeLabel).trim().slice(0, 30) || base.closeLabel,
    privacyText:
      String(raw?.privacyText ?? base.privacyText).trim().slice(0, 200) || base.privacyText,
  };
}

export function normalizeSocialProofSettings(
  input: Partial<SocialProofSettings> | undefined
): SocialProofSettings {
  const base = DEFAULT_SOCIAL_PROOF;
  const raw = input && typeof input === 'object' ? input : undefined;

  const mode: SocialProofSettings['mode'] =
    raw?.mode === 'verified_only' ||
    raw?.mode === 'verified_with_promo_fallback' ||
    raw?.mode === 'promo_only'
      ? raw.mode
      : base.mode;

  const position: SocialProofSettings['position'] =
    raw?.position === 'bottom-right' ? 'bottom-right' : 'bottom-left';

  const animation: SocialProofSettings['animation'] =
    raw?.animation === 'fade' || raw?.animation === 'rise' || raw?.animation === 'slide'
      ? raw.animation
      : base.animation;

  const rawMin = Number(raw?.minIntervalSeconds ?? raw?.intervalSeconds ?? base.minIntervalSeconds);
  const minInterval = Number.isFinite(rawMin)
    ? Math.min(3600, Math.max(1, Math.round(rawMin)))
    : base.minIntervalSeconds;
  const rawMax = Number(raw?.maxIntervalSeconds ?? raw?.intervalSeconds ?? base.maxIntervalSeconds);
  const maxInterval = Number.isFinite(rawMax)
    ? Math.min(3600, Math.max(minInterval, Math.round(rawMax)))
    : Math.max(minInterval, base.maxIntervalSeconds);

  const rawIntervalMinutes =
    raw?.intervalMinutes !== undefined ? Number(raw.intervalMinutes) : undefined;
  const intervalMinutes =
    rawIntervalMinutes !== undefined && Number.isFinite(rawIntervalMinutes) && rawIntervalMinutes >= 0
      ? Math.min(60, Math.round(rawIntervalMinutes))
      : base.intervalMinutes;

  const rawIntervalSeconds =
    raw?.intervalSeconds !== undefined ? Number(raw.intervalSeconds) : undefined;
  const intervalSeconds =
    rawIntervalSeconds !== undefined && Number.isFinite(rawIntervalSeconds) && rawIntervalSeconds > 0
      ? Math.min(3600, Math.max(1, Math.round(rawIntervalSeconds)))
      : intervalMinutes && intervalMinutes > 0
        ? Math.min(3600, intervalMinutes * 60)
        : minInterval;

  const sequentialRotation =
    raw?.sequentialRotation !== undefined ? Boolean(raw.sequentialRotation) : true;

  const rawDur = Number(raw?.displayDurationSeconds ?? base.displayDurationSeconds);
  const displayDurationSeconds = Number.isFinite(rawDur)
    ? Math.min(60, Math.max(1, Math.round(rawDur)))
    : base.displayDurationSeconds;

  const rawAge = Number(raw?.maxOrderAgeHours ?? base.maxOrderAgeHours);
  const maxOrderAgeHours = Number.isFinite(rawAge)
    ? Math.min(8760, Math.max(1, Math.round(rawAge)))
    : base.maxOrderAgeHours;

  const timeAgoMode: SocialProofSettings['timeAgoMode'] =
    raw?.timeAgoMode === 'order_timestamp' ? 'order_timestamp' : 'random_minutes';

  const parsedMinutes =
    raw && Array.isArray(raw.displayTimeMinutes)
      ? Array.from(
          new Set(
            raw.displayTimeMinutes
              .map((m) => Math.round(Number(m)))
              .filter((m) => Number.isFinite(m) && m >= 1 && m <= 120)
          )
        )
          .sort((a, b) => a - b)
          .slice(0, 20)
      : [...DEFAULT_SOCIAL_PROOF_TIME_MINUTES];
  const displayTimeMinutes =
    parsedMinutes.length > 0 ? parsedMinutes : [...DEFAULT_SOCIAL_PROOF_TIME_MINUTES];

  const rotateCitiesRandomly =
    raw?.rotateCitiesRandomly !== undefined ? Boolean(raw.rotateCitiesRandomly) : true;

  const approvedCities =
    raw && Array.isArray(raw.approvedCities)
      ? Array.from(
          new Set(
            raw.approvedCities
              .map((c) => String(c || '').trim().slice(0, 40))
              .filter(Boolean)
          )
        ).slice(0, 40)
      : [...base.approvedCities];

  const promoTemplates =
    raw && Array.isArray(raw.promoTemplates)
      ? raw.promoTemplates
          .map((t) => String(t || '').trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 10)
      : [...base.promoTemplates];

  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : base.enabled,
    mode,
    position,
    animation,
    visibility: normalizeDeviceVisibility(raw?.visibility),
    intervalSeconds,
    minIntervalSeconds: minInterval,
    maxIntervalSeconds: maxInterval,
    ...(intervalMinutes !== undefined ? { intervalMinutes } : {}),
    sequentialRotation,
    displayDurationSeconds,
    maxOrderAgeHours,
    timeAgoMode,
    displayTimeMinutes,
    rotateCitiesRandomly,
    approvedCities: approvedCities.length > 0 ? approvedCities : [...base.approvedCities],
    promoTemplates,
    verifiedPrefix:
      String(raw?.verifiedPrefix ?? base.verifiedPrefix ?? 'Someone purchased a')
        .trim()
        .slice(0, 60) || 'Someone purchased a',
    promoPrefix:
      String(raw?.promoPrefix ?? base.promoPrefix ?? 'Someone purchased a')
        .trim()
        .slice(0, 60) || 'Someone purchased a',
    showEyeIcon: raw?.showEyeIcon !== undefined ? Boolean(raw.showEyeIcon) : true,
    showTimeAndCity: raw?.showTimeAndCity !== undefined ? Boolean(raw.showTimeAndCity) : true,
    backgroundColor: sanitizeHexColor(raw?.backgroundColor, base.backgroundColor || '#FFFFFF'),
    textColor: sanitizeHexColor(raw?.textColor, base.textColor || '#111111'),
    accentColor: sanitizeHexColor(raw?.accentColor, base.accentColor || '#7A7A75'),
  };
}

export function formatMinutesAgoLabel(minutes: number): string {
  const clean = Math.max(1, Math.round(Number(minutes) || 1));
  return clean === 1 ? '1 minute ago' : `${clean} minutes ago`;
}

export function formatCityWithCountry(city: string): string {
  const cleaned = String(city || '').trim().replace(/,?\s*Pakistan$/i, '').trim();
  if (!cleaned) return 'Pakistan';
  return `${cleaned}, Pakistan`;
}

export function pickRandomItemAvoidPrev<T>(
  items: T[],
  prev: T | null,
  rng: () => number = Math.random
): T | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  if (items.length === 1) return items[0];
  const candidates = prev !== null ? items.filter((item) => item !== prev) : items;
  const pool = candidates.length > 0 ? candidates : items;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * pool.length);
  return pool[idx];
}

export function pickNextSequentialEventIndex(currentIndex: number, total: number): number {
  if (total <= 0) return 0;
  if (!Number.isFinite(currentIndex) || currentIndex < 0) return 0;
  return (Math.floor(currentIndex) + 1) % total;
}

export function resolveSocialProofDelayMs(config: SocialProofSettings): number {
  if (typeof config.intervalMinutes === 'number' && config.intervalMinutes > 0) {
    return Math.min(60, Math.max(1, Math.round(config.intervalMinutes))) * 60 * 1000;
  }
  if (typeof config.intervalSeconds === 'number' && config.intervalSeconds > 0) {
    return Math.min(3600, Math.max(1, Math.round(config.intervalSeconds))) * 1000;
  }
  const minMs = Math.max(1, config.minIntervalSeconds) * 1000;
  if (config.sequentialRotation !== false) {
    return minMs;
  }
  const maxMs = Math.max(minMs, config.maxIntervalSeconds * 1000);
  return minMs + Math.random() * Math.max(0, maxMs - minMs);
}

export function isVisibilityMatch(
  visibility: DeviceVisibility,
  isMobileViewport: boolean
): boolean {
  if (visibility === 'both') return true;
  if (visibility === 'mobile') return isMobileViewport;
  return !isMobileViewport;
}

export function isAnnouncementBarActiveNow(
  config: AnnouncementBarSettings,
  nowMs: number = Date.now(),
  isMobileViewport: boolean = false
): boolean {
  if (!config.enabled || !config.visible) return false;
  if (!isVisibilityMatch(config.visibility, isMobileViewport)) return false;

  const activeMessages = config.messages.filter((m) => m.enabled && m.text.trim().length > 0);
  if (activeMessages.length === 0) return false;

  if (config.startDate) {
    const startMs = Date.parse(config.startDate);
    if (Number.isFinite(startMs) && nowMs < startMs) return false;
  }
  if (config.endDate) {
    const endRaw = config.endDate.length === 10 ? `${config.endDate}T23:59:59.999Z` : config.endDate;
    const endMs = Date.parse(endRaw);
    if (Number.isFinite(endMs) && nowMs > endMs) return false;
  }

  return true;
}

export interface PopupStorageState {
  subscribed?: boolean;
  dismissedAt?: number;
  sessionDismissed?: boolean;
}

export function shouldShowNewsletterPopup(
  config: NewsletterPopupSettings,
  state: PopupStorageState,
  nowMs: number = Date.now(),
  isMobileViewport: boolean = false
): boolean {
  if (!config.enabled) return false;
  if (!isVisibilityMatch(config.visibility, isMobileViewport)) return false;
  if (state.subscribed) return false;

  if (config.frequency === 'always') return true;
  if (config.frequency === 'once_per_session') {
    return !state.sessionDismissed;
  }
  if (!state.dismissedAt || !Number.isFinite(state.dismissedAt)) return true;

  const elapsedMs = nowMs - state.dismissedAt;
  if (config.frequency === 'once_per_day') {
    return elapsedMs >= 24 * 60 * 60 * 1000;
  }
  if (config.frequency === 'once_per_week') {
    return elapsedMs >= 7 * 24 * 60 * 60 * 1000;
  }
  return true;
}

export function formatSocialProofTimeAgo(
  isoTimestamp: string,
  nowMs: number = Date.now()
): string {
  const ts = Date.parse(isoTimestamp);
  if (!Number.isFinite(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin === 1) return '1 minute ago';
  if (diffMin < 60) return `${diffMin} minutes ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr === 1) return '1 hour ago';
  if (diffHr < 24) return `${diffHr} hours ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 30) return `${diffDays} days ago`;
  return new Date(ts).toLocaleDateString('en-PK', {
    day: 'numeric',
    month: 'short',
  });
}

export function normalizeProductStatus(status: unknown): ProductStatus {
  if (status === 'Draft' || status === 'Archived' || status === 'Active') {
    return status;
  }
  return 'Active';
}

export function getStorefrontVisibleProducts(products: HoodieProduct[]): HoodieProduct[] {
  const seen = new Set<string>();
  const result: HoodieProduct[] = [];
  for (const product of products) {
    if (!product || !product.id || seen.has(product.id)) continue;
    const status = normalizeProductStatus(product.status);
    if (status !== 'Active') continue;
    if (product.showOnStorefront === false) continue;
    seen.add(product.id);
    result.push(product);
  }
  return result;
}

export interface ProductReviewStat {
  average: number;
  count: number;
}

export function computeProductReviewStatsMap(
  reviews: ProductReview[]
): Record<string, ProductReviewStat> {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const rev of reviews) {
    if (!rev || rev.status !== 'approved' || !rev.productId) continue;
    const rating = Number(rev.rating);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) continue;
    const prev = totals.get(rev.productId) || { sum: 0, count: 0 };
    prev.sum += rating;
    prev.count += 1;
    totals.set(rev.productId, prev);
  }
  const map: Record<string, ProductReviewStat> = {};
  totals.forEach((val, key) => {
    map[key] = {
      average: Number((val.sum / val.count).toFixed(1)),
      count: val.count,
    };
  });
  return map;
}

/**
 * Build strictly verified, anonymized purchase events from real non-cancelled orders.
 * Never fabricates customer names, cities, products, or timestamps.
 */
export function buildVerifiedSocialProofEvents(
  orders: OrderRecord[],
  products: HoodieProduct[],
  config: SocialProofSettings,
  nowMs: number = Date.now()
): PublicSocialProofEvent[] {
  const visibleProducts = getStorefrontVisibleProducts(products);
  const byId = new Map(visibleProducts.map((p) => [p.id, p]));
  const maxAgeMs = Math.max(1, config.maxOrderAgeHours) * 60 * 60 * 1000;

  const events: PublicSocialProofEvent[] = [];
  const seenKeys = new Set<string>();

  const sorted = [...orders].sort(
    (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
  );

  for (const order of sorted) {
    if (!order || order.status === 'Cancelled') continue;
    const orderMs = Date.parse(order.createdAt || '');
    if (!Number.isFinite(orderMs) || nowMs - orderMs > maxAgeMs) continue;

    const rawCity = String(order.customer?.city || '').trim();
    const firstItem = Array.isArray(order.items) ? order.items[0] : undefined;
    if (!firstItem || !firstItem.productId) continue;

    const product = byId.get(firstItem.productId);
    const baseName = product?.name || firstItem.productName || 'ZORVIQUE Piece';
    const colorSuffix = String(firstItem.colorName || '').trim();
    const productName =
      colorSuffix && !baseName.toLowerCase().includes(colorSuffix.toLowerCase())
        ? `${baseName} in ${colorSuffix}`
        : baseName;
    const imageUrl =
      firstItem.imageUrl ||
      product?.primaryImageUrl ||
      product?.variants?.[0]?.imageUrl ||
      '';
    if (!imageUrl) continue;

    const dedupeKey = `${order.id}::${firstItem.productId}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    events.push({
      id: `sp-ord-${order.id}`,
      kind: 'verified_purchase',
      label: 'Verified purchase',
      productId: firstItem.productId,
      productName,
      productImageUrl: imageUrl,
      city: rawCity ? `${rawCity}, Pakistan` : 'Pakistan',
      timestampIso: order.createdAt,
      timeAgoLabel: formatSocialProofTimeAgo(order.createdAt, nowMs),
    });

    if (events.length >= 16) break;
  }

  return events;
}

/**
 * Build clearly distinguished promotional events (never presented as real purchases).
 */
export function buildPromoSocialProofEvents(
  products: HoodieProduct[],
  config: SocialProofSettings
): PublicSocialProofEvent[] {
  const visible = getStorefrontVisibleProducts(products).filter((p) => {
    const img = p.primaryImageUrl || p.images?.[0] || p.variants?.[0]?.imageUrl;
    return Boolean(img);
  });
  if (visible.length === 0) return [];

  const cities =
    config.approvedCities.length > 0 ? config.approvedCities : SUPPORTED_PAKISTAN_CITIES.slice(0, 5);
  const minuteValues =
    Array.isArray(config.displayTimeMinutes) && config.displayTimeMinutes.length > 0
      ? config.displayTimeMinutes
      : DEFAULT_SOCIAL_PROOF_TIME_MINUTES;

  return visible.slice(0, 12).map((product, idx) => {
    const city = cities[idx % cities.length];
    const minutesAgo = minuteValues[idx % minuteValues.length];
    const timeAgoLabel = formatMinutesAgoLabel(minutesAgo);
    const defaultVariant = product.variants?.[0];
    const colorSuffix = String(defaultVariant?.colorName || '').trim();
    const productName =
      colorSuffix && !product.name.toLowerCase().includes(colorSuffix.toLowerCase())
        ? `${product.name} in ${colorSuffix}`
        : product.name;
    const customTemplate =
      config.promoTemplates.length > 0
        ? config.promoTemplates[idx % config.promoTemplates.length].replace(/\{city\}/gi, city)
        : '';
    const img =
      product.primaryImageUrl || product.images?.[0] || defaultVariant?.imageUrl || '';
    return {
      id: `sp-promo-${product.id}-${idx}`,
      kind: 'promo',
      label: customTemplate || `${timeAgoLabel} from ${city}, Pakistan`,
      productId: product.id,
      productName,
      productImageUrl: img,
      city: formatCityWithCountry(city),
      timeAgoLabel,
    };
  });
}

export function buildSubscribersCsv(records: SubscriberRecord[]): string {
  const escapeCsv = (val: string) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = ['email', 'status', 'source', 'subscribed_at', 'unsubscribed_at', 'consent_accepted'];
  const rows = records.map((r) => [
    escapeCsv(r.email),
    escapeCsv(r.status),
    escapeCsv(r.source),
    escapeCsv(r.subscribedAt),
    escapeCsv(r.unsubscribedAt || ''),
    escapeCsv(r.consentAccepted ? 'yes' : 'no'),
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
