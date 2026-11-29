import React, { useEffect } from 'react';
import { ArrowRight, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import {
  calculateCartTotals,
  formatPKR,
  formatThresholdUnlockedMessage,
  getThresholdDiscountOptions,
  getVariantSizeStock,
} from '../lib/commerce';
import { CartItem, HoodieProduct, StoreSettings } from '../lib/types';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  hoodies?: HoodieProduct[];
  settings?: StoreSettings;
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

        {/* Free Shipping Progress */}
        <div className="px-6 py-3.5 bg-[#EFEFEA] border-b border-[#E5E5DF] space-y-3">
          <div>
            <p className="text-[12px] text-[#3D3D38] mb-1.5">
              {totals.freeShippingRemainingPkr === 0 && totals.itemCount > 0 ? (
                <span>You qualify for <strong>Free Nationwide Delivery</strong> across Pakistan.</span>
              ) : (
                <span>
                  Add{' '}
                  <strong className="font-mono tabular-nums">
                    {formatPKR(totals.freeShippingRemainingPkr)}
                  </strong>{' '}
                  more for free shipping (orders over {formatPKR(settings.freeShippingThresholdPkr)}).
                </span>
              )}
            </p>
            <div className="w-full h-1.5 bg-[#DCDCD5] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#111111] transition-all duration-300"
                style={{ width: `${totals.freeShippingProgressPct}%` }}
              />
            </div>
          </div>

          {totals.thresholdDiscountEnabled && (
            <div
              data-testid="cart-threshold-discount-progress"
              className="pt-2.5 border-t border-[#DCDCD5]"
            >
              <p className="text-[12px] text-[#3D3D38] mb-1.5 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#E84A27] shrink-0" />
                {totals.thresholdDiscountApplied ? (
                  <span className="font-medium text-[#2B6E44]">
                    {formatThresholdUnlockedMessage(settings, totals.thresholdDiscountPct)}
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
              <div className="w-full h-1.5 bg-[#DCDCD5] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    totals.thresholdDiscountApplied ? 'bg-[#2B6E44]' : 'bg-[#E84A27]'
                  }`}
                  style={{ width: `${totals.thresholdDiscountProgressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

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
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#EFEFEA] shrink-0">
                  <SafeImage
                    src={item.imageUrl}
                    alt={`${item.productName} in ${item.colorName}`}
                    className="w-full h-full object-cover"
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

                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center gap-2">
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
                        <span className="text-[10px] font-mono text-[#9E2B12]">
                          Max {maxSizeStock}
                        </span>
                      )}
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      {item.compareAtPkr && item.compareAtPkr > item.pricePkr && (
                        <span className="text-[11px] text-[#8E8E87] line-through mr-1.5">
                          {formatPKR(item.compareAtPkr * item.quantity)}
                        </span>
                      )}
                      <span className="text-[13px] font-semibold text-[#111111]">
                        {formatPKR(item.pricePkr * item.quantity)}
                      </span>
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
              <div className="flex justify-between text-[#52524E]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPKR(totals.subtotalPkr)}</span>
              </div>
              {totals.discountPkr > 0 && (
                <div className="flex justify-between text-[#2B6E44] font-medium">
                  <span>Automatic Discount ({totals.discountPct}% OFF)</span>
                  <span className="font-mono tabular-nums">−{formatPKR(totals.discountPkr)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#52524E]">
                <span>Nationwide Delivery</span>
                <span className="font-mono tabular-nums">
                  {totals.shippingPkr === 0 ? 'FREE' : formatPKR(totals.shippingPkr)}
                </span>
              </div>
              <div className="flex justify-between text-[15px] font-semibold text-[#111111] pt-2 border-t border-[#E5E5DF]">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatPKR(totals.totalPkr)}</span>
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
