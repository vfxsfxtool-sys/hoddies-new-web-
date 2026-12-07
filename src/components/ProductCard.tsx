import React from 'react';
import { Heart, ShoppingBag } from 'lucide-react';
import {
  formatProductWeight,
  getDefaultVariant,
  getEffectiveVariantPricing,
  getPrimaryProductImage,
  getTotalProductStock,
  splitPKR,
} from '../lib/commerce';
import { HoodieProduct } from '../lib/types';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: HoodieProduct;
  wishlisted?: boolean;
  onToggleWishlist?: (product: HoodieProduct) => void;
  onSelect: (product: HoodieProduct) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  wishlisted = false,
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

  return (
    <article className="group flex flex-col justify-between bg-[#EFEFEA] rounded-2xl p-5 transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-16px_rgba(17,17,17,0.16)]">
      {/* Top Row: Clean Unboxed Status Text + Stacked Non-Overlapping PKR Price */}
      <div className="flex items-start justify-between gap-2.5 mb-3">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
          <span className="text-[12px] font-medium text-[#52524E] leading-tight truncate">
            {totalStock <= 0
              ? 'Out of stock'
              : product.badge
                ? product.badge
                : weightText || product.category}
          </span>
          {pricing.discountPct > 0 && (
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#111111] text-[#F7F7F5] leading-none shrink-0 whitespace-nowrap">
              -{pricing.discountPct}%
            </span>
          )}
        </div>
        <div
          data-testid={`product-card-price-${product.id}`}
          className="flex flex-col items-end gap-0.5 text-right font-mono tabular-nums leading-tight shrink-0"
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

      {/* Studio Product Image */}
      <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-[#E7E7E1] my-1">
        <button
          type="button"
          onClick={() => onSelect(product)}
          aria-label={`View ${product.name} hoodie`}
          className="w-full h-full block focus-visible:outline-2 focus-visible:outline-[#111111]"
        >
          <SafeImage
            src={leadImage}
            alt={`ZORVIQUE ${product.name} hoodie in ${leadVariant?.colorName || 'Signature'}`}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />
        </button>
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
            className={`absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full border inline-flex items-center justify-center transition-colors ${
              wishlisted
                ? 'bg-[#111111] border-[#111111] text-[#FF7300]'
                : 'bg-[#FFFFFF]/85 border-[#DCDCD5] text-[#111111] hover:bg-[#FFFFFF]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${wishlisted ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      {/* Bottom Row: Name + Category + Swatches Left | Shop CTA Right */}
      <div className="flex items-end justify-between gap-3 mt-4 pt-1">
        <div className="min-w-0 space-y-1.5">
          <div>
            <h3 className="font-display text-[16px] font-semibold text-[#111111] truncate">
              {product.name}
            </h3>
            <p className="text-[12px] text-[#6E6E68] truncate">
              {[product.category, weightText].filter(Boolean).join(' · ')}
            </p>
          </div>

          {product.variants.length > 1 && (
            <div className="flex items-center gap-1.5" aria-label={`${product.variants.length} colors available`}>
              {product.variants.slice(0, 5).map((v) => (
                <span
                  key={v.id}
                  title={v.colorName}
                  className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                  style={{ backgroundColor: v.swatchHex }}
                />
              ))}
              {product.variants.length > 5 && (
                <span className="text-[10px] font-mono text-[#6E6E68]">
                  +{product.variants.length - 5}
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelect(product)}
          aria-label={`Shop ${product.name}`}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2B2B28] transition-colors whitespace-nowrap shrink-0"
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Shop</span>
        </button>
      </div>
    </article>
  );
};

