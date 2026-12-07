import React, { useState } from 'react';
import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import {
  formatPKR,
  formatProductWeight,
  getDefaultVariant,
  getEffectiveVariantPricing,
  getVariantImages,
} from '../lib/commerce';
import { HoodieProduct, StoreSettings } from '../lib/types';
import { SafeImage } from './SafeImage';

interface CraftBreakdownSectionProps {
  hoodies: HoodieProduct[];
  settings?: StoreSettings;
  onSelectProduct: (product: HoodieProduct, variantId?: string) => void;
  onExploreAll: () => void;
}

const FEATURES = [
  {
    index: '01',
    title: '480 GSM French Terry',
    description:
      'Custom-milled long-staple Pakistani cotton knitted densely for crisp structure without stiffness.',
  },
  {
    index: '02',
    title: 'Double-Lined Hood',
    description:
      'Self-fabric two-layer hood with zero dangling drawcords so the collar frames cleanly on its own.',
  },
  {
    index: '03',
    title: 'Pre-Shrunk Ribbing',
    description:
      'Enzyme-washed 2x2 cotton-elastane cuffs and waistband tested to hold their snap after 50+ washes.',
  },
];

export const CraftBreakdownSection: React.FC<CraftBreakdownSectionProps> = ({
  hoodies,
  settings = DEFAULT_STORE_SETTINGS,
  onSelectProduct,
  onExploreAll,
}) => {
  const featured =
    hoodies.find((h) => h.id === settings.craftFeaturedProductId) ||
    hoodies.find((h) => h.id === 'zrv-kora') ||
    hoodies[0];
  const [activeFeatureIdx, setActiveFeatureIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState(featured?.variants[0]?.id);

  if (!featured) return null;

  const activeVariant =
    featured.variants.find((v) => v.id === selectedVariantId) ||
    getDefaultVariant(featured) ||
    featured.variants[0];
  const activePricing = getEffectiveVariantPricing(featured, activeVariant);
  const activeVariantImage =
    getVariantImages(activeVariant, featured)[0] || activeVariant?.imageUrl || '';

  return (
    <section
      aria-labelledby="comfort-feel-heading"
      className="w-full bg-[#F7F7F5] py-16 md:py-24 px-5 md:px-10 border-t border-[#E5E5DF]"
    >
      <div className="max-w-[1440px] mx-auto">
        <div className="mb-10 md:mb-14">
          <h2
            id="comfort-feel-heading"
            className="font-display font-bold uppercase tracking-[-0.03em] leading-[0.96] text-[clamp(2.25rem,4.5vw,3.5rem)]"
          >
            <span className="block text-[#111111]">COMFORT YOU</span>
            <span className="block text-[#A8A8A0]">CAN FEEL</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: Interactive 01-03 Construction Callouts */}
          <div className="lg:col-span-3 space-y-4">
            {FEATURES.map((feat, idx) => {
              const isActive = idx === activeFeatureIdx;
              return (
                <button
                  key={feat.index}
                  type="button"
                  onClick={() => setActiveFeatureIdx(idx)}
                  className={`w-full text-left p-5 rounded-2xl border transition-colors ${
                    isActive
                      ? 'bg-[#FFFFFF] border-[#111111]'
                      : 'bg-[#EFEFEA] border-[#E5E5DF] hover:border-[#C5C5BD]'
                  }`}
                >
                  <span className="block font-mono text-[11px] text-[#76766F] mb-1">
                    {feat.index}
                  </span>
                  <h3 className="font-display text-[16px] font-semibold text-[#111111]">
                    {feat.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] text-[#52524E] leading-relaxed">
                    {feat.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Center: Interactive Studio Hoodie Preview */}
          <div className="lg:col-span-6 flex items-center justify-center">
            <div className="relative w-full max-w-[460px] aspect-square rounded-3xl overflow-hidden bg-[#EFEFEA] border border-[#E5E5DF]">
              <SafeImage
                src={activeVariantImage}
                alt={`ZORVIQUE ${featured.name} in ${activeVariant?.colorName}`}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Right: Technical Specs, Colour Selector & Purchase CTA */}
          <div className="lg:col-span-3 space-y-6">
            <div className="grid grid-cols-3 gap-3 pb-5 border-b border-[#E5E5DF]">
              <div>
                <p className="font-mono text-[18px] font-semibold text-[#111111] tabular-nums">
                  {formatProductWeight(featured) || '—'}
                </p>
                <p className="text-[11px] text-[#6E6E68] mt-0.5">fabric weight</p>
              </div>
              <div>
                <p className="font-mono text-[18px] font-semibold text-[#111111] tabular-nums">
                  100%
                </p>
                <p className="text-[11px] text-[#6E6E68] mt-0.5">combed cotton</p>
              </div>
              <div>
                <p className="font-mono text-[18px] font-semibold text-[#111111] tabular-nums">
                  &lt;1%
                </p>
                <p className="text-[11px] text-[#6E6E68] mt-0.5">shrinkage</p>
              </div>
            </div>

            <div>
              <p className="text-[12px] text-[#6E6E68] mb-2.5">
                Colour <span className="font-medium text-[#111111] ml-1">{activeVariant?.colorName}</span>
              </p>
              <div className="flex items-center gap-2.5">
                {featured.variants.map((variant) => {
                  const isSelected = variant.id === activeVariant?.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      aria-label={`Preview ${featured.name} in ${variant.colorName}`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedVariantId(variant.id)}
                      className={`w-11 h-11 rounded-xl overflow-hidden border-2 transition-transform ${
                        isSelected
                          ? 'border-[#111111] scale-105'
                          : 'border-[#E2E2DC] hover:border-[#9E9E96]'
                      }`}
                    >
                      <SafeImage
                        src={variant.imageUrl}
                        alt={variant.colorName}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="text-[13px] text-[#52524E] leading-relaxed">
              Free nationwide shipping over {formatPKR(settings.freeShippingThresholdPkr)}, Cash on Delivery across Pakistan, and 7-day hassle-free exchanges.
            </p>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => onSelectProduct(featured, activeVariant?.id)}
                className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] transition-colors"
              >
                <span className="truncate">Shop The {featured.name}</span>
                <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                  {formatPKR(activePricing.pricePkr)}
                </span>
              </button>
              <button
                type="button"
                onClick={onExploreAll}
                className="text-center text-[12px] font-medium text-[#52524E] hover:text-[#111111] underline underline-offset-4 py-1"
              >
                See all hoodies
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
