import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPromoSocialProofEvents,
  buildSubscribersCsv,
  buildVerifiedSocialProofEvents,
  computeProductReviewStatsMap,
  DEFAULT_ANNOUNCEMENT_BAR,
  DEFAULT_NEWSLETTER_POPUP,
  DEFAULT_SOCIAL_PROOF,
  formatCityWithCountry,
  formatMinutesAgoLabel,
  formatSocialProofTimeAgo,
  getStorefrontVisibleProducts,
  isAnnouncementBarActiveNow,
  normalizeAnnouncementBarSettings,
  normalizeAnnouncementDirection,
  normalizeNewsletterPopupSettings,
  normalizeSocialProofSettings,
  pickNextSequentialEventIndex,
  pickRandomItemAvoidPrev,
  resolveSocialProofDelayMs,
  resolveVerticalHoldMs,
  sanitizeSafeUrl,
  shouldShowNewsletterPopup,
  stepAnnouncementIndex,
  SUPPORTED_PAKISTAN_CITIES,
} from './marketing';
import { HoodieProduct, OrderRecord, ProductReview } from './types';

function makeProduct(overrides: Partial<HoodieProduct> = {}): HoodieProduct {
  return {
    id: overrides.id || 'p-1',
    slug: overrides.slug || 'kora',
    name: overrides.name || 'Kora',
    heroWord: 'KORA',
    category: 'Heavyweight',
    pricePkr: 9800,
    gsm: 480,
    fabricComposition: '100% Cotton',
    fitLabel: 'Boxy',
    shortDescription: 'Heavyweight hoodie',
    editorialNote: '',
    featuredInHero: false,
    isNewArrival: true,
    isBestSeller: true,
    stock: 10,
    sizes: ['M', 'L'],
    variants: [
      {
        id: 'v-1',
        colorName: 'Chalk',
        swatchHex: '#EDEBE4',
        imageUrl: '/test.jpg',
      },
    ],
    specs: { weight: '480 GSM', cotton: '100% Cotton', shrinkage: 'Pre-shrunk' },
    ...overrides,
  };
}

test('sanitizeSafeUrl allows http/https/relative anchors and blocks javascript/data schemes', () => {
  assert.equal(sanitizeSafeUrl('https://zorvique.pk/shop'), 'https://zorvique.pk/shop');
  assert.equal(sanitizeSafeUrl('#new-arrivals'), '#new-arrivals');
  assert.equal(sanitizeSafeUrl('/shop'), '/shop');
  assert.equal(sanitizeSafeUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeSafeUrl('//evil.com'), '');
});

test('isAnnouncementBarActiveNow respects enable, visibility, schedule, and device mode', () => {
  const now = Date.parse('2026-12-22T12:00:00.000Z');
  const active = normalizeAnnouncementBarSettings({
    ...DEFAULT_ANNOUNCEMENT_BAR,
    enabled: true,
    visible: true,
    visibility: 'mobile',
    startDate: '2026-12-20',
    endDate: '2026-12-25',
  });
  assert.equal(isAnnouncementBarActiveNow(active, now, true), true);
  assert.equal(isAnnouncementBarActiveNow(active, now, false), false);
  assert.equal(
    isAnnouncementBarActiveNow({ ...active, visible: false }, now, true),
    false
  );
  assert.equal(
    isAnnouncementBarActiveNow({ ...active, startDate: '2026-12-23' }, now, true),
    false
  );
  assert.equal(
    isAnnouncementBarActiveNow({ ...active, endDate: '2026-12-21' }, now, true),
    false
  );
  assert.equal(normalizeAnnouncementDirection('up'), 'up');
  assert.equal(normalizeAnnouncementDirection('down'), 'down');
  assert.equal(normalizeAnnouncementDirection('right'), 'right');
  assert.equal(normalizeAnnouncementDirection('invalid'), 'left');
  assert.equal(normalizeAnnouncementBarSettings({ direction: 'up' }).direction, 'up');
  assert.equal(normalizeAnnouncementBarSettings({ direction: 'down' }).direction, 'down');
  assert.equal(resolveVerticalHoldMs(10), 2050);
  assert.equal(resolveVerticalHoldMs(80), 8000);
  assert.equal(stepAnnouncementIndex(0, 3, 1), 1);
  assert.equal(stepAnnouncementIndex(2, 3, 1), 0);
  assert.equal(stepAnnouncementIndex(0, 3, -1), 2);
});

test('shouldShowNewsletterPopup respects subscribed state and frequency rules', () => {
  const now = Date.parse('2026-12-22T12:00:00.000Z');
  const config = normalizeNewsletterPopupSettings({
    ...DEFAULT_NEWSLETTER_POPUP,
    enabled: true,
    frequency: 'once_per_day',
  });
  assert.equal(shouldShowNewsletterPopup(config, {}, now, true), true);
  assert.equal(shouldShowNewsletterPopup(config, { subscribed: true }, now, true), false);
  assert.equal(
    shouldShowNewsletterPopup(config, { dismissedAt: now - 60 * 60 * 1000 }, now, true),
    false
  );
  assert.equal(
    shouldShowNewsletterPopup(config, { dismissedAt: now - 25 * 60 * 60 * 1000 }, now, true),
    true
  );
  const sessionCfg = normalizeNewsletterPopupSettings({
    ...DEFAULT_NEWSLETTER_POPUP,
    frequency: 'once_per_session',
  });
  assert.equal(
    shouldShowNewsletterPopup(sessionCfg, { sessionDismissed: true }, now, false),
    false
  );
});

test('getStorefrontVisibleProducts hides Draft, Archived, hidden products, and deduplicates', () => {
  const list = [
    makeProduct({ id: 'p-active', status: 'Active' }),
    makeProduct({ id: 'p-active', status: 'Active' }), // duplicate
    makeProduct({ id: 'p-legacy' }), // undefined status defaults Active
    makeProduct({ id: 'p-draft', status: 'Draft' }),
    makeProduct({ id: 'p-archived', status: 'Archived' }),
    makeProduct({ id: 'p-hidden', status: 'Active', showOnStorefront: false }),
  ];
  const visible = getStorefrontVisibleProducts(list);
  assert.deepEqual(
    visible.map((p) => p.id),
    ['p-active', 'p-legacy']
  );
});

test('buildVerifiedSocialProofEvents excludes cancelled/stale orders and leaks zero PII', () => {
  const now = Date.parse('2026-12-22T12:00:00.000Z');
  const products = [makeProduct({ id: 'zrv-kora', name: 'Kora' })];
  const orders: OrderRecord[] = [
    {
      id: 'ord-1',
      orderNumber: 'ZRV-1001',
      createdAt: new Date(now - 10 * 60 * 1000).toISOString(),
      status: 'Confirmed',
      customer: {
        fullName: 'Secret Buyer',
        phone: '03001234567',
        email: 'secret@example.com',
        city: 'Lahore',
        address: 'House 10',
        postalCode: '54000',
        paymentMethod: 'COD',
      },
      items: [
        {
          key: 'k',
          productId: 'zrv-kora',
          productName: 'Kora',
          category: 'Heavyweight',
          variantId: 'v-1',
          colorName: 'Chalk',
          imageUrl: '/kora.jpg',
          size: 'L',
          pricePkr: 9800,
          quantity: 1,
        },
      ],
      subtotalPkr: 9800,
      shippingPkr: 350,
      totalPkr: 10150,
    },
    {
      id: 'ord-cancelled',
      orderNumber: 'ZRV-1002',
      createdAt: new Date(now - 5 * 60 * 1000).toISOString(),
      status: 'Cancelled',
      customer: {
        fullName: 'Cancelled Buyer',
        phone: '03001234567',
        email: 'cancel@example.com',
        city: 'Karachi',
        address: 'Street 1',
        postalCode: '75000',
        paymentMethod: 'COD',
      },
      items: [
        {
          key: 'k',
          productId: 'zrv-kora',
          productName: 'Kora',
          category: 'Heavyweight',
          variantId: 'v-1',
          colorName: 'Chalk',
          imageUrl: '/kora.jpg',
          size: 'M',
          pricePkr: 9800,
          quantity: 1,
        },
      ],
      subtotalPkr: 9800,
      shippingPkr: 350,
      totalPkr: 10150,
    },
  ];

  const cfg = normalizeSocialProofSettings({
    ...DEFAULT_SOCIAL_PROOF,
    maxOrderAgeHours: 24,
  });
  const verified = buildVerifiedSocialProofEvents(orders, products, cfg, now);
  assert.equal(verified.length, 1);
  assert.equal(verified[0].kind, 'verified_purchase');
  assert.equal(verified[0].productName, 'Kora in Chalk');
  assert.equal(verified[0].city, 'Lahore, Pakistan');
  assert.equal(verified[0].timeAgoLabel, '10 minutes ago');
  const serialized = JSON.stringify(verified[0]);
  assert.equal(serialized.includes('Secret Buyer'), false);
  assert.equal(serialized.includes('secret@example.com'), false);
  assert.equal(serialized.includes('03001234567'), false);

  assert.equal(DEFAULT_SOCIAL_PROOF.mode, 'verified_only');
  assert.equal(SUPPORTED_PAKISTAN_CITIES.includes('Mirpur'), true);
  assert.equal(pickNextSequentialEventIndex(-1, 3), 0);
  assert.equal(pickNextSequentialEventIndex(0, 3), 1);
  assert.equal(pickNextSequentialEventIndex(1, 3), 2);
  assert.equal(pickNextSequentialEventIndex(2, 3), 0);
  assert.equal(resolveSocialProofDelayMs({ ...cfg, intervalMinutes: 0, intervalSeconds: 3 }), 3000);
  assert.equal(resolveSocialProofDelayMs({ ...cfg, intervalMinutes: 0, intervalSeconds: 5 }), 5000);
  assert.equal(resolveSocialProofDelayMs({ ...cfg, intervalMinutes: 0, intervalSeconds: 6 }), 6000);
  assert.equal(resolveSocialProofDelayMs({ ...cfg, intervalMinutes: 0, intervalSeconds: 10 }), 10000);
  assert.equal(resolveSocialProofDelayMs({ ...cfg, intervalMinutes: 0, intervalSeconds: 12 }), 12000);
  assert.equal(resolveSocialProofDelayMs({ ...cfg, intervalMinutes: 3 }), 180000);
  assert.equal(resolveSocialProofDelayMs({ ...cfg, intervalMinutes: 4 }), 240000);
  assert.equal(resolveSocialProofDelayMs({ ...cfg, intervalMinutes: 5 }), 300000);

  const normalizedSec = normalizeSocialProofSettings({
    intervalSeconds: 10,
    intervalMinutes: 0,
    displayDurationSeconds: 12,
    displayTimeMinutes: [12, 3, 7, 3, 4],
    timeAgoMode: 'random_minutes',
    rotateCitiesRandomly: true,
  });
  assert.equal(normalizedSec.intervalSeconds, 10);
  assert.equal(normalizedSec.displayDurationSeconds, 12);
  assert.deepEqual(normalizedSec.displayTimeMinutes, [3, 4, 7, 12]);
  assert.equal(normalizedSec.timeAgoMode, 'random_minutes');
  assert.equal(normalizedSec.rotateCitiesRandomly, true);

  assert.equal(formatMinutesAgoLabel(1), '1 minute ago');
  assert.equal(formatMinutesAgoLabel(7), '7 minutes ago');
  assert.equal(formatCityWithCountry('Mirpur'), 'Mirpur, Pakistan');
  assert.equal(formatCityWithCountry('Lahore, Pakistan'), 'Lahore, Pakistan');
  assert.equal(pickRandomItemAvoidPrev([3, 4, 7], 3, () => 0), 4);
  assert.equal(pickRandomItemAvoidPrev(['Mirpur', 'Lahore'], 'Mirpur', () => 0), 'Lahore');

  const promos = buildPromoSocialProofEvents(products, normalizedSec);
  assert.equal(promos.length, 1);
  assert.equal(promos[0].kind, 'promo');
  assert.equal(promos[0].productName, 'Kora in Chalk');
  assert.equal(promos[0].timeAgoLabel, '3 minutes ago');
  assert.equal(promos[0].city, 'Mirpur, Pakistan');
  assert.equal(formatSocialProofTimeAgo(new Date(now - 30 * 1000).toISOString(), now), 'Just now');
});

test('computeProductReviewStatsMap averages approved reviews only', () => {
  const reviews: ProductReview[] = [
    {
      id: 'r1',
      orderId: 'o1',
      orderNumber: 'ZRV-1',
      productId: 'zrv-kora',
      productName: 'Kora',
      customerName: 'Ali',
      rating: 5,
      comment: 'Great',
      status: 'approved',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'r2',
      orderId: 'o2',
      orderNumber: 'ZRV-2',
      productId: 'zrv-kora',
      productName: 'Kora',
      customerName: 'Sara',
      rating: 4,
      comment: 'Nice',
      status: 'approved',
      createdAt: '2026-12-02T00:00:00.000Z',
    },
    {
      id: 'r3',
      orderId: 'o3',
      orderNumber: 'ZRV-3',
      productId: 'zrv-kora',
      productName: 'Kora',
      customerName: 'Test',
      rating: 1,
      comment: 'Pending',
      status: 'pending',
      createdAt: '2026-12-03T00:00:00.000Z',
    },
  ];
  const stats = computeProductReviewStatsMap(reviews);
  assert.deepEqual(stats['zrv-kora'], { average: 4.5, count: 2 });
});

test('buildSubscribersCsv escapes fields safely', () => {
  const csv = buildSubscribersCsv([
    {
      email: 'ali@example.pk',
      status: 'subscribed',
      source: 'popup',
      subscribedAt: '2026-12-22T10:00:00.000Z',
      consentAccepted: true,
      unsubscribeToken: 'secret-token-should-not-export',
    },
  ]);
  assert.equal(csv.includes('ali@example.pk,subscribed,popup'), true);
  assert.equal(csv.includes('secret-token-should-not-export'), false);
});
