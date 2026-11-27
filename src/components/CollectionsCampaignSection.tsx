import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { CAMPAIGN_IMAGES, DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import { HoodieCategory, HoodieProduct, StoreSettings } from '../lib/types';
import { SafeImage } from './SafeImage';

interface CollectionsCampaignSectionProps {
  hoodies: HoodieProduct[];
  settings?: StoreSettings;
  onExploreCategory: (category: HoodieCategory | 'All') => void;
  onSelectProduct: (product: HoodieProduct) => void;
}

export const CollectionsCampaignSection: React.FC<CollectionsCampaignSectionProps> = ({
  hoodies,
  settings = DEFAULT_STORE_SETTINGS,
  onExploreCategory,
  onSelectProduct,
}) => {
  const koraProduct =
    hoodies.find((h) => h.id === settings.wornAllDayProductId) ||
    hoodies.find((h) => h.id === 'zrv-kora') ||
    hoodies[0];

  const collections: Array<{
    title: string;
    category: HoodieCategory;
    description: string;
    imageUrl: string;
  }> = [
    {
      title: 'Heavyweight',
      category: 'Heavyweight',
      description: '480–520 GSM French terry engineered for structured drape and warmth.',
      imageUrl: settings.collectionCard1Image || CAMPAIGN_IMAGES.lahoreStreet,
    },
    {
      title: 'Boxy Zip',
      category: 'Zip-Up',
      description: 'Two-way brushed steel zip hoodies tailored for effortless layering.',
      imageUrl: settings.collectionCard2Image || CAMPAIGN_IMAGES.vesperObsidian,
    },
    {
      title: 'Everyday',
      category: 'Essential',
      description: 'Breathable garment-dyed cotton essentials built for daily transit.',
      imageUrl: settings.collectionCard3Image || CAMPAIGN_IMAGES.islamabadMotion,
    },
  ];

  return (
    <>
      {/* Explore Our Collection */}
      <section
        id="collections"
        aria-labelledby="explore-collection-heading"
        className="w-full bg-[#F7F7F5] py-16 md:py-20 px-5 md:px-10 border-t border-[#E5E5DF]"
      >
        <div className="max-w-[1440px] mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <h2
              id="explore-collection-heading"
              className="font-display font-bold uppercase tracking-[-0.03em] leading-[0.96] text-[clamp(2.25rem,4.5vw,3.5rem)]"
            >
              <span className="block text-[#111111]">EXPLORE OUR</span>
              <span className="block text-[#A8A8A0]">COLLECTION</span>
            </h2>
            <p className="text-[14px] text-[#52524E] max-w-sm leading-relaxed">
              {settings.exploreCollectionsSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {collections.map((item) => (
              <div
                key={item.category}
                className="group flex flex-col bg-[#EFEFEA] rounded-2xl overflow-hidden border border-[#E5E5DF]"
              >
                <button
                  type="button"
                  onClick={() => onExploreCategory(item.category)}
                  className="relative aspect-[4/5] w-full overflow-hidden bg-[#E5E5DF] text-left"
                >
                  <SafeImage
                    src={item.imageUrl}
                    alt={`${item.title} ZORVIQUE hoodie collection`}
                    loading="lazy"
                    className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                  />
                </button>
                <div className="p-5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-display text-[17px] font-semibold text-[#111111]">
                      {item.title}
                    </h3>
                    <p className="text-[13px] text-[#6E6E68] mt-1 line-clamp-2">
                      {item.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onExploreCategory(item.category)}
                    aria-label={`Explore ${item.title} hoodies`}
                    className="w-10 h-10 rounded-full bg-[#E84A27] text-[#FFFFFF] inline-flex items-center justify-center shrink-0 hover:bg-[#D13B1A] transition-colors"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-center mt-10">
            <button
              type="button"
              onClick={() => onExploreCategory('All')}
              className="px-6 py-3 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] transition-colors"
            >
              Explore all hoodies
            </button>
          </div>
        </div>
      </section>

      {/* Worn All Day — Signature Asymmetrical Lifestyle Bento */}
      <section
        aria-labelledby="worn-all-day-heading"
        className="w-full bg-[#F7F7F5] py-16 md:py-24 px-5 md:px-10 border-t border-[#E5E5DF]"
      >
        <div className="max-w-[1440px] mx-auto">
          <div className="text-center mb-10 md:mb-14">
            <h2
              id="worn-all-day-heading"
              className="font-display font-bold uppercase tracking-[-0.03em] leading-none text-[clamp(2.25rem,4.5vw,3.5rem)]"
            >
              <span className="text-[#A8A8A0]">WORN </span>
              <span className="text-[#111111]">ALL DAY</span>
            </h2>
            <p className="mt-3 text-[14px] text-[#6E6E68] max-w-md mx-auto">
              {settings.wornAllDaySubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left Editorial Street Portrait */}
            <div className="lg:col-span-4 grid grid-rows-2 gap-5">
              <div className="rounded-2xl overflow-hidden bg-[#EAEAE4] min-h-[260px]">
                <SafeImage
                  src={CAMPAIGN_IMAGES.lahoreStreet}
                  alt="ZORVIQUE chalk hoodie worn in Lahore architectural courtyard"
                  loading="lazy"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="rounded-2xl overflow-hidden bg-[#EAEAE4] min-h-[220px]">
                <SafeImage
                  src={CAMPAIGN_IMAGES.koraClay}
                  alt="ZORVIQUE terracotta clay hoodie close-up"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Center Focal Vermilion Feature Card */}
            <div className="lg:col-span-4 relative rounded-2xl bg-[#E84A27] text-[#FFFFFF] p-7 md:p-8 flex flex-col items-center justify-between text-center overflow-hidden min-h-[520px]">
              {/* Subtle radial gauge ring behind product */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto w-[310px] h-[310px] rounded-full border border-dashed border-white/35"
              />
              <div className="relative z-10">
                <h3 className="font-display text-[28px] md:text-[32px] font-extrabold uppercase tracking-tight leading-[1.02]">
                  HEAVYWEIGHT,
                  <br />
                  ZERO BULK
                </h3>
              </div>

              {koraProduct && (
                <div className="relative z-10 w-[230px] h-[230px] md:w-[260px] md:h-[260px] my-4 rounded-2xl overflow-hidden shadow-xl bg-[#F3F3F1]">
                  <SafeImage
                    src={koraProduct.variants[0]?.imageUrl || CAMPAIGN_IMAGES.koraChalk}
                    alt={`ZORVIQUE ${koraProduct.name} studio silhouette`}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="relative z-10 space-y-4">
                <p className="text-[13px] text-white/90 max-w-xs mx-auto leading-relaxed">
                  Kora’s dense 480 GSM loop-back weave traps warmth naturally while draping cleanly over any layer. 100% combed cotton.
                </p>
                {koraProduct && (
                  <button
                    type="button"
                    onClick={() => onSelectProduct(koraProduct)}
                    className="px-6 py-2.5 text-[13px] font-semibold bg-[#FFFFFF] text-[#111111] rounded-full hover:bg-[#F2F2EE] transition-colors"
                  >
                    Shop {koraProduct.name}
                  </button>
                )}
              </div>
            </div>

            {/* Right Editorial Pair */}
            <div className="lg:col-span-4 grid grid-rows-2 gap-5">
              <div className="rounded-2xl overflow-hidden bg-[#EAEAE4] min-h-[260px]">
                <SafeImage
                  src={CAMPAIGN_IMAGES.islamabadMotion}
                  alt="ZORVIQUE olive moss hoodie worn in Islamabad"
                  loading="lazy"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="rounded-2xl overflow-hidden bg-[#EAEAE4] min-h-[220px]">
                <SafeImage
                  src={CAMPAIGN_IMAGES.driftCobalt}
                  alt="ZORVIQUE cobalt relaxed hoodie studio detail"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
