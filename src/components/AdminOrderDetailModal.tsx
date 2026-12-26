import React, { useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  MessageCircle,
  UserCheck,
  X,
} from 'lucide-react';
import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import {
  buildAdminOrderWhatsAppUrl,
  formatPKR,
  renderOrderWhatsAppMessage,
} from '../lib/commerce';
import { OrderRecord, OrderStatus, StoreSettings } from '../lib/types';

interface AdminOrderDetailModalProps {
  order: OrderRecord | null;
  settings?: StoreSettings;
  teamAssigneeOptions?: string[];
  canEditStatus?: boolean;
  onClose: () => void;
  onUpdateStatus: (
    orderId: string,
    status: OrderStatus,
    cancellationReason?: string
  ) => Promise<void>;
  onUpdateWorkflow?: (
    orderId: string,
    updates: { assignedTo?: string; internalNote?: string }
  ) => Promise<OrderRecord | void>;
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
  settings = DEFAULT_STORE_SETTINGS,
  teamAssigneeOptions = [],
  canEditStatus = true,
  onClose,
  onUpdateStatus,
  onUpdateWorkflow,
}) => {
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>(order?.status || 'Pending');
  const [cancelReason, setCancelReason] = useState('');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [whatsappTemplateStatus, setWhatsappTemplateStatus] = useState<OrderStatus>(
    order?.status || 'Pending'
  );
  const [customWhatsappMessage, setCustomWhatsappMessage] = useState('');
  const [copiedWhatsapp, setCopiedWhatsapp] = useState(false);

  const [assignedTo, setAssignedTo] = useState(order?.assignedTo || '');
  const [internalNote, setInternalNote] = useState(order?.internalNote || '');
  const [savingWorkflow, setSavingWorkflow] = useState(false);
  const [workflowSaved, setWorkflowSaved] = useState(false);

  React.useEffect(() => {
    if (order) {
      setSelectedStatus(order.status);
      setCancelReason(order.cancellationReason || '');
      setWhatsappTemplateStatus(order.status);
      setCustomWhatsappMessage(renderOrderWhatsAppMessage(order, settings, order.status));
      setAssignedTo(order.assignedTo || '');
      setInternalNote(order.internalNote || '');
      setCopiedWhatsapp(false);
      setWorkflowSaved(false);
      setError(null);
    }
  }, [order, settings]);

  if (!order) return null;

  const activeMessage =
    customWhatsappMessage ||
    renderOrderWhatsAppMessage(order, settings, whatsappTemplateStatus);
  const whatsappUrl = buildAdminOrderWhatsAppUrl(
    order.customer.phone,
    order.orderNumber,
    activeMessage
  );

  const assigneeChoices = Array.from(
    new Set(
      ['Store Owner', ...teamAssigneeOptions, order.assignedTo || '']
        .map((v) => v.trim())
        .filter(Boolean)
    )
  );

  const handleSelectWhatsappStatus = (nextStatus: OrderStatus) => {
    setWhatsappTemplateStatus(nextStatus);
    setCustomWhatsappMessage(renderOrderWhatsAppMessage(order, settings, nextStatus));
    setCopiedWhatsapp(false);
  };

  const handleCopyWhatsappMessage = async () => {
    try {
      await navigator.clipboard.writeText(activeMessage);
      setCopiedWhatsapp(true);
      window.setTimeout(() => setCopiedWhatsapp(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSaveWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateWorkflow) return;
    setError(null);
    setWorkflowSaved(false);
    setSavingWorkflow(true);
    try {
      await onUpdateWorkflow(order.id, {
        assignedTo: assignedTo.trim(),
        internalNote: internalNote.trim(),
      });
      setWorkflowSaved(true);
      window.setTimeout(() => setWorkflowSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save workflow notes.');
    } finally {
      setSavingWorkflow(false);
    }
  };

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

        {/* Automated WhatsApp Order Update Template */}
        <div
          data-testid="order-whatsapp-template-box"
          className="rounded-xl bg-[#1A1A18] border border-[#262624] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-[#25D366]" />
              <span className="text-[12px] font-semibold text-[#FFFFFF]">
                WhatsApp Order Message Template
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {ADMIN_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleSelectWhatsappStatus(st)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-mono transition-colors ${
                    whatsappTemplateStatus === st
                      ? 'bg-[#FF7300] text-[#0D0D0C] font-bold'
                      : 'bg-[#141413] text-[#A1A19A] border border-[#2D2D2A] hover:text-[#FFFFFF]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={2}
            aria-label="WhatsApp order message preview"
            value={customWhatsappMessage}
            onChange={(e) => setCustomWhatsappMessage(e.target.value)}
            className="w-full px-3 py-2 text-[12px] bg-[#141413] border border-[#2D2D2A] rounded-xl text-[#F5F5F2] focus:outline-none focus:border-[#FF7300]"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleCopyWhatsappMessage}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-semibold bg-[#1C1C1A] text-[#D4D4CE] border border-[#2D2D2A] hover:text-[#FFFFFF]"
            >
              {copiedWhatsapp ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  <span>Copied Message</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Message</span>
                </>
              )}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[11px] font-bold bg-[#25D366] text-[#0B1410] hover:bg-[#20BD5A] transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Send WhatsApp Update</span>
            </a>
          </div>
        </div>

        {/* Team Workflow Assignment & Internal Dispatch Note */}
        {onUpdateWorkflow && (
          <form
            onSubmit={handleSaveWorkflow}
            data-testid="order-team-workflow-box"
            className="rounded-xl bg-[#1A1A18] border border-[#262624] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#FF7300]" />
                <span className="text-[12px] font-semibold text-[#FFFFFF]">
                  Team Workflow &amp; Dispatch Note
                </span>
              </div>
              {workflowSaved && (
                <span className="text-[11px] font-mono text-[#6EE7B7]">Saved</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-4">
                <label
                  htmlFor="modal-order-assignee"
                  className="block text-[10px] font-mono uppercase text-[#8E8E87] mb-1"
                >
                  Assigned Handler
                </label>
                <div className="relative">
                  <select
                    id="modal-order-assignee"
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="w-full px-3 py-2 text-[12px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                  >
                    <option value="">Unassigned</option>
                    {assigneeChoices.map((person) => (
                      <option key={person} value={person}>
                        {person}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="sm:col-span-6">
                <label
                  htmlFor="modal-order-internal-note"
                  className="block text-[10px] font-mono uppercase text-[#8E8E87] mb-1"
                >
                  Internal Dispatch Note (Admin Only)
                </label>
                <input
                  id="modal-order-internal-note"
                  type="text"
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                  placeholder="e.g. Call before rider dispatch, gift wrap requested"
                  className="w-full px-3 py-2 text-[12px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] placeholder:text-[#6E6E68]"
                />
              </div>
              <div className="sm:col-span-2 flex items-end">
                <button
                  type="submit"
                  disabled={savingWorkflow}
                  className="w-full py-2 px-3 text-[11px] font-bold rounded-lg bg-[#1C1C1A] border border-[#2D2D2A] text-[#FFFFFF] hover:border-[#FF7300] disabled:opacity-50 inline-flex items-center justify-center gap-1"
                >
                  <UserCheck className="w-3.5 h-3.5 text-[#FF7300]" />
                  <span>{savingWorkflow ? '...' : 'Save'}</span>
                </button>
              </div>
            </div>
          </form>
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
