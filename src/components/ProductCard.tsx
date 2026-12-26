import React from 'react';
import { Eye, Heart, ShoppingBag, Star } from 'lucide-react';
import {
  formatProductWeight,
  getDefaultVariant,
  getEffectiveVariantPricing,
  getPrimaryProductImage,
  getTotalProductStock,
  splitPKR,
} from '../lib/commerce';
import { ProductReviewStat } from '../lib/marketing';
import { HoodieProduct } from '../lib/types';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: HoodieProduct;
  wishlisted?: boolean;
  reviewStat?: ProductReviewStat;
  onToggleWishlist?: (product: HoodieProduct) => void;
  onSelect: (product: HoodieProduct) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  wishlisted = false,
  reviewStat,
  onToggleWishlist,
  onSelect,
}) => {
  const leadVariant = getDefaultVariant(product) || product.variants[0];
  const leadImage = getPrimaryProductImage(product);
  const pricing = getEffectiveVariantPricing(product, leadVariant);
  const totalStock = getTotalProductStock(product);
  const weightText = formatProductWeight(product);
  const salePkr = splitPKR(pricing.pricePkr);
  const comparePkr = pricing.compareAtPkr ? splitPKR(pricing.compareAtPkr) : null;
  const availableSizes = Array.isArray(product.sizes) ? product.sizes : [];

  return (
    <article
      data-testid={`product-card-${product.id}`}
      className="group min-w-0 flex flex-col bg-[#EFEFEA] rounded-2xl p-2.5 sm:p-4 lg:p-5 transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-16px_rgba(17,17,17,0.16)]"
    >
      <div className="min-w-0">
        {/* Top Row: Clean Status Text + Discount Pill */}
        <div className="flex items-start justify-between gap-1.5 sm:gap-2.5 mb-2 sm:mb-3">
          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 min-w-0 flex-1">
            <span className="text-[10.5px] sm:text-[12px] font-medium text-[#52524E] leading-tight truncate">
              {totalStock <= 0
                ? 'Out of stock'
                : product.badge
                  ? product.badge
                  : weightText || product.category}
            </span>
            {pricing.discountPct > 0 && (
              <span className="text-[9.5px] sm:text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#111111] text-[#F7F7F5] leading-none shrink-0 whitespace-nowrap">
                -{pricing.discountPct}%
              </span>
            )}
          </div>
          {/* Desktop / Tablet stacked price in top row; on narrow mobile price sits cleanly beneath title */}
          <div
            data-testid={`product-card-price-${product.id}`}
            className="hidden sm:flex flex-col items-end gap-0.5 text-right font-mono tabular-nums leading-tight shrink-0"
          >
            {comparePkr && (
              <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[11px] text-[#8E8E87] line-through">
                <span>{comparePkr.currency}</span>
                <span>{comparePkr.amount}</span>
              </span>
            )}
            <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[14px] font-semibold text-[#111111]">
              <span>{salePkr.currency}</span>
              <span>{salePkr.amount}</span>
            </span>
          </div>
        </div>

        {/* Studio Product Image — edge-to-edge natural fit with zero cropping and zero blank bars */}
        <div className="relative w-full rounded-xl overflow-hidden bg-[#E7E7E1]">
          <button
            type="button"
            onClick={() => onSelect(product)}
            aria-label={`View ${product.name} hoodie`}
            className="w-full block focus-visible:outline-2 focus-visible:outline-[#111111]"
          >
            <SafeImage
              src={leadImage}
              alt={`ZORVIQUE ${product.name} hoodie in ${leadVariant?.colorName || 'Signature'}`}
              loading="lazy"
              className="w-full h-auto block transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          </button>
          <div className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 z-10 flex flex-col gap-1.5">
            {onToggleWishlist && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleWishlist(product);
                }}
                aria-label={
                  wishlisted
                    ? `Remove ${product.name} from wishlist`
                    : `Save ${product.name} to wishlist`
                }
                aria-pressed={wishlisted}
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border inline-flex items-center justify-center transition-colors ${
                  wishlisted
                    ? 'bg-[#111111] border-[#111111] text-[#FF7300]'
                    : 'bg-[#FFFFFF]/90 border-[#DCDCD5] text-[#111111] hover:bg-[#FFFFFF]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${wishlisted ? 'fill-current' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(product);
              }}
              aria-label={`Quick view ${product.name}`}
              title={`Quick view ${product.name}`}
              className="hidden sm:inline-flex w-8 h-8 rounded-full border bg-[#FFFFFF]/90 border-[#DCDCD5] text-[#111111] hover:bg-[#FFFFFF] items-center justify-center transition-all opacity-0 group-hover:opacity-100 focus-visible:opacity-100 shadow-xs"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Title, Rating, Mobile Price, Category & Swatches */}
        <div className="mt-2.5 sm:mt-4 pt-0.5 sm:pt-1 min-w-0 space-y-1.5">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onSelect(product)}
              className="block w-full text-left focus-visible:outline-2 focus-visible:outline-[#111111]"
            >
              <h3 className="font-display text-[13px] sm:text-[15px] lg:text-[16px] font-semibold text-[#111111] leading-snug line-clamp-1">
                {product.name}
              </h3>
            </button>
            <p className="text-[11px] sm:text-[12px] text-[#6E6E68] truncate">
              {[product.category, weightText].filter(Boolean).join(' · ')}
            </p>
          </div>

          {/* Genuine approved review rating only (never fabricated) */}
          {reviewStat && reviewStat.count > 0 && (
            <div
              className="flex items-center gap-1 text-[10.5px] sm:text-[11px] text-[#52524E]"
              aria-label={`Rated ${reviewStat.average} out of 5 from ${reviewStat.count} reviews`}
            >
              <Star className="w-3 h-3 fill-[#FF7300] text-[#FF7300] shrink-0" aria-hidden="true" />
              <span className="font-mono font-semibold text-[#111111] tabular-nums">
                {reviewStat.average.toFixed(1)}
              </span>
              <span className="text-[#6E6E68] tabular-nums">({reviewStat.count})</span>
            </div>
          )}

          {/* Mobile Price (clear non-overlapping stacked display for 2-column grid) */}
          <div
            data-testid={`product-card-mobile-price-${product.id}`}
            className="flex sm:hidden flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono tabular-nums leading-tight"
          >
            <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[12.5px] font-bold text-[#111111]">
              <span>{salePkr.currency}</span>
              <span>{salePkr.amount}</span>
            </span>
            {comparePkr && (
              <span className="inline-flex items-baseline gap-0.5 whitespace-nowrap text-[10px] text-[#8E8E87] line-through">
                <span>{comparePkr.currency}</span>
                <span>{comparePkr.amount}</span>
              </span>
            )}
          </div>

          {/* Swatches + compact available sizes indicator */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 min-h-[14px]">
            {product.variants.length > 1 ? (
              <div className="flex items-center gap-1 sm:gap-1.5" aria-label={`${product.variants.length} colors available`}>
                {product.variants.slice(0, 4).map((v) => (
                  <span
                    key={v.id}
                    title={v.colorName}
                    className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: v.swatchHex }}
                  />
                ))}
                {product.variants.length > 4 && (
                  <span className="text-[9.5px] sm:text-[10px] font-mono text-[#6E6E68]">
                    +{product.variants.length - 4}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[10px] text-[#6E6E68] truncate">
                {leadVariant?.colorName || 'Signature'}
              </span>
            )}
            {availableSizes.length > 0 && (
              <span className="text-[9.5px] sm:text-[10px] font-mono text-[#6E6E68] whitespace-nowrap">
                {availableSizes.length === 1
                  ? availableSizes[0]
                  : `${availableSizes[0]}–${availableSizes[availableSizes.length - 1]}`}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Action Button — consistent height & full-width on mobile 2-col */}
      <div className="mt-2.5 sm:mt-3.5 pt-1">
        <button
          type="button"
          onClick={() => onSelect(product)}
          aria-label={`Shop ${product.name}`}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11.5px] sm:text-[12px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2B2B28] disabled:bg-[#A8A8A0] transition-colors whitespace-nowrap"
        >
          <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
          <span>{totalStock <= 0 ? 'View Details' : 'Shop Now'}</span>
        </button>
      </div>
    </article>
  );
};
