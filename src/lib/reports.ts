import {
  CustomerAccountRecord,
  CustomerGrowthAnalytics,
  CustomerGrowthTrendPoint,
  HoodieCategory,
  HoodieProduct,
  OrderRecord,
  OrderStatus,
} from './types';

export type ReportTimeframe = 'today' | '7d' | 'month' | 'year' | 'all';

export interface PeriodComparisonStat {
  current: number;
  previous: number | null;
  deltaPct: number | null;
}

export interface CategorySaleStat {
  category: HoodieCategory;
  unitsSold: number;
  revenuePkr: number;
  sharePct: number;
  deltaPct: number | null;
}

export interface TopSellingProductStat {
  productId: string;
  productName: string;
  category: HoodieCategory | string;
  unitsSold: number;
  revenuePkr: number;
  sharePct: number;
}

export interface TimelineHabitBucket {
  key: string;
  label: string;
  ordersCount: number;
  unitsSold: number;
  deliveredOrders: number;
  revenuePkr: number;
}

export interface CityCustomerGrowthStat {
  city: string;
  customersCount: number;
  ordersCount: number;
  revenuePkr: number;
  sharePct: number;
}

export interface OrderStatusBreakdownNote {
  status: 'New' | OrderStatus;
  label: string;
  description: string;
  count: number;
  amountPkr: number;
  filterValue: OrderStatus | 'All';
}

export interface SalesReportSnapshot {
  timeframe: ReportTimeframe;
  generatedAtIso: string;
  lifetime: {
    totalSalesPkr: number;
    grossOrderedPkr: number;
    cancelledValuePkr: number;
    totalOrders: number;
    activeOrders: number;
    totalProductsSold: number;
    newOrders24h: number;
    newOrders24hPkr: number;
    pendingOrders: number;
    pendingOrdersPkr: number;
    confirmedOrders: number;
    confirmedOrdersPkr: number;
    dispatchedOrders: number;
    dispatchedOrdersPkr: number;
    deliveredOrders: number;
    deliveredOrdersPkr: number;
    cancelledOrders: number;
    cancelledOrdersPkr: number;
    uniqueCustomers: number;
  };
  period: {
    totalSales: PeriodComparisonStat;
    totalOrders: PeriodComparisonStat;
    uniqueCustomers: PeriodComparisonStat;
    totalProductsSold: PeriodComparisonStat;
  };
  productStatistics: {
    totalUnitsSold: number;
    totalRevenuePkr: number;
    categories: CategorySaleStat[];
    topProducts: TopSellingProductStat[];
  };
  timeline: TimelineHabitBucket[];
  customerGrowthByCity: CityCustomerGrowthStat[];
  statusNotes: OrderStatusBreakdownNote[];
  recentOrders: OrderRecord[];
}

function getOrderTimestampMs(order: OrderRecord): number {
  const ms = Date.parse(order.createdAt || '');
  return Number.isFinite(ms) ? ms : 0;
}

function getOrderUnitsCount(order: OrderRecord): number {
  if (!Array.isArray(order.items)) return 0;
  return order.items.reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0), 0);
}

function normalizeCustomerKey(order: OrderRecord): string {
  const phone = String(order.customer?.phone || '').replace(/\D+/g, '');
  if (phone.length >= 7) return `phone:${phone.slice(-10)}`;
  const email = String(order.customer?.email || '').trim().toLowerCase();
  if (email) return `email:${email}`;
  const name = String(order.customer?.fullName || '').trim().toLowerCase();
  return name ? `name:${name}:${String(order.customer?.city || '').trim().toLowerCase()}` : `order:${order.id}`;
}

function normalizeCityName(cityRaw: string | undefined): string {
  const trimmed = String(cityRaw || '').trim();
  if (!trimmed) return 'Unspecified';
  return trimmed
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function computeDeltaPct(current: number, previous: number | null): number | null {
  if (previous === null || previous <= 0) return null;
  const raw = ((current - previous) / previous) * 100;
  return Math.round(raw * 10) / 10;
}

function getTimeframeBounds(
  timeframe: ReportTimeframe,
  now: Date
): { startMs: number | null; prevStartMs: number | null; prevEndMs: number | null } {
  const endMs = now.getTime();
  if (timeframe === 'all') {
    return { startMs: null, prevStartMs: null, prevEndMs: null };
  }
  if (timeframe === 'today') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
    return { startMs: startOfToday, prevStartMs: startOfYesterday, prevEndMs: startOfToday - 1 };
  }
  if (timeframe === '7d') {
    const span = 7 * 24 * 60 * 60 * 1000;
    const startMs = endMs - span;
    return { startMs, prevStartMs: startMs - span, prevEndMs: startMs - 1 };
  }
  if (timeframe === 'month') {
    const startMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const prevStartMs = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    return { startMs, prevStartMs, prevEndMs: startMs - 1 };
  }
  // 'year'
  const startMs = new Date(now.getFullYear(), 0, 1).getTime();
  const prevStartMs = new Date(now.getFullYear() - 1, 0, 1).getTime();
  return { startMs, prevStartMs, prevEndMs: startMs - 1 };
}

function summarizePeriodMetrics(orders: OrderRecord[]) {
  const activeOrders = orders.filter((o) => o.status !== 'Cancelled');
  const totalSales = activeOrders.reduce((sum, o) => sum + (Number(o.totalPkr) || 0), 0);
  const totalOrders = orders.length;
  const uniqueCustomers = new Set(orders.map(normalizeCustomerKey)).size;
  const totalProductsSold = activeOrders.reduce((sum, o) => sum + getOrderUnitsCount(o), 0);
  return {
    totalSales,
    totalOrders,
    uniqueCustomers,
    totalProductsSold,
  };
}

function buildTimelineBuckets(
  orders: OrderRecord[],
  timeframe: ReportTimeframe,
  now: Date
): TimelineHabitBucket[] {
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  if (timeframe === '7d' || timeframe === 'today') {
    const daysCount = timeframe === 'today' ? 1 : 7;
    const buckets: TimelineHabitBucket[] = [];
    const byKey = new Map<string, TimelineHabitBucket>();

    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label =
        daysCount === 1
          ? 'Today'
          : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const bucket: TimelineHabitBucket = {
        key,
        label,
        ordersCount: 0,
        unitsSold: 0,
        deliveredOrders: 0,
        revenuePkr: 0,
      };
      buckets.push(bucket);
      byKey.set(key, bucket);
    }

    for (const order of orders) {
      const ms = getOrderTimestampMs(order);
      if (!ms) continue;
      const d = new Date(ms);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const bucket = byKey.get(key);
      if (!bucket) continue;
      bucket.ordersCount += 1;
      if (order.status === 'Delivered') bucket.deliveredOrders += 1;
      if (order.status !== 'Cancelled') {
        bucket.unitsSold += getOrderUnitsCount(order);
        bucket.revenuePkr += Number(order.totalPkr) || 0;
      }
    }
    return buckets;
  }

  // Monthly buckets: 6 months ending at current month (or 12 months for year if needed, keep clean 6-month view matching layout)
  const monthsCount = timeframe === 'month' ? 4 : 6;
  const buckets: TimelineHabitBucket[] = [];
  const byKey = new Map<string, TimelineHabitBucket>();

  if (timeframe === 'month') {
    // 4 week buckets within current month
    for (let w = 1; w <= 4; w++) {
      const key = `W${w}`;
      const bucket: TimelineHabitBucket = {
        key,
        label: `Week ${w}`,
        ordersCount: 0,
        unitsSold: 0,
        deliveredOrders: 0,
        revenuePkr: 0,
      };
      buckets.push(bucket);
      byKey.set(key, bucket);
    }
    for (const order of orders) {
      const ms = getOrderTimestampMs(order);
      if (!ms) continue;
      const d = new Date(ms);
      if (d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth()) continue;
      const weekIndex = Math.min(4, Math.floor((d.getDate() - 1) / 7) + 1);
      const bucket = byKey.get(`W${weekIndex}`);
      if (!bucket) continue;
      bucket.ordersCount += 1;
      if (order.status === 'Delivered') bucket.deliveredOrders += 1;
      if (order.status !== 'Cancelled') {
        bucket.unitsSold += getOrderUnitsCount(order);
        bucket.revenuePkr += Number(order.totalPkr) || 0;
      }
    }
    return buckets;
  }

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket: TimelineHabitBucket = {
      key,
      label: MONTH_NAMES[d.getMonth()],
      ordersCount: 0,
      unitsSold: 0,
      deliveredOrders: 0,
      revenuePkr: 0,
    };
    buckets.push(bucket);
    byKey.set(key, bucket);
  }

  for (const order of orders) {
    const ms = getOrderTimestampMs(order);
    if (!ms) continue;
    const d = new Date(ms);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = byKey.get(key);
    if (!bucket) continue;
    bucket.ordersCount += 1;
    if (order.status === 'Delivered') bucket.deliveredOrders += 1;
    if (order.status !== 'Cancelled') {
      bucket.unitsSold += getOrderUnitsCount(order);
      bucket.revenuePkr += Number(order.totalPkr) || 0;
    }
  }

  return buckets;
}

export function computeSalesReport(
  orders: OrderRecord[],
  products: HoodieProduct[],
  timeframe: ReportTimeframe = 'all',
  nowInput: Date = new Date()
): SalesReportSnapshot {
  const now = nowInput;
  const nowMs = now.getTime();
  const twentyFourHoursAgoMs = nowMs - 24 * 60 * 60 * 1000;

  const productById = new Map<string, HoodieProduct>();
  for (const p of products) {
    productById.set(p.id, p);
  }

  // All-time cumulative totals across entire order history
  let totalSalesPkr = 0;
  let grossOrderedPkr = 0;
  let cancelledValuePkr = 0;
  let totalProductsSold = 0;
  let newOrders24h = 0;
  let newOrders24hPkr = 0;
  let pendingOrders = 0;
  let pendingOrdersPkr = 0;
  let confirmedOrders = 0;
  let confirmedOrdersPkr = 0;
  let dispatchedOrders = 0;
  let dispatchedOrdersPkr = 0;
  let deliveredOrders = 0;
  let deliveredOrdersPkr = 0;
  let cancelledOrders = 0;
  let cancelledOrdersPkr = 0;

  const lifetimeCustomerKeys = new Set<string>();

  for (const order of orders) {
    const amount = Number(order.totalPkr) || 0;
    const units = getOrderUnitsCount(order);
    const createdMs = getOrderTimestampMs(order);
    lifetimeCustomerKeys.add(normalizeCustomerKey(order));
    grossOrderedPkr += amount;

    if (createdMs >= twentyFourHoursAgoMs && createdMs <= nowMs && order.status !== 'Cancelled') {
      newOrders24h += 1;
      newOrders24hPkr += amount;
    }

    if (order.status === 'Cancelled') {
      cancelledOrders += 1;
      cancelledOrdersPkr += amount;
      cancelledValuePkr += amount;
    } else {
      totalSalesPkr += amount;
      totalProductsSold += units;
      if (order.status === 'Pending') {
        pendingOrders += 1;
        pendingOrdersPkr += amount;
      } else if (order.status === 'Confirmed') {
        confirmedOrders += 1;
        confirmedOrdersPkr += amount;
      } else if (order.status === 'Dispatched') {
        dispatchedOrders += 1;
        dispatchedOrdersPkr += amount;
      } else if (order.status === 'Delivered') {
        deliveredOrders += 1;
        deliveredOrdersPkr += amount;
      }
    }
  }

  const bounds = getTimeframeBounds(timeframe, now);
  const currentOrders =
    bounds.startMs === null
      ? orders
      : orders.filter((o) => {
          const ms = getOrderTimestampMs(o);
          return ms >= bounds.startMs! && ms <= nowMs;
        });

  const previousOrders =
    bounds.prevStartMs !== null && bounds.prevEndMs !== null
      ? orders.filter((o) => {
          const ms = getOrderTimestampMs(o);
          return ms >= bounds.prevStartMs! && ms <= bounds.prevEndMs!;
        })
      : null;

  const currSummary = summarizePeriodMetrics(currentOrders);
  const prevSummary = previousOrders ? summarizePeriodMetrics(previousOrders) : null;

  // Real Product Statistics (Categories + Top Selling SKUs) from non-cancelled orders in timeframe
  const activePeriodOrders = currentOrders.filter((o) => o.status !== 'Cancelled');
  const activePrevOrders = previousOrders
    ? previousOrders.filter((o) => o.status !== 'Cancelled')
    : null;

  const categoryUnits = new Map<HoodieCategory, number>();
  const categoryRevenue = new Map<HoodieCategory, number>();
  const prevCategoryUnits = new Map<HoodieCategory, number>();
  const productAgg = new Map<string, TopSellingProductStat>();

  const VALID_CATS: HoodieCategory[] = ['Heavyweight', 'Oversized', 'Zip-Up', 'Essential'];

  for (const order of activePeriodOrders) {
    for (const item of order.items || []) {
      const qty = Math.max(0, Number(item.quantity) || 0);
      if (qty <= 0) continue;
      const lineRevenue = (Number(item.pricePkr) || 0) * qty;
      const catalogProduct = productById.get(item.productId);
      const rawCat = catalogProduct?.category || item.category || 'Heavyweight';
      const cat: HoodieCategory = VALID_CATS.includes(rawCat as HoodieCategory)
        ? (rawCat as HoodieCategory)
        : 'Essential';

      categoryUnits.set(cat, (categoryUnits.get(cat) || 0) + qty);
      categoryRevenue.set(cat, (categoryRevenue.get(cat) || 0) + lineRevenue);

      const existing = productAgg.get(item.productId);
      if (existing) {
        existing.unitsSold += qty;
        existing.revenuePkr += lineRevenue;
      } else {
        productAgg.set(item.productId, {
          productId: item.productId,
          productName: catalogProduct?.name || item.productName || 'Product',
          category: cat,
          unitsSold: qty,
          revenuePkr: lineRevenue,
          sharePct: 0,
        });
      }
    }
  }

  if (activePrevOrders) {
    for (const order of activePrevOrders) {
      for (const item of order.items || []) {
        const qty = Math.max(0, Number(item.quantity) || 0);
        const catalogProduct = productById.get(item.productId);
        const rawCat = catalogProduct?.category || item.category || 'Heavyweight';
        const cat: HoodieCategory = VALID_CATS.includes(rawCat as HoodieCategory)
          ? (rawCat as HoodieCategory)
          : 'Essential';
        prevCategoryUnits.set(cat, (prevCategoryUnits.get(cat) || 0) + qty);
      }
    }
  }

  const periodUnitsTotal = Array.from(categoryUnits.values()).reduce((sum, n) => sum + n, 0);
  const periodRevenueTotal = Array.from(categoryRevenue.values()).reduce((sum, n) => sum + n, 0);

  const categories: CategorySaleStat[] = Array.from(categoryUnits.entries())
    .map(([category, unitsSold]) => {
      const revenuePkr = categoryRevenue.get(category) || 0;
      const sharePct =
        periodUnitsTotal > 0 ? Math.round((unitsSold / periodUnitsTotal) * 1000) / 10 : 0;
      const prevUnits = prevCategoryUnits.get(category) ?? null;
      return {
        category,
        unitsSold,
        revenuePkr,
        sharePct,
        deltaPct: activePrevOrders ? computeDeltaPct(unitsSold, prevUnits) : null,
      };
    })
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenuePkr - a.revenuePkr);

  const topProducts: TopSellingProductStat[] = Array.from(productAgg.values())
    .map((entry) => ({
      ...entry,
      sharePct:
        periodUnitsTotal > 0 ? Math.round((entry.unitsSold / periodUnitsTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenuePkr - a.revenuePkr);

  // Real Customer Growth by City
  const cityCustomersMap = new Map<string, Set<string>>();
  const cityOrdersMap = new Map<string, number>();
  const cityRevenueMap = new Map<string, number>();

  for (const order of currentOrders) {
    const city = normalizeCityName(order.customer?.city);
    if (!cityCustomersMap.has(city)) {
      cityCustomersMap.set(city, new Set<string>());
    }
    cityCustomersMap.get(city)!.add(normalizeCustomerKey(order));
    cityOrdersMap.set(city, (cityOrdersMap.get(city) || 0) + 1);
    if (order.status !== 'Cancelled') {
      cityRevenueMap.set(city, (cityRevenueMap.get(city) || 0) + (Number(order.totalPkr) || 0));
    }
  }

  const totalCityCustomers = Array.from(cityCustomersMap.values()).reduce(
    (sum, s) => sum + s.size,
    0
  );

  const customerGrowthByCity: CityCustomerGrowthStat[] = Array.from(cityCustomersMap.entries())
    .map(([city, set]) => {
      const customersCount = set.size;
      const ordersCount = cityOrdersMap.get(city) || 0;
      const revenuePkr = cityRevenueMap.get(city) || 0;
      const sharePct =
        totalCityCustomers > 0
          ? Math.round((customersCount / totalCityCustomers) * 100)
          : 0;
      return {
        city,
        customersCount,
        ordersCount,
        revenuePkr,
        sharePct,
      };
    })
    .sort((a, b) => b.customersCount - a.customersCount || b.ordersCount - a.ordersCount);

  const timeline = buildTimelineBuckets(orders, timeframe, now);

  const statusNotes: OrderStatusBreakdownNote[] = [
    {
      status: 'New',
      label: 'New Orders (24h)',
      description: 'Fresh active orders received in the last 24 hours',
      count: newOrders24h,
      amountPkr: newOrders24hPkr,
      filterValue: 'Pending',
    },
    {
      status: 'Pending',
      label: 'Pending & Confirmed',
      description: `${pendingOrders} awaiting confirmation · ${confirmedOrders} packed for dispatch`,
      count: pendingOrders + confirmedOrders,
      amountPkr: pendingOrdersPkr + confirmedOrdersPkr,
      filterValue: 'Pending',
    },
    {
      status: 'Dispatched',
      label: 'Dispatched / In Transit',
      description: 'Orders handed over to courier across Pakistan',
      count: dispatchedOrders,
      amountPkr: dispatchedOrdersPkr,
      filterValue: 'Dispatched',
    },
    {
      status: 'Delivered',
      label: 'Delivered Orders',
      description: 'Completed customer deliveries',
      count: deliveredOrders,
      amountPkr: deliveredOrdersPkr,
      filterValue: 'Delivered',
    },
    {
      status: 'Cancelled',
      label: 'Cancelled / Returned',
      description: 'Cancelled orders with inventory automatically restored',
      count: cancelledOrders,
      amountPkr: cancelledOrdersPkr,
      filterValue: 'Cancelled',
    },
  ];

  const recentOrders = [...orders].sort(
    (a, b) => getOrderTimestampMs(b) - getOrderTimestampMs(a)
  );

  return {
    timeframe,
    generatedAtIso: now.toISOString(),
    lifetime: {
      totalSalesPkr,
      grossOrderedPkr,
      cancelledValuePkr,
      totalOrders: orders.length,
      activeOrders: pendingOrders + confirmedOrders,
      totalProductsSold,
      newOrders24h,
      newOrders24hPkr,
      pendingOrders,
      pendingOrdersPkr,
      confirmedOrders,
      confirmedOrdersPkr,
      dispatchedOrders,
      dispatchedOrdersPkr,
      deliveredOrders,
      deliveredOrdersPkr,
      cancelledOrders,
      cancelledOrdersPkr,
      uniqueCustomers: lifetimeCustomerKeys.size,
    },
    period: {
      totalSales: {
        current: currSummary.totalSales,
        previous: prevSummary ? prevSummary.totalSales : null,
        deltaPct: prevSummary ? computeDeltaPct(currSummary.totalSales, prevSummary.totalSales) : null,
      },
      totalOrders: {
        current: currSummary.totalOrders,
        previous: prevSummary ? prevSummary.totalOrders : null,
        deltaPct: prevSummary
          ? computeDeltaPct(currSummary.totalOrders, prevSummary.totalOrders)
          : null,
      },
      uniqueCustomers: {
        current: currSummary.uniqueCustomers,
        previous: prevSummary ? prevSummary.uniqueCustomers : null,
        deltaPct: prevSummary
          ? computeDeltaPct(currSummary.uniqueCustomers, prevSummary.uniqueCustomers)
          : null,
      },
      totalProductsSold: {
        current: currSummary.totalProductsSold,
        previous: prevSummary ? prevSummary.totalProductsSold : null,
        deltaPct: prevSummary
          ? computeDeltaPct(currSummary.totalProductsSold, prevSummary.totalProductsSold)
          : null,
      },
    },
    productStatistics: {
      totalUnitsSold: periodUnitsTotal,
      totalRevenuePkr: periodRevenueTotal,
      categories,
      topProducts,
    },
    timeline,
    customerGrowthByCity,
    statusNotes,
    recentOrders,
  };
}

export function computeCustomerGrowthTrends(
  orders: OrderRecord[],
  customers: CustomerAccountRecord[] = [],
  range: CustomerGrowthAnalytics['range'] = '6m',
  nowInput: Date = new Date()
): CustomerGrowthAnalytics {
  const now = nowInput;
  const nowMs = now.getTime();
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // Collect every customer identity (registered accounts + order buyers) with earliest seen timestamp and order count
  const customerEvents = new Map<
    string,
    { firstSeenMs: number; orderCount: number; orderTimestamps: number[] }
  >();

  // Map email -> primary customer key so registered customer accounts merge with their orders when emails match
  const emailToKey = new Map<string, string>();

  const sortedOrders = [...orders].sort(
    (a, b) => getOrderTimestampMs(a) - getOrderTimestampMs(b)
  );

  for (const order of sortedOrders) {
    const ms = getOrderTimestampMs(order);
    if (!ms) continue;
    const key = normalizeCustomerKey(order);
    const email = String(order.customer?.email || '').trim().toLowerCase();
    if (email) {
      emailToKey.set(email, key);
    }
    const existing = customerEvents.get(key);
    if (existing) {
      existing.firstSeenMs = Math.min(existing.firstSeenMs, ms);
      existing.orderCount += 1;
      existing.orderTimestamps.push(ms);
    } else {
      customerEvents.set(key, {
        firstSeenMs: ms,
        orderCount: 1,
        orderTimestamps: [ms],
      });
    }
  }

  for (const account of customers) {
    const accMs = Date.parse(account.createdAt || '');
    if (!Number.isFinite(accMs)) continue;
    const email = String(account.email || '').trim().toLowerCase();
    const mappedKey = (email && emailToKey.get(email)) || (email ? `email:${email}` : `cust:${account.id}`);
    const existing = customerEvents.get(mappedKey);
    if (existing) {
      existing.firstSeenMs = Math.min(existing.firstSeenMs, accMs);
    } else {
      customerEvents.set(mappedKey, {
        firstSeenMs: accMs,
        orderCount: 0,
        orderTimestamps: [],
      });
    }
  }

  const thirtyDaysAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;
  let newCustomersLast30d = 0;
  let repeatCustomersCount = 0;
  for (const entry of customerEvents.values()) {
    if (entry.firstSeenMs >= thirtyDaysAgoMs && entry.firstSeenMs <= nowMs) {
      newCustomersLast30d += 1;
    }
    if (entry.orderCount >= 2) {
      repeatCustomersCount += 1;
    }
  }

  const totalUniqueCustomers = customerEvents.size;
  const repeatCustomerRatePct =
    totalUniqueCustomers > 0
      ? Math.round((repeatCustomersCount / totalUniqueCustomers) * 1000) / 10
      : 0;

  // Build chronological buckets depending on requested range
  const trends: CustomerGrowthTrendPoint[] = [];

  if (range === '30d') {
    const byKey = new Map<string, CustomerGrowthTrendPoint>();
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
    const startMs = startDate.getTime();

    for (let i = 29; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const pt: CustomerGrowthTrendPoint = {
        key,
        label,
        newCustomers: 0,
        cumulativeCustomers: 0,
        repeatCustomers: 0,
        ordersCount: 0,
      };
      trends.push(pt);
      byKey.set(key, pt);
    }

    let runningTotal = 0;
    for (const entry of customerEvents.values()) {
      if (entry.firstSeenMs < startMs) {
        runningTotal += 1;
      } else if (entry.firstSeenMs <= nowMs) {
        const d = new Date(entry.firstSeenMs);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const pt = byKey.get(key);
        if (pt) pt.newCustomers += 1;
      }
      if (entry.orderTimestamps.length >= 2) {
        const secondMs = entry.orderTimestamps[1];
        if (secondMs >= startMs && secondMs <= nowMs) {
          const d2 = new Date(secondMs);
          const key2 = `${d2.getFullYear()}-${String(d2.getMonth() + 1).padStart(2, '0')}-${String(d2.getDate()).padStart(2, '0')}`;
          const pt2 = byKey.get(key2);
          if (pt2) pt2.repeatCustomers += 1;
        }
      }
    }

    for (const order of sortedOrders) {
      const ms = getOrderTimestampMs(order);
      if (ms < startMs || ms > nowMs) continue;
      const d = new Date(ms);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const pt = byKey.get(key);
      if (pt) pt.ordersCount += 1;
    }

    for (const pt of trends) {
      runningTotal += pt.newCustomers;
      pt.cumulativeCustomers = runningTotal;
    }

    return {
      range,
      totalUniqueCustomers,
      newCustomersLast30d,
      repeatCustomersCount,
      repeatCustomerRatePct,
      trends,
      generatedAtIso: now.toISOString(),
    };
  }

  // Monthly range: '6m' | '12m' | 'all'
  let monthsBack = range === '12m' ? 12 : 6;
  if (range === 'all') {
    let earliestMs = nowMs;
    for (const entry of customerEvents.values()) {
      if (entry.firstSeenMs < earliestMs) earliestMs = entry.firstSeenMs;
    }
    const earliestDate = new Date(earliestMs);
    const diffMonths =
      (now.getFullYear() - earliestDate.getFullYear()) * 12 +
      (now.getMonth() - earliestDate.getMonth()) +
      1;
    monthsBack = Math.max(6, Math.min(24, diffMonths));
  }

  const byMonthKey = new Map<string, CustomerGrowthTrendPoint>();
  const startMonthDate = new Date(now.getFullYear(), now.getMonth() - (monthsBack - 1), 1);
  const startMonthMs = startMonthDate.getTime();

  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label =
      monthsBack > 12 || d.getFullYear() !== now.getFullYear()
        ? `${MONTH_NAMES[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`
        : MONTH_NAMES[d.getMonth()];
    const pt: CustomerGrowthTrendPoint = {
      key,
      label,
      newCustomers: 0,
      cumulativeCustomers: 0,
      repeatCustomers: 0,
      ordersCount: 0,
    };
    trends.push(pt);
    byMonthKey.set(key, pt);
  }

  let runningCumulative = 0;
  for (const entry of customerEvents.values()) {
    if (entry.firstSeenMs < startMonthMs) {
      runningCumulative += 1;
    } else if (entry.firstSeenMs <= nowMs) {
      const d = new Date(entry.firstSeenMs);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const pt = byMonthKey.get(key);
      if (pt) pt.newCustomers += 1;
    }
    if (entry.orderTimestamps.length >= 2) {
      const secondMs = entry.orderTimestamps[1];
      if (secondMs >= startMonthMs && secondMs <= nowMs) {
        const d2 = new Date(secondMs);
        const key2 = `${d2.getFullYear()}-${String(d2.getMonth() + 1).padStart(2, '0')}`;
        const pt2 = byMonthKey.get(key2);
        if (pt2) pt2.repeatCustomers += 1;
      }
    }
  }

  for (const order of sortedOrders) {
    const ms = getOrderTimestampMs(order);
    if (ms < startMonthMs || ms > nowMs) continue;
    const d = new Date(ms);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const pt = byMonthKey.get(key);
    if (pt) pt.ordersCount += 1;
  }

  for (const pt of trends) {
    runningCumulative += pt.newCustomers;
    pt.cumulativeCustomers = runningCumulative;
  }

  return {
    range,
    totalUniqueCustomers,
    newCustomersLast30d,
    repeatCustomersCount,
    repeatCustomerRatePct,
    trends,
    generatedAtIso: now.toISOString(),
  };
}

export interface LowStockRiskItem {
  productId: string;
  productName: string;
  category: string;
  totalStock: number;
  pricePkr: number;
  stockValuePkr: number;
  status: 'out' | 'low';
}

export interface InventoryHealthSummary {
  totalSkus: number;
  activeSkus: number;
  totalUnits: number;
  totalStockValuePkr: number;
  lowStockCount: number;
  outOfStockCount: number;
  lowStockProducts: LowStockRiskItem[];
  paymentMix: {
    codOrders: number;
    digitalOrders: number;
    codSharePct: number;
    digitalSharePct: number;
  };
}

function getEffectiveProductStockForReport(product: HoodieProduct): number {
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    let hasVariantStock = false;
    let sum = 0;
    for (const v of product.variants) {
      if (Array.isArray(v.sizeInventory) && v.sizeInventory.length > 0) {
        hasVariantStock = true;
        sum += v.sizeInventory.reduce(
          (acc, s) => (s.available !== false ? acc + Math.max(0, Math.round(Number(s.stock) || 0)) : acc),
          0
        );
      } else if (typeof v.stock === 'number' && Number.isFinite(v.stock)) {
        hasVariantStock = true;
        sum += Math.max(0, Math.round(v.stock));
      }
    }
    if (hasVariantStock) return sum;
  }
  return Math.max(0, Math.round(Number(product.stock) || 0));
}

export function computeInventoryHealthSummary(
  products: HoodieProduct[],
  orders: OrderRecord[],
  lowStockThreshold = 5
): InventoryHealthSummary {
  const safeThreshold = Math.max(1, Math.round(lowStockThreshold));
  let totalUnits = 0;
  let totalStockValuePkr = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let activeSkus = 0;
  const riskItems: LowStockRiskItem[] = [];

  for (const product of products || []) {
    const stock = getEffectiveProductStockForReport(product);
    const price = Math.max(0, Math.round(Number(product.pricePkr) || 0));
    const stockVal = stock * price;
    totalUnits += stock;
    totalStockValuePkr += stockVal;
    if ((product.status || 'Active') === 'Active') {
      activeSkus += 1;
    }

    if (stock <= 0) {
      outOfStockCount += 1;
      riskItems.push({
        productId: product.id,
        productName: product.name,
        category: product.category,
        totalStock: 0,
        pricePkr: price,
        stockValuePkr: 0,
        status: 'out',
      });
    } else if (stock < safeThreshold) {
      lowStockCount += 1;
      riskItems.push({
        productId: product.id,
        productName: product.name,
        category: product.category,
        totalStock: stock,
        pricePkr: price,
        stockValuePkr: stockVal,
        status: 'low',
      });
    }
  }

  riskItems.sort((a, b) => a.totalStock - b.totalStock || b.pricePkr - a.pricePkr);

  const nonCancelled = (orders || []).filter((o) => o.status !== 'Cancelled');
  const codOrders = nonCancelled.filter((o) => o.customer?.paymentMethod === 'COD').length;
  const digitalOrders = nonCancelled.length - codOrders;
  const totalPaymentOrders = Math.max(1, nonCancelled.length);

  return {
    totalSkus: (products || []).length,
    activeSkus,
    totalUnits,
    totalStockValuePkr,
    lowStockCount,
    outOfStockCount,
    lowStockProducts: riskItems.slice(0, 8),
    paymentMix: {
      codOrders,
      digitalOrders,
      codSharePct: nonCancelled.length > 0 ? Math.round((codOrders / totalPaymentOrders) * 100) : 0,
      digitalSharePct:
        nonCancelled.length > 0 ? Math.round((digitalOrders / totalPaymentOrders) * 100) : 0,
    },
  };
}

