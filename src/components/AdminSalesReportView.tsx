import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  Receipt,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { formatPKR } from '../lib/commerce';
import {
  computeInventoryHealthSummary,
  computeSalesReport,
  OrderStatusBreakdownNote,
  ReportTimeframe,
} from '../lib/reports';
import { HoodieProduct, OrderRecord, OrderStatus } from '../lib/types';

interface AdminSalesReportViewProps {
  orders: OrderRecord[];
  products: HoodieProduct[];
  onOpenOrdersWithFilter: (status: OrderStatus | 'All') => void;
  onSelectOrder: (order: OrderRecord) => void;
}

const TIMEFRAME_OPTIONS: { id: ReportTimeframe; label: string }[] = [
  { id: 'all', label: 'All Time' },
  { id: 'year', label: 'This Year' },
  { id: 'month', label: 'This Month' },
  { id: '7d', label: 'Last 7 Days' },
  { id: 'today', label: 'Today' },
];

const DONUT_COLORS = ['#FF7300', '#FFB36B', '#F5F5F2', '#73736C'];

function renderDeltaPill(deltaPct: number | null, fallbackText: string) {
  if (deltaPct === null) {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#1F1F1D] text-[#A1A19A] border border-[#2E2E2A] whitespace-nowrap">
        {fallbackText}
      </span>
    );
  }
  const positive = deltaPct >= 0;
  return (
    <span
      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold whitespace-nowrap ${
        positive
          ? 'bg-[#0E3323] text-[#6EE7B7] border border-[#065F46]'
          : 'bg-[#3B1816] text-[#FCA5A5] border border-[#991B1B]/60'
      }`}
    >
      {positive ? `+${deltaPct}%` : `${deltaPct}%`}
    </span>
  );
}

function getStatusBadgeClasses(status: OrderStatus): string {
  switch (status) {
    case 'Pending':
      return 'bg-[#33240C] text-[#FCD34D] border-[#92400E]/60';
    case 'Confirmed':
      return 'bg-[#271B10] text-[#FF9D4D] border-[#4D3016]';
    case 'Dispatched':
      return 'bg-[#17253B] text-[#93C5FD] border-[#1E40AF]/60';
    case 'Delivered':
      return 'bg-[#0E3323] text-[#6EE7B7] border-[#065F46]';
    case 'Cancelled':
      return 'bg-[#3B1816] text-[#FCA5A5] border-[#991B1B]/60';
    default:
      return 'bg-[#1F1F1D] text-[#D4D4CE] border-[#2E2E2A]';
  }
}

function getStatusNoteIcon(status: OrderStatusBreakdownNote['status']) {
  switch (status) {
    case 'New':
      return <Sparkles className="w-4 h-4 text-[#FF7300]" />;
    case 'Pending':
      return <Clock className="w-4 h-4 text-[#FCD34D]" />;
    case 'Dispatched':
      return <Truck className="w-4 h-4 text-[#93C5FD]" />;
    case 'Delivered':
      return <CheckCircle2 className="w-4 h-4 text-[#6EE7B7]" />;
    case 'Cancelled':
      return <RotateCcw className="w-4 h-4 text-[#FCA5A5]" />;
    default:
      return <ShoppingBag className="w-4 h-4 text-[#A1A19A]" />;
  }
}

export const AdminSalesReportView: React.FC<AdminSalesReportViewProps> = ({
  orders,
  products,
  onOpenOrdersWithFilter,
  onSelectOrder,
}) => {
  const [timeframe, setTimeframe] = useState<ReportTimeframe>('all');
  const [hoveredBucketKey, setHoveredBucketKey] = useState<string | null>(null);

  const report = useMemo(
    () => computeSalesReport(orders, products, timeframe),
    [orders, products, timeframe]
  );

  const inventoryHealth = useMemo(
    () => computeInventoryHealthSummary(products, orders),
    [products, orders]
  );

  const formattedDate = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    []
  );

  const periodFallback =
    timeframe === 'all' ? 'All-time' : 'Live period';

  const maxHabitBarValue = useMemo(() => {
    const maxOrders = Math.max(
      1,
      ...report.timeline.map((b) => Math.max(b.ordersCount, b.unitsSold))
    );
    return maxOrders;
  }, [report.timeline]);

  const donutSegments = useMemo(() => {
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return report.productStatistics.categories.map((cat, idx) => {
      const fraction =
        report.productStatistics.totalUnitsSold > 0
          ? cat.unitsSold / report.productStatistics.totalUnitsSold
          : 0;
      const dashLength = fraction * circumference;
      const segment = {
        ...cat,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
        radius,
        circumference,
        dashArray: `${dashLength} ${Math.max(0, circumference - dashLength)}`,
        dashOffset: -offset,
      };
      offset += dashLength;
      return segment;
    });
  }, [report.productStatistics]);

  const topCities = report.customerGrowthByCity.slice(0, 4);

  return (
    <div data-testid="admin-sales-report-view" className="space-y-8">
      {/* Report Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF] tracking-tight">
            Sales Report
          </h1>
          <p className="text-[13px] text-[#8E8E87] mt-1">{formattedDate}</p>
        </div>

        <div
          role="group"
          aria-label="Report timeframe filter"
          className="inline-flex flex-wrap items-center gap-1.5 p-1 bg-[#141413] border border-[#262624] rounded-xl self-start lg:self-auto"
        >
          {TIMEFRAME_OPTIONS.map((opt) => {
            const active = timeframe === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTimeframe(opt.id)}
                className={`px-3 py-1.5 text-[12px] font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#FF7300] text-[#0D0D0C] font-semibold'
                    : 'text-[#A1A19A] hover:text-[#FFFFFF] hover:bg-[#1C1C1A]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Analytics Bento Grid (Matching Reference Report Structure in ZORVIQUE Theme) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left 8 Columns: 2x2 KPI Cards + Customer Habits Bar Chart */}
        <div className="xl:col-span-8 flex flex-col gap-5">
          {/* 2x2 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 1. Total Sales (Highlighted ZORVIQUE Accent Card) */}
            <div
              data-testid="report-kpi-total-sales"
              className="rounded-2xl bg-gradient-to-br from-[#2A190C] via-[#1B140E] to-[#141413] border border-[#FF7300]/50 p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="w-10 h-10 rounded-xl bg-[#FF7300] text-[#0D0D0C] inline-flex items-center justify-center shrink-0">
                  <Receipt className="w-5 h-5" />
                </span>
                {renderDeltaPill(report.period.totalSales.deltaPct, periodFallback)}
              </div>
              <div>
                <p className="text-[12px] font-medium text-[#D4D4CE]">Total Sales</p>
                <div className="flex items-baseline justify-between gap-3 mt-1">
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF] tabular-nums">
                    {formatPKR(report.period.totalSales.current)}
                  </p>
                  <span className="text-[11px] text-[#A1A19A] text-right">
                    Active revenue
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Total Orders */}
            <div
              data-testid="report-kpi-total-orders"
              className="rounded-2xl bg-[#141413] border border-[#262624] p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="w-10 h-10 rounded-xl bg-[#1F1F1D] text-[#FF9D4D] border border-[#2E2E2A] inline-flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </span>
                {renderDeltaPill(report.period.totalOrders.deltaPct, periodFallback)}
              </div>
              <div>
                <p className="text-[12px] font-medium text-[#A1A19A]">Total Orders</p>
                <div className="flex items-baseline justify-between gap-3 mt-1">
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF] tabular-nums">
                    {report.period.totalOrders.current.toLocaleString('en-PK')}
                  </p>
                  <span className="text-[11px] text-[#8E8E87] text-right">
                    All placed orders
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Unique Customers (Real buyers only) */}
            <div
              data-testid="report-kpi-customers"
              className="rounded-2xl bg-[#141413] border border-[#262624] p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="w-10 h-10 rounded-xl bg-[#1F1F1D] text-[#D4D4CE] border border-[#2E2E2A] inline-flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </span>
                {renderDeltaPill(report.period.uniqueCustomers.deltaPct, periodFallback)}
              </div>
              <div>
                <p className="text-[12px] font-medium text-[#A1A19A]">Unique Customers</p>
                <div className="flex items-baseline justify-between gap-3 mt-1">
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF] tabular-nums">
                    {report.period.uniqueCustomers.current.toLocaleString('en-PK')}
                  </p>
                  <span className="text-[11px] text-[#8E8E87] text-right">
                    Verified order buyers
                  </span>
                </div>
              </div>
            </div>

            {/* 4. Total Products Sold */}
            <div
              data-testid="report-kpi-products-sold"
              className="rounded-2xl bg-[#141413] border border-[#262624] p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="w-10 h-10 rounded-xl bg-[#1F1F1D] text-[#FF9D4D] border border-[#2E2E2A] inline-flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </span>
                {renderDeltaPill(report.period.totalProductsSold.deltaPct, periodFallback)}
              </div>
              <div>
                <p className="text-[12px] font-medium text-[#A1A19A]">Total Products Sold</p>
                <div className="flex items-baseline justify-between gap-3 mt-1">
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF] tabular-nums">
                    {report.period.totalProductsSold.current.toLocaleString('en-PK')}
                  </p>
                  <span className="text-[11px] text-[#8E8E87] text-right">
                    Active units ordered
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Customer Habits & Order Flow Chart */}
          <div
            data-testid="report-customer-habits"
            className="rounded-2xl bg-[#141413] border border-[#262624] p-6 space-y-5 flex-1 flex flex-col justify-between"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                  Customer Habits
                </h2>
                <p className="text-[12px] text-[#8E8E87] mt-0.5">
                  Live order activity &amp; units purchased over time
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-mono text-[#A1A19A]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F5F5F2]" />
                  <span>Orders</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF7300]" />
                  <span>Units Sold</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div className="h-52 flex items-end justify-between gap-2 sm:gap-4 pt-6 border-b border-[#242422] pb-2">
                {report.timeline.map((bucket) => {
                  const ordersHeightPct =
                    bucket.ordersCount > 0
                      ? Math.max(10, Math.round((bucket.ordersCount / maxHabitBarValue) * 100))
                      : 4;
                  const unitsHeightPct =
                    bucket.unitsSold > 0
                      ? Math.max(10, Math.round((bucket.unitsSold / maxHabitBarValue) * 100))
                      : 4;
                  const isHovered = hoveredBucketKey === bucket.key;

                  return (
                    <div
                      key={bucket.key}
                      onMouseEnter={() => setHoveredBucketKey(bucket.key)}
                      onMouseLeave={() => setHoveredBucketKey(null)}
                      className="relative flex-1 h-full flex flex-col justify-end items-center group"
                    >
                      {isHovered && (
                        <div className="absolute -top-2 z-20 px-2.5 py-1.5 rounded-lg bg-[#1F1F1D] border border-[#383834] shadow-lg text-[10px] font-mono text-[#FFFFFF] whitespace-nowrap pointer-events-none">
                          <p className="font-bold text-[#FF9D4D]">{bucket.label}</p>
                          <p>{bucket.ordersCount} orders · {bucket.unitsSold} units</p>
                          <p>{formatPKR(bucket.revenuePkr)}</p>
                        </div>
                      )}

                      <div className="w-full h-full flex items-end justify-center gap-1.5 px-1">
                        <div
                          title={`${bucket.label}: ${bucket.ordersCount} orders`}
                          style={{ height: `${ordersHeightPct}%` }}
                          className={`w-3 sm:w-4 rounded-t-full transition-all duration-300 ${
                            bucket.ordersCount > 0 ? 'bg-[#F5F5F2]' : 'bg-[#262624]'
                          }`}
                        />
                        <div
                          title={`${bucket.label}: ${bucket.unitsSold} units sold`}
                          style={{ height: `${unitsHeightPct}%` }}
                          className={`w-3 sm:w-4 rounded-t-full transition-all duration-300 ${
                            bucket.unitsSold > 0 ? 'bg-[#FF7300]' : 'bg-[#2A2017]'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 sm:gap-4 px-1">
                {report.timeline.map((bucket) => (
                  <div key={`${bucket.key}-lbl`} className="flex-1 text-center">
                    <p className="text-[11px] font-mono text-[#A1A19A] truncate">
                      {bucket.label}
                    </p>
                    <p className="text-[10px] font-mono text-[#6E6E68] tabular-nums">
                      {bucket.ordersCount}/{bucket.unitsSold}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Columns: Product Statistic Donut + Top Products + Customer Growth by City */}
        <div className="xl:col-span-4 flex flex-col gap-5">
          {/* Product Statistic Card */}
          <div
            data-testid="report-product-statistic"
            className="rounded-2xl bg-[#141413] border border-[#262624] p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                  Product Statistic
                </h2>
                <p className="text-[12px] text-[#8E8E87] mt-0.5">
                  Real product &amp; category sales
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A] text-[11px] font-mono text-[#D4D4CE] tabular-nums">
                {report.productStatistics.totalUnitsSold} sold
              </span>
            </div>

            {report.productStatistics.categories.length === 0 ? (
              <div className="py-8 text-center space-y-2 border border-dashed border-[#262624] rounded-xl">
                <TrendingUp className="w-6 h-6 text-[#6E6E68] mx-auto" />
                <p className="text-[13px] font-medium text-[#D4D4CE]">
                  No sales recorded in this period
                </p>
                <p className="text-[11px] text-[#8E8E87]">
                  Switch to All Time or wait for new customer orders.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-center py-1">
                  <div className="relative w-36 h-36 flex items-center justify-center">
                    <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                      <circle
                        cx="70"
                        cy="70"
                        r="56"
                        fill="none"
                        stroke="#242422"
                        strokeWidth="18"
                      />
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.category}
                          cx="70"
                          cy="70"
                          r={seg.radius}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="18"
                          strokeDasharray={seg.dashArray}
                          strokeDashoffset={seg.dashOffset}
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="font-display text-xl font-bold text-[#FFFFFF] tabular-nums leading-none">
                        {report.productStatistics.totalUnitsSold}
                      </span>
                      <span className="text-[10px] font-mono text-[#8E8E87] mt-1">
                        Units Sold
                      </span>
                    </div>
                  </div>
                </div>

                {/* Category Rows */}
                <div className="space-y-2.5">
                  {donutSegments.map((seg) => (
                    <div
                      key={`${seg.category}-row`}
                      className="flex items-center justify-between gap-2 text-[12px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="text-[#F5F5F2] font-medium truncate">
                          {seg.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                        <span className="text-[#FFFFFF] font-semibold">
                          {seg.unitsSold}
                        </span>
                        <span className="text-[#8E8E87] text-[11px]">
                          ({seg.sharePct}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Top Selling Individual Products */}
                {report.productStatistics.topProducts.length > 0 && (
                  <div className="pt-3 border-t border-[#242422] space-y-2">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-[#8E8E87]">
                      Top Selling Products
                    </p>
                    {report.productStatistics.topProducts.slice(0, 4).map((prod) => (
                      <div
                        key={prod.productId}
                        className="flex items-center justify-between gap-2 text-[12px]"
                      >
                        <span className="text-[#D4D4CE] truncate flex-1">
                          {prod.productName}
                        </span>
                        <span className="font-mono text-[11px] text-[#FF9D4D] shrink-0 tabular-nums">
                          {prod.unitsSold}u · {formatPKR(prod.revenuePkr)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Customer Growth by Real City / Location */}
          <div
            data-testid="report-customer-growth"
            className="rounded-2xl bg-[#141413] border border-[#262624] p-6 space-y-4 flex-1"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                  Customer Growth
                </h2>
                <p className="text-[12px] text-[#8E8E87] mt-0.5">
                  Real buyer distribution by city
                </p>
              </div>
              <MapPin className="w-4 h-4 text-[#FF7300] shrink-0" />
            </div>

            {topCities.length === 0 ? (
              <p className="text-[12px] text-[#8E8E87] py-4">
                No customer city orders recorded in this period yet.
              </p>
            ) : (
              <div className="space-y-4">
                {/* Visual Share Circles (Top 3 Real Cities) */}
                <div className="flex items-center gap-2.5 flex-wrap">
                  {topCities.slice(0, 3).map((c, idx) => (
                    <div
                      key={`${c.city}-bubble`}
                      title={`${c.city}: ${c.sharePct}%`}
                      className={`rounded-full px-1.5 flex flex-col items-center justify-center text-center border font-mono tabular-nums ${
                        idx === 0
                          ? 'w-20 h-20 bg-[#FF7300] text-[#0D0D0C] border-[#FF9D4D] font-bold'
                          : idx === 1
                            ? 'w-[68px] h-[68px] bg-[#271B10] text-[#FF9D4D] border-[#4D3016] font-semibold'
                            : 'w-[64px] h-[64px] bg-[#1C1C1A] text-[#D4D4CE] border-[#2E2E2A]'
                      }`}
                    >
                      <span className="text-[13px] leading-none">{c.sharePct}%</span>
                      <span className="text-[9px] leading-tight mt-1 max-w-full truncate">
                        {c.city}
                      </span>
                    </div>
                  ))}
                </div>

                {/* City Breakdown Bars */}
                <div className="space-y-2.5">
                  {topCities.map((c) => (
                    <div key={c.city} className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="text-[#F5F5F2] font-medium truncate">
                          {c.city}
                        </span>
                        <span className="font-mono text-[11px] text-[#A1A19A] tabular-nums">
                          {c.customersCount} buyer{c.customersCount === 1 ? '' : 's'} ·{' '}
                          {c.ordersCount} order{c.ordersCount === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#242422] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#FF7300] transition-all duration-300"
                          style={{ width: `${Math.max(4, c.sharePct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Scroll-Down Section: Cumulative Lifetime Store Ledger & Order Status Breakdown */}
      <section
        data-testid="report-status-notes"
        aria-label="Lifetime Store Sales and Order Status Breakdown"
        className="space-y-4 pt-2 border-t border-[#242422]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#FFFFFF]">
              Cumulative Order Status Breakdown
            </h2>
            <p className="text-[12px] text-[#8E8E87] mt-0.5">
              Persistent all-time totals across the store — every new, pending, dispatched, delivered, and cancelled order
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[12px] font-mono tabular-nums">
            <span className="px-3 py-1.5 rounded-xl bg-[#141413] border border-[#262624] text-[#FFFFFF]">
              All-Time Sales:{' '}
              <strong className="text-[#FF9D4D]">{formatPKR(report.lifetime.totalSalesPkr)}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-[#141413] border border-[#262624] text-[#FFFFFF]">
              All-Time Orders: <strong>{report.lifetime.totalOrders}</strong>
            </span>
          </div>
        </div>

        {/* Status Note Cards: New, Pending, Dispatched, Delivered, Cancelled */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {report.statusNotes.map((note) => (
            <button
              key={note.status}
              type="button"
              data-testid={`report-status-note-${note.status.toLowerCase()}`}
              onClick={() => onOpenOrdersWithFilter(note.filterValue)}
              className="text-left rounded-2xl bg-[#141413] border border-[#262624] hover:border-[#FF7300]/70 p-4 space-y-3 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="w-8 h-8 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] inline-flex items-center justify-center shrink-0">
                  {getStatusNoteIcon(note.status)}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#6E6E68] group-hover:text-[#FF7300] transition-colors" />
              </div>

              <div>
                <p className="text-[12px] font-semibold text-[#FFFFFF]">{note.label}</p>
                <p className="font-display text-2xl font-bold text-[#FFFFFF] tabular-nums mt-1">
                  {note.count}
                </p>
                <p className="text-[11px] font-mono text-[#FF9D4D] tabular-nums mt-0.5">
                  {formatPKR(note.amountPkr)}
                </p>
              </div>

              <p className="text-[11px] text-[#8E8E87] leading-snug">{note.description}</p>
            </button>
          ))}
        </div>

        {/* Inventory Health Valuation & Payment Method Mix */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div
            data-testid="report-inventory-health"
            className="lg:col-span-7 rounded-2xl bg-[#141413] border border-[#262624] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-[#FF7300]" />
                <h3 className="font-display text-[15px] font-bold text-[#FFFFFF]">
                  Inventory Valuation &amp; Stock Health
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[#FF9D4D]">
                {inventoryHealth.activeSkus} Active · {inventoryHealth.totalUnits} Units
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-[#1A1A18] border border-[#242422]">
                <p className="text-[11px] text-[#8E8E87]">Retail Stock Value</p>
                <p className="font-mono text-[15px] font-bold text-[#FFFFFF] tabular-nums mt-0.5">
                  {formatPKR(inventoryHealth.totalStockValuePkr)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#1A1A18] border border-[#242422]">
                <p className="text-[11px] text-[#8E8E87]">Low Stock (&lt;5)</p>
                <p className="font-mono text-[15px] font-bold text-[#FCD34D] tabular-nums mt-0.5">
                  {inventoryHealth.lowStockCount} SKUs
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#1A1A18] border border-[#242422]">
                <p className="text-[11px] text-[#8E8E87]">Out of Stock</p>
                <p className="font-mono text-[15px] font-bold text-[#FCA5A5] tabular-nums mt-0.5">
                  {inventoryHealth.outOfStockCount} SKUs
                </p>
              </div>
            </div>

            {inventoryHealth.lowStockProducts.length === 0 ? (
              <p className="text-[12px] text-[#6EE7B7]">
                All active SKUs have healthy stock depth above alert threshold.
              </p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {inventoryHealth.lowStockProducts.map((risk) => (
                  <div
                    key={risk.productId}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#1A1A18] border border-[#242422] text-[12px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          risk.status === 'out' ? 'text-[#FCA5A5]' : 'text-[#FCD34D]'
                        }`}
                      />
                      <span className="font-medium text-[#FFFFFF] truncate">
                        {risk.productName}
                      </span>
                      <span className="text-[11px] text-[#8E8E87] shrink-0">
                        {risk.category}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        risk.status === 'out'
                          ? 'bg-[#3B1816] text-[#FCA5A5]'
                          : 'bg-[#33240C] text-[#FCD34D]'
                      }`}
                    >
                      {risk.totalStock === 0 ? 'Out of Stock' : `${risk.totalStock} left`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div
            data-testid="report-payment-mix"
            className="lg:col-span-5 rounded-2xl bg-[#141413] border border-[#262624] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#FF7300]" />
                <h3 className="font-display text-[15px] font-bold text-[#FFFFFF]">
                  COD vs Digital Payment Mix
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[#8E8E87]">Active orders</span>
            </div>

            {inventoryHealth.paymentMix.codOrders === 0 &&
            inventoryHealth.paymentMix.digitalOrders === 0 ? (
              <p className="text-[12px] text-[#8E8E87]">
                Payment breakdown updates as COD, JazzCash, and Easypaisa orders arrive.
              </p>
            ) : (
              <div className="space-y-3.5">
                {[
                  {
                    method: 'Cash on Delivery (COD)',
                    ordersCount: inventoryHealth.paymentMix.codOrders,
                    sharePct: inventoryHealth.paymentMix.codSharePct,
                  },
                  {
                    method: 'Digital (JazzCash / Easypaisa)',
                    ordersCount: inventoryHealth.paymentMix.digitalOrders,
                    sharePct: inventoryHealth.paymentMix.digitalSharePct,
                  },
                ].map((pm) => (
                  <div key={pm.method} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-[#FFFFFF]">
                        {pm.method}{' '}
                        <span className="text-[#8E8E87] font-mono font-normal">
                          ({pm.ordersCount})
                        </span>
                      </span>
                      <span className="font-mono text-[#D4D4CE] tabular-nums">
                        {pm.sharePct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#1F1F1D] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#FF7300] transition-all"
                        style={{ width: `${Math.min(100, pm.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live Orders Ledger */}
        <div className="rounded-2xl bg-[#141413] border border-[#262624] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#242422] flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-[15px] font-bold text-[#FFFFFF]">
                Recent Orders Note &amp; Activity Log
              </h3>
              <p className="text-[11px] text-[#8E8E87]">
                Live orders stored in database ({report.recentOrders.length} cumulative)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenOrdersWithFilter('All')}
              className="px-3.5 py-1.5 rounded-full text-[12px] font-medium bg-[#1C1C1A] text-[#F5F5F2] border border-[#2D2D2A] hover:border-[#FF7300] transition-colors"
            >
              Open Full Orders
            </button>
          </div>

          {report.recentOrders.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#8E8E87]">
              No orders recorded yet. Every customer checkout appears here automatically.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#242422] text-[11px] font-mono uppercase text-[#8E8E87]">
                    <th className="py-3 px-5">Order #</th>
                    <th className="py-3 px-4">Customer &amp; City</th>
                    <th className="py-3 px-4">Items</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242422] text-[13px]">
                  {report.recentOrders.slice(0, 8).map((ord) => {
                    const unitsCount = (ord.items || []).reduce(
                      (sum, item) => sum + (Number(item.quantity) || 0),
                      0
                    );
                    return (
                      <tr key={ord.id} className="hover:bg-[#1A1A18]">
                        <td className="py-3 px-5 font-mono font-semibold text-[#FFFFFF]">
                          <button
                            type="button"
                            onClick={() => onSelectOrder(ord)}
                            className="hover:text-[#FF9D4D] underline underline-offset-4 decoration-[#44443F]"
                          >
                            {ord.orderNumber || ord.id}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#FFFFFF]">
                            {ord.customer?.fullName}
                          </p>
                          <p className="text-[11px] text-[#8E8E87]">
                            {ord.customer?.city || 'Pakistan'} ·{' '}
                            {new Date(ord.createdAt).toLocaleDateString('en-PK', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-mono text-[12px] text-[#D4D4CE] tabular-nums">
                          {unitsCount} unit{unitsCount === 1 ? '' : 's'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${getStatusBadgeClasses(
                              ord.status
                            )}`}
                          >
                            {ord.status}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right font-mono font-semibold text-[#FFFFFF] tabular-nums">
                          {formatPKR(ord.totalPkr)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
