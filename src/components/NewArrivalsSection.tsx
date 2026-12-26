import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import { getStorefrontVisibleProducts, ProductReviewStat } from '../lib/marketing';
import { HoodieProduct, StoreSettings } from '../lib/types';
import { MasonryProductGrid } from './MasonryProductGrid';
import { ProductCard } from './ProductCard';

interface NewArrivalsSectionProps {
  hoodies: HoodieProduct[];
  settings?: StoreSettings;
  wishlistIds?: Set<string>;
  reviewStats?: Record<string, ProductReviewStat>;
  onToggleWishlist?: (product: HoodieProduct) => void;
  onSelectProduct: (product: HoodieProduct) => void;
}

export const NewArrivalsSection: React.FC<NewArrivalsSectionProps> = ({
  hoodies,
  settings = DEFAULT_STORE_SETTINGS,
  wishlistIds,
  reviewStats,
  onToggleWishlist,
  onSelectProduct,
}) => {
  const visibleCatalog = useMemo(() => getStorefrontVisibleProducts(hoodies), [hoodies]);
  const displayList = useMemo(() => {
    const newArrivals = visibleCatalog.filter((h) => h.isNewArrival);
    return newArrivals.length >= 2 ? newArrivals : visibleCatalog;
  }, [visibleCatalog]);

  const pageSize = 4;
  const [page, setPage] = useState(0);

  if (displayList.length === 0) return null;

  const totalPages = Math.max(1, Math.ceil(displayList.length / pageSize));
  const safePage = page < totalPages ? page : 0;
  const visibleItems = displayList.slice(
    safePage * pageSize,
    safePage * pageSize + pageSize
  );

  return (
    <section
      id="new-arrivals"
      aria-labelledby="new-arrivals-heading"
      className="w-full bg-[#F7F7F5] py-12 sm:py-16 md:py-20 px-3 sm:px-5 md:px-10 overflow-x-clip"
    >
      <div className="max-w-[1440px] mx-auto">
        <div className="text-center mb-8 sm:mb-10 md:mb-12 px-2">
          <h2
            id="new-arrivals-heading"
            className="font-display font-bold uppercase tracking-[-0.03em] leading-none text-[clamp(2rem,4.5vw,3.5rem)]"
          >
            <span className="text-[#111111]">NEW </span>
            <span className="text-[#A8A8A0]">ARRIVALS</span>
          </h2>
          <p className="mt-2.5 sm:mt-3 text-[13px] sm:text-[14px] text-[#6E6E68] max-w-md mx-auto">
            {settings.newArrivalsSubtitle}
          </p>
        </div>

        <MasonryProductGrid
          testId="new-arrivals-grid"
          items={visibleItems}
          getKey={(product) => product.id}
          renderItem={(product) => (
            <ProductCard
              product={product}
              wishlisted={wishlistIds?.has(product.id) ?? false}
              reviewStat={reviewStats?.[product.id]}
              onToggleWishlist={onToggleWishlist}
              onSelect={onSelectProduct}
            />
          )}
        />

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 mt-7 sm:mt-8">
            <button
              type="button"
              onClick={() => setPage((prev) => (prev - 1 + totalPages) % totalPages)}
              aria-label="Previous new arrivals"
              className="w-10 h-10 inline-flex items-center justify-center rounded-full border border-[#DCDCD5] bg-[#FFFFFF] text-[#111111] hover:bg-[#EFEFEA] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono text-[11px] tabular-nums text-[#6E6E68]">
              {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((prev) => (prev + 1) % totalPages)}
              aria-label="Next new arrivals"
              className="w-10 h-10 inline-flex items-center justify-center rounded-full bg-[#111111] text-[#F7F7F5] hover:bg-[#2A2A27] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
