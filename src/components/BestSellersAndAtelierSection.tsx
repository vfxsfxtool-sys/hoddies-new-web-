import React, { useMemo, useState } from 'react';
import { CAMPAIGN_IMAGES, DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import { formatPKR } from '../lib/commerce';
import { getStorefrontVisibleProducts, ProductReviewStat } from '../lib/marketing';
import { HoodieProduct, StoreSettings } from '../lib/types';
import { MasonryProductGrid } from './MasonryProductGrid';
import { ProductCard } from './ProductCard';
import { SafeImage } from './SafeImage';

interface BestSellersAndAtelierSectionProps {
  hoodies: HoodieProduct[];
  settings?: StoreSettings;
  wishlistIds?: Set<string>;
  reviewStats?: Record<string, ProductReviewStat>;
  onToggleWishlist?: (product: HoodieProduct) => void;
  onSelectProduct: (product: HoodieProduct) => void;
  onSeeAll: () => void;
}

export const BestSellersAndAtelierSection: React.FC<BestSellersAndAtelierSectionProps> = ({
  hoodies,
  settings = DEFAULT_STORE_SETTINGS,
  wishlistIds,
  reviewStats,
  onToggleWishlist,
  onSelectProduct,
  onSeeAll,
}) => {
  const [showAll, setShowAll] = useState(false);

  const visibleCatalog = useMemo(() => getStorefrontVisibleProducts(hoodies), [hoodies]);
  const fullList = useMemo(() => {
    const bestSellers = visibleCatalog.filter((h) => h.isBestSeller);
    return bestSellers.length >= 2 ? bestSellers : visibleCatalog;
  }, [visibleCatalog]);

  const displayGrid = showAll ? fullList : fullList.slice(0, 8);

  const tickerItems = [
    { label: `FREE SHIPPING OVER ${formatPKR(settings.freeShippingThresholdPkr)}`, img: CAMPAIGN_IMAGES.koraChalk },
    { label: 'KNITTED IN FAISALABAD, PAKISTAN', img: CAMPAIGN_IMAGES.vesperObsidian },
    { label: '480–520 GSM COMBED COTTON', img: CAMPAIGN_IMAGES.monolithSlate },
    { label: 'CASH ON DELIVERY NATIONWIDE', img: CAMPAIGN_IMAGES.koraClay },
    { label: '7-DAY EASY EXCHANGES', img: CAMPAIGN_IMAGES.koraMoss },
  ];

  return (
    <>
      {/* Best Sellers Grid */}
      {settings.showBestSellers && displayGrid.length > 0 && (
        <section
          id="best-sellers"
          aria-labelledby="best-sellers-heading"
          className="w-full bg-[#F7F7F5] py-12 sm:py-16 md:py-20 px-3 sm:px-5 md:px-10 border-t border-[#E5E5DF] overflow-x-clip"
        >
          <div className="max-w-[1440px] mx-auto">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 mb-8 sm:mb-10 px-1 sm:px-0">
              <h2
                id="best-sellers-heading"
                className="font-display font-bold uppercase tracking-[-0.03em] leading-none text-[clamp(2rem,4.5vw,3.5rem)]"
              >
                <span className="text-[#111111]">BEST </span>
                <span className="text-[#A8A8A0]">SELLERS</span>
              </h2>
              <div className="flex flex-col md:items-end gap-1">
                <p className="text-[13px] sm:text-[14px] text-[#52524E]">
                  {settings.bestSellersSubtitle}
                </p>
                <button
                  type="button"
                  onClick={onSeeAll}
                  className="text-[13px] font-semibold text-[#111111] underline underline-offset-4 hover:opacity-75 self-start md:self-end"
                >
                  See all hoodies
                </button>
              </div>
            </div>

            <MasonryProductGrid
              testId="best-sellers-grid"
              items={displayGrid}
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

            {fullList.length > 8 && (
              <div className="flex justify-center mt-8">
                <button
                  type="button"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="px-6 py-2.5 text-[13px] font-semibold rounded-full border border-[#111111] text-[#111111] hover:bg-[#111111] hover:text-[#F7F7F5] transition-colors"
                >
                  {showAll ? 'Show Less' : `Load All (${fullList.length})`}
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Clean Spec Ticker Band */}
      <div
        aria-label="ZORVIQUE delivery and craftsmanship highlights"
        className="w-full bg-[#FFFFFF] border-y border-[#E5E5DF] py-5 overflow-hidden"
      >
        <div className="animate-marquee items-center gap-10">
          {[...tickerItems, ...tickerItems].map((item, idx) => (
            <div key={idx} className="flex items-center gap-4 shrink-0 px-2">
              <span className="font-display text-[18px] md:text-[22px] font-bold tracking-tight text-[#111111] whitespace-nowrap">
                {item.label}
              </span>
              <span className="w-10 h-10 rounded-lg overflow-hidden bg-[#EFEFEA] border border-[#E5E5DF] shrink-0">
                <SafeImage
                  src={item.img}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Made in Faisalabad, Pakistan — Craftsmanship & Mills */}
      {settings.showAtelierSection && (
        <section
          id="craftsmanship"
          aria-labelledby="made-in-faisalabad-heading"
          className="w-full bg-[#F7F7F5] py-16 md:py-24 px-5 md:px-10"
        >
          <div className="max-w-[1440px] mx-auto">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <h2
                id="made-in-faisalabad-heading"
                className="font-display font-bold uppercase tracking-[-0.03em] leading-[0.96] text-[clamp(2.1rem,4.2vw,3.35rem)]"
              >
                <span className="block text-[#A8A8A0]">MADE IN</span>
                <span className="block text-[#111111]">FAISALABAD, PAKISTAN</span>
              </h2>
              <p className="text-[14px] text-[#52524E] max-w-md leading-relaxed">
                {settings.atelierStory}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-6 relative rounded-2xl overflow-hidden bg-[#EAEAE4] min-h-[320px]">
                <SafeImage
                  src={settings.atelierMainImage || CAMPAIGN_IMAGES.faisalabadAtelier}
                  alt="Artisans inspecting heavyweight cotton fleece rolls at ZORVIQUE Faisalabad mill"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-4 left-4 px-3 py-1 bg-[#FFFFFF]/90 backdrop-blur-sm rounded-full text-[12px] font-medium text-[#111111]">
                  The cutting &amp; fleece inspection room
                </span>
              </div>

              <div className="lg:col-span-3 relative rounded-2xl overflow-hidden bg-[#EAEAE4] min-h-[260px]">
                <SafeImage
                  src={settings.atelierDetailImage || CAMPAIGN_IMAGES.onyxSand}
                  alt="Enzyme-washed desert sand 460 GSM fleece detail"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-4 left-4 px-3 py-1 bg-[#FFFFFF]/90 backdrop-blur-sm rounded-full text-[12px] font-medium text-[#111111]">
                  Enzyme pre-shrunk wash
                </span>
              </div>

              <div className="lg:col-span-3 flex flex-col justify-between bg-[#FFFFFF] rounded-2xl p-6 border border-[#E5E5DF] space-y-6">
                <div>
                  <p className="font-display text-[22px] font-bold text-[#111111] tabular-nums">
                    2 <span className="text-[15px] font-medium text-[#6E6E68]">family mills</span>
                  </p>
                  <p className="text-[13px] text-[#52524E] mt-1 leading-relaxed">
                    One knits and enzyme-dyes raw cotton fleece; the second cuts and double-needle stitches every silhouette.
                  </p>
                </div>
                <div className="pt-5 border-t border-[#E5E5DF]">
                  <p className="font-display text-[22px] font-bold text-[#111111] tabular-nums">
                    480 GSM <span className="text-[15px] font-medium text-[#6E6E68]">minimum</span>
                  </p>
                  <p className="text-[13px] text-[#52524E] mt-1 leading-relaxed">
                    Dense loop-back cotton that holds architectural shoulders without polyester fleece pilling.
                  </p>
                </div>
                <div className="pt-5 border-t border-[#E5E5DF]">
                  <p className="font-display text-[22px] font-bold text-[#111111] tabular-nums">
                    24h <span className="text-[15px] font-medium text-[#6E6E68]">dispatch</span>
                  </p>
                  <p className="text-[13px] text-[#52524E] mt-1 leading-relaxed">
                    Shipped across Lahore, Karachi, Islamabad, and 80+ cities with Cash on Delivery.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
};
