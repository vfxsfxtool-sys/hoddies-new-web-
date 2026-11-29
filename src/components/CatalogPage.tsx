import React, { useMemo, useState } from 'react';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import { filterAndSortHoodies } from '../lib/commerce';
import { HoodieCategory, HoodieProduct, HoodieSize } from '../lib/types';
import { ProductCard } from './ProductCard';

interface CatalogPageProps {
  hoodies: HoodieProduct[];
  initialCategory: HoodieCategory | 'All';
  wishlistIds?: Set<string>;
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

export const CatalogPage: React.FC<CatalogPageProps> = ({
  hoodies,
  initialCategory,
  wishlistIds,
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

  const filtered = useMemo(
    () =>
      filterAndSortHoodies(hoodies, {
        category,
        size,
        searchQuery,
        sortBy,
      }),
    [hoodies, category, size, searchQuery, sortBy]
  );

  return (
    <section
      aria-label="ZORVIQUE Hoodie Catalog"
      className="w-full min-h-[70vh] bg-[#F7F7F5] py-10 md:py-14 px-5 md:px-10"
    >
      <div className="max-w-[1440px] mx-auto">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-[13px] font-medium text-[#52524E] hover:text-[#111111] mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to campaign</span>
        </button>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E5E5DF]">
          <div>
            <h1 className="font-display font-bold uppercase tracking-[-0.03em] leading-none text-[clamp(2.25rem,4.5vw,3.5rem)] text-[#111111]">
              ALL HOODIES
            </h1>
            <p className="mt-2.5 text-[14px] text-[#6E6E68]">
              Engineered in 420–520 GSM long-staple Pakistani cotton. Free shipping across Pakistan over PKR 12,000.
            </p>
          </div>
          <span className="font-mono text-[12px] tabular-nums text-[#52524E]">
            {filtered.length} {filtered.length === 1 ? 'silhouette' : 'silhouettes'}
          </span>
        </div>

        {/* Filter & Sort Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 py-6 border-b border-[#E5E5DF]">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-4 py-2 text-[12px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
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

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="catalog-search" className="sr-only">
                Filter hoodies by name or color
              </label>
              <input
                id="catalog-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search silhouette or color..."
                className="px-3.5 py-2 text-[13px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-lg text-[#111111] placeholder:text-[#8E8E87] focus:outline-none focus:border-[#111111] w-52"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="catalog-size" className="text-[12px] text-[#6E6E68]">
                Size
              </label>
              <select
                id="catalog-size"
                value={size}
                onChange={(e) => setSize(e.target.value as HoodieSize | 'All')}
                className="px-3 py-2 text-[13px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-lg text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                {SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s === 'All' ? 'All sizes' : s}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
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
                className="px-3 py-2 text-[13px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-lg text-[#111111] focus:outline-none focus:border-[#111111]"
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
              }}
              className="px-5 py-2.5 text-[13px] font-medium bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 md:gap-6 pt-8">
            {filtered.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                wishlisted={wishlistIds?.has(product.id) ?? false}
                onToggleWishlist={onToggleWishlist}
                onSelect={onSelectProduct}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
