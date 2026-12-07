import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Heart,
  Play,
  Ruler,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react';
import {
  formatPKR,
  formatProductWeight,
  getDefaultVariant,
  getEffectiveVariantPricing,
  getFirstAvailableSize,
  getPrimaryProductImage,
  getProductDisplaySizes,
  getProductVideos,
  getSizeInventoryStatus,
  getVariantImages,
  getVariantSizeEntry,
  getVariantSizeStock,
  getVariantSku,
  getVariantStock,
  isVariantSizeAvailable,
  LOW_STOCK_THRESHOLD,
  resolveProductRecommendations,
  splitPKR,
} from '../lib/commerce';
import { HoodieProduct, HoodieSize, ProductReview } from '../lib/types';
import { SafeImage } from './SafeImage';

interface ProductDetailModalProps {
  product: HoodieProduct | null;
  products?: HoodieProduct[];
  initialVariantId?: string;
  lowStockThreshold?: number;
  reviews?: ProductReview[];
  isWishlisted?: boolean;
  onToggleWishlist?: (product: HoodieProduct, variantId?: string, size?: HoodieSize) => void;
  onSelectProduct?: (product: HoodieProduct, variantId?: string) => void;
  onClose: () => void;
  onAddToBag: (product: HoodieProduct, variantId: string, size: HoodieSize, quantity: number) => void;
  onOpenSizeGuide: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  products = [],
  initialVariantId,
  lowStockThreshold = LOW_STOCK_THRESHOLD,
  reviews = [],
  isWishlisted = false,
  onToggleWishlist,
  onSelectProduct,
  onClose,
  onAddToBag,
  onOpenSizeGuide,
}) => {
  const modalScrollRef = useRef<HTMLDivElement | null>(null);
  const productSyncKey = product ? `${product.id}::${initialVariantId || ''}` : '';
  const [syncedKey, setSyncedKey] = useState<string>('');
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<HoodieSize | ''>('');
  const [quantity, setQuantity] = useState(1);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [activeVideoIndex, setActiveVideoIndex] = useState<number | null>(null);

  if (product && syncedKey !== productSyncKey) {
    const initialVariant = getDefaultVariant(product, initialVariantId);
    setSyncedKey(productSyncKey);
    setSelectedVariantId(initialVariant?.id || '');
    setSelectedSize(getFirstAvailableSize(initialVariant, product, 'L'));
    setQuantity(1);
    setActiveImageIndex(0);
    setActiveVideoIndex(null);
  } else if (!product && syncedKey !== '') {
    setSyncedKey('');
  }

  useEffect(() => {
    if (!productSyncKey) return;
    const container = modalScrollRef.current;
    if (!container) return;
    const startTop = container.scrollTop;
    if (startTop <= 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      container.scrollTop = 0;
      return;
    }

    let rafId = 0;
    const duration = 220;
    const startTime = performance.now();
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - startTime) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      container.scrollTop = Math.round(startTop * (1 - eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        container.scrollTop = 0;
      }
    };
    rafId = window.requestAnimationFrame(step);
    const fallbackTimer = window.setTimeout(() => {
      if (modalScrollRef.current) {
        modalScrollRef.current.scrollTop = 0;
      }
    }, duration + 60);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(fallbackTimer);
    };
  }, [productSyncKey]);

  const resolvedRecommendations = useMemo(
    () => resolveProductRecommendations(product, products),
    [product, products]
  );

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ||
    getDefaultVariant(product) ||
    product.variants[0];

  const variantImages = getVariantImages(activeVariant, product);
  const variantVideos = getProductVideos(product, activeVariant);
  const safeImageIndex =
    activeImageIndex >= 0 && activeImageIndex < variantImages.length ? activeImageIndex : 0;
  const currentImage =
    variantImages[safeImageIndex] || variantImages[0] || activeVariant?.imageUrl || '';
  const currentVideo =
    activeVideoIndex !== null ? variantVideos[activeVideoIndex] || null : null;
  const weightText = formatProductWeight(product);
  const fabricText = (product.specs?.cotton || product.fabricComposition || '').trim();

  const displaySizes = getProductDisplaySizes(product, activeVariant);
  const variantStock = getVariantStock(activeVariant, product);
  const selectedSizeEntry = selectedSize
    ? getVariantSizeEntry(activeVariant, product, selectedSize)
    : null;
  const sizeStock = selectedSize
    ? getVariantSizeStock(activeVariant, product, selectedSize)
    : 0;
  const sizeStatus = selectedSizeEntry
    ? getSizeInventoryStatus(selectedSizeEntry, lowStockThreshold)
    : null;
  const variantSku = getVariantSku(product, activeVariant, selectedSize || undefined);
  const pricing = getEffectiveVariantPricing(product, activeVariant);
  const salePkr = splitPKR(pricing.pricePkr);
  const comparePkr = pricing.compareAtPkr ? splitPKR(pricing.compareAtPkr) : null;
  const canAddSelectedSize = Boolean(selectedSize && sizeStock > 0);
  const maxSelectableQty = Math.max(1, Math.min(10, sizeStock));
  const effectiveQty = canAddSelectedSize ? Math.min(quantity, maxSelectableQty) : 0;
  const approvedReviews = reviews.filter(
    (r) => r.productId === product.id && r.status === 'approved'
  );
  const avgRating =
    approvedReviews.length > 0
      ? (
          approvedReviews.reduce((sum, r) => sum + r.rating, 0) / approvedReviews.length
        ).toFixed(1)
      : null;

  const handleSelectColor = (variantId: string) => {
    const nextVariant = product.variants.find((v) => v.id === variantId);
    setSelectedVariantId(variantId);
    setActiveImageIndex(0);
    setActiveVideoIndex(null);
    setQuantity(1);
    if (selectedSize && !isVariantSizeAvailable(nextVariant, product, selectedSize)) {
      setSelectedSize('');
    }
  };

  const hasRecommendations = Boolean(
    onSelectProduct &&
      (resolvedRecommendations.betterDeals.length > 0 ||
        resolvedRecommendations.similarProducts.length > 0)
  );

  return (
    <div
      ref={modalScrollRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
    >
      <div className="relative w-full max-w-5xl bg-[#F7F7F5] rounded-3xl overflow-hidden shadow-2xl border border-[#DCDCD5] my-auto">
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
          {onToggleWishlist && (
            <button
              type="button"
              onClick={() =>
                onToggleWishlist(product, activeVariant?.id, selectedSize || undefined)
              }
              aria-label={
                isWishlisted
                  ? `Remove ${product.name} from wishlist`
                  : `Save ${product.name} to wishlist`
              }
              aria-pressed={isWishlisted}
              className={`w-10 h-10 rounded-full border inline-flex items-center justify-center transition-colors ${
                isWishlisted
                  ? 'bg-[#111111] border-[#111111] text-[#FF7300]'
                  : 'bg-[#FFFFFF]/90 border-[#DCDCD5] text-[#111111] hover:bg-[#EFEFEA]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="w-10 h-10 rounded-full bg-[#FFFFFF]/90 border border-[#DCDCD5] text-[#111111] inline-flex items-center justify-center hover:bg-[#EFEFEA] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          {/* Left: Variant-Scoped Studio Product Gallery */}
          <div className="md:col-span-6 bg-[#EFEFEA] p-6 md:p-10 flex flex-col justify-between">
            <div className="aspect-square w-full rounded-2xl overflow-hidden bg-[#E7E7E1] relative">
              {currentVideo ? (
                <video
                  key={currentVideo}
                  src={currentVideo}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <SafeImage
                  key={`${activeVariant?.id}-${currentImage}`}
                  src={currentImage}
                  alt={`ZORVIQUE ${product.name} in ${activeVariant?.colorName}`}
                  className="animate-color-fade w-full h-full object-cover transition-opacity duration-300"
                />
              )}

              {pricing.discountPct > 0 && (
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-[#111111] text-[#F7F7F5] whitespace-nowrap">
                  {pricing.discountPct}% OFF
                </span>
              )}
            </div>

            {(variantImages.length > 1 || variantVideos.length > 0) && (
              <div
                data-testid="pdp-gallery-thumbnails"
                className="flex items-center gap-2.5 mt-4 flex-wrap"
              >
                {variantImages.map((imgUrl, idx) => {
                  const active = activeVideoIndex === null && idx === safeImageIndex;
                  return (
                    <button
                      key={`${activeVariant?.id}-${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => {
                        setActiveVideoIndex(null);
                        setActiveImageIndex(idx);
                      }}
                      aria-pressed={active}
                      aria-label={`View ${activeVariant?.colorName} photo ${idx + 1}`}
                      className={`w-14 h-14 rounded-xl overflow-hidden border-2 transition-all shrink-0 ${
                        active
                          ? 'border-[#111111] scale-[1.03]'
                          : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <SafeImage
                        src={imgUrl}
                        alt={`${activeVariant?.colorName || product.name} ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
                {variantVideos.map((vidUrl, idx) => {
                  const active = activeVideoIndex === idx;
                  return (
                    <button
                      key={`vid-${idx}-${vidUrl}`}
                      type="button"
                      onClick={() => setActiveVideoIndex(idx)}
                      aria-label={`Play product video ${idx + 1}`}
                      className={`w-14 h-14 rounded-xl overflow-hidden border-2 bg-[#111111] text-[#F7F7F5] inline-flex flex-col items-center justify-center gap-0.5 transition-all shrink-0 ${
                        active
                          ? 'border-[#111111] ring-2 ring-[#111111]/30'
                          : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span className="text-[9px] font-mono uppercase">
                        {variantVideos.length > 1 ? `Vid ${idx + 1}` : 'Video'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="md:col-span-6 p-6 md:p-10 md:pr-14 flex flex-col justify-between space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#6E6E68] pr-16 md:pr-12">
                <span>{product.category}</span>
                {weightText && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{weightText}</span>
                  </>
                )}
                {variantSku && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#3D3D38]">SKU: {variantSku}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className={variantStock <= 0 ? 'text-[#9E2B12] font-semibold' : ''}>
                  {variantStock > 0 ? `${variantStock} in stock` : 'Out of stock'}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4 mt-2">
                <h2
                  id="pdp-title"
                  className="min-w-0 flex-1 font-display text-[26px] md:text-[32px] font-bold text-[#111111] tracking-tight leading-tight"
                >
                  The {product.name}
                </h2>
                <div
                  data-testid="pdp-price-block"
                  className="flex flex-col items-end gap-0.5 text-right font-mono tabular-nums shrink-0"
                >
                  {comparePkr && (
                    <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[12px] text-[#8E8E87] line-through">
                      <span>{comparePkr.currency}</span>
                      <span>{comparePkr.amount}</span>
                    </span>
                  )}
                  <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap text-[20px] font-semibold text-[#111111]">
                    <span>{salePkr.currency}</span>
                    <span>{salePkr.amount}</span>
                  </span>
                </div>
              </div>

              <p className="mt-3 text-[14px] text-[#3D3D38] leading-relaxed">
                {product.shortDescription} {product.editorialNote}
              </p>

              {/* Color Swatches */}
              <div className="mt-6">
                <p className="text-[12px] text-[#6E6E68] mb-2">
                  Colour:{' '}
                  <span className="font-semibold text-[#111111]">
                    {activeVariant?.colorName}
                  </span>
                  {variantStock <= 0 && (
                    <span className="ml-2 text-[11px] font-semibold text-[#9E2B12]">
                      (Out of stock)
                    </span>
                  )}
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  {product.variants.map((variant) => {
                    const active = variant.id === activeVariant?.id;
                    const vStock = getVariantStock(variant, product);
                    const outOfStock = vStock <= 0;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        aria-label={`Select color ${variant.colorName}${outOfStock ? ' (Out of stock)' : ''}`}
                        aria-pressed={active}
                        onClick={() => handleSelectColor(variant.id)}
                        title={
                          outOfStock
                            ? `${variant.colorName} — Out of stock`
                            : `${variant.colorName} (${vStock} left)`
                        }
                        className={`relative w-8 h-8 rounded-full p-0.5 border transition-transform ${
                          active ? 'border-[#111111] scale-110' : 'border-[#CFCFC7]'
                        } ${outOfStock ? 'opacity-50' : ''}`}
                      >
                        <span
                          className="block w-full h-full rounded-full border border-black/10"
                          style={{ backgroundColor: variant.swatchHex }}
                        />
                        {outOfStock && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 flex items-center justify-center"
                          >
                            <span className="block w-7 h-[1.5px] bg-[#111111]/80 rotate-45" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Size Selector */}
              <div className="mt-6">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 flex-wrap text-[12px] text-[#6E6E68]">
                    <span>
                      Select Size:{' '}
                      <span className="font-semibold text-[#111111]">
                        {selectedSize || (variantStock > 0 ? 'Choose size' : 'None')}
                      </span>
                    </span>
                    {selectedSize && sizeStatus && (
                      <span
                        className={`text-[11px] font-mono ${
                          sizeStatus === 'Low Stock'
                            ? 'text-[#B24A00] font-semibold'
                            : sizeStatus === 'Out of Stock' || sizeStatus === 'Disabled'
                              ? 'text-[#9E2B12] font-semibold'
                              : 'text-[#52524E]'
                        }`}
                      >
                        {sizeStatus === 'Low Stock'
                          ? `Only ${sizeStock} left`
                          : sizeStatus === 'In Stock'
                            ? `${sizeStock} available`
                            : sizeStatus}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onOpenSizeGuide}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#111111] underline underline-offset-4 hover:opacity-75 shrink-0"
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    <span>Size guide</span>
                  </button>
                </div>

                <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
                  {displaySizes.map((sz) => {
                    const entry = getVariantSizeEntry(activeVariant, product, sz);
                    const available = isVariantSizeAvailable(activeVariant, product, sz);
                    const status = getSizeInventoryStatus(entry, lowStockThreshold);
                    const active = selectedSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        disabled={!available}
                        aria-pressed={active}
                        aria-label={`Size ${sz} (${
                          status === 'Disabled'
                            ? 'Disabled'
                            : entry.stock <= 0
                              ? 'Out of Stock'
                              : `${entry.stock} in stock`
                        })`}
                        title={
                          status === 'Disabled'
                            ? `${sz} — Disabled`
                            : entry.stock <= 0
                              ? `${sz} — Out of stock`
                              : `${sz} — ${entry.stock} in stock`
                        }
                        onClick={() => {
                          setSelectedSize(sz);
                          setQuantity(1);
                        }}
                        className={`py-2.5 px-2 text-[13px] font-mono font-medium rounded-xl border transition-colors ${
                          !available
                            ? 'border-[#E5E5DF] text-[#B5B5AD] bg-[#EFEFEA] cursor-not-allowed line-through'
                            : active
                              ? 'bg-[#111111] text-[#F7F7F5] border-[#111111]'
                              : 'bg-[#FFFFFF] text-[#111111] border-[#DCDCD5] hover:border-[#111111]'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Technical Specs */}
              <div className="mt-6 pt-5 border-t border-[#E5E5DF] grid grid-cols-2 sm:grid-cols-3 gap-3 text-[12px]">
                {weightText && (
                  <div>
                    <span className="block text-[#6E6E68]">Weight</span>
                    <span className="font-mono font-medium text-[#111111]">{weightText}</span>
                  </div>
                )}
                {fabricText && (
                  <div>
                    <span className="block text-[#6E6E68]">Fabric</span>
                    <span className="font-medium text-[#111111]">{fabricText}</span>
                  </div>
                )}
                <div>
                  <span className="block text-[#6E6E68]">Finish</span>
                  <span className="font-medium text-[#111111]">{product.specs.shrinkage}</span>
                </div>
              </div>

              {approvedReviews.length > 0 && (
                <div
                  data-testid="pdp-verified-reviews"
                  className="mt-5 pt-4 border-t border-[#E5E5DF] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#111111]">
                      Verified Buyer Reviews ({approvedReviews.length})
                    </span>
                    {avgRating && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#111111]">
                        <Star className="w-3.5 h-3.5 text-[#FF7300] fill-[#FF7300]" />
                        <span>{avgRating} / 5</span>
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                    {approvedReviews.slice(0, 4).map((rev) => (
                      <div
                        key={rev.id}
                        className="p-2.5 rounded-xl bg-[#FFFFFF] border border-[#E5E5DF] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#111111] truncate">
                            {rev.customerName}
                            {rev.colorName || rev.size
                              ? ` · ${[rev.colorName, rev.size].filter(Boolean).join(', ')}`
                              : ''}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[#FF7300] shrink-0">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`w-3 h-3 ${
                                  i < rev.rating ? 'fill-current' : 'text-[#DCDCD5]'
                                }`}
                              />
                            ))}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#3D3D38] leading-snug">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Add to Bag Action Row */}
            <div className="space-y-3 pt-4 border-t border-[#E5E5DF]">
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3">
                <div className="inline-flex items-center border border-[#DCDCD5] bg-[#FFFFFF] rounded-full shrink-0">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={!canAddSelectedSize}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-9 sm:w-10 h-11 text-[16px] text-[#111111] hover:bg-[#EFEFEA] disabled:opacity-40 rounded-l-full"
                  >
                    −
                  </button>
                  <span className="w-7 sm:w-8 text-center font-mono text-[13px] tabular-nums text-[#111111]">
                    {effectiveQty}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={!canAddSelectedSize || effectiveQty >= maxSelectableQty}
                    onClick={() => setQuantity((q) => Math.min(maxSelectableQty, q + 1))}
                    className="w-9 sm:w-10 h-11 text-[16px] text-[#111111] hover:bg-[#EFEFEA] disabled:opacity-40 rounded-r-full"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!canAddSelectedSize}
                  onClick={() => {
                    if (activeVariant && selectedSize && sizeStock > 0) {
                      onAddToBag(product, activeVariant.id, selectedSize, effectiveQty);
                    }
                  }}
                  className="flex-1 min-w-[195px] py-3.5 px-4 sm:px-6 text-[12.5px] sm:text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] disabled:bg-[#A8A8A0] transition-colors flex items-center justify-between gap-2 whitespace-nowrap"
                >
                  <span className="truncate">
                    {variantStock <= 0
                      ? 'Out of Stock'
                      : !selectedSize
                        ? 'Select Available Size'
                        : sizeStock <= 0
                          ? 'Size Out of Stock'
                          : 'Add to Bag'}
                  </span>
                  <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                    {formatPKR(pricing.pricePkr * (canAddSelectedSize ? effectiveQty : 1))}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E6E68]">
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" />
                  Cash on Delivery across Pakistan
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  7-day size exchange
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  Knitted in Faisalabad
                </span>
              </div>
            </div>
          </div>
        </div>

        {hasRecommendations && onSelectProduct && (
          <div
            data-testid="pdp-recommendations-wrapper"
            className="border-t border-[#E5E5DF] bg-[#EFEFEA]/70 p-4 sm:p-6 md:p-8 space-y-6"
          >
            {resolvedRecommendations.betterDeals.length > 0 && (
              <section
                aria-label="Better Deal Alternative"
                data-testid="pdp-better-deal-section"
                className="space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#FF7300] text-[#0D0D0C] shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <h3 className="font-display text-[15px] sm:text-[16px] font-bold text-[#111111] leading-tight">
                        Better Deal For You
                      </h3>
                      <p className="text-[11px] text-[#6E6E68]">
                        Affordable in-stock pick curated from our store
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {resolvedRecommendations.betterDeals.map((deal) => {
                    const dealLeadVariant = getDefaultVariant(deal.product) || deal.product.variants[0];
                    const dealImg = getPrimaryProductImage(deal.product);
                    const dealWeight = formatProductWeight(deal.product);
                    const dealSalePkr = splitPKR(deal.pricePkr);
                    const dealComparePkr = deal.compareAtPkr ? splitPKR(deal.compareAtPkr) : null;
                    const dealBadgeLabel =
                      deal.savingsPkr > 0
                        ? `BETTER DEAL · SAVE ${deal.savingsPct}%`
                        : deal.variantDiscountPct > 0
                          ? `SPECIAL OFFER · ${deal.variantDiscountPct}% OFF`
                          : 'VALUE PICK';

                    return (
                      <div
                        key={deal.product.id}
                        data-testid={`pdp-better-deal-card-${deal.product.id}`}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-[#FFFFFF] border border-[#DCDCD5] shadow-xs transition-all hover:border-[#111111] overflow-hidden"
                      >
                        <div className="grid grid-cols-[76px_minmax(0,1fr)] sm:grid-cols-[88px_minmax(0,1fr)] items-center gap-x-3 sm:gap-x-3.5 gap-y-2.5 sm:gap-y-1 min-w-0 flex-1">
                          <div className="col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-mono font-bold uppercase tracking-[0.05em] sm:tracking-wider bg-[#FF7300] text-[#0D0D0C] motion-safe:animate-pulse max-w-full whitespace-nowrap">
                              <Sparkles className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{dealBadgeLabel}</span>
                            </span>
                            {deal.savingsPkr > 0 && (
                              <span className="text-[11px] font-mono font-semibold text-[#15803D] whitespace-nowrap">
                                Save PKR {deal.savingsPkr.toLocaleString('en-PK')}
                              </span>
                            )}
                          </div>

                          <div className="row-start-2 col-start-1 sm:row-start-1 sm:row-span-2 relative w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] rounded-xl overflow-hidden bg-[#EFEFEA] shrink-0">
                            <SafeImage
                              src={dealImg}
                              alt={`ZORVIQUE ${deal.product.name}`}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="row-start-2 col-start-2 sm:col-start-2 sm:row-start-2 min-w-0 space-y-1">
                            <h4 className="font-display text-[15px] sm:text-[16px] font-bold text-[#111111] truncate">
                              {deal.product.name}
                            </h4>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <div className="inline-flex items-baseline gap-2 font-mono tabular-nums">
                                <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[14px] font-bold text-[#111111]">
                                  <span>{dealSalePkr.currency}</span>
                                  <span>{dealSalePkr.amount}</span>
                                </span>
                                {dealComparePkr && (
                                  <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[11px] text-[#8E8E87] line-through">
                                    <span>{dealComparePkr.currency}</span>
                                    <span>{dealComparePkr.amount}</span>
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-[#6E6E68] truncate">
                                {[deal.product.category, dealWeight].filter(Boolean).join(' · ')}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectProduct(deal.product, dealLeadVariant?.id)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#111111] text-[#F7F7F5] text-[12px] font-semibold hover:bg-[#2A2A27] transition-colors shrink-0 self-start sm:self-center whitespace-nowrap"
                        >
                          <span>View Product</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {resolvedRecommendations.similarProducts.length > 0 && (
              <section
                aria-label="Similar Products"
                data-testid="pdp-similar-products-section"
                className="space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-[15px] sm:text-[16px] font-bold text-[#111111] leading-tight">
                      Similar Hoodies
                    </h3>
                    <p className="text-[11px] text-[#6E6E68]">
                      More in-stock silhouettes matching this weight &amp; aesthetic
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[#6E6E68] hidden sm:inline">
                    Swipe or scroll →
                  </span>
                </div>

                <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x">
                  {resolvedRecommendations.similarProducts.map((item) => {
                    const itemLeadVariant = getDefaultVariant(item) || item.variants[0];
                    const itemImg = getPrimaryProductImage(item);
                    const itemPricing = getEffectiveVariantPricing(item, itemLeadVariant);
                    const itemSalePkr = splitPKR(itemPricing.pricePkr);
                    const itemComparePkr = itemPricing.compareAtPkr
                      ? splitPKR(itemPricing.compareAtPkr)
                      : null;
                    const itemWeight = formatProductWeight(item);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`pdp-similar-card-${item.id}`}
                        onClick={() => onSelectProduct(item, itemLeadVariant?.id)}
                        className="group w-[205px] sm:w-[220px] shrink-0 snap-start bg-[#FFFFFF] border border-[#DCDCD5] hover:border-[#111111] rounded-2xl p-3 flex flex-col justify-between text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
                      >
                        <div>
                          <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-[#EFEFEA]">
                            <SafeImage
                              src={itemImg}
                              alt={`ZORVIQUE ${item.name}`}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                            />
                            {itemPricing.discountPct > 0 && (
                              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#111111] text-[#F7F7F5] text-[10px] font-mono font-bold whitespace-nowrap">
                                -{itemPricing.discountPct}%
                              </span>
                            )}
                          </div>

                          <div className="mt-2.5 space-y-1">
                            <h4 className="font-display text-[14px] font-semibold text-[#111111] truncate">
                              {item.name}
                            </h4>
                            <p className="text-[11px] text-[#6E6E68] truncate">
                              {[item.category, itemWeight].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                        </div>

                        <div className="mt-2.5 pt-2 border-t border-[#EFEFEA] flex items-end justify-between gap-2">
                          <div className="flex flex-col items-start font-mono tabular-nums leading-tight min-w-0">
                            {itemComparePkr && (
                              <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[10px] text-[#8E8E87] line-through">
                                <span>{itemComparePkr.currency}</span>
                                <span>{itemComparePkr.amount}</span>
                              </span>
                            )}
                            <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[13px] font-semibold text-[#111111]">
                              <span>{itemSalePkr.currency}</span>
                              <span>{itemSalePkr.amount}</span>
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {item.variants.slice(0, 3).map((v) => (
                              <span
                                key={v.id}
                                title={v.colorName}
                                className="w-3 h-3 rounded-full border border-black/15"
                                style={{ backgroundColor: v.swatchHex }}
                              />
                            ))}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

