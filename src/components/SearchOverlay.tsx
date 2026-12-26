import React, { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  filterAndSortHoodies,
  formatProductWeight,
  getDefaultVariant,
  getEffectiveVariantPricing,
  getPrimaryProductImage,
  splitPKR,
} from '../lib/commerce';
import { HoodieProduct } from '../lib/types';
import { getStorefrontVisibleProducts } from '../lib/marketing';
import { SafeImage } from './SafeImage';

interface SearchOverlayProps {
  open: boolean;
  hoodies: HoodieProduct[];
  onClose: () => void;
  onSelectProduct: (product: HoodieProduct) => void;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  open,
  hoodies,
  onClose,
  onSelectProduct,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const results = useMemo(
    () => filterAndSortHoodies(getStorefrontVisibleProducts(hoodies), { searchQuery: query }),
    [hoodies, query]
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search ZORVIQUE hoodies"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-xs pt-16 px-4"
    >
      <div className="w-full max-w-2xl bg-[#F7F7F5] rounded-3xl border border-[#DCDCD5] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E5E5DF] bg-[#FFFFFF]">
          <Search className="w-4 h-4 text-[#6E6E68] shrink-0" />
          <label htmlFor="global-search-input" className="sr-only">
            Search ZORVIQUE hoodies
          </label>
          <input
            id="global-search-input"
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Kora, Vesper, 480 GSM, terracotta..."
            className="flex-1 bg-transparent text-[15px] text-[#111111] placeholder:text-[#8E8E87] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="w-8 h-8 rounded-full hover:bg-[#EFEFEA] inline-flex items-center justify-center text-[#111111]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-4 space-y-2">
          {results.length === 0 ? (
            <p className="py-10 text-center text-[14px] text-[#6E6E68]">
              No hoodies found for “{query}”.
            </p>
          ) : (
            results.map((product) => {
              const defVariant = getDefaultVariant(product);
              const pricing = getEffectiveVariantPricing(product, defVariant);
              const thumb = getPrimaryProductImage(product);
              const weightLabel = formatProductWeight(product);
              const salePkr = splitPKR(pricing.pricePkr);
              const comparePkr = pricing.compareAtPkr ? splitPKR(pricing.compareAtPkr) : null;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectProduct(product);
                  }}
                  className="w-full flex items-center justify-between gap-4 p-3 rounded-2xl hover:bg-[#EFEFEA] transition-colors text-left"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-14 w-auto max-w-[72px] rounded-xl overflow-hidden bg-[#E7E7E1] shrink-0">
                      <SafeImage
                        src={thumb}
                        alt={product.name}
                        className="h-14 w-auto max-w-full block"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-[15px] font-semibold text-[#111111] truncate">
                        {product.name}
                      </p>
                      <p className="text-[12px] text-[#6E6E68] truncate">
                        {[
                          product.category,
                          weightLabel,
                          `${product.variants.length} colours`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-0.5 text-right font-mono tabular-nums shrink-0">
                    {comparePkr && (
                      <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[11px] text-[#8E8E87] line-through">
                        <span>{comparePkr.currency}</span>
                        <span>{comparePkr.amount}</span>
                      </span>
                    )}
                    <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[13px] font-medium text-[#111111]">
                      <span>{salePkr.currency}</span>
                      <span>{salePkr.amount}</span>
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
