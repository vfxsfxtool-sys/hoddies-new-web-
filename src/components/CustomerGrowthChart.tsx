import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw, TrendingUp, UserCheck, Users } from 'lucide-react';
import { CustomerGrowthAnalytics } from '../lib/types';

interface CustomerGrowthChartProps {
  adminToken: string;
  ordersCount: number;
  refreshSignal?: number;
  onSessionExpired?: () => void;
}

const RANGE_OPTIONS: { id: CustomerGrowthAnalytics['range']; label: string }[] = [
  { id: '30d', label: '30 Days' },
  { id: '6m', label: '6 Months' },
  { id: '12m', label: '12 Months' },
  { id: 'all', label: 'All Time' },
];

export const CustomerGrowthChart: React.FC<CustomerGrowthChartProps> = ({
  adminToken,
  ordersCount,
  refreshSignal = 0,
  onSessionExpired,
}) => {
  const [range, setRange] = useState<CustomerGrowthAnalytics['range']>('6m');
  const [data, setData] = useState<CustomerGrowthAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchGrowth = useCallback(
    async (signal?: AbortSignal) => {
      if (!adminToken) return;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/admin/analytics/customer-growth?range=${encodeURIComponent(range)}`,
          {
            headers: { Authorization: `Bearer ${adminToken}` },
            signal,
          }
        );
        if (res.status === 401) {
          onSessionExpired?.();
          return;
        }
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || 'Failed to load customer growth analytics.');
        }
        if (!signal?.aborted) {
          setData(json as CustomerGrowthAnalytics);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setError(err instanceof Error ? err.message : 'Unable to load customer trends.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [adminToken, range, onSessionExpired]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchGrowth(controller.signal);
    return () => controller.abort();
  }, [fetchGrowth, ordersCount, refreshSignal]);

  const trends = data?.trends || [];

  return (
    <section
      aria-label="Customer Growth Trends"
      data-testid="customer-growth-chart-card"
      className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#271B10] text-[#FF7300] border border-[#4D3016] inline-flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </span>
            <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
              Customer Growth Trends
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase bg-[#0E3323] text-[#6EE7B7] border border-[#065F46]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] animate-pulse" />
              Live
            </span>
          </div>
          <p className="text-[12px] text-[#8E8E87]">
            Real-time unique buyer acquisition, repeat retention, and cumulative customer growth from store orders &amp; accounts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-[#1A1A18] border border-[#2B2B28] rounded-full p-0.5">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1 text-[11px] font-medium rounded-full transition-colors ${
                  range === opt.id
                    ? 'bg-[#FF7300] text-[#0D0D0C] font-semibold'
                    : 'text-[#A1A19A] hover:text-[#FFFFFF]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void fetchGrowth()}
            aria-label="Refresh customer growth chart"
            className="w-8 h-8 rounded-full bg-[#1C1C1A] border border-[#2D2D2A] text-[#A1A19A] hover:text-[#FFFFFF] inline-flex items-center justify-center transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-[#1A1A18] border border-[#262624] px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-[#8E8E87]">Total Unique Customers</p>
            <p className="font-display text-xl font-bold text-[#FFFFFF] tabular-nums mt-0.5">
              {data ? data.totalUniqueCustomers : '—'}
            </p>
          </div>
          <Users className="w-4 h-4 text-[#FF9D4D]" />
        </div>
        <div className="rounded-xl bg-[#1A1A18] border border-[#262624] px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-[#8E8E87]">New Customers (30d)</p>
            <p className="font-display text-xl font-bold text-[#6EE7B7] tabular-nums mt-0.5">
              {data ? `+${data.newCustomersLast30d}` : '—'}
            </p>
          </div>
          <TrendingUp className="w-4 h-4 text-[#6EE7B7]" />
        </div>
        <div className="rounded-xl bg-[#1A1A18] border border-[#262624] px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-[#8E8E87]">Repeat Buyer Rate</p>
            <p className="font-display text-xl font-bold text-[#FFFFFF] tabular-nums mt-0.5">
              {data ? `${data.repeatCustomerRatePct}%` : '—'}
              {data && data.repeatCustomersCount > 0 ? (
                <span className="text-[11px] font-mono text-[#8E8E87] font-normal ml-1.5">
                  ({data.repeatCustomersCount})
                </span>
              ) : null}
            </p>
          </div>
          <UserCheck className="w-4 h-4 text-[#FF7300]" />
        </div>
      </div>

      {error ? (
        <div className="rounded-xl bg-[#3B1816]/60 border border-[#991B1B]/60 p-4 text-[12px] text-[#FCA5A5]">
          {error}
        </div>
      ) : (
        <div className="h-[280px] w-full min-w-0">
          {trends.length === 0 && loading ? (
            <div className="h-full flex items-center justify-center text-[12px] text-[#8E8E87]">
              Loading live customer growth chart...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart
                data={trends}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="zrvCumulativeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF7300" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#FF7300" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="zrvNewCustGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34D399" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#34D399" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#262624" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#8E8E87', fontSize: 11 }}
                  axisLine={{ stroke: '#2B2B28' }}
                  tickLine={false}
                  minTickGap={18}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#8E8E87', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111110',
                    borderColor: '#2E2E2A',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#F5F5F2',
                  }}
                  labelStyle={{ color: '#FFFFFF', fontWeight: 600, marginBottom: 4 }}
                  formatter={(value: unknown, name: unknown) => {
                    const labelMap: Record<string, string> = {
                      cumulativeCustomers: 'Cumulative Customers',
                      newCustomers: 'New Customers',
                    };
                    const key = String(name || '');
                    return [String(value ?? 0), labelMap[key] || key];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeCustomers"
                  name="cumulativeCustomers"
                  stroke="#FF7300"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#zrvCumulativeGrad)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="newCustomers"
                  name="newCustomers"
                  stroke="#34D399"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#zrvNewCustGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#8E8E87]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF7300]" />
            <span>Cumulative Unique Customers</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#34D399]" />
            <span>New Customers per Period</span>
          </span>
        </div>
        {data?.generatedAtIso && (
          <span className="font-mono text-[10px]">
            Updated {new Date(data.generatedAtIso).toLocaleTimeString('en-PK')}
          </span>
        )}
      </div>
    </section>
  );
};
