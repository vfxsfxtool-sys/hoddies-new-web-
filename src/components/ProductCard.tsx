import React from 'react';
import { ShoppingBag } from 'lucide-react';
import { formatPKR } from '../lib/commerce';
import { HoodieProduct } from '../lib/types';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: HoodieProduct;
  onSelect: (product: HoodieProduct) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onSelect }) => {
  const leadVariant = product.variants[0];

  return (
    <article className="group flex flex-col justify-between bg-[#EFEFEA] rounded-2xl p-5 transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-16px_rgba(17,17,17,0.16)]">
      {/* Top Row: Clean Unboxed Status Text + Tabular PKR Price */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <span className="text-[12px] font-medium text-[#52524E] leading-tight">
          {product.badge ? product.badge : `${product.gsm} GSM`}
        </span>
        <div className="text-right font-mono tabular-nums leading-tight">
          {product.compareAtPkr && (
            <span className="text-[11px] text-[#8E8E87] line-through mr-2">
              {formatPKR(product.compareAtPkr)}
            </span>
          )}
          <span className="text-[14px] font-medium text-[#111111]">
            {formatPKR(product.pricePkr)}
          </span>
        </div>
      </div>

      {/* Studio Product Image */}
      <button
        type="button"
        onClick={() => onSelect(product)}
        aria-label={`View ${product.name} hoodie`}
        className="relative w-full aspect-square rounded-xl overflow-hidden bg-[#E7E7E1] my-1 focus-visible:outline-2 focus-visible:outline-[#111111]"
      >
        <SafeImage
          src={leadVariant?.imageUrl || ''}
          alt={`ZORVIQUE ${product.name} hoodie in ${leadVariant?.colorName || 'Signature'}`}
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
      </button>

      {/* Bottom Row: Name + Category Left | Shop CTA Right */}
      <div className="flex items-end justify-between gap-3 mt-4 pt-1">
        <div className="min-w-0">
          <h3 className="font-display text-[16px] font-semibold text-[#111111] truncate">
            {product.name}
          </h3>
          <p className="text-[12px] text-[#6E6E68] truncate">
            {product.category} · {product.gsm} GSM
          </p>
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
