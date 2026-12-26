import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bookmark,
  CheckCircle2,
  Clock,
  Heart,
  Lock,
  LogOut,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  formatPKR,
  getDefaultVariant,
  getEffectiveVariantPricing,
  getPrimaryProductImage,
  getTotalProductStock,
  getVariantStock,
  normalizeSavedAddresses,
  removeSavedAddress,
} from '../lib/commerce';
import {
  CustomerUser,
  HoodieProduct,
  OrderRecord,
  OrderStatus,
  SavedDeliveryAddress,
  WishlistItem,
} from '../lib/types';
import { SafeImage } from './SafeImage';

const SAVED_ADDRESSES_STORAGE_KEY = 'zorvique_saved_addresses_v1';

interface AccountAndAdminViewProps {
  customerUser?: CustomerUser | null;
  wishlistItems?: WishlistItem[];
  hoodies?: HoodieProduct[];
  repeatOrderNotice?: string | null;
  onClearRepeatOrderNotice?: () => void;
  onRepeatOrder?: (order: OrderRecord) => void;
  onOpenCustomerAuth?: () => void;
  onCustomerLogout?: () => void;
  onRemoveWishlist?: (productId: string) => void;
  onSelectProduct?: (product: HoodieProduct, variantId?: string) => void;
  onBackHome: () => void;
}

const DISPATCH_STAGES: { status: OrderStatus; label: string; caption: string }[] = [
  { status: 'Pending', label: 'Order Received', caption: 'Queued at Lahore studio' },
  { status: 'Confirmed', label: 'Confirmed', caption: 'QC & packed in small batch' },
  { status: 'Dispatched', label: 'Dispatched', caption: 'Handed to Leopards / TCS' },
  { status: 'Delivered', label: 'Delivered', caption: 'Received by customer' },
];

export const AccountAndAdminView: React.FC<AccountAndAdminViewProps> = ({
  customerUser = null,
  wishlistItems = [],
  hoodies = [],
  repeatOrderNotice = null,
  onClearRepeatOrderNotice,
  onRepeatOrder,
  onOpenCustomerAuth,
  onCustomerLogout,
  onRemoveWishlist,
  onSelectProduct,
  onBackHome,
}) => {
  const [activeTab, setActiveTab] = useState<'tracking' | 'wishlist'>('tracking');
  const [orderLookup, setOrderLookup] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<OrderRecord | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState('');

  const [requiresOrderIdVerification, setRequiresOrderIdVerification] = useState(false);
  const [verifyOrderIdInput, setVerifyOrderIdInput] = useState('');
  const [verifyPhoneInput, setVerifyPhoneInput] = useState('');

  const [hasSearched, setHasSearched] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [customerOrders, setCustomerOrders] = useState<OrderRecord[]>([]);
  const [loadingCustomerOrders, setLoadingCustomerOrders] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<SavedDeliveryAddress[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_ADDRESSES_STORAGE_KEY);
      return raw ? normalizeSavedAddresses(JSON.parse(raw)) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!customerUser) {
      setCustomerOrders([]);
      return;
    }
    let active = true;
    setLoadingCustomerOrders(true);
    fetch('/api/customer/orders', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.orders)) {
          setCustomerOrders(data.orders);
        }
      })
      .catch(() => null)
      .finally(() => {
        if (active) setLoadingCustomerOrders(false);
      });
    return () => {
      active = false;
    };
  }, [customerUser]);

  const handleRemoveAddress = (id: string) => {
    const next = removeSavedAddress(savedAddresses, id);
    setSavedAddresses(next);
    try {
      localStorage.setItem(SAVED_ADDRESSES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const performLookup = useCallback(
    async (params: { q?: string; orderId?: string; phone?: string }) => {
      const searchParams = new URLSearchParams();
      if (params.orderId && params.phone) {
        searchParams.set('orderId', params.orderId.trim());
        searchParams.set('phone', params.phone.trim());
      } else if (params.q) {
        searchParams.set('q', params.q.trim());
        if (params.phone) searchParams.set('phone', params.phone.trim());
      } else {
        return;
      }

      setSyncing(true);
      setLookupError(null);
      try {
        const res = await fetch(`/api/orders/track?${searchParams.toString()}`);
        if (!res.ok) {
          setLookupError('Unable to check order status right now. Please try again.');
          return;
        }
        const data = await res.json();
        setHasSearched(true);

        if (data.requiresOrderIdVerification) {
          setTrackedOrder(null);
          setIsVerified(false);
          setNotFound(false);
          setRequiresOrderIdVerification(true);
          setVerifyPhoneInput(params.q || '');
          return;
        }

        const matched: OrderRecord | null =
          Array.isArray(data.orders) && data.orders.length > 0 ? data.orders[0] : null;

        if (!matched) {
          setTrackedOrder(null);
          setIsVerified(false);
          setNotFound(true);
          if (!params.orderId) {
            setRequiresOrderIdVerification(false);
          }
          return;
        }

        setRequiresOrderIdVerification(false);
        setNotFound(false);
        setTrackedOrder(matched);
        const verifiedNow = Boolean(data.verified);
        setIsVerified(verifiedNow);
        if (verifiedNow && params.phone) {
          setVerifiedPhone(params.phone.trim());
        }
      } catch {
        setLookupError('Network error while checking order status.');
      } finally {
        setSyncing(false);
      }
    },
    []
  );

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = orderLookup.trim();
    if (trimmed.length < 4) {
      setHasSearched(true);
      setTrackedOrder(null);
      setRequiresOrderIdVerification(false);
      setNotFound(true);
      return;
    }
    void performLookup({ q: trimmed });
  };

  const handleVerifiedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyOrderIdInput.trim() || !verifyPhoneInput.trim()) return;
    void performLookup({
      orderId: verifyOrderIdInput.trim(),
      phone: verifyPhoneInput.trim(),
    });
  };

  const handleRefreshTracked = () => {
    if (!trackedOrder) return;
    if (isVerified && verifiedPhone) {
      void performLookup({ orderId: trackedOrder.orderNumber, phone: verifiedPhone });
    } else {
      void performLookup({ q: trackedOrder.orderNumber });
    }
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
              {activeTab === 'wishlist' ? 'SAVED WISHLIST' : 'ORDER TRACKING'}
            </h1>
            <p className="text-[14px] text-[#52524E] mt-1">
              {activeTab === 'wishlist'
                ? 'Your saved ZORVIQUE silhouettes persist across sessions when signed in.'
                : 'Enter your ZORVIQUE Order ID to view real-time dispatch updates across Pakistan.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <div
              role="tablist"
              aria-label="Customer account sections"
              className="inline-flex items-center p-1 rounded-full bg-[#EFEFEA] border border-[#DCDCD5]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'tracking'}
                onClick={() => setActiveTab('tracking')}
                className={`px-4 py-1.5 text-[12px] font-semibold rounded-full transition-colors ${
                  activeTab === 'tracking'
                    ? 'bg-[#111111] text-[#F7F7F5]'
                    : 'text-[#52524E] hover:text-[#111111]'
                }`}
              >
                Order Tracking
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'wishlist'}
                onClick={() => setActiveTab('wishlist')}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px] font-semibold rounded-full transition-colors ${
                  activeTab === 'wishlist'
                    ? 'bg-[#111111] text-[#F7F7F5]'
                    : 'text-[#52524E] hover:text-[#111111]'
                }`}
              >
                <Heart className="w-3.5 h-3.5" />
                <span>Saved Wishlist ({wishlistItems.length})</span>
              </button>
            </div>

            {activeTab === 'tracking' && (
              <button
                type="button"
                onClick={handleRefreshTracked}
                disabled={syncing || !trackedOrder}
                className="inline-flex items-center gap-2 px-4 py-2 text-[12px] font-semibold text-[#111111] bg-[#FFFFFF] border border-[#DCDCD5] rounded-full hover:border-[#111111] disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Refreshing...' : 'Refresh status'}</span>
              </button>
            )}
          </div>
        </div>

        {repeatOrderNotice && (
          <div
            role="status"
            data-testid="account-repeat-order-notice"
            className="mt-5 p-3.5 rounded-2xl bg-[#EEF7F1] border border-[#2B6E44]/30 text-[13px] text-[#2B6E44] flex items-center justify-between gap-2"
          >
            <span>{repeatOrderNotice}</span>
            {onClearRepeatOrderNotice && (
              <button
                type="button"
                onClick={onClearRepeatOrderNotice}
                aria-label="Dismiss notice"
                className="text-[#2B6E44] hover:opacity-70 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {activeTab === 'wishlist' ? (
          <div className="mt-8 space-y-6">
            {!customerUser ? (
              <div className="py-14 px-6 text-center bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF] space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#EFEFEA] border border-[#DCDCD5] inline-flex items-center justify-center mx-auto text-[#111111]">
                  <Heart className="w-5 h-5 text-[#FF7300]" />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <p className="font-display text-xl font-bold text-[#111111]">
                    Sign in to access your Wishlist
                  </p>
                  <p className="text-[13px] text-[#52524E]">
                    Saved hoodies are linked to your customer account so you can revisit them anytime.
                  </p>
                </div>
                {onOpenCustomerAuth && (
                  <button
                    type="button"
                    onClick={onOpenCustomerAuth}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#111111] text-[#F7F7F5] text-[13px] font-semibold hover:bg-[#2A2A27] transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Sign In / Create Account</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#6E6E68]">
                      Signed In Account
                    </p>
                    <p className="font-display text-lg font-bold text-[#111111] mt-0.5">
                      {customerUser.fullName}
                    </p>
                    <p className="text-[13px] text-[#52524E]">{customerUser.email}</p>
                  </div>
                  {onCustomerLogout && (
                    <button
                      type="button"
                      onClick={onCustomerLogout}
                      className="inline-flex items-center gap-2 px-4 py-2 text-[12px] font-semibold text-[#111111] bg-[#F7F7F5] border border-[#DCDCD5] rounded-full hover:border-[#111111] transition-colors self-start sm:self-auto"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  )}
                </div>

                {wishlistItems.length === 0 ? (
                  <div className="py-14 px-6 text-center bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF] space-y-4">
                    <Heart className="w-8 h-8 text-[#8E8E87] mx-auto" strokeWidth={1.5} />
                    <div className="space-y-1">
                      <p className="font-display text-lg font-semibold text-[#111111]">
                        Your Wishlist is empty
                      </p>
                      <p className="text-[13px] text-[#6E6E68] max-w-md mx-auto">
                        Tap the heart icon on any ZORVIQUE hoodie to save it here for later.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onBackHome}
                      className="px-5 py-2.5 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27]"
                    >
                      Explore Hoodies
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {wishlistItems.map((wish) => {
                      const product = hoodies.find((h) => h.id === wish.productId);
                      if (!product) return null;
                      const variant =
                        getDefaultVariant(product, wish.variantId) || product.variants[0];
                      const pricing = getEffectiveVariantPricing(product, variant);
                      const imageUrl =
                        variant?.imageUrl || getPrimaryProductImage(product);
                      const stockCount = variant
                        ? getVariantStock(variant, product)
                        : getTotalProductStock(product);

                      return (
                        <div
                          key={wish.id}
                          data-testid={`wishlist-card-${product.id}`}
                          className="bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF] p-4 flex flex-col justify-between gap-4"
                        >
                          <div className="flex gap-4">
                            <div className="h-24 w-auto max-w-[112px] rounded-xl overflow-hidden bg-[#EFEFEA] shrink-0 self-start">
                              <SafeImage
                                src={imageUrl}
                                alt={`ZORVIQUE ${product.name}`}
                                className="h-24 w-auto max-w-full block"
                              />
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <h2 className="font-display text-base font-bold text-[#111111] truncate">
                                  The {product.name}
                                </h2>
                                {onRemoveWishlist && (
                                  <button
                                    type="button"
                                    onClick={() => onRemoveWishlist(product.id)}
                                    aria-label={`Remove ${product.name} from wishlist`}
                                    className="text-[#8E8E87] hover:text-[#9E2B12] p-1 shrink-0"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                              <p className="text-[12px] text-[#6E6E68] truncate">
                                {variant?.colorName || product.category}
                                {wish.size ? ` · Preferred ${wish.size}` : ''}
                              </p>
                              <p className="font-mono text-[14px] font-semibold text-[#111111] tabular-nums">
                                {formatPKR(pricing.pricePkr)}
                              </p>
                              <p
                                className={`text-[11px] font-mono ${
                                  stockCount > 0 ? 'text-[#2B6E44]' : 'text-[#9E2B12]'
                                }`}
                              >
                                {stockCount > 0 ? `${stockCount} in stock` : 'Out of stock'}
                              </p>
                            </div>
                          </div>

                          {onSelectProduct && (
                            <button
                              type="button"
                              onClick={() => onSelectProduct(product, variant?.id)}
                              className="w-full py-2.5 px-4 rounded-full bg-[#111111] text-[#F7F7F5] text-[12px] font-semibold hover:bg-[#2A2A27] transition-colors inline-flex items-center justify-center gap-2"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span>Select Size &amp; Shop</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Saved Delivery Addresses Book */}
                <div
                  data-testid="account-saved-addresses"
                  className="bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bookmark className="w-4 h-4 text-[#FF7300]" />
                      <h2 className="font-display text-base font-bold text-[#111111]">
                        Saved Delivery Addresses ({savedAddresses.length})
                      </h2>
                    </div>
                    <span className="text-[11px] text-[#6E6E68]">
                      Available in 1-Tap COD Checkout
                    </span>
                  </div>
                  {savedAddresses.length === 0 ? (
                    <p className="text-[13px] text-[#6E6E68]">
                      Save your shipping address during checkout for instant 1-tap COD fill on future drops.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {savedAddresses.map((addr) => (
                        <div
                          key={addr.id}
                          className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#DCDCD5] flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5 text-[12px]">
                            <p className="font-semibold text-[#111111]">
                              {addr.label} · {addr.fullName}
                            </p>
                            <p className="text-[#52524E] truncate">
                              {addr.address}, {addr.city}
                              {addr.postalCode ? ` ${addr.postalCode}` : ''}
                            </p>
                            <p className="font-mono text-[11px] text-[#6E6E68]">
                              {addr.phone}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Delete saved ${addr.label} address`}
                            onClick={() => handleRemoveAddress(addr.id)}
                            className="p-1.5 text-[#8E8E87] hover:text-[#9E2B12] shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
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
              disabled={syncing}
              className="px-6 py-3 rounded-xl bg-[#111111] text-[#F7F7F5] text-[13px] font-semibold hover:bg-[#2A2A27] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              Track Order
            </button>
          </form>

          {lookupError && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-[#FDF2EF] border border-[#E84A27]/40 text-[13px] text-[#9E2B12]"
            >
              {lookupError}
            </div>
          )}

          {/* Privacy Safeguard: Phone-only lookup requires Order ID verification */}
          {requiresOrderIdVerification && (
            <form
              onSubmit={handleVerifiedSubmit}
              className="bg-[#FFFFFF] rounded-2xl border border-[#111111]/20 p-6 sm:p-8 space-y-4"
            >
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-[#EFEFEA] border border-[#DCDCD5] inline-flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-[#111111]" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-[#111111]">
                    Verify Your Order ID
                  </h2>
                  <p className="text-[13px] text-[#52524E] mt-0.5">
                    To protect customer privacy, searching by phone number requires your matching Order ID.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="verify-order-id" className="block text-[11px] font-medium text-[#52524E] mb-1">
                    Order ID
                  </label>
                  <input
                    id="verify-order-id"
                    type="text"
                    required
                    value={verifyOrderIdInput}
                    onChange={(e) => setVerifyOrderIdInput(e.target.value)}
                    placeholder="e.g. ZRV-1041"
                    className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#F7F7F5] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                </div>
                <div>
                  <label htmlFor="verify-phone" className="block text-[11px] font-medium text-[#52524E] mb-1">
                    Mobile Number
                  </label>
                  <input
                    id="verify-phone"
                    type="tel"
                    required
                    value={verifyPhoneInput}
                    onChange={(e) => setVerifyPhoneInput(e.target.value)}
                    placeholder="03001234567"
                    className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#F7F7F5] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={syncing}
                    className="w-full py-2.5 px-5 rounded-xl bg-[#111111] text-[#F7F7F5] text-[13px] font-semibold hover:bg-[#2A2A27] disabled:opacity-60 transition-colors"
                  >
                    Verify &amp; Track
                  </button>
                </div>
              </div>

              {notFound && (
                <p role="alert" className="text-[13px] font-medium text-[#9E2B12]">
                  No order found. Please check your Order ID and try again.
                </p>
              )}
            </form>
          )}

          {/* Initial Empty State (Zero Orders Exposed) */}
          {!hasSearched && !trackedOrder && (
            <div className="py-14 px-6 text-center bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF]">
              <Package className="w-8 h-8 text-[#8E8E87] mx-auto mb-3" strokeWidth={1.5} />
              <p className="font-display text-lg font-semibold text-[#111111]">
                Track your ZORVIQUE parcel
              </p>
              <p className="text-[13px] text-[#6E6E68] mt-1 max-w-md mx-auto">
                Enter your Order ID above (for example ZRV-1041) to inspect dispatch progress across Pakistan.
              </p>
            </div>
          )}

          {/* Exact Not-Found State */}
          {hasSearched && !requiresOrderIdVerification && notFound && !trackedOrder && (
            <div
              role="status"
              className="py-14 px-6 text-center bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF]"
            >
              <Package className="w-8 h-8 text-[#8E8E87] mx-auto mb-3" strokeWidth={1.5} />
              <p className="font-display text-lg font-semibold text-[#111111]">
                No order found. Please check your Order ID and try again.
              </p>
              <p className="text-[13px] text-[#6E6E68] mt-1">
                Need help locating your Order Reference? Reach out on WhatsApp Helpline.
              </p>
            </div>
          )}

          {/* Single Verified/Sanitized Tracked Order Card */}
          {trackedOrder && (
            <div
              data-testid="tracked-order-card"
              aria-label={`Live tracking for ${trackedOrder.orderNumber}`}
              className="bg-[#FFFFFF] rounded-2xl border border-[#111111]/15 p-6 sm:p-8 space-y-6 shadow-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E5E5DF]">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#6E6E68]">
                    Live Dispatch Status
                  </p>
                  <h2 className="font-mono text-2xl font-bold text-[#111111] mt-0.5">
                    {trackedOrder.orderNumber}
                  </h2>
                  <p className="text-[13px] text-[#52524E] mt-1">
                    {trackedOrder.customer.fullName} · {trackedOrder.customer.city} ·{' '}
                    {trackedOrder.customer.paymentMethod}
                    {trackedOrder.customer.phone ? ` · ${trackedOrder.customer.phone}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
                  <span
                    className={`inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold px-4 py-1.5 rounded-full ${
                      trackedOrder.status === 'Cancelled'
                        ? 'bg-[#3B1816] text-[#FCA5A5]'
                        : 'bg-[#111111] text-[#F7F7F5]'
                    }`}
                  >
                    {trackedOrder.status === 'Cancelled' ? (
                      <Ban className="w-3.5 h-3.5" />
                    ) : (
                      <Truck className="w-3.5 h-3.5" />
                    )}
                    <span>{trackedOrder.status}</span>
                  </span>
                </div>
              </div>

              {trackedOrder.status === 'Cancelled' ? (
                <div className="p-4 rounded-xl bg-[#FDF2EF] border border-[#E84A27]/35 space-y-1">
                  <p className="text-[13px] font-semibold text-[#9E2B12]">
                    Order Cancelled
                  </p>
                  <p className="text-[12px] text-[#52524E]">
                    {trackedOrder.cancelledAt
                      ? `Cancelled on ${new Date(trackedOrder.cancelledAt).toLocaleString('en-PK')}. `
                      : ''}
                    {trackedOrder.cancellationReason
                      ? `Reason: ${trackedOrder.cancellationReason}`
                      : 'Stock for all items in this order has been restored.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  {DISPATCH_STAGES.map((stage, idx) => {
                    const activeStageIdx = DISPATCH_STAGES.findIndex(
                      (s) => s.status === trackedOrder.status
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
                            current
                              ? 'text-[#D4D4CD]'
                              : completed
                                ? 'text-[#52524E]'
                                : 'text-[#8E8E87]'
                          }`}
                        >
                          {stage.caption}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Order Items & Totals */}
              <div className="pt-4 border-t border-[#E5E5DF] space-y-3 text-[13px]">
                <div className="space-y-1.5">
                  {trackedOrder.items.map((item) => (
                    <div key={item.key} className="flex items-center justify-between gap-3">
                      <span className="text-[#3D3D38]">
                        The {item.productName} ({item.colorName}, {item.size}
                        {item.sku ? `, ${item.sku}` : ''}) × {item.quantity}
                      </span>
                      <span className="font-mono tabular-nums text-[#111111]">
                        {formatPKR(item.pricePkr * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-3 border-t border-[#E5E5DF] flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#52524E]">
                  <div className="flex flex-wrap items-center gap-4">
                    <span>Subtotal: {formatPKR(trackedOrder.subtotalPkr)}</span>
                    {trackedOrder.discountPkr ? (
                      <span className="text-[#2B6E44]">
                        {trackedOrder.discountType === 'fixed'
                          ? `Cart Reward (${trackedOrder.rewardSnapshot?.discountTitle || 'Discount'})`
                          : trackedOrder.discountType === 'threshold'
                            ? `Cart Reward${trackedOrder.discountPct ? ` (${trackedOrder.discountPct}% OFF)` : ''}`
                            : trackedOrder.promoCode
                              ? `Promo (${trackedOrder.promoCode})`
                              : 'Discount'}
                        : −{formatPKR(trackedOrder.discountPkr)}
                      </span>
                    ) : null}
                    <span>
                      Shipping:{' '}
                      {trackedOrder.shippingPkr === 0
                        ? 'FREE'
                        : formatPKR(trackedOrder.shippingPkr)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {onRepeatOrder && trackedOrder.items.length > 0 && (
                      <button
                        type="button"
                        data-testid="tracked-order-buy-again"
                        onClick={() => onRepeatOrder(trackedOrder)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold bg-[#FF7300] text-[#111111] rounded-full hover:bg-[#FF851F] transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Buy Again</span>
                      </button>
                    )}
                    <span className="font-mono text-[15px] font-bold text-[#111111] tabular-nums">
                      Total: {formatPKR(trackedOrder.totalPkr)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Signed-In Customer Order History (1-Tap Repeat Order) */}
          {customerUser && (
            <div
              data-testid="customer-order-history"
              className="bg-[#FFFFFF] rounded-2xl border border-[#E5E5DF] p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E5DF]">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#111111]">
                    Your Recent Orders
                  </h2>
                  <p className="text-[12px] text-[#6E6E68]">
                    Signed in as {customerUser.email} · Re-order past drops in one tap
                  </p>
                </div>
                {loadingCustomerOrders && (
                  <span className="font-mono text-[11px] text-[#6E6E68]">Loading...</span>
                )}
              </div>

              {customerOrders.length === 0 ? (
                <p className="text-[13px] text-[#6E6E68]">
                  No past orders matched your email yet. Place an order with {customerUser.email} or track by Order ID above.
                </p>
              ) : (
                <div className="space-y-3">
                  {customerOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-4 rounded-xl bg-[#F7F7F5] border border-[#DCDCD5] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[13px] font-bold text-[#111111]">
                            {ord.orderNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#111111] text-[#F7F7F5]">
                            {ord.status}
                          </span>
                          <span className="text-[11px] text-[#6E6E68]">
                            {new Date(ord.createdAt).toLocaleDateString('en-GB')}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#52524E] truncate">
                          {ord.items.map((i) => `${i.productName} (${i.size}) × ${i.quantity}`).join(', ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-[13px] font-semibold text-[#111111] tabular-nums">
                          {formatPKR(ord.totalPkr)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setOrderLookup(ord.orderNumber);
                            void performLookup({ q: ord.orderNumber });
                          }}
                          className="px-3 py-1.5 text-[11px] font-semibold bg-[#FFFFFF] border border-[#DCDCD5] text-[#111111] rounded-full hover:border-[#111111]"
                        >
                          Track
                        </button>
                        {onRepeatOrder && ord.items.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onRepeatOrder(ord)}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 text-[11px] font-semibold bg-[#FF7300] text-[#111111] rounded-full hover:bg-[#FF851F]"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Buy Again</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        )}
      </div>
    </section>
  );
};

