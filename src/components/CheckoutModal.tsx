import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  MapPin,
  MessageCircle,
  Star,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { DEFAULT_STORE_SETTINGS, PAKISTAN_CITIES } from '../lib/catalog';
import {
  calculateCartTotals,
  estimatePakistanDeliveryWindow,
  formatMilestoneUnlockedMessage,
  formatPKR,
  formatRewardShortLabel,
  getThresholdDiscountOptions,
  normalizeSavedAddresses,
  removeSavedAddress,
  upsertSavedAddress,
  validatePakistanCheckout,
  validateProductReviewInput,
} from '../lib/commerce';
import {
  CartItem,
  CheckoutFormInput,
  HoodieProduct,
  OrderRecord,
  PaymentMethod,
  SavedDeliveryAddress,
  StoreSettings,
} from '../lib/types';

const SAVED_ADDRESSES_STORAGE_KEY = 'zorvique_saved_addresses_v1';

function readStoredSavedAddresses(): SavedDeliveryAddress[] {
  try {
    const raw = localStorage.getItem(SAVED_ADDRESSES_STORAGE_KEY);
    return raw ? normalizeSavedAddresses(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

interface CheckoutModalProps {
  open: boolean;
  items: CartItem[];
  settings?: StoreSettings;
  onClose: () => void;
  onOrderPlaced: (order: OrderRecord, updatedProducts?: HoodieProduct[]) => void;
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
  const [savedAddresses, setSavedAddresses] = useState<SavedDeliveryAddress[]>(readStoredSavedAddresses);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [saveAddressForNextTime, setSaveAddressForNextTime] = useState(true);
  const [saveAddressLabel, setSaveAddressLabel] = useState<'Home' | 'Office' | 'Other'>('Home');

  // Leave a Review modal state (on Order Confirmation)
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewProductId, setReviewProductId] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewCustomerName, setReviewCustomerName] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewPhotoUrls, setReviewPhotoUrls] = useState<string[]>([]);
  const [reviewUploadingPhoto, setReviewUploadingPhoto] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSubmittedMsg, setReviewSubmittedMsg] = useState<string | null>(null);
  const [reviewedProductIds, setReviewedProductIds] = useState<string[]>([]);

  const activePromoMatched =
    settings.promoActive &&
    Boolean(settings.promoCode) &&
    (form.promoCode || '').trim().toUpperCase() === settings.promoCode.toUpperCase();
  const promoPct = activePromoMatched ? settings.promoDiscountPct : 0;

  const totals = calculateCartTotals(
    items,
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    promoPct,
    getThresholdDiscountOptions(settings)
  );

  useEffect(() => {
    if (enabledOptions.length > 0 && !enabledOptions.some((o) => o.id === form.paymentMethod)) {
      setForm((prev) => ({ ...prev, paymentMethod: enabledOptions[0].id }));
    }
  }, [enabledOptions, form.paymentMethod]);

  useEffect(() => {
    if (open) {
      const stored = readStoredSavedAddresses();
      setSavedAddresses(stored);
      const preferred = stored.find((a) => a.isDefault) || stored[0];
      if (preferred && !form.fullName && !form.phone && !form.address) {
        setSelectedAddressId(preferred.id);
        setForm((prev) => ({
          ...prev,
          fullName: preferred.fullName,
          phone: preferred.phone,
          email: preferred.email || prev.email,
          city: preferred.city,
          address: preferred.address,
          postalCode: preferred.postalCode || '',
        }));
      }
      return;
    }
    setConfirmedOrder(null);
    setErrors({});
    setSubmitError(null);
    setCopiedAccount(false);
    setSelectedAddressId(null);
    setReviewModalOpen(false);
    setReviewProductId('');
    setReviewRating(5);
    setReviewCustomerName('');
    setReviewComment('');
    setReviewPhotoUrls([]);
    setReviewUploadingPhoto(false);
    setReviewSubmitting(false);
    setReviewError(null);
    setReviewSubmittedMsg(null);
    setReviewedProductIds([]);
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

  const handleApplySavedAddress = (addr: SavedDeliveryAddress) => {
    setSelectedAddressId(addr.id);
    setForm((prev) => ({
      ...prev,
      fullName: addr.fullName,
      phone: addr.phone,
      email: addr.email || '',
      city: addr.city,
      address: addr.address,
      postalCode: addr.postalCode || '',
    }));
    setErrors({});
  };

  const handleDeleteSavedAddress = (id: string) => {
    const next = removeSavedAddress(savedAddresses, id);
    setSavedAddresses(next);
    if (selectedAddressId === id) {
      setSelectedAddressId(null);
    }
    try {
      localStorage.setItem(SAVED_ADDRESSES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const cityDeliveryEstimate = estimatePakistanDeliveryWindow(form.city);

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
      if (saveAddressForNextTime) {
        const nextAddresses = upsertSavedAddress(savedAddresses, {
          label: saveAddressLabel,
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          city: form.city.trim(),
          address: form.address.trim(),
          postalCode: form.postalCode.trim(),
          isDefault: true,
        });
        setSavedAddresses(nextAddresses);
        try {
          localStorage.setItem(
            SAVED_ADDRESSES_STORAGE_KEY,
            JSON.stringify(nextAddresses)
          );
        } catch {
          // Ignore storage errors
        }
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

  const uniqueConfirmedProducts = confirmedOrder
    ? Array.from(
        new Map(confirmedOrder.items.map((item) => [item.productId, item])).values()
      )
    : [];

  const handleOpenReviewModal = () => {
    if (!confirmedOrder) return;
    const firstUnreviewed =
      uniqueConfirmedProducts.find((item) => !reviewedProductIds.includes(item.productId)) ||
      uniqueConfirmedProducts[0];
    setReviewProductId(firstUnreviewed?.productId || '');
    setReviewRating(5);
    setReviewCustomerName(confirmedOrder.customer.fullName || '');
    setReviewComment('');
    setReviewPhotoUrls([]);
    setReviewUploadingPhoto(false);
    setReviewError(null);
    setReviewSubmittedMsg(null);
    setReviewModalOpen(true);
  };

  const handleUploadReviewPhoto = async (files: FileList | null) => {
    if (!confirmedOrder || !files || files.length === 0) return;
    const remaining = Math.max(0, 3 - reviewPhotoUrls.length);
    if (remaining <= 0) return;
    const selectedFiles = Array.from(files).slice(0, remaining);
    setReviewError(null);
    setReviewUploadingPhoto(true);
    try {
      const uploaded: string[] = [];
      for (const file of selectedFiles) {
        const dataBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Could not read photo file.'));
          reader.readAsDataURL(file);
        });
        const res = await fetch('/api/reviews/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: confirmedOrder.id,
            orderNumber: confirmedOrder.orderNumber,
            trackingToken: confirmedOrder.trackingToken,
            phone: confirmedOrder.customer?.phone,
            fileName: file.name,
            mimeType: file.type,
            dataBase64,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.url) {
          throw new Error(data.error || 'Could not upload photo.');
        }
        uploaded.push(String(data.url));
      }
      setReviewPhotoUrls((prev) => [...prev, ...uploaded].slice(0, 3));
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Could not upload photo right now.'
      );
    } finally {
      setReviewUploadingPhoto(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedOrder || reviewSubmitting) return;
    setReviewError(null);

    const validation = validateProductReviewInput({
      rating: reviewRating,
      comment: reviewComment,
      customerName: reviewCustomerName,
      productId: reviewProductId,
    });
    if (!validation.valid) {
      const firstErr =
        validation.errors.rating ||
        validation.errors.productId ||
        validation.errors.customerName ||
        validation.errors.comment ||
        'Please complete all required review fields.';
      setReviewError(firstErr);
      return;
    }

    setReviewSubmitting(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: confirmedOrder.id,
          orderNumber: confirmedOrder.orderNumber,
          trackingToken: confirmedOrder.trackingToken,
          phone: confirmedOrder.customer?.phone,
          productId: reviewProductId,
          rating: reviewRating,
          customerName: reviewCustomerName.trim(),
          comment: reviewComment.trim(),
          photoUrls: reviewPhotoUrls,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || 'Could not submit your review right now.');
        return;
      }
      const reviewedItem = uniqueConfirmedProducts.find(
        (item) => item.productId === reviewProductId
      );
      setReviewedProductIds((prev) =>
        prev.includes(reviewProductId) ? prev : [...prev, reviewProductId]
      );
      setReviewSubmittedMsg(
        `Thank you! Your review for The ${reviewedItem?.productName || 'hoodie'} has been saved and will appear on the product page once approved.`
      );
    } catch {
      setReviewError('Network error while submitting your review. Please try again.');
    } finally {
      setReviewSubmitting(false);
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
            <div className="w-14 h-14 rounded-full inline-flex items-center justify-center mx-auto bg-[#111111] text-[#F7F7F5]">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <p className="font-mono text-[12px] uppercase tracking-wider text-[#6E6E68]">
                Order Confirmed · {confirmedOrder.orderNumber}
              </p>
              <h2
                id="checkout-heading"
                className="font-display text-3xl font-bold text-[#111111] mt-2"
              >
                Thank you, {confirmedOrder.customer.fullName}
              </h2>
              <p className="text-[14px] text-[#52524E] mt-2">
                Your ZORVIQUE order is queued for dispatch to{' '}
                <strong>{confirmedOrder.customer.city}</strong> via{' '}
                <strong>{confirmedOrder.customer.paymentMethod}</strong>.
              </p>
            </div>

            {(confirmedOrder.customer.paymentMethod === 'JazzCash' ||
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
              <div className="pt-3 border-t border-[#E5E5DF] space-y-1.5 text-[13px]">
                <div className="flex justify-between text-[#52524E]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatPKR(confirmedOrder.subtotalPkr)}
                  </span>
                </div>
                {confirmedOrder.discountPkr && confirmedOrder.discountPkr > 0 ? (
                  <div className="flex justify-between text-[#2B6E44] font-medium">
                    <span>
                      {confirmedOrder.discountType === 'fixed'
                        ? `Reward Discount (${confirmedOrder.rewardSnapshot?.discountTitle || 'OFF'})`
                        : confirmedOrder.discountType === 'threshold'
                          ? `Reward Discount${confirmedOrder.discountPct ? ` (${confirmedOrder.discountPct}% OFF)` : ''}`
                          : confirmedOrder.promoCode
                            ? `Promo (${confirmedOrder.promoCode})`
                            : 'Discount'}
                    </span>
                    <span className="font-mono tabular-nums">
                      −{formatPKR(confirmedOrder.discountPkr)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between text-[#52524E]">
                  <span>Shipping</span>
                  <span className="font-mono tabular-nums">
                    {confirmedOrder.shippingPkr === 0
                      ? 'FREE'
                      : formatPKR(confirmedOrder.shippingPkr)}
                  </span>
                </div>
                <div className="flex justify-between text-[15px] font-semibold text-[#111111] pt-2 border-t border-[#E5E5DF]">
                  <span>Total Payable ({confirmedOrder.customer.paymentMethod})</span>
                  <span className="font-mono tabular-nums">
                    {formatPKR(confirmedOrder.totalPkr)}
                  </span>
                </div>
              </div>
            </div>

            {reviewSubmittedMsg && !reviewModalOpen && (
              <div
                role="status"
                className="p-4 rounded-2xl bg-[#EEF7F1] border border-[#2B6E44]/30 text-[13px] text-[#2B6E44] font-medium text-left flex items-center gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{reviewSubmittedMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-7 py-3 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] transition-colors"
              >
                Continue Shopping
              </button>
              <button
                type="button"
                onClick={handleOpenReviewModal}
                className="inline-flex items-center gap-2 px-6 py-3 text-[13px] font-semibold text-[#111111] bg-[#FFFFFF] border border-[#111111] rounded-full hover:bg-[#EFEFEA] transition-colors"
              >
                <Star className="w-4 h-4 text-[#FF7300] fill-[#FF7300]" />
                <span>Leave a Review</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Form */}
            <form onSubmit={handleSubmit} noValidate className="lg:col-span-7 p-6 md:p-8 space-y-5">
              <div>
                <h2
                  id="checkout-heading"
                  className="font-display text-2xl font-bold text-[#111111] pr-12 lg:pr-0"
                >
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

              {savedAddresses.length > 0 && (
                <div
                  data-testid="checkout-saved-addresses"
                  className="p-3.5 rounded-2xl bg-[#FFFFFF] border border-[#DCDCD5] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#3D3D38]">
                      <Bookmark className="w-3.5 h-3.5 text-[#FF7300]" />
                      <span>Saved Address Book · 1-Tap Fill</span>
                    </span>
                    <span className="text-[11px] font-mono text-[#6E6E68]">
                      {savedAddresses.length} saved
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {savedAddresses.map((addr) => {
                      const active = selectedAddressId === addr.id;
                      return (
                        <div
                          key={addr.id}
                          className={`inline-flex items-center rounded-xl border text-[12px] transition-colors ${
                            active
                              ? 'bg-[#111111] text-[#F7F7F5] border-[#111111]'
                              : 'bg-[#F7F7F5] text-[#111111] border-[#DCDCD5] hover:border-[#111111]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleApplySavedAddress(addr)}
                            className="px-3 py-1.5 text-left flex items-center gap-1.5"
                          >
                            <span className="font-semibold">{addr.label}</span>
                            <span className={active ? 'text-white/75' : 'text-[#6E6E68]'}>
                              · {addr.city}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove saved ${addr.label} address`}
                            onClick={() => handleDeleteSavedAddress(addr.id)}
                            className={`pr-2.5 pl-1 py-1.5 ${
                              active ? 'text-white/70 hover:text-white' : 'text-[#8E8E87] hover:text-[#9E2B12]'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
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
                  <p
                    data-testid="checkout-city-delivery-estimate"
                    className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#2B6E44] font-medium"
                  >
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>
                      Est. {cityDeliveryEstimate.estimatedRangeText} ({cityDeliveryEstimate.minWorkingDays}–{cityDeliveryEstimate.maxWorkingDays} working days)
                    </span>
                  </p>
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

              {/* Save Address Checkbox */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] border border-[#E5E5DF]">
                <label className="inline-flex items-center gap-2 text-[12px] text-[#3D3D38] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveAddressForNextTime}
                    onChange={(e) => setSaveAddressForNextTime(e.target.checked)}
                    className="rounded border-[#DCDCD5] text-[#111111] focus:ring-0"
                  />
                  <span>Save this address for faster COD checkout</span>
                </label>
                {saveAddressForNextTime && (
                  <div className="flex items-center gap-1">
                    {(['Home', 'Office', 'Other'] as const).map((lbl) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => setSaveAddressLabel(lbl)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                          saveAddressLabel === lbl
                            ? 'bg-[#111111] text-[#F7F7F5]'
                            : 'bg-[#EFEFEA] text-[#52524E] hover:text-[#111111]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}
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
                      <div className="min-w-0">
                        <p className="font-medium text-[#111111]">
                          The {item.productName} × {item.quantity}
                        </p>
                        <p className="text-[11px] text-[#6E6E68]">
                          {item.colorName} · Size {item.size}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-[#111111] whitespace-nowrap shrink-0">
                        {formatPKR(item.pricePkr * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-5 border-t border-[#DCDCD5] space-y-3 text-[13px]">
                {/* Independent Free Shipping & Multi-Tier Cart Rewards Summary */}
                <div className="p-3.5 rounded-2xl bg-[#FFFFFF] border border-[#DCDCD5] space-y-2.5">
                  <p className="text-[11px] text-[#3D3D38]">
                    {totals.rewards.freeShippingUnlocked ? (
                      <span className="font-medium text-[#111111]">
                        Free Nationwide Delivery unlocked
                        {totals.rewards.freeShippingTargetPkr > 0
                          ? ` (orders over ${formatPKR(totals.rewards.freeShippingTargetPkr)}).`
                          : '.'}
                      </span>
                    ) : totals.rewards.freeShippingTargetPkr > 0 ? (
                      <span>
                        Add{' '}
                        <strong className="font-mono tabular-nums text-[#111111]">
                          {formatPKR(totals.freeShippingRemainingPkr)}
                        </strong>{' '}
                        more for Free Shipping.
                      </span>
                    ) : (
                      <span>Standard Nationwide Delivery applies ({formatPKR(settings.standardShippingPkr)}).</span>
                    )}
                  </p>

                  {totals.thresholdDiscountEnabled && (
                    <div
                      data-testid="checkout-threshold-discount-progress"
                      className="pt-2 border-t border-[#E5E5DF]"
                    >
                      <p className="text-[11px] text-[#3D3D38] flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-[#E84A27] shrink-0" />
                        {totals.thresholdDiscountApplied && totals.rewards.highestDiscountMilestone ? (
                          <span className="font-medium text-[#2B6E44]">
                            {formatMilestoneUnlockedMessage(totals.rewards.highestDiscountMilestone)}
                          </span>
                        ) : totals.discountType === 'promo' && totals.thresholdDiscountPkr > 0 ? (
                          <span className="font-medium text-[#2B6E44]">
                            Promo ({settings.promoCode}) applied instead of {totals.rewards.discountTitle || `${totals.thresholdDiscountPct}% OFF`} reward (highest discount wins).
                          </span>
                        ) : totals.rewards.nextMilestone &&
                          totals.rewards.nextMilestone.rewardType !== 'free_shipping' ? (
                          <span>
                            Spend{' '}
                            <strong className="font-mono tabular-nums text-[#111111]">
                              {formatPKR(totals.rewards.nextRemainingPkr)}
                            </strong>{' '}
                            more to unlock{' '}
                            <strong className="font-mono text-[#E84A27]">
                              {formatRewardShortLabel(totals.rewards.nextMilestone)}
                            </strong>
                            .
                          </span>
                        ) : (
                          <span>
                            Spend{' '}
                            <strong className="font-mono tabular-nums text-[#111111]">
                              {formatPKR(totals.thresholdDiscountRemainingPkr)}
                            </strong>{' '}
                            more to unlock{' '}
                            <strong className="font-mono text-[#E84A27]">
                              {totals.thresholdDiscountPct}% OFF
                            </strong>
                            .
                          </span>
                        )}
                      </p>
                    </div>
                  )}
                </div>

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
                    {activePromoMatched && totals.discountType === 'promo' && (
                      <p className="text-[11px] text-[#2B6E44] mt-1 font-medium">
                        {settings.promoCode} applied ({settings.promoDiscountPct}% off)
                      </p>
                    )}
                    {activePromoMatched &&
                      (totals.discountType === 'threshold' || totals.discountType === 'fixed') && (
                        <p className="text-[11px] text-[#6E6E68] mt-1">
                          {totals.discountTitle || `${totals.discountPct}%`} automatic cart reward gives a higher saving; promo codes do not stack.
                        </p>
                      )}
                  </div>
                )}
                <div className="space-y-2">
                  <div className="flex justify-between gap-3 text-[#52524E]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                      {formatPKR(totals.subtotalPkr)}
                    </span>
                  </div>
                  {totals.discountPkr > 0 && (
                    <div className="flex justify-between gap-3 text-[#2B6E44] font-medium">
                      <span className="min-w-0">
                        {totals.discountType === 'fixed'
                          ? `Cart Reward (${totals.discountTitle || 'Discount'})`
                          : totals.discountType === 'threshold'
                            ? `Cart Reward (${totals.discountPct}% OFF)`
                            : `Promo (${settings.promoCode})`}
                      </span>
                      <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                        −{formatPKR(totals.discountPkr)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 text-[#52524E]">
                    <span>Shipping</span>
                    <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                      {totals.shippingPkr === 0 ? 'FREE' : formatPKR(totals.shippingPkr)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 text-[16px] font-bold text-[#111111] pt-2 border-t border-[#DCDCD5]">
                    <span>Total</span>
                    <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                      {formatPKR(totals.totalPkr)}
                    </span>
                  </div>
                </div>
                <p className="flex items-start gap-1.5 text-[11px] text-[#6E6E68] pt-2">
                  <Truck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#111111]">
                      Est. arrival to {form.city}: {cityDeliveryEstimate.estimatedRangeText}
                    </strong>{' '}
                    · {cityDeliveryEstimate.courierLabel} ({settings.deliveryEstimateText})
                  </span>
                </p>
              </div>
            </aside>
          </div>
        )}

        {/* Leave a Review Modal Overlay */}
        {confirmedOrder && reviewModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-review-heading"
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 overflow-y-auto"
          >
            <div className="relative w-full max-w-lg bg-[#FFFFFF] rounded-3xl border border-[#DCDCD5] shadow-2xl p-6 md:p-8 my-auto space-y-5">
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                aria-label="Close review form"
                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#F7F7F5] border border-[#DCDCD5] text-[#111111] inline-flex items-center justify-center hover:bg-[#EFEFEA]"
              >
                <X className="w-4 h-4" />
              </button>

              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#6E6E68]">
                  Verified Order · {confirmedOrder.orderNumber}
                </p>
                <h3
                  id="leave-review-heading"
                  className="font-display text-2xl font-bold text-[#111111] mt-1"
                >
                  Leave a Review
                </h3>
                <p className="text-[13px] text-[#52524E] mt-1">
                  Share how your ZORVIQUE purchase looks and fits.
                </p>
              </div>

              {reviewSubmittedMsg ? (
                <div className="space-y-4">
                  <div
                    role="status"
                    className="p-4 rounded-2xl bg-[#EEF7F1] border border-[#2B6E44]/30 text-[13px] text-[#2B6E44] font-medium flex items-start gap-2.5"
                  >
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                    <span>{reviewSubmittedMsg}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {uniqueConfirmedProducts.some(
                      (p) => !reviewedProductIds.includes(p.productId)
                    ) && (
                      <button
                        type="button"
                        onClick={handleOpenReviewModal}
                        className="px-5 py-2.5 text-[12px] font-semibold text-[#111111] bg-[#F7F7F5] border border-[#DCDCD5] rounded-full hover:bg-[#EFEFEA]"
                      >
                        Review Another Item
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReviewModalOpen(false)}
                      className="px-6 py-2.5 text-[12px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitReview} noValidate className="space-y-4">
                  {reviewError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-[#FDF2EF] border border-[#E84A27]/40 text-[12px] text-[#9E2B12] font-medium"
                    >
                      {reviewError}
                    </div>
                  )}

                  {uniqueConfirmedProducts.length > 1 ? (
                    <div>
                      <label
                        htmlFor="rev-product"
                        className="block text-[12px] font-medium text-[#3D3D38] mb-1"
                      >
                        Purchased Hoodie
                      </label>
                      <select
                        id="rev-product"
                        value={reviewProductId}
                        onChange={(e) => setReviewProductId(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-[13px] bg-[#F7F7F5] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                      >
                        {uniqueConfirmedProducts.map((item) => (
                          <option key={item.productId} value={item.productId}>
                            The {item.productName} ({item.colorName}, Size {item.size})
                            {reviewedProductIds.includes(item.productId) ? ' — Submitted' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : uniqueConfirmedProducts[0] ? (
                    <div className="px-3.5 py-2.5 rounded-xl bg-[#F7F7F5] border border-[#E5E5DF] text-[12px] text-[#3D3D38]">
                      Product:{' '}
                      <strong className="text-[#111111]">
                        The {uniqueConfirmedProducts[0].productName}
                      </strong>{' '}
                      ({uniqueConfirmedProducts[0].colorName}, Size{' '}
                      {uniqueConfirmedProducts[0].size})
                    </div>
                  ) : null}

                  <div>
                    <span className="block text-[12px] font-medium text-[#3D3D38] mb-1.5">
                      Overall Rating
                    </span>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = star <= reviewRating;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setReviewRating(star)}
                            aria-label={`Rate ${star} ${star === 1 ? 'star' : 'stars'}`}
                            aria-pressed={active}
                            className={`w-10 h-10 rounded-xl border inline-flex items-center justify-center transition-colors ${
                              active
                                ? 'bg-[#FFF5EB] border-[#FF7300] text-[#FF7300]'
                                : 'bg-[#F7F7F5] border-[#DCDCD5] text-[#8E8E87] hover:border-[#111111]'
                            }`}
                          >
                            <Star className={`w-5 h-5 ${active ? 'fill-current' : ''}`} />
                          </button>
                        );
                      })}
                      <span className="ml-2 font-mono text-[12px] text-[#52524E]">
                        {reviewRating}/5
                      </span>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="rev-name"
                      className="block text-[12px] font-medium text-[#3D3D38] mb-1"
                    >
                      Your Name (Optional)
                    </label>
                    <input
                      id="rev-name"
                      type="text"
                      value={reviewCustomerName}
                      onChange={(e) => setReviewCustomerName(e.target.value)}
                      placeholder="Your name on the storefront"
                      className="w-full px-3.5 py-2.5 text-[13px] bg-[#F7F7F5] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="rev-comment"
                      className="block text-[12px] font-medium text-[#3D3D38] mb-1"
                    >
                      Written Review
                    </label>
                    <textarea
                      id="rev-comment"
                      rows={3}
                      required
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="How is the fleece weight, sizing, and stitching?"
                      className="w-full px-3.5 py-2.5 text-[13px] bg-[#F7F7F5] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                    />
                  </div>

                  {/* Buyer Photo Upload (up to 3 images) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-[#3D3D38]">
                        Fit Photos (Optional · up to 3)
                      </span>
                      <span className="font-mono text-[11px] text-[#6E6E68]">
                        {reviewPhotoUrls.length} / 3
                      </span>
                    </div>
                    {reviewPhotoUrls.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {reviewPhotoUrls.map((url, idx) => (
                          <div
                            key={`${url}-${idx}`}
                            className="relative w-16 h-16 rounded-xl overflow-hidden border border-[#DCDCD5] bg-[#F7F7F5]"
                          >
                            <img
                              src={url}
                              alt={`Review upload ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              aria-label={`Remove uploaded photo ${idx + 1}`}
                              onClick={() =>
                                setReviewPhotoUrls((prev) =>
                                  prev.filter((_, pIdx) => pIdx !== idx)
                                )
                              }
                              className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white inline-flex items-center justify-center hover:bg-black"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {reviewPhotoUrls.length < 3 && (
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 text-[12px] font-medium text-[#111111] bg-[#F7F7F5] border border-dashed border-[#B8B8B0] rounded-xl hover:border-[#111111] cursor-pointer transition-colors">
                        <ImagePlus className="w-4 h-4 text-[#FF7300]" />
                        <span>
                          {reviewUploadingPhoto
                            ? 'Uploading photo...'
                            : 'Add Fit Photo (JPG, PNG, WebP)'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          disabled={reviewUploadingPhoto}
                          onChange={(e) => {
                            void handleUploadReviewPhoto(e.target.files);
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={reviewSubmitting}
                      onClick={() => setReviewModalOpen(false)}
                      className="px-4 py-2 text-[12px] font-medium text-[#111111] bg-[#F7F7F5] border border-[#DCDCD5] rounded-full hover:bg-[#EFEFEA]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={reviewSubmitting}
                      className="px-6 py-2.5 text-[12px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] disabled:opacity-60 transition-colors"
                    >
                      {reviewSubmitting ? 'Submitting...' : 'Submit Review'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
