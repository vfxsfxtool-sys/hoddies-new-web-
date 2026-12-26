import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_HOODIES } from './catalog';
import { computeCustomerGrowthTrends, computeInventoryHealthSummary, computeSalesReport } from './reports';
import { CustomerAccountRecord, OrderRecord } from './types';

const NOW = new Date('2026-12-03T12:00:00.000Z');

const SAMPLE_ORDERS: OrderRecord[] = [
  {
    id: 'ord-1',
    orderNumber: 'ZRV-2001',
    createdAt: '2026-12-03T08:00:00.000Z',
    status: 'Pending',
    customer: {
      fullName: 'Ayesha Khan',
      phone: '+923001112233',
      email: 'ayesha@example.pk',
      city: 'lahore',
      address: 'Gulberg III',
      postalCode: '54660',
      paymentMethod: 'COD',
    },
    items: [
      {
        key: 'kora-l',
        productId: 'zrv-kora',
        productName: 'Kora',
        category: 'Heavyweight',
        variantId: 'kora-chalk',
        colorName: 'Chalk / Raw',
        imageUrl: '',
        size: 'L',
        pricePkr: 9800,
        quantity: 2,
      },
    ],
    subtotalPkr: 19600,
    shippingPkr: 0,
    discountPkr: 0,
    totalPkr: 19600,
  },
  {
    id: 'ord-2',
    orderNumber: 'ZRV-2002',
    createdAt: '2026-12-01T10:00:00.000Z',
    status: 'Dispatched',
    customer: {
      fullName: 'Bilal Ahmed',
      phone: '+923011112244',
      email: 'bilal@example.pk',
      city: 'Karachi',
      address: 'DHA Phase 6',
      postalCode: '75500',
      paymentMethod: 'JazzCash',
    },
    items: [
      {
        key: 'vesper-m',
        productId: 'zrv-vesper',
        productName: 'Vesper',
        category: 'Zip-Up',
        variantId: 'vesper-obsidian',
        colorName: 'Obsidian / Matte',
        imageUrl: '',
        size: 'M',
        pricePkr: 11400,
        quantity: 1,
      },
    ],
    subtotalPkr: 11400,
    shippingPkr: 350,
    discountPkr: 0,
    totalPkr: 11750,
  },
  {
    id: 'ord-3',
    orderNumber: 'ZRV-2003',
    createdAt: '2026-11-12T10:00:00.000Z',
    status: 'Delivered',
    customer: {
      fullName: 'Ayesha Khan',
      phone: '03001112233',
      email: 'ayesha@example.pk',
      city: 'Lahore',
      address: 'Gulberg III',
      postalCode: '54660',
      paymentMethod: 'COD',
    },
    items: [
      {
        key: 'kora-m',
        productId: 'zrv-kora',
        productName: 'Kora',
        category: 'Heavyweight',
        variantId: 'kora-chalk',
        colorName: 'Chalk / Raw',
        imageUrl: '',
        size: 'M',
        pricePkr: 9800,
        quantity: 1,
      },
    ],
    subtotalPkr: 9800,
    shippingPkr: 350,
    discountPkr: 0,
    totalPkr: 10150,
  },
  {
    id: 'ord-4',
    orderNumber: 'ZRV-2004',
    createdAt: '2026-12-03T05:00:00.000Z',
    status: 'Cancelled',
    customer: {
      fullName: 'Zain Raza',
      phone: '+923331112255',
      email: 'zain@example.pk',
      city: 'Islamabad',
      address: 'F-7/2',
      postalCode: '44000',
      paymentMethod: 'COD',
    },
    items: [
      {
        key: 'monolith-l',
        productId: 'zrv-monolith',
        productName: 'Monolith',
        category: 'Oversized',
        variantId: 'monolith-slate',
        colorName: 'Concrete / Slate',
        imageUrl: '',
        size: 'L',
        pricePkr: 10500,
        quantity: 1,
      },
    ],
    subtotalPkr: 10500,
    shippingPkr: 350,
    discountPkr: 0,
    totalPkr: 10850,
  },
];

test('computeSalesReport computes real lifetime totals, status notes, product stats, and city customer growth', () => {
  const report = computeSalesReport(SAMPLE_ORDERS, INITIAL_HOODIES, 'all', NOW);

  assert.equal(report.lifetime.totalSalesPkr, 19600 + 11750 + 10150);
  assert.equal(report.lifetime.totalOrders, 4);
  assert.equal(report.lifetime.totalProductsSold, 4);
  assert.equal(report.lifetime.newOrders24h, 1);
  assert.equal(report.lifetime.pendingOrders, 1);
  assert.equal(report.lifetime.dispatchedOrders, 1);
  assert.equal(report.lifetime.deliveredOrders, 1);
  assert.equal(report.lifetime.cancelledOrders, 1);
  assert.equal(report.lifetime.uniqueCustomers, 3);

  assert.equal(report.productStatistics.totalUnitsSold, 4);
  assert.equal(report.productStatistics.topProducts[0].productId, 'zrv-kora');
  assert.equal(report.productStatistics.topProducts[0].unitsSold, 3);
  assert.equal(report.productStatistics.categories[0].category, 'Heavyweight');
  assert.equal(report.productStatistics.categories[0].unitsSold, 3);

  assert.equal(report.customerGrowthByCity.length, 3);
  assert.equal(report.customerGrowthByCity[0].city, 'Lahore');
  assert.equal(report.customerGrowthByCity[0].ordersCount, 2);

  assert.deepEqual(
    report.statusNotes.map((n) => n.status),
    ['New', 'Pending', 'Dispatched', 'Delivered', 'Cancelled']
  );
  assert.equal(report.statusNotes.find((n) => n.status === 'Delivered')?.count, 1);
  assert.equal(report.statusNotes.find((n) => n.status === 'Cancelled')?.count, 1);
});

test('computeSalesReport filters timeframes accurately and preserves cumulative lifetime stats', () => {
  const sevenDay = computeSalesReport(SAMPLE_ORDERS, INITIAL_HOODIES, '7d', NOW);
  assert.equal(sevenDay.period.totalOrders.current, 3);
  assert.equal(sevenDay.period.totalSales.current, 19600 + 11750);
  assert.equal(sevenDay.period.totalProductsSold.current, 3);
  assert.equal(sevenDay.timeline.length, 7);

  assert.equal(sevenDay.lifetime.totalOrders, 4);
  assert.equal(sevenDay.lifetime.totalSalesPkr, 19600 + 11750 + 10150);

  const empty = computeSalesReport([], INITIAL_HOODIES, 'month', NOW);
  assert.equal(empty.lifetime.totalOrders, 0);
  assert.equal(empty.productStatistics.categories.length, 0);
  assert.equal(empty.customerGrowthByCity.length, 0);
});

test('computeCustomerGrowthTrends aggregates cumulative, new, and repeat customers across orders and accounts', () => {
  const accounts: CustomerAccountRecord[] = [
    {
      id: 'cust-1',
      email: 'ayesha@example.pk',
      fullName: 'Ayesha Khan',
      salt: 's',
      passwordHash: 'h',
      createdAt: '2026-10-15T10:00:00.000Z',
    },
    {
      id: 'cust-2',
      email: 'newsignup@example.pk',
      fullName: 'Sara Malik',
      salt: 's',
      passwordHash: 'h',
      createdAt: '2026-12-02T10:00:00.000Z',
    },
  ];

  const sixMonth = computeCustomerGrowthTrends(SAMPLE_ORDERS, accounts, '6m', NOW);
  // 3 unique buyers from orders + 1 registered-only account = 4 unique customers
  assert.equal(sixMonth.totalUniqueCustomers, 4);
  assert.equal(sixMonth.repeatCustomersCount, 1);
  assert.equal(sixMonth.repeatCustomerRatePct, 25);
  assert.equal(sixMonth.trends.length, 6);
  assert.equal(sixMonth.trends[sixMonth.trends.length - 1].cumulativeCustomers, 4);

  const thirtyDays = computeCustomerGrowthTrends(SAMPLE_ORDERS, accounts, '30d', NOW);
  assert.equal(thirtyDays.trends.length, 30);
  assert.equal(thirtyDays.trends[thirtyDays.trends.length - 1].cumulativeCustomers, 4);
});

test('computeInventoryHealthSummary calculates valuation, low stock risk, and COD/digital payment mix', () => {
  const customProducts = [
    { ...INITIAL_HOODIES[0], stock: 2, variants: [{ ...INITIAL_HOODIES[0].variants[0], stock: 2, sizeInventory: [{ size: 'M', stock: 2, available: true }] }] },
    { ...INITIAL_HOODIES[1], stock: 0, variants: [{ ...INITIAL_HOODIES[1].variants[0], stock: 0, sizeInventory: [{ size: 'L', stock: 0, available: true }] }] },
    { ...INITIAL_HOODIES[2], stock: 20, variants: [{ ...INITIAL_HOODIES[2].variants[0], stock: 20, sizeInventory: [{ size: 'XL', stock: 20, available: true }] }] },
  ];
  const summary = computeInventoryHealthSummary(customProducts, SAMPLE_ORDERS, 5);
  assert.equal(summary.totalSkus, 3);
  assert.equal(summary.totalUnits, 22);
  assert.equal(summary.outOfStockCount, 1);
  assert.equal(summary.lowStockCount, 1);
  assert.equal(summary.lowStockProducts.length, 2);
  assert.equal(summary.paymentMix.codOrders, 2);
  assert.equal(summary.paymentMix.digitalOrders, 1);
  assert.equal(summary.paymentMix.codSharePct, 67);
});

