import React, { useState } from 'react';
import { Ban, CheckCircle2, Clock, MessageCircle, X } from 'lucide-react';
import { buildAdminOrderWhatsAppUrl, formatPKR } from '../lib/commerce';
import { OrderRecord, OrderStatus } from '../lib/types';

interface AdminOrderDetailModalProps {
  order: OrderRecord | null;
  canEditStatus?: boolean;
  onClose: () => void;
  onUpdateStatus: (
    orderId: string,
    status: OrderStatus,
    cancellationReason?: string
  ) => Promise<void>;
}

const ADMIN_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Dispatched',
  'Delivered',
  'Cancelled',
];

export const AdminOrderDetailModal: React.FC<AdminOrderDetailModalProps> = ({
  order,
  canEditStatus = true,
  onClose,
  onUpdateStatus,
}) => {
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>(order?.status || 'Pending');
  const [cancelReason, setCancelReason] = useState('');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (order) {
      setSelectedStatus(order.status);
      setCancelReason(order.cancellationReason || '');
      setError(null);
    }
  }, [order]);

  if (!order) return null;

  const whatsappUrl = buildAdminOrderWhatsAppUrl(order.customer.phone, order.orderNumber);

  const handleApplyStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUpdating(true);
    try {
      await onUpdateStatus(
        order.id,
        selectedStatus,
        selectedStatus === 'Cancelled' ? cancelReason.trim() : undefined
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order status.');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="adm-order-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl bg-[#141413] text-[#F5F5F2] rounded-2xl border border-[#2D2D2A] shadow-2xl p-6 sm:p-7 space-y-5 my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close order details"
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#1C1C1A] border border-[#2D2D2A] text-[#A1A19A] hover:text-[#FFFFFF] inline-flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-wrap items-start justify-between gap-3 pr-8 pb-4 border-b border-[#242422]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#8E8E87]">
              Order Details · {new Date(order.createdAt).toLocaleString('en-PK')}
            </p>
            <h2 id="adm-order-detail-title" className="font-mono text-2xl font-bold text-[#FFFFFF] mt-0.5">
              {order.orderNumber}
            </h2>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-mono font-semibold ${
              order.status === 'Cancelled'
                ? 'bg-[#3B1816] text-[#FCA5A5] border border-[#991B1B]/60'
                : 'bg-[#271B10] text-[#FF9D4D] border border-[#FF7300]/40'
            }`}
          >
            {order.status}
          </span>
        </div>

        {/* Customer & WhatsApp */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#1A1A18] rounded-xl border border-[#262624] p-4 text-[13px]">
          <div className="space-y-1">
            <p className="text-[11px] uppercase font-mono text-[#8E8E87]">Customer</p>
            <p className="font-semibold text-[#FFFFFF]">{order.customer.fullName}</p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="font-mono text-[#D4D4CE]">{order.customer.phone}</span>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Message ${order.customer.fullName} on WhatsApp for ${order.orderNumber}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-[#25D366] text-[#0B1410] hover:bg-[#20BD5A] transition-colors"
              >
                <MessageCircle className="w-3 h-3" />
                <span>WhatsApp</span>
              </a>
            </div>
            <p className="text-[12px] text-[#A1A19A]">{order.customer.email}</p>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] uppercase font-mono text-[#8E8E87]">Delivery &amp; Payment</p>
            <p className="text-[#FFFFFF]">
              {order.customer.city} · {order.customer.postalCode}
            </p>
            <p className="text-[12px] text-[#D4D4CE]">{order.customer.address}</p>
            <p className="text-[12px] text-[#FF9D4D] font-mono">
              {order.customer.paymentMethod}
              {order.promoCode ? ` · Promo ${order.promoCode}` : ''}
            </p>
          </div>
        </div>

        {/* Items */}
        <div className="space-y-2">
          <p className="text-[11px] uppercase font-mono text-[#8E8E87]">Line Items</p>
          <div className="rounded-xl border border-[#262624] divide-y divide-[#242422] bg-[#1A1A18]">
            {order.items.map((item) => (
              <div key={item.key} className="px-4 py-2.5 flex items-center justify-between gap-3 text-[13px]">
                <div>
                  <p className="font-medium text-[#FFFFFF]">
                    The {item.productName} × {item.quantity}
                  </p>
                  <p className="text-[11px] text-[#8E8E87]">
                    {item.colorName} · Size {item.size}
                    {item.sku ? ` · SKU ${item.sku}` : ''}
                  </p>
                </div>
                <span className="font-mono text-[#FFFFFF] tabular-nums">
                  {formatPKR(item.pricePkr * item.quantity)}
                </span>
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-[#1A1A18] border border-[#262624] p-3.5 space-y-1.5 text-[12px] text-[#A1A19A]">
            <div className="flex justify-between">
              <span>Original Subtotal</span>
              <span className="font-mono tabular-nums text-[#F5F5F2]">
                {formatPKR(order.subtotalPkr)}
              </span>
            </div>
            {order.discountPkr && order.discountPkr > 0 ? (
              <>
                <div className="flex justify-between text-[#6EE7B7]">
                  <span>
                    {order.discountType === 'fixed'
                      ? `Cart Reward (${order.rewardSnapshot?.discountTitle || 'Discount'})`
                      : order.discountType === 'threshold'
                        ? `Cart Reward${order.discountPct ? ` (${order.discountPct}% OFF)` : ''}`
                        : `Promo${order.promoCode ? ` (${order.promoCode})` : ''}${
                            order.discountPct ? ` · ${order.discountPct}%` : ''
                          }`}
                  </span>
                  <span className="font-mono tabular-nums">
                    −{formatPKR(order.discountPkr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Discounted Subtotal</span>
                  <span className="font-mono tabular-nums text-[#F5F5F2]">
                    {formatPKR(
                      order.discountedSubtotalPkr ??
                        Math.max(0, order.subtotalPkr - order.discountPkr)
                    )}
                  </span>
                </div>
              </>
            ) : null}
            <div className="flex justify-between">
              <span>Shipping</span>
              <span className="font-mono tabular-nums text-[#F5F5F2]">
                {order.shippingPkr === 0 ? 'FREE' : formatPKR(order.shippingPkr)}
              </span>
            </div>
            <div className="flex justify-between text-[15px] font-bold text-[#FFFFFF] pt-2 border-t border-[#262624]">
              <span>Final Total</span>
              <span className="font-mono tabular-nums">{formatPKR(order.totalPkr)}</span>
            </div>
          </div>
        </div>

        {/* Cancellation Details */}
        {order.status === 'Cancelled' && (
          <div className="rounded-xl bg-[#3B1816]/60 border border-[#991B1B]/60 p-4 space-y-1 text-[12px]">
            <div className="flex items-center gap-2 font-semibold text-[#FCA5A5]">
              <Ban className="w-4 h-4" />
              <span>
                Cancelled {order.cancelledBy ? `by ${order.cancelledBy}` : ''}
                {order.cancelledAt
                  ? ` on ${new Date(order.cancelledAt).toLocaleString('en-PK')}`
                  : ''}
              </span>
            </div>
            {order.cancellationReason && (
              <p className="text-[#FDE68A]">Reason: {order.cancellationReason}</p>
            )}
            <p className="text-[#D4D4CE]">
              Stock restoration: {order.stockRestored ? 'Completed (restored once)' : 'Pending'}
            </p>
          </div>
        )}

        {/* Status History */}
        {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] uppercase font-mono text-[#8E8E87]">Status History</p>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {order.statusHistory.map((entry, idx) => (
                <div
                  key={`${entry.status}-${entry.at}-${idx}`}
                  className="flex items-center justify-between gap-2 text-[12px] px-3 py-1.5 rounded-lg bg-[#1A1A18] border border-[#242422]"
                >
                  <div className="flex items-center gap-2">
                    {entry.status === 'Cancelled' ? (
                      <Ban className="w-3.5 h-3.5 text-[#FCA5A5]" />
                    ) : entry.status === 'Delivered' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#6EE7B7]" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-[#FF9D4D]" />
                    )}
                    <span className="font-medium text-[#FFFFFF]">{entry.status}</span>
                    <span className="text-[#8E8E87]">({entry.actor})</span>
                    {entry.note && <span className="text-[#A1A19A]">· {entry.note}</span>}
                  </div>
                  <span className="font-mono text-[11px] text-[#8E8E87]">
                    {new Date(entry.at).toLocaleString('en-PK')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Update Status Form (Owner Only) */}
        {!canEditStatus ? (
          <div className="pt-4 border-t border-[#242422] text-[12px] text-[#A1A19A]">
            View-only order access: Managers can inspect order details and customer contact info. Only the Store Owner can modify or cancel order statuses.
          </div>
        ) : (
          order.status !== 'Cancelled' && (
            <form
              onSubmit={handleApplyStatus}
              className="pt-4 border-t border-[#242422] space-y-3"
            >
            {error && (
              <p role="alert" className="text-[12px] text-[#FCA5A5]">
                {error}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="sm:w-44">
                <label htmlFor="modal-order-status" className="block text-[11px] text-[#8E8E87] mb-1">
                  Update Status
                </label>
                <select
                  id="modal-order-status"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value as OrderStatus)}
                  className="w-full px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                >
                  {ADMIN_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              {selectedStatus === 'Cancelled' && (
                <div className="flex-1">
                  <label htmlFor="modal-cancel-reason" className="block text-[11px] text-[#8E8E87] mb-1">
                    Cancellation Reason
                  </label>
                  <input
                    id="modal-cancel-reason"
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Reason (e.g. customer requested via WhatsApp)"
                    className="w-full px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                  />
                </div>
              )}
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={updating || selectedStatus === order.status}
                  className="px-5 py-2 text-[12px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] disabled:opacity-40 transition-colors"
                >
                  {updating ? 'Updating...' : 'Apply Status'}
                </button>
              </div>
            </div>
          </form>
          )
        )}
      </div>
    </div>
  );
};
