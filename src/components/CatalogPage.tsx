import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import { filterAndSortHoodies, formatPKR } from '../lib/commerce';
import { getStorefrontVisibleProducts, ProductReviewStat } from '../lib/marketing';
import { HoodieCategory, HoodieProduct, HoodieSize } from '../lib/types';
import { MasonryProductGrid } from './MasonryProductGrid';
import { ProductCard } from './ProductCard';

interface CatalogPageProps {
  hoodies: HoodieProduct[];
  initialCategory: HoodieCategory | 'All';
  freeShippingThresholdPkr?: number;
  wishlistIds?: Set<string>;
  reviewStats?: Record<string, ProductReviewStat>;
  onToggleWishlist?: (product: HoodieProduct) => void;
  onSelectProduct: (product: HoodieProduct) => void;
  onBackHome: () => void;
}

const CATEGORIES: Array<HoodieCategory | 'All'> = [
  'All',
  'Heavyweight',
  'Oversized',
  'Zip-Up',
  'Essential',
];

const SIZES: Array<HoodieSize | 'All'> = ['All', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];
const PAGE_STEP = 12;

export const CatalogPage: React.FC<CatalogPageProps> = ({
  hoodies,
  initialCategory,
  freeShippingThresholdPkr = 12000,
  wishlistIds,
  reviewStats,
  onToggleWishlist,
  onSelectProduct,
  onBackHome,
}) => {
  const [category, setCategory] = useState<HoodieCategory | 'All'>(initialCategory);
  const [size, setSize] = useState<HoodieSize | 'All'>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'gsm-desc'>(
    'featured'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);

  useEffect(() => {
    setCategory(initialCategory);
    setVisibleCount(PAGE_STEP);
  }, [initialCategory]);

  const visibleCatalog = useMemo(() => getStorefrontVisibleProducts(hoodies), [hoodies]);

  const filtered = useMemo(
    () =>
      filterAndSortHoodies(visibleCatalog, {
        category,
        size,
        searchQuery,
        sortBy,
      }),
    [visibleCatalog, category, size, searchQuery, sortBy]
  );

  const displayedProducts = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );
  const hasMore = filtered.length > displayedProducts.length;

  return (
    <section
      aria-label="ZORVIQUE Hoodie Catalog"
      className="w-full min-h-[70vh] bg-[#F7F7F5] py-8 sm:py-10 md:py-14 px-3 sm:px-5 md:px-10 overflow-x-clip"
    >
      <div className="max-w-[1440px] mx-auto">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-[13px] font-medium text-[#52524E] hover:text-[#111111] mb-5 sm:mb-6 px-1 sm:px-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to campaign</span>
        </button>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 pb-6 sm:pb-8 border-b border-[#E5E5DF] px-1 sm:px-0">
          <div>
            <h1 className="font-display font-bold uppercase tracking-[-0.03em] leading-none text-[clamp(2rem,4.5vw,3.5rem)] text-[#111111]">
              {category === 'All' ? 'ALL HOODIES' : category.toUpperCase()}
            </h1>
            <p className="mt-2.5 text-[13px] sm:text-[14px] text-[#6E6E68]">
              Engineered in 420–520 GSM long-staple Pakistani cotton. Free shipping across Pakistan over {formatPKR(freeShippingThresholdPkr)}.
            </p>
          </div>
          <span className="font-mono text-[12px] tabular-nums text-[#52524E]">
            {filtered.length} {filtered.length === 1 ? 'silhouette' : 'silhouettes'}
          </span>
        </div>

        {/* Filter & Sort Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 py-5 sm:py-6 border-b border-[#E5E5DF]">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    setVisibleCount(PAGE_STEP);
                  }}
                  className={`px-3.5 sm:px-4 py-2 text-[12px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#111111] text-[#F7F7F5]'
                      : 'bg-[#EFEFEA] text-[#52524E] hover:text-[#111111]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2 flex-1 sm:flex-initial min-w-[160px]">
              <label htmlFor="catalog-search" className="sr-only">
                Filter hoodies by name or color
              </label>
              <input
                id="catalog-search"
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(PAGE_STEP);
                }}
                placeholder="Search name or color..."
                className="w-full sm:w-52 px-3.5 py-2 text-[13px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-lg text-[#111111] placeholder:text-[#8E8E87] focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <label htmlFor="catalog-size" className="text-[12px] text-[#6E6E68]">
                Size
              </label>
              <select
                id="catalog-size"
                value={size}
                onChange={(e) => {
                  setSize(e.target.value as HoodieSize | 'All');
                  setVisibleCount(PAGE_STEP);
                }}
                className="px-2.5 sm:px-3 py-2 text-[13px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-lg text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                {SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s === 'All' ? 'All sizes' : s}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#6E6E68]" />
              <label htmlFor="catalog-sort" className="sr-only">
                Sort hoodies
              </label>
              <select
                id="catalog-sort"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(
                    e.target.value as 'featured' | 'price-asc' | 'price-desc' | 'gsm-desc'
                  )
                }
                className="px-2.5 sm:px-3 py-2 text-[13px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-lg text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="gsm-desc">Weight: Heaviest GSM</option>
              </select>
            </div>
          </div>
        </div>

        {/* Product Grid */}
        {filtered.length === 0 ? (
          <div className="py-20 text-center space-y-4">
            <p className="font-display text-xl font-semibold text-[#111111]">
              No hoodies match those filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('All');
                setSize('All');
                setSearchQuery('');
                setSortBy('featured');
                setVisibleCount(PAGE_STEP);
              }}
              className="px-5 py-2.5 text-[13px] font-medium bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <>
            <MasonryProductGrid
              testId="catalog-product-grid"
              items={displayedProducts}
              getKey={(product) => product.id}
              className="pt-6 sm:pt-8"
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

            {hasMore && (
              <div className="flex flex-col items-center gap-2 pt-10">
                <p className="text-[12px] font-mono text-[#6E6E68]">
                  Showing {displayedProducts.length} of {filtered.length} products
                </p>
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
                  className="px-7 py-2.5 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] transition-colors"
                >
                  Load More Products
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
