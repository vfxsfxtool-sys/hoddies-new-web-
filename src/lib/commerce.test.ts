import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminOrderWhatsAppUrl,
  calculateCartTotals,
  canCancelOrder,
  computeAdminStats,
  deriveHeroWord,
  filterAndSortHoodies,
  formatInternationalPakistanPhone,
  formatPKR,
  formatThresholdUnlockedMessage,
  generateNextOrderNumber,
  getCancellationIneligibleReason,
  getEffectiveVariantPricing,
  getFirstAvailableSize,
  getSizeInventoryStatus,
  getThresholdDiscountOptions,
  getTotalProductStock,
  getVariantImages,
  getVariantSizeStock,
  getVariantSku,
  getVariantStock,
  isVariantSizeAvailable,
  normalizeCollections,
  normalizeProducts,
  normalizeStoreSettings,
  parseStoredCart,
  phonesMatch,
  resolveCollectionProducts,
  restoreOrderStockOnce,
  sanitizeOrderForTracking,
  validateAndApplyOrderStock,
  validatePakistanCheckout,
  validateProductReviewInput,
} from './commerce';
import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_COLLECTIONS,
  INITIAL_HOODIES,
  INITIAL_ORDERS,
} from './catalog';
import { CartItem, HoodieProduct, OrderRecord } from './types';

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

test('generateNextOrderNumber increments deterministically and computeAdminStats aggregates active revenue', () => {
  assert.equal(generateNextOrderNumber(INITIAL_ORDERS), 'ZRV-1043');
  const stats = computeAdminStats(INITIAL_HOODIES, INITIAL_ORDERS);
  assert.equal(stats.totalOrders, 2);
  assert.equal(stats.totalRevenuePkr, 30150);
  assert.equal(stats.totalSkus, INITIAL_HOODIES.length);

  const withCancelled: OrderRecord[] = [
    ...INITIAL_ORDERS,
    { ...INITIAL_ORDERS[0], id: 'ord-cancelled', orderNumber: 'ZRV-1099', status: 'Cancelled' },
  ];
  const statsWithCancel = computeAdminStats(INITIAL_HOODIES, withCancelled);
  assert.equal(statsWithCancel.totalRevenuePkr, 30150);
  assert.equal(statsWithCancel.cancelledOrders, 1);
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

test('variant gallery isolation, variant pricing, and compare-at discount rules', () => {
  const product: HoodieProduct = {
    ...INITIAL_HOODIES[0],
    pricePkr: 9800,
    compareAtPkr: 12000,
    variants: [
      {
        id: 'v-chalk',
        colorName: 'Chalk / Raw',
        swatchHex: '#EDEBE4',
        imageUrl: '/chalk-1.jpg',
        images: ['/chalk-1.jpg', '/chalk-2.jpg'],
        sku: 'ZRV-KORA-CHK',
        stock: 5,
      },
      {
        id: 'v-black',
        colorName: 'Black',
        swatchHex: '#111111',
        imageUrl: '/black-1.jpg',
        images: ['/black-1.jpg', '/black-2.jpg', '/black-3.jpg'],
        sku: 'ZRV-KORA-BLK',
        stock: 0,
        pricePkr: 10500,
        compareAtPkr: 10000, // lower than selling -> must NOT show as compare-at
      },
    ],
  };

  assert.deepEqual(getVariantImages(product.variants[0], product), ['/chalk-1.jpg', '/chalk-2.jpg']);
  assert.deepEqual(getVariantImages(product.variants[1], product), [
    '/black-1.jpg',
    '/black-2.jpg',
    '/black-3.jpg',
  ]);
  assert.equal(getVariantStock(product.variants[0], product), 5);
  assert.equal(getVariantStock(product.variants[1], product), 0);
  assert.equal(getTotalProductStock(product), 5);

  const chalkPricing = getEffectiveVariantPricing(product, product.variants[0]);
  assert.equal(chalkPricing.pricePkr, 9800);
  assert.equal(chalkPricing.compareAtPkr, 12000);
  assert.equal(chalkPricing.discountPct, 18);

  const blackPricing = getEffectiveVariantPricing(product, product.variants[1]);
  assert.equal(blackPricing.pricePkr, 10500);
  assert.equal(blackPricing.compareAtPkr, undefined);
  assert.equal(blackPricing.discountPct, 0);
});

test('formatInternationalPakistanPhone and buildAdminOrderWhatsAppUrl format Pakistani numbers cleanly', () => {
  assert.equal(formatInternationalPakistanPhone('03001234567'), '923001234567');
  assert.equal(formatInternationalPakistanPhone('+92 300-1234567'), '923001234567');
  assert.equal(formatInternationalPakistanPhone('923084540977'), '923084540977');
  assert.equal(formatInternationalPakistanPhone('3001234567'), '923001234567');

  const url = buildAdminOrderWhatsAppUrl('03001234567', 'ZRV-1045');
  assert.ok(url.startsWith('https://wa.me/923001234567?text='));
  assert.ok(decodeURIComponent(url).includes('order #ZRV-1045'));
});

test('variant stock deduction prevents overselling and cancellation restores stock exactly once', () => {
  const products: HoodieProduct[] = [
    {
      ...INITIAL_HOODIES[0],
      id: 'prod-1',
      name: 'Kora',
      pricePkr: 9800,
      stock: 6,
      variants: [
        {
          id: 'v-black',
          colorName: 'Black',
          swatchHex: '#111111',
          imageUrl: '/black.jpg',
          sku: 'ZRV-KORA-BLK',
          stock: 4,
          pricePkr: 9800,
        },
        {
          id: 'v-white',
          colorName: 'White',
          swatchHex: '#FFFFFF',
          imageUrl: '/white.jpg',
          sku: 'ZRV-KORA-WHT',
          stock: 2,
          pricePkr: 9800,
        },
      ],
    },
  ];

  // Overselling rejected
  const oversell = validateAndApplyOrderStock(products, [
    {
      key: 'prod-1::v-black::L',
      productId: 'prod-1',
      productName: 'Kora',
      category: 'Heavyweight',
      variantId: 'v-black',
      colorName: 'Black',
      imageUrl: '',
      size: 'L',
      pricePkr: 1, // attempted client tamper must be overwritten
      quantity: 5,
    },
  ]);
  assert.equal(oversell.ok, false);

  // Valid order deducts only Black variant stock & snaps official price
  const applied = validateAndApplyOrderStock(products, [
    {
      key: 'prod-1::v-black::L',
      productId: 'prod-1',
      productName: 'Kora',
      category: 'Heavyweight',
      variantId: 'v-black',
      colorName: 'Black',
      imageUrl: '',
      size: 'L',
      pricePkr: 1,
      quantity: 3,
    },
  ]);
  assert.equal(applied.ok, true);
  if (applied.ok) {
    assert.equal(applied.snapshotItems[0].pricePkr, 9800);
    assert.equal(applied.snapshotItems[0].sku, 'ZRV-KORA-BLK');
    assert.equal(applied.updatedProducts[0].variants[0].stock, 1);
    assert.equal(applied.updatedProducts[0].variants[1].stock, 2);
    assert.equal(applied.updatedProducts[0].stock, 3);

    const placedOrder: OrderRecord = {
      ...INITIAL_ORDERS[0],
      id: 'ord-new',
      orderNumber: 'ZRV-1050',
      status: 'Pending',
      items: applied.snapshotItems,
      stockRestored: false,
    };

    const firstRestore = restoreOrderStockOnce(applied.updatedProducts, placedOrder);
    assert.equal(firstRestore.restored, true);
    assert.equal(firstRestore.updatedProducts[0].variants[0].stock, 4);
    assert.equal(firstRestore.updatedProducts[0].stock, 6);

    // Repeat cancellation attempt must NOT restore stock a second time
    const secondRestore = restoreOrderStockOnce(firstRestore.updatedProducts, {
      ...placedOrder,
      status: 'Cancelled',
      stockRestored: true,
    });
    assert.equal(secondRestore.restored, false);
    assert.equal(secondRestore.updatedProducts.length, 0);
  }
});

test('cancellation eligibility and tracking privacy sanitization rules', () => {
  assert.equal(canCancelOrder('Pending'), true);
  assert.equal(canCancelOrder('Confirmed'), true);
  assert.equal(canCancelOrder('Dispatched'), false);
  assert.equal(canCancelOrder('Delivered'), false);
  assert.equal(canCancelOrder('Cancelled'), false);
  assert.ok(getCancellationIneligibleReason('Dispatched').length > 0);

  assert.equal(phonesMatch('0300-4128890', '+923004128890'), true);
  assert.equal(phonesMatch('03004128890', '03215569012'), false);

  const sanitized = sanitizeOrderForTracking(INITIAL_ORDERS[0], { verified: false });
  assert.equal(sanitized.customer.phone, '');
  assert.equal(sanitized.customer.email, '');
  assert.equal(sanitized.customer.address, '');
  assert.equal(sanitized.trackingToken, undefined);

  const verifiedSanitized = sanitizeOrderForTracking(INITIAL_ORDERS[0], { verified: true });
  assert.ok(verifiedSanitized.customer.phone.includes('••••'));
  assert.equal(verifiedSanitized.customer.address, '');

  const fallbackSku = getVariantSku(INITIAL_HOODIES[0], {
    id: 'v-1',
    colorName: 'Terracotta / Clay',
    swatchHex: '#A64628',
    imageUrl: '',
  });
  assert.equal(fallbackSku, 'ZRV-KORA-TER');
  assert.equal(
    getVariantSku(INITIAL_HOODIES[0], {
      id: 'v-2',
      colorName: 'Black',
      swatchHex: '#111111',
      imageUrl: '',
      sku: 'custom-sku-9',
    }),
    'CUSTOM-SKU-9'
  );
});

test('size-wise inventory statuses, per-size stock deduction, and exact size restoration', () => {
  assert.equal(getSizeInventoryStatus({ stock: 10, available: true }, 5), 'In Stock');
  assert.equal(getSizeInventoryStatus({ stock: 3, available: true }, 5), 'Low Stock');
  assert.equal(getSizeInventoryStatus({ stock: 0, available: true }, 5), 'Out of Stock');
  assert.equal(getSizeInventoryStatus({ stock: 12, available: false }, 5), 'Disabled');
  assert.equal(getSizeInventoryStatus({ stock: 6, available: true }, 8), 'Low Stock');

  const sizeMatrixProduct: HoodieProduct = {
    ...INITIAL_HOODIES[0],
    id: 'prod-matrix',
    name: 'Karak',
    sizes: ['S', 'M', 'L', 'XL'],
    pricePkr: 9800,
    stock: 20,
    variants: [
      {
        id: 'v-black',
        colorName: 'Black',
        swatchHex: '#111111',
        imageUrl: '/black.jpg',
        sku: 'ZRV-KRK-BLK',
        sizeInventory: [
          { size: 'S', stock: 5, available: true, sku: 'KRK-BLK-S' },
          { size: 'M', stock: 0, available: true, sku: 'KRK-BLK-M' },
          { size: 'L', stock: 2, available: true, sku: 'KRK-BLK-L' },
          { size: 'XL', stock: 8, available: false, sku: 'KRK-BLK-XL' },
        ],
      },
      {
        id: 'v-chalk',
        colorName: 'Chalk / Raw',
        swatchHex: '#EDEBE4',
        imageUrl: '/chalk.jpg',
        sku: 'ZRV-KRK-CHK',
        sizeInventory: [
          { size: 'S', stock: 0, available: true },
          { size: 'M', stock: 6, available: true },
          { size: 'L', stock: 0, available: true },
          { size: 'XL', stock: 4, available: true },
        ],
      },
    ],
  };

  const black = sizeMatrixProduct.variants[0];
  const chalk = sizeMatrixProduct.variants[1];

  // Disabled size XL counts as 0 available stock even if numeric stock is 8
  assert.equal(getVariantStock(black, sizeMatrixProduct), 7);
  assert.equal(getVariantSizeStock(black, sizeMatrixProduct, 'XL'), 0);
  assert.equal(isVariantSizeAvailable(black, sizeMatrixProduct, 'XL'), false);
  assert.equal(isVariantSizeAvailable(black, sizeMatrixProduct, 'M'), false);
  assert.equal(isVariantSizeAvailable(black, sizeMatrixProduct, 'L'), true);
  assert.equal(getVariantSku(sizeMatrixProduct, black, 'L'), 'KRK-BLK-L');

  assert.equal(getFirstAvailableSize(black, sizeMatrixProduct, 'L'), 'L');
  assert.equal(getFirstAvailableSize(chalk, sizeMatrixProduct, 'L'), 'M');

  // Ordering disabled size XL must fail
  const disabledAttempt = validateAndApplyOrderStock([sizeMatrixProduct], [
    {
      key: 'prod-matrix::v-black::XL',
      productId: 'prod-matrix',
      productName: 'Karak',
      category: 'Heavyweight',
      variantId: 'v-black',
      colorName: 'Black',
      imageUrl: '',
      size: 'XL',
      pricePkr: 9800,
      quantity: 1,
    },
  ]);
  assert.equal(disabledAttempt.ok, false);

  // Ordering out-of-stock size M on Black must fail
  const oosAttempt = validateAndApplyOrderStock([sizeMatrixProduct], [
    {
      key: 'prod-matrix::v-black::M',
      productId: 'prod-matrix',
      productName: 'Karak',
      category: 'Heavyweight',
      variantId: 'v-black',
      colorName: 'Black',
      imageUrl: '',
      size: 'M',
      pricePkr: 9800,
      quantity: 1,
    },
  ]);
  assert.equal(oosAttempt.ok, false);

  // Ordering 2 units of Black Size L succeeds, snapshots size SKU, and leaves S untouched
  const validOrder = validateAndApplyOrderStock([sizeMatrixProduct], [
    {
      key: 'prod-matrix::v-black::L',
      productId: 'prod-matrix',
      productName: 'Karak',
      category: 'Heavyweight',
      variantId: 'v-black',
      colorName: 'Black',
      imageUrl: '',
      size: 'L',
      pricePkr: 9800,
      quantity: 2,
    },
  ]);
  assert.equal(validOrder.ok, true);
  if (validOrder.ok) {
    assert.equal(validOrder.snapshotItems[0].sku, 'KRK-BLK-L');
    const updatedBlack = validOrder.updatedProducts[0].variants[0];
    assert.equal(getVariantSizeStock(updatedBlack, validOrder.updatedProducts[0], 'L'), 0);
    assert.equal(getVariantSizeStock(updatedBlack, validOrder.updatedProducts[0], 'S'), 5);
    assert.equal(getVariantStock(updatedBlack, validOrder.updatedProducts[0]), 5);

    const restored = restoreOrderStockOnce(validOrder.updatedProducts, {
      ...INITIAL_ORDERS[0],
      id: 'ord-matrix',
      orderNumber: 'ZRV-2001',
      status: 'Pending',
      items: validOrder.snapshotItems,
      stockRestored: false,
    });
    assert.equal(restored.restored, true);
    const restoredBlack = restored.updatedProducts[0].variants[0];
    assert.equal(getVariantSizeStock(restoredBlack, restored.updatedProducts[0], 'L'), 2);
    assert.equal(getVariantSizeStock(restoredBlack, restored.updatedProducts[0], 'S'), 5);
    assert.equal(getVariantStock(restoredBlack, restored.updatedProducts[0]), 7);
  }
});

test('automatic cart threshold discount unlocks/removes dynamically, respects max cap, keeps shipping independent, and prevents double discounting', () => {
  const settings = {
    ...DEFAULT_STORE_SETTINGS,
    freeShippingThresholdPkr: 12000,
    standardShippingPkr: 350,
    thresholdDiscountActive: true,
    thresholdDiscountMinSubtotalPkr: 15000,
    thresholdDiscountPct: 10,
    thresholdDiscountMaxPkr: 2500,
    thresholdDiscountMessage: 'Congratulations! You unlocked {pct}% OFF.',
  };
  const thresholdOpts = getThresholdDiscountOptions(settings);

  const singleItem: CartItem[] = [
    {
      key: 'zrv-kora::kora-chalk::L',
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

  // Below both Free Shipping (12,000) and Threshold Discount (15,000)
  const underBoth = calculateCartTotals(
    singleItem,
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    thresholdOpts
  );
  assert.equal(underBoth.subtotalPkr, 9800);
  assert.equal(underBoth.thresholdDiscountApplied, false);
  assert.equal(underBoth.discountPkr, 0);
  assert.equal(underBoth.thresholdDiscountRemainingPkr, 5200);
  assert.equal(underBoth.freeShippingRemainingPkr, 2200);
  assert.equal(underBoth.shippingPkr, 350);
  assert.equal(underBoth.totalPkr, 10150);

  // Between Free Shipping (12,000) and Threshold Discount (15,000): Free shipping unlocks, discount stays 0
  const betweenItem: CartItem[] = [{ ...singleItem[0], pricePkr: 13000, quantity: 1 }];
  const freeShipOnly = calculateCartTotals(
    betweenItem,
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    thresholdOpts
  );
  assert.equal(freeShipOnly.shippingPkr, 0);
  assert.equal(freeShipOnly.freeShippingRemainingPkr, 0);
  assert.equal(freeShipOnly.thresholdDiscountApplied, false);
  assert.equal(freeShipOnly.thresholdDiscountRemainingPkr, 2000);
  assert.equal(freeShipOnly.totalPkr, 13000);

  // Multi-product cart reaching 15,000+: threshold discount unlocks automatically
  const multiProductCart: CartItem[] = [
    singleItem[0],
    {
      key: 'zrv-vesper::vesper-obsidian::M',
      productId: 'zrv-vesper',
      productName: 'Vesper',
      category: 'Zip-Up',
      variantId: 'vesper-obsidian',
      colorName: 'Obsidian',
      imageUrl: '',
      size: 'M',
      pricePkr: 11400,
      quantity: 1,
    },
  ];
  const unlocked = calculateCartTotals(
    multiProductCart,
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    thresholdOpts
  );
  assert.equal(unlocked.subtotalPkr, 21200);
  assert.equal(unlocked.thresholdDiscountApplied, true);
  assert.equal(unlocked.discountType, 'threshold');
  assert.equal(unlocked.discountPct, 10);
  assert.equal(unlocked.discountPkr, 2120);
  assert.equal(unlocked.discountedSubtotalPkr, 19080);
  assert.equal(unlocked.shippingPkr, 0);
  assert.equal(unlocked.totalPkr, 19080);

  // Dropping cart below threshold removes discount immediately
  const droppedCart = calculateCartTotals(
    singleItem,
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    thresholdOpts
  );
  assert.equal(droppedCart.thresholdDiscountApplied, false);
  assert.equal(droppedCart.discountPkr, 0);

  // Max cap works (30,000 * 10% = 3,000 capped to 2,500)
  const capped = calculateCartTotals(
    [{ ...singleItem[0], pricePkr: 15000, quantity: 2 }],
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    thresholdOpts
  );
  assert.equal(capped.subtotalPkr, 30000);
  assert.equal(capped.thresholdDiscountPkr, 2500);
  assert.equal(capped.discountPkr, 2500);
  assert.equal(capped.totalPkr, 27500);

  // Double discounting prevented when promo (15%) & threshold (10%) are both eligible
  const nonStacking = calculateCartTotals(
    multiProductCart,
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    15,
    thresholdOpts
  );
  assert.equal(nonStacking.subtotalPkr, 21200);
  assert.equal(nonStacking.discountType, 'promo');
  assert.equal(nonStacking.discountPkr, 3180); // 15% only, NOT 15% + 10%
  assert.equal(nonStacking.thresholdDiscountApplied, false);

  // Free shipping remains independent when threshold discount reduces discountedSubtotal below 12,000
  const edgeFreeShip = calculateCartTotals(
    [{ ...singleItem[0], pricePkr: 12500, quantity: 1 }],
    12000,
    350,
    0,
    { active: true, minSubtotalPkr: 12000, discountPct: 10 }
  );
  assert.equal(edgeFreeShip.discountedSubtotalPkr, 11250);
  assert.equal(edgeFreeShip.shippingPkr, 0);
  assert.equal(edgeFreeShip.freeShippingRemainingPkr, 0);

  assert.equal(formatThresholdUnlockedMessage(settings), 'Congratulations! You unlocked 10% OFF.');
});

test('validateProductReviewInput validates star rating, review body, product selection, and customer name', () => {
  const invalid = validateProductReviewInput({
    rating: 6,
    comment: 'ok',
    customerName: 'A',
    productId: '',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.rating);
  assert.ok(invalid.errors.comment);
  assert.ok(invalid.errors.customerName);
  assert.ok(invalid.errors.productId);

  const valid = validateProductReviewInput({
    rating: 5,
    comment: 'Super heavyweight cotton and clean stitching across the shoulders.',
    customerName: 'Hamza Tariq',
    productId: 'zrv-kora',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});
