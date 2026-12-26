import React, { useEffect } from 'react';
import { ArrowRight, ShoppingBag, Trash2, X } from 'lucide-react';
import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import {
  calculateCartTotals,
  formatPKR,
  getThresholdDiscountOptions,
  getVariantSizeStock,
  splitPKR,
} from '../lib/commerce';
import { CartItem, HoodieProduct, StoreSettings } from '../lib/types';
import { CartRewardsProgress } from './CartRewardsProgress';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  hoodies?: HoodieProduct[];
  settings?: StoreSettings;
  notice?: string | null;
  onDismissNotice?: () => void;
  onClose: () => void;
  onUpdateQuantity: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onCheckout: () => void;
  onBrowseHoodies: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  items,
  hoodies,
  settings = DEFAULT_STORE_SETTINGS,
  notice = null,
  onDismissNotice,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
  onBrowseHoodies,
}) => {
  const totals = calculateCartTotals(
    items,
    settings.freeShippingThresholdPkr,
    settings.standardShippingPkr,
    0,
    getThresholdDiscountOptions(settings)
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
    >
      <div className="w-full max-w-md bg-[#F7F7F5] h-full flex flex-col border-l border-[#DCDCD5] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E5E5DF]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#111111]" />
            <h2 className="font-display text-lg font-bold text-[#111111]">
              Shopping Bag
            </h2>
            <span className="font-mono text-xs text-[#6E6E68] tabular-nums">
              ({totals.itemCount})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-9 h-9 rounded-full hover:bg-[#EFEFEA] inline-flex items-center justify-center text-[#111111]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Animated Multi-Tier Cart Rewards Progress */}
        <CartRewardsProgress subtotalPkr={totals.subtotalPkr} settings={settings} />

        {notice && (
          <div
            role="status"
            data-testid="cart-repeat-notice"
            className="mx-6 mt-4 px-3.5 py-2.5 rounded-xl bg-[#EEF7F1] border border-[#2B6E44]/30 text-[12px] text-[#2B6E44] flex items-center justify-between gap-2"
          >
            <span>{notice}</span>
            {onDismissNotice && (
              <button
                type="button"
                onClick={onDismissNotice}
                aria-label="Dismiss bag notice"
                className="text-[#2B6E44] hover:opacity-70 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Bag Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#EFEFEA] border border-[#E5E5DF] inline-flex items-center justify-center text-[#6E6E68]">
                <ShoppingBag className="w-6 h-6" strokeWidth={1.5} />
              </div>
              <div>
                <p className="font-display text-lg font-semibold text-[#111111]">
                  Your bag is empty
                </p>
                <p className="text-[13px] text-[#6E6E68] mt-1 max-w-xs">
                  Explore our 420–520 GSM heavyweight hoodies crafted in Faisalabad.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBrowseHoodies();
                }}
                className="px-5 py-2.5 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27]"
              >
                Explore hoodies
              </button>
            </div>
          ) : (
            items.map((item) => {
              const prod = hoodies?.find((p) => p.id === item.productId);
              const variant =
                prod?.variants.find((v) => v.id === item.variantId) || prod?.variants[0];
              const maxSizeStock = prod ? getVariantSizeStock(variant, prod, item.size) : Infinity;
              const atCap = Number.isFinite(maxSizeStock) && item.quantity >= maxSizeStock;

              return (
              <div
                key={item.key}
                className="flex gap-4 p-3.5 rounded-2xl bg-[#FFFFFF] border border-[#E5E5DF]"
              >
                <div className="h-20 w-auto max-w-[96px] rounded-xl overflow-hidden bg-[#EFEFEA] shrink-0 self-start">
                  <SafeImage
                    src={item.imageUrl}
                    alt={`${item.productName} in ${item.colorName}`}
                    className="h-20 w-auto max-w-full block"
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-[15px] font-semibold text-[#111111] truncate">
                        The {item.productName}
                      </h3>
                      <p className="text-[12px] text-[#6E6E68] truncate">
                        {item.colorName} · Size {item.size}
                        {item.sku ? ` · ${item.sku}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.key)}
                      aria-label={`Remove ${item.productName} size ${item.size}`}
                      className="text-[#8E8E87] hover:text-[#111111] p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center border border-[#DCDCD5] rounded-full bg-[#F7F7F5]">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${item.productName}`}
                          onClick={() => onUpdateQuantity(item.key, -1)}
                          className="w-7 h-7 text-[14px] text-[#111111] hover:bg-[#EAEAE5] rounded-l-full"
                        >
                          −
                        </button>
                        <span className="w-7 text-center font-mono text-[12px] tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${item.productName}`}
                          disabled={atCap}
                          onClick={() => onUpdateQuantity(item.key, 1)}
                          className="w-7 h-7 text-[14px] text-[#111111] hover:bg-[#EAEAE5] disabled:opacity-40 rounded-r-full"
                        >
                          +
                        </button>
                      </div>
                      {atCap && (
                        <span className="text-[10px] font-mono text-[#9E2B12] whitespace-nowrap">
                          Max {maxSizeStock}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-0.5 text-right font-mono tabular-nums shrink-0 ml-auto">
                      {item.compareAtPkr && item.compareAtPkr > item.pricePkr && (() => {
                        const cmp = splitPKR(item.compareAtPkr * item.quantity);
                        return (
                          <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[11px] text-[#8E8E87] line-through">
                            <span>{cmp.currency}</span>
                            <span>{cmp.amount}</span>
                          </span>
                        );
                      })()}
                      {(() => {
                        const cur = splitPKR(item.pricePkr * item.quantity);
                        return (
                          <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[13px] font-semibold text-[#111111]">
                            <span>{cur.currency}</span>
                            <span>{cur.amount}</span>
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              </div>
              );
            })
          )}
        </div>

        {/* Footer Totals & Checkout CTA */}
        {items.length > 0 && (
          <div className="px-6 py-5 bg-[#FFFFFF] border-t border-[#E5E5DF] space-y-4">
            <div className="space-y-1.5 text-[13px]">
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
                      ? `Automatic Reward (${totals.discountTitle || 'Discount'})`
                      : `Automatic Discount (${totals.discountPct}% OFF)`}
                  </span>
                  <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                    −{formatPKR(totals.discountPkr)}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-3 text-[#52524E]">
                <span>Nationwide Delivery</span>
                <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                  {totals.shippingPkr === 0 ? 'FREE' : formatPKR(totals.shippingPkr)}
                </span>
              </div>
              <div className="flex justify-between gap-3 text-[15px] font-semibold text-[#111111] pt-2 border-t border-[#E5E5DF]">
                <span>Total</span>
                <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                  {formatPKR(totals.totalPkr)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3.5 px-6 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] transition-colors flex items-center justify-center gap-2"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
