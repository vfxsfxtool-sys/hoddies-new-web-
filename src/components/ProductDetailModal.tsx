import React, { useEffect, useState } from 'react';
import { Check, Heart, Play, Ruler, ShieldCheck, Truck, X } from 'lucide-react';
import {
  formatPKR,
  getDefaultVariant,
  getEffectiveVariantPricing,
  getFirstAvailableSize,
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
} from '../lib/commerce';
import { HoodieProduct, HoodieSize } from '../lib/types';
import { SafeImage } from './SafeImage';

interface ProductDetailModalProps {
  product: HoodieProduct | null;
  initialVariantId?: string;
  lowStockThreshold?: number;
  isWishlisted?: boolean;
  onToggleWishlist?: (product: HoodieProduct, variantId?: string, size?: HoodieSize) => void;
  onClose: () => void;
  onAddToBag: (product: HoodieProduct, variantId: string, size: HoodieSize, quantity: number) => void;
  onOpenSizeGuide: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  initialVariantId,
  lowStockThreshold = LOW_STOCK_THRESHOLD,
  isWishlisted = false,
  onToggleWishlist,
  onClose,
  onAddToBag,
  onOpenSizeGuide,
}) => {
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
  const currentImage =
    variantImages[activeImageIndex] || variantImages[0] || activeVariant?.imageUrl || '';
  const currentVideo =
    activeVideoIndex !== null ? variantVideos[activeVideoIndex] || null : null;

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
  const canAddSelectedSize = Boolean(selectedSize && sizeStock > 0);
  const maxSelectableQty = Math.max(1, Math.min(10, sizeStock));
  const effectiveQty = canAddSelectedSize ? Math.min(quantity, maxSelectableQty) : 0;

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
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
                  className="w-full h-full object-cover"
                />
              )}

              {pricing.discountPct > 0 && (
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-[#111111] text-[#F7F7F5]">
                  {pricing.discountPct}% OFF
                </span>
              )}
            </div>

            {(variantImages.length > 1 || variantVideos.length > 0) && (
              <div className="flex items-center gap-2.5 mt-4 flex-wrap">
                {variantImages.map((imgUrl, idx) => {
                  const active = activeVideoIndex === null && idx === activeImageIndex;
                  return (
                    <button
                      key={`${activeVariant?.id}-img-${idx}`}
                      type="button"
                      onClick={() => {
                        setActiveVideoIndex(null);
                        setActiveImageIndex(idx);
                      }}
                      aria-label={`View ${activeVariant?.colorName} photo ${idx + 1}`}
                      className={`w-14 h-14 rounded-xl overflow-hidden border-2 transition-all ${
                        active ? 'border-[#111111]' : 'border-transparent opacity-75 hover:opacity-100'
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
                      className={`w-14 h-14 rounded-xl overflow-hidden border-2 bg-[#111111] text-[#F7F7F5] inline-flex flex-col items-center justify-center gap-0.5 transition-all ${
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
                <span aria-hidden="true">·</span>
                <span>{product.gsm} GSM</span>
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

              <div className="flex items-baseline justify-between gap-4 mt-2">
                <h2
                  id="pdp-title"
                  className="font-display text-[28px] md:text-[32px] font-bold text-[#111111] tracking-tight"
                >
                  The {product.name}
                </h2>
                <div className="text-right font-mono tabular-nums shrink-0">
                  {pricing.compareAtPkr && (
                    <span className="block text-[12px] text-[#8E8E87] line-through">
                      {formatPKR(pricing.compareAtPkr)}
                    </span>
                  )}
                  <span className="text-[20px] font-semibold text-[#111111]">
                    {formatPKR(pricing.pricePkr)}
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
              <div className="mt-6 pt-5 border-t border-[#E5E5DF] grid grid-cols-3 gap-3 text-[12px]">
                <div>
                  <span className="block text-[#6E6E68]">Weight</span>
                  <span className="font-mono font-medium text-[#111111]">{product.specs.weight}</span>
                </div>
                <div>
                  <span className="block text-[#6E6E68]">Fabric</span>
                  <span className="font-medium text-[#111111]">{product.specs.cotton}</span>
                </div>
                <div>
                  <span className="block text-[#6E6E68]">Finish</span>
                  <span className="font-medium text-[#111111]">{product.specs.shrinkage}</span>
                </div>
              </div>
            </div>

            {/* Add to Bag Action Row */}
            <div className="space-y-3 pt-4 border-t border-[#E5E5DF]">
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center border border-[#DCDCD5] bg-[#FFFFFF] rounded-full">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={!canAddSelectedSize}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-10 h-11 text-[16px] text-[#111111] hover:bg-[#EFEFEA] disabled:opacity-40 rounded-l-full"
                  >
                    −
                  </button>
                  <span className="w-8 text-center font-mono text-[13px] tabular-nums text-[#111111]">
                    {effectiveQty}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={!canAddSelectedSize || effectiveQty >= maxSelectableQty}
                    onClick={() => setQuantity((q) => Math.min(maxSelectableQty, q + 1))}
                    className="w-10 h-11 text-[16px] text-[#111111] hover:bg-[#EFEFEA] disabled:opacity-40 rounded-r-full"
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
                  className="flex-1 py-3.5 px-6 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] disabled:bg-[#A8A8A0] transition-colors flex items-center justify-between"
                >
                  <span>
                    {variantStock <= 0
                      ? 'Out of Stock'
                      : !selectedSize
                        ? 'Select Available Size'
                        : sizeStock <= 0
                          ? 'Size Out of Stock'
                          : 'Add to Bag'}
                  </span>
                  <span className="font-mono tabular-nums">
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
      </div>
    </div>
  );
};


