import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  computeAdminStats,
  deriveHeroWord,
  filterAndSortHoodies,
  formatPKR,
  generateNextOrderNumber,
  normalizeCollections,
  normalizeProducts,
  normalizeStoreSettings,
  parseStoredCart,
  resolveCollectionProducts,
  validatePakistanCheckout,
} from './commerce';
import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_COLLECTIONS,
  INITIAL_HOODIES,
  INITIAL_ORDERS,
} from './catalog';
import { CartItem } from './types';

test('formatPKR renders formatted Pakistani Rupee strings', () => {
  assert.equal(formatPKR(9800), 'PKR 9,800');
  assert.equal(formatPKR(12500), 'PKR 12,500');
  assert.equal(formatPKR(0), 'PKR 0');
});

test('calculateCartTotals applies shipping under PKR 12,000 and waives it at or above PKR 12,000', () => {
  const oneHoodie: CartItem[] = [
    {
      key: 'a',
      productId: 'zrv-kora',
      productName: 'Kora',
      category: 'Heavyweight',
      variantId: 'kora-chalk',
      colorName: 'Chalk / Raw',
      imageUrl: '',
      size: 'L',
      pricePkr: 9800,
      quantity: 1,
    },
  ];
  const underThreshold = calculateCartTotals(oneHoodie);
  assert.equal(underThreshold.subtotalPkr, 9800);
  assert.equal(underThreshold.shippingPkr, 350);
  assert.equal(underThreshold.freeShippingRemainingPkr, 2200);
  assert.equal(underThreshold.totalPkr, 10150);

  const twoHoodies: CartItem[] = [{ ...oneHoodie[0], quantity: 2 }];
  const overThreshold = calculateCartTotals(twoHoodies);
  assert.equal(overThreshold.subtotalPkr, 19600);
  assert.equal(overThreshold.shippingPkr, 0);
  assert.equal(overThreshold.freeShippingRemainingPkr, 0);
  assert.equal(overThreshold.totalPkr, 19600);
  assert.equal(overThreshold.itemCount, 2);
});

test('validatePakistanCheckout validates Pakistani phone numbers, postal codes, and required fields', () => {
  const invalid = validatePakistanCheckout({
    fullName: 'Al',
    phone: '12345',
    email: 'bad-email',
    city: '',
    address: 'Short',
    postalCode: '12',
    paymentMethod: 'COD',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.fullName);
  assert.ok(invalid.errors.phone);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.city);
  assert.ok(invalid.errors.address);
  assert.ok(invalid.errors.postalCode);

  const valid = validatePakistanCheckout({
    fullName: 'Saad Mahmood',
    phone: '0300-4128890',
    email: 'saad@example.pk',
    city: 'Lahore',
    address: 'House 19, Street 4, DHA Phase 5',
    postalCode: '54792',
    paymentMethod: 'COD',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});

  const validJazzCash = validatePakistanCheckout({
    fullName: 'Saad Mahmood',
    phone: '03084540977',
    email: 'saad@example.pk',
    city: 'Lahore',
    address: 'House 19, Street 4, DHA Phase 5',
    postalCode: '54792',
    paymentMethod: 'JazzCash',
  });
  assert.equal(validJazzCash.valid, true);

  const validEasypaisa = validatePakistanCheckout({
    fullName: 'Saad Mahmood',
    phone: '03084540977',
    email: 'saad@example.pk',
    city: 'Lahore',
    address: 'House 19, Street 4, DHA Phase 5',
    postalCode: '54792',
    paymentMethod: 'Easypaisa',
  });
  assert.equal(validEasypaisa.valid, true);

  const invalidMethod = validatePakistanCheckout({
    fullName: 'Saad Mahmood',
    phone: '03084540977',
    email: 'saad@example.pk',
    city: 'Lahore',
    address: 'House 19, Street 4, DHA Phase 5',
    postalCode: '54792',
    paymentMethod: 'Bank Transfer' as unknown as 'COD',
  });
  assert.equal(invalidMethod.valid, false);
  assert.ok(invalidMethod.errors.paymentMethod);
});

test('filterAndSortHoodies filters by category, search query, and sorts by price', () => {
  const zipUps = filterAndSortHoodies(INITIAL_HOODIES, { category: 'Zip-Up' });
  assert.equal(zipUps.length, 1);
  assert.equal(zipUps[0].name, 'Vesper');

  const chalkSearch = filterAndSortHoodies(INITIAL_HOODIES, { searchQuery: 'terracotta' });
  assert.ok(chalkSearch.length >= 2);

  const ascending = filterAndSortHoodies(INITIAL_HOODIES, { sortBy: 'price-asc' });
  assert.ok(ascending[0].pricePkr <= ascending[ascending.length - 1].pricePkr);
});

test('generateNextOrderNumber increments deterministically and computeAdminStats aggregates revenue', () => {
  assert.equal(generateNextOrderNumber(INITIAL_ORDERS), 'ZRV-1043');
  const stats = computeAdminStats(INITIAL_HOODIES, INITIAL_ORDERS);
  assert.equal(stats.totalOrders, 2);
  assert.equal(stats.totalRevenuePkr, 30150);
  assert.equal(stats.totalSkus, INITIAL_HOODIES.length);
});

test('deriveHeroWord normalizes editable collection names and resolveCollectionProducts links products', () => {
  assert.equal(deriveHeroWord('Daily Wear'), 'DAILY WEAR');
  assert.equal(deriveHeroWord('  Gym  Wear! '), 'GYM WEAR');
  assert.equal(deriveHeroWord(''), 'ZORVIQUE');

  assert.equal(INITIAL_COLLECTIONS.length, 5);
  assert.deepEqual(
    INITIAL_COLLECTIONS.map((c) => c.name),
    ['Daily Wear', 'Gym Wear', 'Streetwear', 'Oversized', 'Essentials']
  );

  for (const col of INITIAL_COLLECTIONS) {
    const resolved = resolveCollectionProducts(col, INITIAL_HOODIES);
    assert.ok(resolved.length >= 1);
    assert.equal(resolved[0].id, col.productId);
  }
});

test('promo discounts and low-stock (<5) threshold calculate accurately', () => {
  const oneHoodie: CartItem[] = [
    {
      key: 'a',
      productId: 'zrv-kora',
      productName: 'Kora',
      category: 'Heavyweight',
      variantId: 'kora-chalk',
      colorName: 'Chalk / Raw',
      imageUrl: '',
      size: 'L',
      pricePkr: 10000,
      quantity: 2,
    },
  ];
  const discounted = calculateCartTotals(oneHoodie, 12000, 350, 15);
  assert.equal(discounted.subtotalPkr, 20000);
  assert.equal(discounted.discountPkr, 3000);
  assert.equal(discounted.shippingPkr, 0);
  assert.equal(discounted.totalPkr, 17000);

  assert.equal(INITIAL_HOODIES.every((h) => h.stock >= 5), true);
  assert.equal(
    INITIAL_HOODIES.filter((h) => h.stock < 5).length,
    0
  );
});

test('startup hydration helpers sanitize malformed cart, partial settings, products, and collections', () => {
  assert.deepEqual(parseStoredCart(null), []);
  assert.deepEqual(parseStoredCart('{not-valid-json'), []);
  const sanitizedCart = parseStoredCart(
    JSON.stringify([
      null,
      { key: 'bad', pricePkr: -10, quantity: 1 },
      {
        key: 'zrv-kora::kora-chalk::L',
        productId: 'zrv-kora',
        productName: 'Kora',
        variantId: 'kora-chalk',
        colorName: 'Chalk / Raw',
        size: 'L',
        pricePkr: 9800,
        quantity: 2,
      },
    ])
  );
  assert.equal(sanitizedCart.length, 1);
  assert.equal(sanitizedCart[0].productId, 'zrv-kora');
  assert.equal(sanitizedCart[0].quantity, 2);

  const normalizedSettings = normalizeStoreSettings(
    { brandName: 'ZORVIQUE STUDIO', freeShippingThresholdPkr: -50 },
    DEFAULT_STORE_SETTINGS
  );
  assert.equal(normalizedSettings.brandName, 'ZORVIQUE STUDIO');
  assert.equal(normalizedSettings.freeShippingThresholdPkr, 0);
  assert.equal(normalizedSettings.showBrandStatement, true);
  assert.equal(normalizedSettings.showAtelierSection, true);

  const normalizedProds = normalizeProducts(
    [{ id: 'custom-1', name: 'Apex', pricePkr: 9000, variants: [] }],
    INITIAL_HOODIES
  );
  assert.equal(normalizedProds.length, 1);
  assert.ok(normalizedProds[0].variants.length >= 1);

  assert.equal(normalizeCollections([], INITIAL_COLLECTIONS).length, 5);
});
