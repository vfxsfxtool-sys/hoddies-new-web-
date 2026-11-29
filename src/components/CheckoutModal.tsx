import React, { useEffect, useState } from 'react';
import { Ban, Check, CheckCircle2, Copy, MessageCircle, Truck, X } from 'lucide-react';
import { DEFAULT_STORE_SETTINGS, PAKISTAN_CITIES } from '../lib/catalog';
import {
  calculateCartTotals,
  canCancelOrder,
  formatPKR,
  validatePakistanCheckout,
} from '../lib/commerce';
import {
  CartItem,
  CheckoutFormInput,
  HoodieProduct,
  OrderRecord,
  PaymentMethod,
  StoreSettings,
} from '../lib/types';

interface CheckoutModalProps {
  open: boolean;
  items: CartItem[];
  settings?: StoreSettings;
  onClose: () => void;
  onOrderPlaced: (order: OrderRecord, updatedProducts?: HoodieProduct[]) => void;
  onOrderCancelled?: (updatedProducts?: HoodieProduct[]) => void;
}

const INITIAL_FORM: CheckoutFormInput = {
  fullName: '',
  phone: '',
  email: '',
  city: 'Lahore',
  address: '',
  postalCode: '',
  paymentMethod: 'COD',
  promoCode: '',
  notes: '',
};

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  open,
  items,
  settings = DEFAULT_STORE_SETTINGS,
  onClose,
  onOrderPlaced,
  onOrderCancelled,
}) => {
  const paymentAccountNumber = settings.paymentAccountNumber || '03084540977';
  const paymentAccountHolder = settings.paymentAccountHolder || 'MUHAMMAD IQBAL';
  const whatsappClean = settings.whatsappNumber.replace(/[^\d]/g, '') || '923084540977';
  const whatsappShareBase = `https://wa.me/${whatsappClean}`;

  const paymentOptions: Array<{
    id: PaymentMethod;
    title: string;
    subtitle: string;
    enabled: boolean;
  }> = [
    {
      id: 'COD',
      title: 'Cash on Delivery',
      subtitle: 'Pay rider upon delivery',
      enabled: settings.enableCod,
    },
    {
      id: 'JazzCash',
      title: 'JazzCash',
      subtitle: `${paymentAccountNumber} · ${paymentAccountHolder}`,
      enabled: settings.enableJazzCash,
    },
    {
      id: 'Easypaisa',
      title: 'Easypaisa',
      subtitle: `${paymentAccountNumber} · ${paymentAccountHolder}`,
      enabled: settings.enableEasypaisa,
    },
  ];

  const enabledOptions = paymentOptions.filter((opt) => opt.enabled);

  const [form, setForm] = useState<CheckoutFormInput>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof CheckoutFormInput, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const activePromoMatched =
    settings.promoActive &&
    Boolean(settings.promoCode) &&
    (form.promoCode || '').trim().toUpperCase() === settings.promoCode.toUpperCase();
  const discountPct = activePromoMatched ? settings.promoDiscountPct : 0;

  const totals = calculateCartTotals(
    items,
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    discountPct
  );

  useEffect(() => {
    if (enabledOptions.length > 0 && !enabledOptions.some((o) => o.id === form.paymentMethod)) {
      setForm((prev) => ({ ...prev, paymentMethod: enabledOptions[0].id }));
    }
  }, [enabledOptions, form.paymentMethod]);

  useEffect(() => {
    if (!open) {
      setConfirmedOrder(null);
      setErrors({});
      setSubmitError(null);
      setCopiedAccount(false);
      setCancelConfirmOpen(false);
      setCancelReason('');
      setCancelError(null);
      setCancelling(false);
    }
  }, [open]);

  if (!open) return null;

  const handleField = <K extends keyof CheckoutFormInput>(
    field: K,
    value: CheckoutFormInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(paymentAccountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const isDigitalPayment =
    form.paymentMethod === 'JazzCash' || form.paymentMethod === 'Easypaisa';

  const buildWhatsAppLink = (methodLabel: string, orderRef?: string, totalPkr?: number) => {
    const text = orderRef
      ? `Hello ZORVIQUE, I have sent ${formatPKR(totalPkr || 0)} via ${methodLabel} to ${paymentAccountNumber} (${paymentAccountHolder}) for Order ${orderRef}. Here is my payment screenshot.`
      : `Hello ZORVIQUE, I am sharing my ${methodLabel} payment screenshot for ${paymentAccountNumber} (${paymentAccountHolder}).`;
    return `${whatsappShareBase}?text=${encodeURIComponent(text)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validation = validatePakistanCheckout(form);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer: form, items }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.fieldErrors) setErrors(data.fieldErrors);
        setSubmitError(data.error || 'Could not place order. Please review your details.');
        return;
      }
      setConfirmedOrder(data.order);
      setForm(INITIAL_FORM);
      onOrderPlaced(data.order, data.products);
    } catch {
      setSubmitError('Network error while submitting your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancellation = async () => {
    if (!confirmedOrder || cancelling) return;
    setCancelError(null);
    setCancelling(true);
    try {
      const res = await fetch('/api/orders/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: confirmedOrder.id,
          orderNumber: confirmedOrder.orderNumber,
          trackingToken: confirmedOrder.trackingToken,
          phone: confirmedOrder.customer?.phone,
          reason: cancelReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCancelError(data.error || 'Could not cancel this order.');
        return;
      }
      setConfirmedOrder(data.order);
      setCancelConfirmOpen(false);
      setCancelReason('');
      onOrderCancelled?.(data.products);
    } catch {
      setCancelError('Network error while cancelling order. Please try again.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-heading"
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
    >
      <div className="relative w-full max-w-4xl bg-[#F7F7F5] rounded-3xl border border-[#DCDCD5] shadow-2xl overflow-hidden my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close checkout"
          className="absolute top-5 right-5 w-9 h-9 rounded-full bg-[#FFFFFF] border border-[#DCDCD5] text-[#111111] inline-flex items-center justify-center hover:bg-[#EFEFEA]"
        >
          <X className="w-4 h-4" />
        </button>

        {confirmedOrder ? (
          <div className="p-8 md:p-12 max-w-2xl mx-auto text-center space-y-6">
            <div
              className={`w-14 h-14 rounded-full inline-flex items-center justify-center mx-auto ${
                confirmedOrder.status === 'Cancelled'
                  ? 'bg-[#3B1816] text-[#FCA5A5]'
                  : 'bg-[#111111] text-[#F7F7F5]'
              }`}
            >
              {confirmedOrder.status === 'Cancelled' ? (
                <Ban className="w-7 h-7" />
              ) : (
                <CheckCircle2 className="w-7 h-7" />
              )}
            </div>
            <div>
              <p className="font-mono text-[12px] uppercase tracking-wider text-[#6E6E68]">
                {confirmedOrder.status === 'Cancelled' ? 'Order Cancelled' : 'Order Confirmed'} ·{' '}
                {confirmedOrder.orderNumber}
              </p>
              <h2
                id="checkout-heading"
                className="font-display text-3xl font-bold text-[#111111] mt-2"
              >
                {confirmedOrder.status === 'Cancelled'
                  ? `Order ${confirmedOrder.orderNumber} Cancelled`
                  : `Thank you, ${confirmedOrder.customer.fullName}`}
              </h2>
              <p className="text-[14px] text-[#52524E] mt-2">
                {confirmedOrder.status === 'Cancelled' ? (
                  <span>
                    This order has been cancelled and reserved stock has been restored.
                  </span>
                ) : (
                  <>
                    Your ZORVIQUE order is queued for dispatch to{' '}
                    <strong>{confirmedOrder.customer.city}</strong> via{' '}
                    <strong>{confirmedOrder.customer.paymentMethod}</strong>.
                  </>
                )}
              </p>
            </div>

            {confirmedOrder.status !== 'Cancelled' &&
              (confirmedOrder.customer.paymentMethod === 'JazzCash' ||
                confirmedOrder.customer.paymentMethod === 'Easypaisa') && (
              <div className="bg-[#FFFFFF] rounded-2xl border border-[#111111]/15 p-5 text-left space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#6E6E68]">
                      {confirmedOrder.customer.paymentMethod} Account Details
                    </p>
                    <p className="text-[14px] font-bold text-[#111111] mt-0.5">
                      {paymentAccountHolder} ·{' '}
                      <span className="font-mono">{paymentAccountNumber}</span>
                    </p>
                  </div>
                  <a
                    href={buildWhatsAppLink(
                      confirmedOrder.customer.paymentMethod,
                      confirmedOrder.orderNumber,
                      confirmedOrder.totalPkr
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold bg-[#25D366] text-[#0B1410] rounded-full hover:bg-[#20BD5A] transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Share Screenshot on WhatsApp</span>
                  </a>
                </div>
                <p className="text-[12px] text-[#52524E]">
                  After completing your payment, please share your payment screenshot on WhatsApp (+{whatsappClean}) with Order Reference{' '}
                  <strong className="font-mono text-[#111111]">{confirmedOrder.orderNumber}</strong>.
                </p>
              </div>
            )}

            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF] p-6 text-left space-y-3">
              <div className="flex justify-between text-[13px] pb-3 border-b border-[#E5E5DF]">
                <span className="text-[#6E6E68]">Order Reference</span>
                <span className="font-mono font-semibold text-[#111111]">
                  {confirmedOrder.orderNumber} · {confirmedOrder.status}
                </span>
              </div>
              {confirmedOrder.items.map((item) => (
                <div key={item.key} className="flex justify-between text-[13px]">
                  <span className="text-[#111111]">
                    The {item.productName} ({item.colorName}, {item.size}) × {item.quantity}
                  </span>
                  <span className="font-mono tabular-nums text-[#111111]">
                    {formatPKR(item.pricePkr * item.quantity)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between text-[15px] font-semibold text-[#111111] pt-3 border-t border-[#E5E5DF]">
                <span>Total Payable ({confirmedOrder.customer.paymentMethod})</span>
                <span className="font-mono tabular-nums">
                  {formatPKR(confirmedOrder.totalPkr)}
                </span>
              </div>
            </div>

            {cancelConfirmOpen && canCancelOrder(confirmedOrder.status) && (
              <div className="bg-[#FDF2EF] border border-[#E84A27]/40 rounded-2xl p-5 text-left space-y-3">
                <p className="text-[14px] font-semibold text-[#111111]">
                  Cancel Order {confirmedOrder.orderNumber}?
                </p>
                <p className="text-[12px] text-[#52524E]">
                  Your reserved hoodie stock will be released immediately. This cannot be undone.
                </p>
                {cancelError && (
                  <p role="alert" className="text-[12px] text-[#9E2B12] font-medium">
                    {cancelError}
                  </p>
                )}
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Optional reason (e.g. ordered wrong size)"
                  className="w-full px-3.5 py-2 text-[13px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => {
                      setCancelConfirmOpen(false);
                      setCancelError(null);
                    }}
                    className="px-4 py-2 text-[12px] font-medium text-[#111111] bg-[#FFFFFF] border border-[#DCDCD5] rounded-full hover:bg-[#EFEFEA]"
                  >
                    Keep Order
                  </button>
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => void handleConfirmCancellation()}
                    className="px-5 py-2 text-[12px] font-semibold text-[#FFFFFF] bg-[#9E2B12] rounded-full hover:bg-[#7D210E] disabled:opacity-60"
                  >
                    {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-7 py-3 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27]"
              >
                Continue Shopping
              </button>
              {canCancelOrder(confirmedOrder.status) && !cancelConfirmOpen && (
                <button
                  type="button"
                  onClick={() => setCancelConfirmOpen(true)}
                  className="px-6 py-3 text-[13px] font-semibold text-[#9E2B12] bg-[#FFFFFF] border border-[#E84A27]/40 rounded-full hover:bg-[#FDF2EF] transition-colors"
                >
                  Cancel Order
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Form */}
            <form onSubmit={handleSubmit} noValidate className="lg:col-span-7 p-6 md:p-8 space-y-5">
              <div>
                <h2 id="checkout-heading" className="font-display text-2xl font-bold text-[#111111]">
                  Pakistan Express Checkout
                </h2>
                <p className="text-[13px] text-[#6E6E68] mt-1">
                  24-hour dispatch from Lahore. Pay via Cash on Delivery, JazzCash, or Easypaisa.
                </p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#FDF2EF] border border-[#E84A27]/40 text-[13px] text-[#9E2B12]"
                >
                  {submitError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="chk-name" className="block text-[12px] font-medium text-[#3D3D38] mb-1">
                    Full Name
                  </label>
                  <input
                    id="chk-name"
                    type="text"
                    value={form.fullName}
                    onChange={(e) => handleField('fullName', e.target.value)}
                    placeholder="Ayesha Khan"
                    className="w-full px-3.5 py-2.5 text-[14px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                  {errors.fullName && (
                    <p className="mt-1 text-[11px] text-[#C63617]">{errors.fullName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-phone" className="block text-[12px] font-medium text-[#3D3D38] mb-1">
                    Mobile Number (Pakistan)
                  </label>
                  <input
                    id="chk-phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => handleField('phone', e.target.value)}
                    placeholder="03001234567"
                    className="w-full px-3.5 py-2.5 text-[14px] font-mono bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                  {errors.phone && (
                    <p className="mt-1 text-[11px] text-[#C63617]">{errors.phone}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="chk-email" className="block text-[12px] font-medium text-[#3D3D38] mb-1">
                    Email Address
                  </label>
                  <input
                    id="chk-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => handleField('email', e.target.value)}
                    placeholder="ayesha@example.pk"
                    className="w-full px-3.5 py-2.5 text-[14px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                  {errors.email && (
                    <p className="mt-1 text-[11px] text-[#C63617]">{errors.email}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-city" className="block text-[12px] font-medium text-[#3D3D38] mb-1">
                    City
                  </label>
                  <select
                    id="chk-city"
                    value={form.city}
                    onChange={(e) => handleField('city', e.target.value)}
                    className="w-full px-3.5 py-2.5 text-[14px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                  >
                    {PAKISTAN_CITIES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                  {errors.city && (
                    <p className="mt-1 text-[11px] text-[#C63617]">{errors.city}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="chk-address" className="block text-[12px] font-medium text-[#3D3D38] mb-1">
                    Street Address / House &amp; Sector
                  </label>
                  <input
                    id="chk-address"
                    type="text"
                    value={form.address}
                    onChange={(e) => handleField('address', e.target.value)}
                    placeholder="House 14, Street 6, DHA Phase 5"
                    className="w-full px-3.5 py-2.5 text-[14px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                  {errors.address && (
                    <p className="mt-1 text-[11px] text-[#C63617]">{errors.address}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-postal" className="block text-[12px] font-medium text-[#3D3D38] mb-1">
                    Postal Code
                  </label>
                  <input
                    id="chk-postal"
                    type="text"
                    value={form.postalCode}
                    onChange={(e) => handleField('postalCode', e.target.value)}
                    placeholder="54792"
                    className="w-full px-3.5 py-2.5 text-[14px] font-mono bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                  {errors.postalCode && (
                    <p className="mt-1 text-[11px] text-[#C63617]">{errors.postalCode}</p>
                  )}
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-3">
                <span className="block text-[12px] font-medium text-[#3D3D38]">
                  Payment Method
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {enabledOptions.map((option) => {
                    const active = form.paymentMethod === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleField('paymentMethod', option.id)}
                        className={`p-3.5 rounded-xl border text-left transition-colors ${
                          active
                            ? 'bg-[#111111] text-[#F7F7F5] border-[#111111]'
                            : 'bg-[#FFFFFF] text-[#111111] border-[#DCDCD5] hover:border-[#111111]'
                        }`}
                      >
                        <p className="text-[13px] font-semibold">{option.title}</p>
                        <p
                          className={`text-[11px] mt-0.5 leading-snug ${
                            active ? 'text-white/75' : 'text-[#6E6E68]'
                          }`}
                        >
                          {option.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {isDigitalPayment && (
                  <div className="rounded-2xl bg-[#FFFFFF] border border-[#111111]/15 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-wider text-[#6E6E68]">
                          {form.paymentMethod} Payment Account
                        </p>
                        <p className="text-[14px] font-bold text-[#111111] mt-0.5">
                          Account Holder: {paymentAccountHolder}
                        </p>
                        <p className="font-mono text-[13px] font-semibold text-[#111111]">
                          Number: {paymentAccountNumber}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyAccount}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-full bg-[#EFEFEA] text-[#111111] hover:bg-[#E2E2DC] transition-colors"
                      >
                        {copiedAccount ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#2B6E44]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Number</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="pt-2 border-t border-[#E5E5DF] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <p className="text-[12px] text-[#3D3D38] leading-snug">
                        After completing your payment, please share the payment screenshot on WhatsApp.
                      </p>
                      <a
                        href={buildWhatsAppLink(form.paymentMethod)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold rounded-full bg-[#25D366] text-[#0B1410] hover:bg-[#20BD5A] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Share on WhatsApp</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || items.length === 0}
                className="w-full py-3.5 px-6 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] disabled:bg-[#A8A8A0] transition-colors flex items-center justify-between"
              >
                <span>{submitting ? 'Confirming Order...' : 'Complete Order'}</span>
                <span className="font-mono tabular-nums">{formatPKR(totals.totalPkr)}</span>
              </button>
            </form>

            {/* Right Order Summary */}
            <aside className="lg:col-span-5 bg-[#EFEFEA] p-6 md:p-8 border-t lg:border-t-0 lg:border-l border-[#E5E5DF] flex flex-col justify-between">
              <div>
                <h3 className="font-display text-[17px] font-bold text-[#111111] pb-4 border-b border-[#DCDCD5]">
                  Order Summary ({totals.itemCount})
                </h3>
                <div className="divide-y divide-[#DCDCD5] max-h-[280px] overflow-y-auto">
                  {items.map((item) => (
                    <div key={item.key} className="py-3.5 flex justify-between gap-3 text-[13px]">
                      <div>
                        <p className="font-medium text-[#111111]">
                          The {item.productName} × {item.quantity}
                        </p>
                        <p className="text-[11px] text-[#6E6E68]">
                          {item.colorName} · Size {item.size}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-[#111111] shrink-0">
                        {formatPKR(item.pricePkr * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-5 border-t border-[#DCDCD5] space-y-3 text-[13px]">
                {settings.promoActive && (
                  <div>
                    <label
                      htmlFor="chk-promo"
                      className="block text-[11px] font-medium text-[#52524E] mb-1"
                    >
                      Promo Code
                    </label>
                    <input
                      id="chk-promo"
                      type="text"
                      value={form.promoCode || ''}
                      onChange={(e) => handleField('promoCode', e.target.value.toUpperCase())}
                      placeholder={`Try ${settings.promoCode} (${settings.promoDiscountPct}% off)`}
                      className="w-full px-3 py-2 text-[12px] font-mono uppercase bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                    />
                    {activePromoMatched && (
                      <p className="text-[11px] text-[#2B6E44] mt-1 font-medium">
                        {settings.promoCode} applied ({settings.promoDiscountPct}% off)
                      </p>
                    )}
                  </div>
                )}
                <div className="space-y-2">
                  <div className="flex justify-between text-[#52524E]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatPKR(totals.subtotalPkr)}</span>
                  </div>
                  {totals.discountPkr > 0 && (
                    <div className="flex justify-between text-[#2B6E44] font-medium">
                      <span>Promo ({settings.promoCode})</span>
                      <span className="font-mono tabular-nums">
                        −{formatPKR(totals.discountPkr)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#52524E]">
                    <span>Shipping</span>
                    <span className="font-mono tabular-nums">
                      {totals.shippingPkr === 0 ? 'FREE' : formatPKR(totals.shippingPkr)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[16px] font-bold text-[#111111] pt-2 border-t border-[#DCDCD5]">
                    <span>Total</span>
                    <span className="font-mono tabular-nums">{formatPKR(totals.totalPkr)}</span>
                  </div>
                </div>
                <p className="flex items-center gap-1.5 text-[11px] text-[#6E6E68] pt-2">
                  <Truck className="w-3.5 h-3.5" />
                  <span>{settings.deliveryEstimateText}</span>
                </p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
