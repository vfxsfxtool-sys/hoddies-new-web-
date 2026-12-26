import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminOrderWhatsAppUrl,
  buildDefaultCartRewardMilestones,
  buildRepeatOrderCartItems,
  calculateCartTotals,
  canCancelOrder,
  computeAdminStats,
  computeMilestoneDiscountPkr,
  computePiecewiseRewardsProgress,
  DEFAULT_WHATSAPP_ORDER_TEMPLATES,
  deriveHeroWord,
  distributeMasonryColumns,
  estimatePakistanDeliveryWindow,
  evaluateCartRewards,
  filterAndSortHoodies,
  formatInternationalPakistanPhone,
  formatMilestoneUnlockedMessage,
  formatPKR,
  formatProductWeight,
  formatRewardShortLabel,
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
  normalizeCartRewardMilestones,
  normalizeCollections,
  normalizeProducts,
  normalizeSavedAddresses,
  normalizeStoreSettings,
  normalizeVariant,
  normalizeWhatsappOrderTemplates,
  parseProductWeightFields,
  parseStoredCart,
  phonesMatch,
  removeSavedAddress,
  renderOrderWhatsAppMessage,
  resolveCollectionProducts,
  resolveProductRecommendations,
  restoreOrderStockOnce,
  sanitizeOrderForTracking,
  sanitizeProductRecommendationsConfig,
  sanitizeReviewPhotoUrls,
  splitPKR,
  upsertSavedAddress,
  validateAndApplyOrderStock,
  validateNewsletterEmail,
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
    for (const item of resolved) {
      if (item.id !== col.productId) {
        assert.equal(item.featuredInHero, true);
      }
    }
  }

  // Regular store product with featuredInHero: false must NOT show up in Hero section
  const streetwearCol = INITIAL_COLLECTIONS.find((c) => c.id === 'col-streetwear')!;
  const nonHeroProduct: HoodieProduct = {
    ...INITIAL_HOODIES[0],
    id: 'zrv-womens-fleece-nonhero',
    name: "Women's Stitched Fleece Printed Fleece Jacket",
    collectionId: 'col-streetwear',
    featuredInHero: false,
  };
  const resolvedWithNonHero = resolveCollectionProducts(streetwearCol, [
    ...INITIAL_HOODIES,
    nonHeroProduct,
  ]);
  assert.equal(
    resolvedWithNonHero.some((p) => p.id === 'zrv-womens-fleece-nonhero'),
    false
  );

  // Only when marked featuredInHero: true does it appear under its Hero tab
  const resolvedWithHeroEligible = resolveCollectionProducts(streetwearCol, [
    ...INITIAL_HOODIES,
    { ...nonHeroProduct, featuredInHero: true },
  ]);
  assert.equal(
    resolvedWithHeroEligible.some((p) => p.id === 'zrv-womens-fleece-nonhero'),
    true
  );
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

test('multi-tier cart rewards evaluate free shipping, 10% OFF, 15% OFF, fixed discounts, non-stacking, and revocation', () => {
  const makeItem = (
    productId: string,
    variantId: string,
    size: 'M' | 'L',
    pricePkr: number,
    quantity: number
  ): CartItem => ({
    key: `${productId}::${variantId}::${size}`,
    productId,
    productName: productId,
    category: 'Heavyweight',
    variantId,
    colorName: 'Chalk / Raw',
    imageUrl: '',
    size,
    pricePkr,
    quantity,
  });

  const settings = normalizeStoreSettings(
    {
      ...DEFAULT_STORE_SETTINGS,
      freeShippingThresholdPkr: 12000,
      standardShippingPkr: 350,
      cartRewardsEnabled: true,
      cartRewardMilestones: [
        {
          id: 'rw-ship',
          enabled: true,
          targetSubtotalPkr: 12000,
          rewardType: 'free_shipping',
          title: 'FREE SHIPPING',
          order: 0,
        },
        {
          id: 'rw-10',
          enabled: true,
          targetSubtotalPkr: 15000,
          rewardType: 'percentage_discount',
          discountPct: 10,
          title: '10% OFF',
          order: 1,
        },
        {
          id: 'rw-15',
          enabled: true,
          targetSubtotalPkr: 20000,
          rewardType: 'percentage_discount',
          discountPct: 15,
          title: '15% OFF',
          order: 2,
        },
      ],
    },
    DEFAULT_STORE_SETTINGS
  );
  const tOpts = getThresholdDiscountOptions(settings);

  // 1. Below Milestone 1 (PKR 9,800): shipping charged, no discount, next milestone is FREE SHIPPING
  const belowM1 = calculateCartTotals(
    [makeItem('zrv-kora', 'v1', 'L', 9800, 1)],
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    tOpts
  );
  assert.equal(belowM1.subtotalPkr, 9800);
  assert.equal(belowM1.shippingPkr, 350);
  assert.equal(belowM1.discountPkr, 0);
  assert.equal(belowM1.totalPkr, 10150);
  assert.equal(belowM1.rewards.nextMilestone?.id, 'rw-ship');
  assert.equal(belowM1.rewards.nextRemainingPkr, 2200);
  assert.equal(belowM1.rewards.freeShippingUnlocked, false);

  // 2. Reach Milestone 1 (PKR 12,000): Free shipping unlocked, discount 0, next milestone is 10% OFF
  const atM1 = calculateCartTotals(
    [makeItem('zrv-kora', 'v1', 'L', 12000, 1)],
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    tOpts
  );
  assert.equal(atM1.shippingPkr, 0);
  assert.equal(atM1.discountPkr, 0);
  assert.equal(atM1.totalPkr, 12000);
  assert.equal(atM1.rewards.freeShippingUnlocked, true);
  assert.equal(atM1.rewards.nextMilestone?.id, 'rw-10');
  assert.equal(atM1.rewards.nextRemainingPkr, 3000);

  // 3. Reach Tier 2 (PKR 15,000): Free shipping + 10% OFF (1,500 discount)
  const atM2 = calculateCartTotals(
    [makeItem('zrv-kora', 'v1', 'L', 15000, 1)],
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    tOpts
  );
  assert.equal(atM2.shippingPkr, 0);
  assert.equal(atM2.discountType, 'threshold');
  assert.equal(atM2.discountPct, 10);
  assert.equal(atM2.discountPkr, 1500);
  assert.equal(atM2.totalPkr, 13500);
  assert.equal(atM2.rewards.nextMilestone?.id, 'rw-15');

  // 4. Reach Tier 3 with multi-product cart (9,800 + 2 * 5,400 = 20,600):
  // Highest discount tier (15% = 3,090) applies WITHOUT stacking 10% (2,060)
  const atM3 = calculateCartTotals(
    [
      makeItem('zrv-kora', 'v1', 'L', 9800, 1),
      makeItem('zrv-zenith', 'v2', 'M', 5400, 2),
    ],
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    tOpts
  );
  assert.equal(atM3.subtotalPkr, 20600);
  assert.equal(atM3.discountType, 'threshold');
  assert.equal(atM3.discountPct, 15);
  assert.equal(atM3.discountPkr, 3090);
  assert.equal(atM3.shippingPkr, 0);
  assert.equal(atM3.totalPkr, 17510);
  assert.equal(atM3.rewards.nextMilestone, null);
  assert.equal(atM3.rewards.unlockedMilestones.length, 3);
  assert.equal(atM3.rewards.overallProgressPct, 100);

  // 5. Dropping quantity back down below 20k and 12k revokes rewards cleanly
  const droppedToM2 = calculateCartTotals(
    [
      makeItem('zrv-kora', 'v1', 'L', 9800, 1),
      makeItem('zrv-zenith', 'v2', 'M', 5400, 1),
    ],
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    tOpts
  );
  assert.equal(droppedToM2.subtotalPkr, 15200);
  assert.equal(droppedToM2.discountPct, 10);
  assert.equal(droppedToM2.discountPkr, 1520);
  assert.equal(droppedToM2.shippingPkr, 0);

  // 6. Fixed amount discount milestone picks highest saving and never produces negative total
  const withFixedSettings = normalizeStoreSettings(
    {
      ...settings,
      cartRewardMilestones: [
        ...(settings.cartRewardMilestones || []),
        {
          id: 'rw-fixed-vip',
          enabled: true,
          targetSubtotalPkr: 24000,
          rewardType: 'fixed_discount',
          discountAmountPkr: 5000,
          title: 'PKR 5,000 OFF',
          order: 3,
        },
      ],
    },
    DEFAULT_STORE_SETTINGS
  );
  const fixedRes = calculateCartTotals(
    [makeItem('zrv-kora', 'v1', 'L', 12500, 2)],
    12000,
    350,
    0,
    getThresholdDiscountOptions(withFixedSettings)
  );
  // At 25,000: 15% = 3,750 vs Fixed 5,000 -> Fixed wins cleanly
  assert.equal(fixedRes.discountType, 'fixed');
  assert.equal(fixedRes.discountPkr, 5000);
  assert.equal(fixedRes.totalPkr, 20000);
  assert.equal(fixedRes.discountTitle, 'PKR 5,000 OFF');

  // Extreme safety: fixed discount > subtotal clamps safely to subtotal (total >= 0)
  assert.equal(
    computeMilestoneDiscountPkr(
      {
        id: 'extreme',
        enabled: true,
        targetSubtotalPkr: 1000,
        rewardType: 'fixed_discount',
        discountAmountPkr: 99999,
      },
      4500
    ),
    4500
  );

  // 7. Promo code (25% = 5,150) beats tier 3 (15% = 3,090) and never stacks
  const promoBeatsTier = calculateCartTotals(
    [
      makeItem('zrv-kora', 'v1', 'L', 9800, 1),
      makeItem('zrv-zenith', 'v2', 'M', 5400, 2),
    ],
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    25,
    tOpts
  );
  assert.equal(promoBeatsTier.discountType, 'promo');
  assert.equal(promoBeatsTier.discountPkr, 5150);
  assert.equal(promoBeatsTier.thresholdDiscountApplied, false);

  // 8. Disabling Cart Rewards disables discount milestones while preserving fallback Free Shipping threshold
  const rewardsOff = normalizeStoreSettings(
    {
      ...settings,
      cartRewardsEnabled: false,
    },
    DEFAULT_STORE_SETTINGS
  );
  const offRes = calculateCartTotals(
    [makeItem('zrv-kora', 'v1', 'L', 11000, 2)],
    rewardsOff.freeShippingThresholdPkr,
    rewardsOff.standardShippingPkr,
    0,
    getThresholdDiscountOptions(rewardsOff)
  );
  assert.equal(offRes.discountPkr, 0);
  assert.equal(offRes.shippingPkr, 0); // freeShippingThresholdPkr 12k still preserved

  // 9. Helper formatting, piecewise spacing, and order tracking sanitization
  assert.equal(
    formatRewardShortLabel({
      rewardType: 'free_shipping',
    }),
    'FREE SHIPPING'
  );
  assert.equal(
    formatMilestoneUnlockedMessage({
      id: 'b',
      enabled: true,
      targetSubtotalPkr: 15000,
      rewardType: 'fixed_discount',
      discountAmountPkr: 2000,
      message: 'Claimed {amount} ({reward})',
    }),
    'Claimed PKR 2,000 (PKR 2,000 OFF)'
  );
  const pw = computePiecewiseRewardsProgress(12000, settings.cartRewardMilestones || []);
  assert.equal(pw.markerPositionsPct.length, 3);
  assert.equal(pw.overallProgressPct, pw.markerPositionsPct[0]);

  const sortedNormalized = normalizeCartRewardMilestones([
    { id: 'high', enabled: true, targetSubtotalPkr: 22000, rewardType: 'percentage_discount', discountPct: 20 },
    { id: 'low', enabled: true, targetSubtotalPkr: 10000, rewardType: 'free_shipping' },
  ]);
  assert.equal(sortedNormalized[0].id, 'low');
  assert.equal(sortedNormalized[1].id, 'high');

  const defaults = buildDefaultCartRewardMilestones({ freeShippingThresholdPkr: 12000 });
  assert.equal(defaults.length, 3);

  const sanitizedWithSnapshot = sanitizeOrderForTracking({
    id: 'ord-snap',
    orderNumber: 'ZRV-1099',
    createdAt: new Date().toISOString(),
    status: 'Pending',
    items: [],
    subtotalPkr: 20000,
    shippingPkr: 0,
    discountPkr: 3000,
    discountType: 'threshold',
    totalPkr: 17000,
    rewardSnapshot: {
      freeShippingUnlocked: true,
      freeShippingMilestoneId: 'rw-ship',
      discountMilestoneId: 'rw-15',
      discountRewardType: 'percentage_discount',
      discountTitle: '15% OFF',
      discountPct: 15,
      discountAmountPkr: 3000,
      unlockedMilestoneIds: ['rw-ship', 'rw-15'],
    },
    customer: {
      fullName: 'Sara',
      phone: '03001234567',
      email: 'sara@example.com',
      city: 'Lahore',
      address: 'Street 1',
      postalCode: '54000',
      paymentMethod: 'COD',
    },
  });
  assert.equal(sanitizedWithSnapshot.rewardSnapshot?.discountTitle, '15% OFF');
  assert.deepEqual(sanitizedWithSnapshot.rewardSnapshot?.unlockedMilestoneIds, ['rw-ship', 'rw-15']);

  const evalEmpty = evaluateCartRewards(0, { thresholdOptions: tOpts });
  assert.equal(evalEmpty.unlockedMilestones.length, 0);
  assert.equal(evalEmpty.overallProgressPct, 0);
});

test('splitPKR, multi-photo product fallback, custom fabric/weight units, and fixed discount 0 minimum', () => {
  // 1. splitPKR separates currency label cleanly from numeric string
  assert.deepEqual(splitPKR(3499), { currency: 'PKR', amount: '3,499' });
  assert.deepEqual(splitPKR(125000), { currency: 'PKR', amount: '125,000' });

  // 2. Multi-photo product gallery fallback & primary image ordering
  const multiPhotoProduct: HoodieProduct = {
    ...INITIAL_HOODIES[0],
    id: 'prod-multi',
    primaryImageUrl: '/p2.jpg',
    images: ['/p2.jpg', '/p1.jpg', '/p3.jpg'],
    variants: [
      // Variant saved without separate color gallery (empty images array)
      normalizeVariant(
        {
          id: 'v-default',
          colorName: 'Chalk / Raw',
          swatchHex: '#EDEBE4',
          imageUrl: '/p2.jpg',
          images: [],
        },
        0,
        '/p2.jpg'
      ),
      // Legacy bug case: variant mistakenly had single auto-fallback copy of primary image
      {
        id: 'v-legacy-copy',
        colorName: 'Grey',
        swatchHex: '#888888',
        imageUrl: '/p2.jpg',
        images: ['/p2.jpg'],
      },
      // Variant with its own color-specific multi-photo gallery
      normalizeVariant(
        {
          id: 'v-charcoal',
          colorName: 'Charcoal',
          swatchHex: '#1F1F1D',
          imageUrl: '/c1.jpg',
          images: ['/c1.jpg', '/c2.jpg'],
        },
        2,
        '/p2.jpg'
      ),
    ],
  };

  assert.equal(multiPhotoProduct.variants[0].images, undefined);
  assert.deepEqual(getVariantImages(multiPhotoProduct.variants[0], multiPhotoProduct), [
    '/p2.jpg',
    '/p1.jpg',
    '/p3.jpg',
  ]);
  assert.deepEqual(getVariantImages(multiPhotoProduct.variants[1], multiPhotoProduct), [
    '/p2.jpg',
    '/p1.jpg',
    '/p3.jpg',
  ]);
  assert.deepEqual(getVariantImages(multiPhotoProduct.variants[2], multiPhotoProduct), [
    '/c1.jpg',
    '/c2.jpg',
  ]);
  const singleLeadWithMultiProd = getVariantImages(
    {
      id: 'v-red',
      colorName: 'Red',
      swatchHex: '#CC2222',
      imageUrl: '/red-lead.jpg',
      images: ['/red-lead.jpg'],
    },
    multiPhotoProduct
  );
  assert.deepEqual(singleLeadWithMultiProd, ['/red-lead.jpg', '/p2.jpg', '/p1.jpg', '/p3.jpg']);

  // 3. Weight measurement units (GSM, g, kg) & optional weight + custom fabric preservation
  const gramProduct = normalizeProducts(
    [
      {
        ...INITIAL_HOODIES[0],
        id: 'prod-gram',
        gsm: 450,
        weightValue: 450,
        weightUnit: 'g',
        fabricComposition: 'French Terry',
        specs: { weight: '450 g', cotton: 'French Terry', shrinkage: 'Pre-shrunk' },
      },
    ],
    INITIAL_HOODIES
  )[0];
  assert.equal(formatProductWeight(gramProduct), '450 g');
  assert.equal(gramProduct.fabricComposition, 'French Terry');
  assert.equal(gramProduct.specs.cotton, 'French Terry');
  assert.deepEqual(parseProductWeightFields(gramProduct), { weightValue: '450', weightUnit: 'g' });

  const kgProduct = normalizeProducts(
    [
      {
        ...INITIAL_HOODIES[0],
        id: 'prod-kg',
        gsm: 450,
        weightValue: 0.45,
        weightUnit: 'kg',
        fabricComposition: 'Heavyweight Fleece Custom 80/20',
        specs: {
          weight: '0.45 kg',
          cotton: 'Heavyweight Fleece Custom 80/20',
          shrinkage: 'Pre-shrunk',
        },
      },
    ],
    INITIAL_HOODIES
  )[0];
  assert.equal(formatProductWeight(kgProduct), '0.45 kg');
  assert.deepEqual(parseProductWeightFields(kgProduct), { weightValue: '0.45', weightUnit: 'kg' });

  const optionalBlankProduct = normalizeProducts(
    [
      {
        ...INITIAL_HOODIES[0],
        id: 'prod-noweight',
        gsm: 0,
        weightValue: null,
        weightUnit: 'GSM',
        fabricComposition: '',
        specs: { weight: '', cotton: '', shrinkage: 'Pre-shrunk' },
      },
    ],
    INITIAL_HOODIES
  )[0];
  assert.equal(optionalBlankProduct.gsm, 0);
  assert.equal(formatProductWeight(optionalBlankProduct), '');
  assert.equal(optionalBlankProduct.specs.cotton, '');
  assert.deepEqual(parseProductWeightFields(optionalBlankProduct), {
    weightValue: '',
    weightUnit: 'GSM',
  });

  // 4. Fixed Amount Discount minimum 0 is accepted cleanly and applies 0 discount
  const zeroFixedMilestones = normalizeCartRewardMilestones([
    {
      id: 'rw-ship',
      enabled: true,
      targetSubtotalPkr: 12000,
      rewardType: 'free_shipping',
      title: 'FREE SHIPPING',
    },
    {
      id: 'rw-fixed-zero',
      enabled: true,
      targetSubtotalPkr: 15000,
      rewardType: 'fixed_discount',
      discountAmountPkr: 0,
      title: 'PKR 0 OFF',
    },
  ]);
  assert.equal(zeroFixedMilestones[1].discountAmountPkr, 0);
  assert.equal(computeMilestoneDiscountPkr(zeroFixedMilestones[1], 20000), 0);

  const zeroFixedSettings = normalizeStoreSettings(
    {
      ...DEFAULT_STORE_SETTINGS,
      freeShippingThresholdPkr: 12000,
      standardShippingPkr: 350,
      cartRewardsEnabled: true,
      cartRewardMilestones: zeroFixedMilestones,
    },
    DEFAULT_STORE_SETTINGS
  );
  const zeroTotals = calculateCartTotals(
    [
      {
        key: 'zrv-kora::v1::L',
        productId: 'zrv-kora',
        productName: 'Kora',
        category: 'Heavyweight',
        variantId: 'v1',
        colorName: 'Chalk / Raw',
        imageUrl: '',
        size: 'L',
        pricePkr: 18000,
        quantity: 1,
      },
    ],
    zeroFixedSettings.freeShippingThresholdPkr,
    zeroFixedSettings.standardShippingPkr,
    0,
    getThresholdDiscountOptions(zeroFixedSettings)
  );
  assert.equal(zeroTotals.subtotalPkr, 18000);
  assert.equal(zeroTotals.discountPkr, 0);
  assert.equal(zeroTotals.shippingPkr, 0);
  assert.equal(zeroTotals.totalPkr, 18000);
});

test('resolveProductRecommendations enforces manual-only priority, auto fallback, self/OOS exclusion, and section toggles', () => {
  const baseProd = (
    id: string,
    name: string,
    category: HoodieProduct['category'],
    pricePkr: number,
    stock: number,
    collectionId = 'col-daily-wear'
  ): HoodieProduct => ({
    ...INITIAL_HOODIES[0],
    id,
    slug: id,
    name,
    category,
    collectionId,
    pricePkr,
    stock,
    variants: [
      {
        id: `${id}-v1`,
        colorName: 'Black',
        swatchHex: '#111111',
        imageUrl: `/${id}.jpg`,
        stock,
      },
    ],
  });

  const current = baseProd('p-current', 'Monolith Heavy', 'Heavyweight', 10500, 12);
  const cheaperSameCat = baseProd('p-cheap-hw', 'Kora Light', 'Heavyweight', 7800, 8);
  const cheaperZip = baseProd('p-cheap-zip', 'Drift Zip', 'Zip-Up', 6900, 6, 'col-gym-wear');
  const expensiveSimilar = baseProd('p-exp-hw', 'Atelier Pro', 'Heavyweight', 12900, 10);
  const oosCheapest = baseProd('p-oos', 'Sold Out Deal', 'Heavyweight', 4200, 0);
  const extraSimilar = baseProd('p-extra', 'Core Essential', 'Essential', 8900, 5);

  const catalog = [current, cheaperSameCat, cheaperZip, expensiveSimilar, oosCheapest, extraSimilar];

  // 1. Auto fallback: excludes self & OOS, prefers relevant lower-priced item for Better Deal, ranks similar items
  const autoRes = resolveProductRecommendations(current, catalog);
  assert.equal(autoRes.betterDealSource, 'auto');
  assert.equal(autoRes.similarSource, 'auto');
  assert.equal(autoRes.betterDeals.length, 1);
  assert.notEqual(autoRes.betterDeals[0].product.id, current.id);
  assert.notEqual(autoRes.betterDeals[0].product.id, oosCheapest.id);
  assert.equal(autoRes.betterDeals[0].product.id, 'p-cheap-hw');
  assert.equal(autoRes.betterDeals[0].savingsPkr, 2700);
  assert.ok(autoRes.betterDeals[0].savingsPct > 0);
  assert.equal(autoRes.similarProducts.some((p) => p.id === current.id), false);
  assert.equal(autoRes.similarProducts.some((p) => p.id === oosCheapest.id), false);
  assert.ok(autoRes.similarProducts.length >= 2);

  // 2. Manual attachments strictly override & NEVER mix with automatic recommendations
  const withManual: HoodieProduct = {
    ...current,
    recommendations: sanitizeProductRecommendationsConfig(
      {
        betterDealEnabled: true,
        similarProductsEnabled: true,
        betterDealProductIds: ['p-current', 'p-cheap-zip', 'p-oos', 'p-cheap-zip'],
        similarProductIds: ['p-extra', 'p-exp-hw', 'p-current'],
      },
      current.id
    ),
  };
  const manualRes = resolveProductRecommendations(withManual, catalog);
  assert.equal(manualRes.betterDealSource, 'manual');
  assert.equal(manualRes.similarSource, 'manual');
  assert.deepEqual(
    manualRes.betterDeals.map((b) => b.product.id),
    ['p-cheap-zip']
  );
  // Preserves exact admin order & does NOT append p-cheap-hw or p-cheap-zip into Similar Products
  assert.deepEqual(
    manualRes.similarProducts.map((p) => p.id),
    ['p-extra', 'p-exp-hw']
  );

  // 3. Removing manual attachments cleanly restores automatic recommendations
  const detached: HoodieProduct = {
    ...current,
    recommendations: {
      betterDealEnabled: true,
      similarProductsEnabled: true,
      betterDealProductIds: [],
      similarProductIds: [],
    },
  };
  const restoredAuto = resolveProductRecommendations(detached, catalog);
  assert.equal(restoredAuto.betterDealSource, 'auto');
  assert.equal(restoredAuto.similarSource, 'auto');
  assert.equal(restoredAuto.betterDeals[0].product.id, 'p-cheap-hw');

  // 4. Disabling sections hides them cleanly
  const disabled: HoodieProduct = {
    ...current,
    recommendations: {
      betterDealEnabled: false,
      similarProductsEnabled: false,
      betterDealProductIds: ['p-cheap-zip'],
      similarProductIds: ['p-extra'],
    },
  };
  const hiddenRes = resolveProductRecommendations(disabled, catalog);
  assert.equal(hiddenRes.betterDeals.length, 0);
  assert.equal(hiddenRes.similarProducts.length, 0);
  assert.equal(hiddenRes.betterDealEnabled, false);
  assert.equal(hiddenRes.similarProductsEnabled, false);

  // 5. normalizeProducts preserves recommendations config safely across persistence
  const normalized = normalizeProducts([withManual], INITIAL_HOODIES);
  assert.deepEqual(normalized[0].recommendations, {
    betterDealEnabled: true,
    similarProductsEnabled: true,
    betterDealProductIds: ['p-cheap-zip', 'p-oos'],
    similarProductIds: ['p-extra', 'p-exp-hw'],
  });
});

test('validateNewsletterEmail validates format, normalizes casing, and rejects duplicates', () => {
  assert.deepEqual(validateNewsletterEmail('  Alex@Zorvique.PK '), {
    ok: true,
    email: 'alex@zorvique.pk',
  });
  assert.equal(validateNewsletterEmail('').ok, false);
  assert.equal(validateNewsletterEmail('invalid-email').ok, false);
  const dup = validateNewsletterEmail('alex@zorvique.pk', ['ALEX@zorvique.pk']);
  assert.equal(dup.ok, false);
});

test('distributeMasonryColumns distributes items round-robin across responsive column counts', () => {
  assert.deepEqual(distributeMasonryColumns(['a', 'b', 'c', 'd', 'e', 'f'], 4), [
    ['a', 'e'],
    ['b', 'f'],
    ['c'],
    ['d'],
  ]);
  assert.deepEqual(distributeMasonryColumns(['a', 'b', 'c'], 2), [
    ['a', 'c'],
    ['b'],
  ]);
  assert.deepEqual(distributeMasonryColumns(['x', 'y'], 0), [['x', 'y']]);
  assert.deepEqual(distributeMasonryColumns([], 4), [[], [], [], []]);
});

test('renderOrderWhatsAppMessage and buildAdminOrderWhatsAppUrl interpolate templates accurately', () => {
  const sampleOrder: OrderRecord = {
    ...INITIAL_ORDERS[0],
    orderNumber: 'ZRV-5090',
    status: 'Dispatched',
    totalPkr: 19600,
    customer: {
      ...INITIAL_ORDERS[0].customer,
      fullName: 'Usman Tariq',
      phone: '03001234567',
      city: 'Islamabad',
      address: 'House 7, F-7/2',
      paymentMethod: 'COD',
    },
  };
  const customSettings = normalizeStoreSettings(
    {
      brandName: 'ZORVIQUE',
      whatsappOrderTemplates: {
        ...DEFAULT_WHATSAPP_ORDER_TEMPLATES,
        Dispatched: 'Hi {customerName}, {brandName} #{orderNumber} shipped to {city} ({total}).',
      },
    },
    DEFAULT_STORE_SETTINGS
  );
  const msg = renderOrderWhatsAppMessage(sampleOrder, customSettings);
  assert.equal(msg, 'Hi Usman Tariq, ZORVIQUE #ZRV-5090 shipped to Islamabad (PKR 19,600).');
  const url = buildAdminOrderWhatsAppUrl('03001234567', 'ZRV-5090', msg);
  assert.ok(url.startsWith('https://wa.me/923001234567?text='));
  assert.ok(decodeURIComponent(url).includes('ZRV-5090'));
});

test('estimatePakistanDeliveryWindow maps Pakistani cities and skips Sundays', () => {
  const mondayMorning = new Date(2026, 11, 28, 11, 0, 0); // Mon Dec 28, 2026
  const lhr = estimatePakistanDeliveryWindow('Lahore', mondayMorning);
  assert.equal(lhr.minWorkingDays, 1);
  assert.equal(lhr.maxWorkingDays, 2);
  assert.ok(lhr.estimatedRangeText.includes('Dec 29'));

  const khi = estimatePakistanDeliveryWindow('Karachi', mondayMorning);
  assert.equal(khi.minWorkingDays, 3);
  assert.equal(khi.maxWorkingDays, 4);

  const qta = estimatePakistanDeliveryWindow('Quetta', mondayMorning);
  assert.equal(qta.minWorkingDays, 4);
  assert.equal(qta.maxWorkingDays, 6);
});

test('saved delivery address CRUD helpers normalize, deduplicate, switch defaults, and delete cleanly', () => {
  let list = upsertSavedAddress([], {
    label: 'Home',
    fullName: 'Ayesha Malik',
    phone: '03001112233',
    email: 'ayesha@example.pk',
    city: 'Lahore',
    address: 'House 12, Block C, DHA Phase 5',
    postalCode: '54792',
    isDefault: true,
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].isDefault, true);

  list = upsertSavedAddress(list, {
    label: 'Studio Office',
    fullName: 'Ayesha Malik',
    phone: '03001112233',
    email: 'ayesha@example.pk',
    city: 'Islamabad',
    address: 'Suite 4, Blue Area',
    postalCode: '44000',
    isDefault: true,
  });
  assert.equal(list.length, 2);
  assert.equal(list.filter((a) => a.isDefault).length, 1);
  assert.equal(list[0].label, 'Studio Office');

  const normalized = normalizeSavedAddresses([...list, { bad: true }]);
  assert.equal(normalized.length, 2);

  const afterRemove = removeSavedAddress(list, list[0].id);
  assert.equal(afterRemove.length, 1);
  assert.equal(afterRemove[0].isDefault, true);
});

test('sanitizeReviewPhotoUrls validates and caps photo URLs at 3', () => {
  const cleaned = sanitizeReviewPhotoUrls([
    '/uploads/rev1.jpg',
    'javascript:alert(1)',
    '/uploads/rev1.jpg',
    'https://cdn.example.com/look.webp',
    '/assets/a.png',
    '/uploads/rev4.jpg',
  ]);
  assert.deepEqual(cleaned, [
    '/uploads/rev1.jpg',
    'https://cdn.example.com/look.webp',
    '/assets/a.png',
  ]);
});

test('buildRepeatOrderCartItems maps available items, skips out-of-stock SKUs, and clamps quantities', () => {
  const firstProd = INITIAL_HOODIES[0];
  const firstVar = firstProd.variants[0];
  const order: OrderRecord = {
    ...INITIAL_ORDERS[0],
    items: [
      {
        key: `${firstProd.id}::${firstVar.id}::M`,
        productId: firstProd.id,
        productName: firstProd.name,
        category: firstProd.category,
        variantId: firstVar.id,
        colorName: firstVar.colorName,
        imageUrl: firstVar.imageUrl,
        size: 'M',
        pricePkr: firstProd.pricePkr,
        quantity: 999,
      },
      {
        key: 'missing::v::L',
        productId: 'non-existent-id',
        productName: 'Ghost Hoodie',
        category: 'Heavyweight',
        variantId: 'v',
        colorName: 'Black',
        imageUrl: '',
        size: 'L',
        pricePkr: 9000,
        quantity: 1,
      },
    ],
  };

  const result = buildRepeatOrderCartItems(order, INITIAL_HOODIES);
  assert.equal(result.itemsToAdd.length, 1);
  assert.ok(result.itemsToAdd[0].quantity > 0 && result.itemsToAdd[0].quantity < 999);
  assert.equal(result.adjustedNames.length, 1);
  assert.equal(result.unavailableNames.length, 1);
});



