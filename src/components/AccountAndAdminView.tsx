import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Package, RefreshCw, Search, Truck } from 'lucide-react';
import { formatPKR } from '../lib/commerce';
import { OrderRecord, OrderStatus } from '../lib/types';

interface AccountAndAdminViewProps {
  orders: OrderRecord[];
  onOrdersSynced?: (orders: OrderRecord[]) => void;
  onBackHome: () => void;
}

const DISPATCH_STAGES: { status: OrderStatus; label: string; caption: string }[] = [
  { status: 'Pending', label: 'Order Received', caption: 'Queued at Lahore studio' },
  { status: 'Confirmed', label: 'Confirmed', caption: 'QC & packed in small batch' },
  { status: 'Dispatched', label: 'Dispatched', caption: 'Handed to Leopards / TCS' },
  { status: 'Delivered', label: 'Delivered', caption: 'Received by customer' },
];

export const AccountAndAdminView: React.FC<AccountAndAdminViewProps> = ({
  orders,
  onOrdersSynced,
  onBackHome,
}) => {
  const [liveOrders, setLiveOrders] = useState<OrderRecord[]>(orders);
  const [orderLookup, setOrderLookup] = useState('');
  const [trackedOrderId, setTrackedOrderId] = useState<string>('');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setLiveOrders(orders);
  }, [orders]);

  const fetchLatestOrders = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/orders');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.orders)) {
          setLiveOrders(data.orders);
          onOrdersSynced?.(data.orders);
        }
      }
    } catch {
      // Keep last known order records
    } finally {
      setSyncing(false);
    }
  }, [onOrdersSynced]);

  useEffect(() => {
    void fetchLatestOrders();
    const interval = window.setInterval(() => {
      void fetchLatestOrders();
    }, 8000);
    return () => window.clearInterval(interval);
  }, [fetchLatestOrders]);

  const filteredOrders = useMemo(() => {
    const q = orderLookup.trim().toLowerCase();
    if (!q) return liveOrders;
    return liveOrders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        o.customer.fullName.toLowerCase().includes(q) ||
        o.customer.phone.includes(q)
    );
  }, [liveOrders, orderLookup]);

  const activeTrackedOrder = useMemo(() => {
    const target = (trackedOrderId || orderLookup).trim().toLowerCase();
    if (!target) return null;
    return (
      liveOrders.find(
        (o) =>
          o.orderNumber.toLowerCase() === target ||
          o.id.toLowerCase() === target
      ) ||
      filteredOrders[0] ||
      null
    );
  }, [trackedOrderId, orderLookup, liveOrders, filteredOrders]);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTrackedOrderId(orderLookup.trim());
    void fetchLatestOrders();
  };

  return (
    <section
      aria-label="ZORVIQUE Order Tracking"
      className="w-full min-h-[75vh] bg-[#F7F7F5] py-10 md:py-14 px-5 md:px-10"
    >
      <div className="max-w-[1440px] mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E5E5DF]">
          <div>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 text-[13px] font-medium text-[#52524E] hover:text-[#111111] mb-3"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to storefront</span>
            </button>
            <h1 className="font-display text-3xl md:text-4xl font-bold uppercase tracking-tight text-[#111111]">
              ORDER TRACKING
            </h1>
            <p className="text-[14px] text-[#52524E] mt-1">
              Enter your ZORVIQUE Order ID to view real-time dispatch updates across Pakistan.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchLatestOrders()}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-4 py-2 text-[12px] font-semibold text-[#111111] bg-[#FFFFFF] border border-[#DCDCD5] rounded-full hover:border-[#111111] transition-colors self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Refreshing...' : 'Refresh status'}</span>
          </button>
        </div>

        <div className="mt-8 space-y-8">
          {/* Dedicated Order ID Tracker Input */}
          <form
            onSubmit={handleTrackSubmit}
            className="bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
          >
            <div className="relative flex-1">
              <label htmlFor="order-lookup" className="sr-only">
                Enter Order ID
              </label>
              <Search className="w-4 h-4 text-[#6E6E68] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="order-lookup"
                type="search"
                value={orderLookup}
                onChange={(e) => setOrderLookup(e.target.value)}
                placeholder="Enter Order ID (e.g. ZRV-1041) or mobile number..."
                className="w-full pl-11 pr-4 py-3 text-[14px] bg-[#F7F7F5] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-3 rounded-xl bg-[#111111] text-[#F7F7F5] text-[13px] font-semibold hover:bg-[#2A2A27] transition-colors whitespace-nowrap shrink-0"
            >
              Track Order
            </button>
          </form>

          {/* Real-time Selected Order Progress Card */}
          {activeTrackedOrder && (
            <div
              aria-label={`Live tracking for ${activeTrackedOrder.orderNumber}`}
              className="bg-[#FFFFFF] rounded-2xl border border-[#111111]/15 p-6 sm:p-8 space-y-6 shadow-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E5E5DF]">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#6E6E68]">
                    Live Dispatch Status
                  </p>
                  <h2 className="font-mono text-2xl font-bold text-[#111111] mt-0.5">
                    {activeTrackedOrder.orderNumber}
                  </h2>
                  <p className="text-[13px] text-[#52524E] mt-1">
                    {activeTrackedOrder.customer.fullName} · {activeTrackedOrder.customer.city} ·{' '}
                    {activeTrackedOrder.customer.paymentMethod}
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-center">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold bg-[#111111] text-[#F7F7F5] px-4 py-1.5 rounded-full">
                    <Truck className="w-3.5 h-3.5" />
                    <span>{activeTrackedOrder.status}</span>
                  </span>
                </div>
              </div>

              {/* 4-Step Progress Stepper */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                {DISPATCH_STAGES.map((stage, idx) => {
                  const activeStageIdx = DISPATCH_STAGES.findIndex(
                    (s) => s.status === activeTrackedOrder.status
                  );
                  const completed = idx <= activeStageIdx;
                  const current = idx === activeStageIdx;
                  return (
                    <div
                      key={stage.status}
                      className={`p-4 rounded-xl border transition-colors ${
                        current
                          ? 'bg-[#111111] text-[#F7F7F5] border-[#111111]'
                          : completed
                            ? 'bg-[#EFEFEA] text-[#111111] border-[#DCDCD5]'
                            : 'bg-[#F7F7F5] text-[#8E8E87] border-[#E5E5DF]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-[11px] tabular-nums">0{idx + 1}</span>
                        {completed ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 shrink-0 opacity-60" />
                        )}
                      </div>
                      <p className="text-[13px] font-semibold">{stage.label}</p>
                      <p
                        className={`text-[11px] mt-0.5 ${
                          current ? 'text-[#D4D4CD]' : completed ? 'text-[#52524E]' : 'text-[#8E8E87]'
                        }`}
                      >
                        {stage.caption}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-[#E5E5DF] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
                <div className="space-y-1">
                  {activeTrackedOrder.items.map((item) => (
                    <p key={item.key} className="text-[#3D3D38]">
                      The {item.productName} ({item.colorName}, {item.size}) × {item.quantity}
                    </p>
                  ))}
                </div>
                <span className="font-mono text-[15px] font-bold text-[#111111] tabular-nums">
                  Total: {formatPKR(activeTrackedOrder.totalPkr)}
                </span>
              </div>
            </div>
          )}

          {/* Matching / Recent Orders Grid */}
          {filteredOrders.length === 0 ? (
            <div className="py-16 text-center bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF]">
              <Package className="w-8 h-8 text-[#8E8E87] mx-auto mb-3" strokeWidth={1.5} />
              <p className="font-display text-lg font-semibold text-[#111111]">
                No matching orders found
              </p>
              <p className="text-[13px] text-[#6E6E68] mt-1">
                Double-check your Order ID (e.g. ZRV-1041) or contact WhatsApp Helpline.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredOrders.map((order) => (
                <div
                  key={order.id}
                  onClick={() => {
                    setOrderLookup(order.orderNumber);
                    setTrackedOrderId(order.orderNumber);
                  }}
                  className="bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF] hover:border-[#111111]/40 transition-colors p-6 space-y-4 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E5E5DF]">
                    <div>
                      <p className="font-mono text-[14px] font-bold text-[#111111]">
                        {order.orderNumber}
                      </p>
                      <p className="text-[12px] text-[#6E6E68] mt-0.5">
                        {order.customer.fullName} · {order.customer.city}
                      </p>
                    </div>
                    <span className="font-mono text-[12px] font-semibold text-[#111111] bg-[#EFEFEA] px-3 py-1 rounded-md">
                      {order.status}
                    </span>
                  </div>

                  <div className="space-y-2 text-[13px]">
                    {order.items.map((item) => (
                      <div key={item.key} className="flex justify-between">
                        <span className="text-[#3D3D38]">
                          The {item.productName} ({item.colorName}, {item.size}) × {item.quantity}
                        </span>
                        <span className="font-mono tabular-nums text-[#111111]">
                          {formatPKR(item.pricePkr * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[#E5E5DF] flex items-center justify-between text-[13px]">
                    <span className="text-[#6E6E68]">{order.customer.paymentMethod}</span>
                    <span className="font-mono font-bold text-[#111111] tabular-nums">
                      Total: {formatPKR(order.totalPkr)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
