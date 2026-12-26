import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import {
  formatPKR,
  formatProductWeight,
  getDefaultVariant,
  getEffectiveVariantPricing,
  getVariantImages,
  resolveCollectionProducts,
} from '../lib/commerce';
import { HeroCollection, HoodieProduct, HoodieVariant, StoreSettings } from '../lib/types';
import { SafeImage } from './SafeImage';

interface HeroSectionProps {
  collections: HeroCollection[];
  hoodies: HoodieProduct[];
  settings?: StoreSettings;
  onSelectProduct: (product: HoodieProduct, variantId?: string) => void;
  onOpenSizeGuide: () => void;
}

interface ExitingSnapshot {
  key: string;
  heroWord: string;
  imageUrl: string;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  collections,
  hoodies,
  settings = DEFAULT_STORE_SETTINGS,
  onSelectProduct,
  onOpenSizeGuide,
}) => {
  const heroCollections = collections.slice(0, 5);

  const [activeIndex, setActiveIndex] = useState(0);
  const [exitingSnapshot, setExitingSnapshot] = useState<ExitingSnapshot | null>(null);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [transitionTick, setTransitionTick] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [selectedProductByCollection, setSelectedProductByCollection] = useState<
    Record<string, string>
  >({});
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<Record<string, string>>(
    {}
  );
  const [isAutoPlaying, setIsAutoPlaying] = useState(settings.heroAutoRotate);

  useEffect(() => {
    setIsAutoPlaying(settings.heroAutoRotate);
  }, [settings.heroAutoRotate]);

  const exitTimerRef = useRef<number | null>(null);

  const safeIndex = activeIndex < heroCollections.length ? activeIndex : 0;
  const activeCollection = heroCollections[safeIndex];

  const getProductForCollection = useCallback(
    (col: HeroCollection): { product: HoodieProduct; allProducts: HoodieProduct[] } | null => {
      const colProducts = resolveCollectionProducts(col, hoodies);
      if (colProducts.length === 0) return null;
      const chosenId = selectedProductByCollection[col.id];
      const product = colProducts.find((p) => p.id === chosenId) || colProducts[0];
      return { product, allProducts: colProducts };
    },
    [hoodies, selectedProductByCollection]
  );

  const getActiveVariant = useCallback(
    (product: HoodieProduct): HoodieVariant => {
      const preferred = selectedVariantByProduct[product.id];
      return getDefaultVariant(product, preferred) || product.variants[0];
    },
    [selectedVariantByProduct]
  );

  const activeBundle = activeCollection ? getProductForCollection(activeCollection) : null;
  const activeProduct = activeBundle?.product || null;
  const collectionProducts = activeBundle?.allProducts || [];
  const activeVariant = activeProduct ? getActiveVariant(activeProduct) : null;
  const activeVariantImage = activeVariant
    ? getVariantImages(activeVariant, activeProduct)[0] || activeVariant.imageUrl
    : '';
  const activePricing = activeProduct
    ? getEffectiveVariantPricing(activeProduct, activeVariant)
    : null;

  const startTransition = useCallback(
    (dir: 'next' | 'prev', applyNextState: () => void) => {
      if (!activeCollection || !activeProduct || !activeVariant) {
        applyNextState();
        return;
      }
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
      }
      setHasInteracted(true);
      setDirection(dir);
      setExitingSnapshot({
        key: `${activeCollection.id}-${activeProduct.id}-${transitionTick}`,
        heroWord: activeCollection.heroWord || activeCollection.name.toUpperCase(),
        imageUrl: activeVariantImage,
      });
      setTransitionTick((t) => t + 1);
      applyNextState();
      exitTimerRef.current = window.setTimeout(() => {
        setExitingSnapshot(null);
      }, 840);
    },
    [activeCollection, activeProduct, activeVariant, transitionTick]
  );

  const transitionToIndex = useCallback(
    (nextIdx: number, dir: 'next' | 'prev') => {
      if (nextIdx === safeIndex || heroCollections.length <= 1) return;
      startTransition(dir, () => {
        setActiveIndex(nextIdx);
      });
    },
    [safeIndex, heroCollections.length, startTransition]
  );

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isAutoPlaying || heroCollections.length <= 1) return;
    const timer = window.setInterval(() => {
      transitionToIndex((safeIndex + 1) % heroCollections.length, 'next');
    }, 4800);
    return () => window.clearInterval(timer);
  }, [isAutoPlaying, heroCollections.length, safeIndex, transitionToIndex]);

  if (!activeCollection || !activeProduct || !activeVariant) return null;

  const goPrev = () => {
    setIsAutoPlaying(false);
    transitionToIndex(
      (safeIndex - 1 + heroCollections.length) % heroCollections.length,
      'prev'
    );
  };

  const goNext = () => {
    setIsAutoPlaying(false);
    transitionToIndex((safeIndex + 1) % heroCollections.length, 'next');
  };

  const handleSelectCollectionProduct = (productId: string, idx: number) => {
    if (productId === activeProduct.id) return;
    setIsAutoPlaying(false);
    const currentProductIdx = collectionProducts.findIndex((p) => p.id === activeProduct.id);
    const dir = idx >= currentProductIdx ? 'next' : 'prev';
    startTransition(dir, () => {
      setSelectedProductByCollection((prev) => ({
        ...prev,
        [activeCollection.id]: productId,
      }));
    });
  };

  const activeWordText = activeCollection.heroWord || activeCollection.name.toUpperCase();

  const wordEnterClass = hasInteracted
    ? direction === 'next'
      ? 'animate-word-in-right'
      : 'animate-word-in-left'
    : '';
  const wordExitClass =
    direction === 'next' ? 'animate-word-out-left' : 'animate-word-out-right';

  const productEnterClass = hasInteracted
    ? direction === 'next'
      ? 'animate-hero-in-right'
      : 'animate-hero-in-left'
    : '';
  const productExitClass =
    direction === 'next' ? 'animate-hero-out-left' : 'animate-hero-out-right';

  const featherMaskStyle: React.CSSProperties = {
    WebkitMaskImage:
      'radial-gradient(ellipse 58% 66% at 50% 50%, rgba(0,0,0,1) 56%, rgba(0,0,0,0) 92%)',
    maskImage:
      'radial-gradient(ellipse 58% 66% at 50% 50%, rgba(0,0,0,1) 56%, rgba(0,0,0,0) 92%)',
  };

  const getWordSizeClass = (word: string) => {
    const len = word.trim().length;
    if (len >= 12) {
      return 'text-[clamp(1.85rem,8.8vw,8.25rem)]';
    }
    if (len >= 9) {
      return 'text-[clamp(2.15rem,10.5vw,9.75rem)]';
    }
    if (len >= 7) {
      return 'text-[clamp(2.65rem,12.8vw,11.75rem)]';
    }
    if (len >= 5) {
      return 'text-[clamp(3.6rem,16.5vw,15rem)]';
    }
    return 'text-[clamp(4.5rem,19.5vw,18.5rem)]';
  };

  return (
    <section
      aria-label="Featured ZORVIQUE Hoodie Collections"
      className="relative w-full bg-[#F7F7F5] border-b border-[#E5E5DF] overflow-hidden"
    >
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-5 pb-8 md:pt-7 md:pb-12">
        {/* Top Row: Origin Note | Collection Switcher Tabs | Carousel Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 md:mb-6">
          <div className="text-[12px] leading-snug text-[#52524E] font-medium">
            <p>{settings.heroOriginLine1}</p>
            <p>{settings.heroOriginLine2}</p>
          </div>

          {/* Centered Horizontal Pill-Style Collection Navigation */}
          <div
            role="tablist"
            aria-label="Featured hoodie collections"
            className="no-scrollbar inline-flex items-center gap-1 p-1 bg-[#EFEFEA]/75 backdrop-blur-[6px] backdrop-saturate-150 border border-[#DCDCD5]/90 rounded-full self-start md:self-auto overflow-x-auto max-w-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          >
            {heroCollections.map((collection, idx) => {
              const isSelected = idx === safeIndex;
              return (
                <button
                  key={collection.id}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  onClick={() => {
                    setIsAutoPlaying(false);
                    transitionToIndex(idx, idx >= safeIndex ? 'next' : 'prev');
                  }}
                  className={`inline-flex items-center justify-center px-3.5 py-1.5 text-[12px] font-medium leading-none rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] whitespace-nowrap shrink-0 antialiased ${
                    isSelected
                      ? 'bg-[#111111] text-[#F7F7F5] shadow-xs'
                      : 'text-[#52524E] hover:text-[#111111] hover:bg-[#FFFFFF]/65'
                  }`}
                >
                  {collection.name}
                </button>
              );
            })}
          </div>

          {/* Auto-play + Previous / Next Counter */}
          <div className="flex items-center gap-2 self-end md:self-auto">
            <button
              type="button"
              onClick={() => setIsAutoPlaying((prev) => !prev)}
              aria-label={isAutoPlaying ? 'Pause showcase' : 'Auto-cycle showcase'}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#DCDCD5]/90 bg-[#FFFFFF]/75 backdrop-blur-[6px] backdrop-saturate-150 text-[#111111] hover:bg-[#FFFFFF] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] antialiased"
            >
              {isAutoPlaying ? (
                <Pause className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              ) : (
                <Play className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              )}
            </button>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous collection"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#DCDCD5]/90 bg-[#FFFFFF]/75 backdrop-blur-[6px] backdrop-saturate-150 text-[#111111] hover:bg-[#FFFFFF] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] antialiased"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            </button>
            <span className="font-mono text-[12px] tabular-nums text-[#52524E] min-w-[34px] text-center leading-none">
              {safeIndex + 1}/{heroCollections.length}
            </span>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next collection"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#DCDCD5]/90 bg-[#FFFFFF]/75 backdrop-blur-[6px] backdrop-saturate-150 text-[#111111] hover:bg-[#FFFFFF] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] antialiased"
            >
              <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            </button>
          </div>
        </div>

        {/* Center Signature Stage: Staggered Giant Typography Synced Behind Floating Hoodie */}
        <div className="relative flex flex-col items-center justify-center min-h-[300px] sm:min-h-[420px] md:min-h-[475px] my-1">
          {/* Outgoing Background Wordmark */}
          {exitingSnapshot && (
            <div
              key={`${exitingSnapshot.key}-word-exit`}
              aria-hidden="true"
              className={`${wordExitClass} absolute inset-0 flex items-center justify-center -translate-y-4 sm:-translate-y-6 pointer-events-none select-none overflow-hidden`}
            >
              <span
                className={`font-display font-black uppercase tracking-[0.01em] text-[#111111]/92 leading-none ${getWordSizeClass(
                  exitingSnapshot.heroWord
                )} whitespace-nowrap`}
              >
                {exitingSnapshot.heroWord}
              </span>
            </div>
          )}

          {/* Active Background Architectural Wordmark (Staggered Spring-Like Sync) */}
          <div
            key={`${activeCollection.id}-${activeProduct.id}-${transitionTick}-word-enter`}
            aria-hidden="true"
            className={`${wordEnterClass} absolute inset-0 flex items-center justify-center -translate-y-4 sm:-translate-y-6 pointer-events-none select-none overflow-hidden`}
          >
            <span
              className={`font-display font-black uppercase tracking-[0.01em] text-[#111111]/92 leading-none ${getWordSizeClass(
                activeWordText
              )} whitespace-nowrap`}
            >
              {activeWordText}
            </span>
          </div>

          {/* Outgoing Hoodie Slide */}
          {exitingSnapshot && (
            <div
              key={`${exitingSnapshot.key}-prod-exit`}
              aria-hidden="true"
              className={`${productExitClass} pointer-events-none absolute z-10 w-[235px] h-[235px] sm:w-[330px] sm:h-[330px] md:w-[390px] md:h-[390px] translate-y-3 flex items-center justify-center`}
            >
              <div className="w-full h-full" style={featherMaskStyle}>
                <SafeImage
                  src={exitingSnapshot.imageUrl}
                  alt=""
                  className="w-full h-full object-contain object-center brightness-[1.03] contrast-[1.02]"
                />
              </div>
            </div>
          )}

          {/* Active Foreground Floating Hoodie */}
          <div
            key={`${activeCollection.id}-${activeProduct.id}-${transitionTick}-prod-enter`}
            className={`${productEnterClass} relative z-10 w-[235px] h-[235px] sm:w-[330px] sm:h-[330px] md:w-[390px] md:h-[390px] translate-y-3 flex items-center justify-center`}
          >
            <button
              type="button"
              onClick={() => onSelectProduct(activeProduct, activeVariant.id)}
              aria-label={`View ${activeProduct.name} from ${activeCollection.name} collection`}
              style={featherMaskStyle}
              className="group relative w-full h-full overflow-hidden focus-visible:outline-2 focus-visible:outline-[#111111]"
            >
              <SafeImage
                key={activeVariant.id}
                src={activeVariantImage}
                alt={`ZORVIQUE ${activeCollection.name} — ${activeProduct.name} hoodie in ${activeVariant.colorName}`}
                className="animate-color-fade w-full h-full object-contain object-center brightness-[1.03] contrast-[1.02] transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            </button>
          </div>
        </div>

        {/* Technical GSM & Fit Ruler Line */}
        <div className="max-w-4xl mx-auto mt-3 mb-6">
          <div className="relative flex items-center justify-center sm:justify-between border-t border-[#D2D2CA] pt-1.5 font-mono text-[10px] tabular-nums text-[#76766F]">
            <span className="hidden sm:inline">380 GSM</span>
            <span className="hidden sm:inline">420 GSM</span>
            <span className="text-[#111111] font-medium">
              {[formatProductWeight(activeProduct), activeProduct.fitLabel].filter(Boolean).join(' · ')}
            </span>
            <span className="hidden sm:inline">500 GSM</span>
            <span className="hidden sm:inline">520 GSM</span>
          </div>
          <div className="mt-1 text-center sm:text-right font-mono text-[10px] text-[#76766F]">
            {[
              'XS – XXL',
              activeProduct.specs?.cotton || activeProduct.fabricComposition,
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>

        {/* Bottom Info & Action Strip */}
        <div className="grid grid-cols-1 md:grid-cols-12 items-start md:items-center gap-5 md:gap-6 pt-3 border-t border-[#E5E5DF]">
          {/* Product Summary & Collection Pieces */}
          <div className="md:col-span-6 min-w-0 space-y-2.5">
            <p className="text-[14px] leading-relaxed text-[#2D2D2A] max-w-lg break-words">
              <button
                type="button"
                onClick={() => onSelectProduct(activeProduct, activeVariant.id)}
                className="font-semibold text-[#111111] underline underline-offset-4 decoration-[#111111]/40 hover:decoration-[#111111] mr-1.5 text-left"
              >
                The {activeProduct.name}.
              </button>
              {activeProduct.shortDescription}
            </p>
            {collectionProducts.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[#6E6E68]">
                <span>{activeCollection.name}:</span>
                {collectionProducts.map((item, idx) => {
                  const isCurrent = item.id === activeProduct.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectCollectionProduct(item.id, idx)}
                      className={`max-w-[210px] truncate px-2 py-0.5 rounded-full transition-colors ${
                        isCurrent
                          ? 'bg-[#111111] text-[#F7F7F5]'
                          : 'bg-[#EFEFEA] text-[#52524E] hover:text-[#111111]'
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Color Swatches Row + Shop CTA Cleanly Positioned Below */}
          <div className="md:col-span-6 min-w-0 flex flex-col items-start md:items-end gap-3.5">
            <div
              data-testid="hero-swatches-row"
              className="flex flex-wrap items-center gap-3 md:justify-end max-w-full"
            >
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeProduct.variants.map((variant) => {
                  const isSelected = variant.id === activeVariant.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      aria-label={`Select color ${variant.colorName}`}
                      aria-pressed={isSelected}
                      onClick={() =>
                        setSelectedVariantByProduct((prev) => ({
                          ...prev,
                          [activeProduct.id]: variant.id,
                        }))
                      }
                      className={`w-7 h-7 rounded-full p-0.5 border transition-transform ${
                        isSelected
                          ? 'border-[#111111] scale-110'
                          : 'border-[#CCCCCC] hover:scale-105'
                      }`}
                    >
                      <span
                        className="block w-full h-full rounded-full border border-black/10"
                        style={{ backgroundColor: variant.swatchHex }}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="min-w-0 text-[12px] leading-tight">
                <p className="font-medium text-[#111111] truncate">{activeVariant.colorName}</p>
                <button
                  type="button"
                  onClick={() => onSelectProduct(activeProduct, activeVariant.id)}
                  className="text-[#6E6E68] hover:text-[#111111] underline underline-offset-2 whitespace-nowrap"
                >
                  Full details
                </button>
              </div>
            </div>

            <div className="w-full flex items-center justify-start md:justify-end min-w-0">
              <button
                type="button"
                data-testid="hero-shop-button"
                onClick={() => onSelectProduct(activeProduct, activeVariant.id)}
                title={`Shop ${activeProduct.name} · ${formatPKR(activePricing?.pricePkr ?? activeProduct.pricePkr)}`}
                className="inline-flex items-center gap-1.5 w-fit max-w-full overflow-hidden px-4 sm:px-5 py-2.5 text-[13px] font-semibold text-[#F7F7F5] bg-[#111111] rounded-full hover:bg-[#2A2A27] transition-colors font-mono tabular-nums leading-none"
              >
                <span className="shrink-0">Shop</span>
                <span className="min-w-0 max-w-[165px] sm:max-w-[230px] truncate">
                  {activeProduct.name}
                </span>
                <span aria-hidden="true" className="shrink-0 opacity-60">
                  ·
                </span>
                <span className="shrink-0 whitespace-nowrap">
                  {formatPKR(activePricing?.pricePkr ?? activeProduct.pricePkr)}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
