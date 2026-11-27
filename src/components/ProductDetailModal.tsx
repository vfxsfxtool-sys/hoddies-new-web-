import React, { useEffect, useState } from 'react';
import { Check, Play, Ruler, ShieldCheck, Truck, X } from 'lucide-react';
import { formatPKR } from '../lib/commerce';
import { HoodieProduct, HoodieSize } from '../lib/types';
import { SafeImage } from './SafeImage';

interface ProductDetailModalProps {
  product: HoodieProduct | null;
  initialVariantId?: string;
  onClose: () => void;
  onAddToBag: (product: HoodieProduct, variantId: string, size: HoodieSize, quantity: number) => void;
  onOpenSizeGuide: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  initialVariantId,
  onClose,
  onAddToBag,
  onOpenSizeGuide,
}) => {
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<HoodieSize>('L');
  const [quantity, setQuantity] = useState(1);
  const [showVideo, setShowVideo] = useState(false);

  useEffect(() => {
    if (!product) return;
    setSelectedVariantId(initialVariantId || product.variants[0]?.id || '');
    setSelectedSize(product.sizes.includes('L') ? 'L' : product.sizes[0] || 'M');
    setQuantity(1);
    setShowVideo(false);
  }, [product, initialVariantId]);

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
    product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
    >
      <div className="relative w-full max-w-5xl bg-[#F7F7F5] rounded-3xl overflow-hidden shadow-2xl border border-[#DCDCD5] my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-[#FFFFFF]/90 border border-[#DCDCD5] text-[#111111] inline-flex items-center justify-center hover:bg-[#EFEFEA] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          {/* Left: Studio Product Gallery */}
          <div className="md:col-span-6 bg-[#EFEFEA] p-6 md:p-10 flex flex-col justify-between">
            <div className="aspect-square w-full rounded-2xl overflow-hidden bg-[#E7E7E1]">
              {showVideo && product.videoUrl ? (
                <video
                  src={product.videoUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <SafeImage
                  src={activeVariant?.imageUrl || ''}
                  alt={`ZORVIQUE ${product.name} in ${activeVariant?.colorName}`}
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {(product.variants.length > 1 || product.videoUrl) && (
              <div className="flex items-center gap-2.5 mt-4 flex-wrap">
                {product.variants.map((variant) => {
                  const active = !showVideo && variant.id === activeVariant?.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => {
                        setShowVideo(false);
                        setSelectedVariantId(variant.id);
                      }}
                      aria-label={`View ${variant.colorName}`}
                      className={`w-14 h-14 rounded-xl overflow-hidden border-2 transition-all ${
                        active ? 'border-[#111111]' : 'border-transparent opacity-75 hover:opacity-100'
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
                {product.videoUrl && (
                  <button
                    type="button"
                    onClick={() => setShowVideo(true)}
                    aria-label="Play product video"
                    className={`w-14 h-14 rounded-xl overflow-hidden border-2 bg-[#111111] text-[#F7F7F5] inline-flex flex-col items-center justify-center gap-0.5 transition-all ${
                      showVideo ? 'border-[#111111] ring-2 ring-[#111111]/30' : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span className="text-[9px] font-mono uppercase">Video</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="md:col-span-6 p-6 md:p-10 flex flex-col justify-between space-y-6">
            <div>
              <div className="flex items-center gap-2 text-[12px] text-[#6E6E68]">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span>{product.gsm} GSM</span>
                <span aria-hidden="true">·</span>
                <span>{product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}</span>
              </div>

              <div className="flex items-baseline justify-between gap-4 mt-2">
                <h2
                  id="pdp-title"
                  className="font-display text-[28px] md:text-[32px] font-bold text-[#111111] tracking-tight"
                >
                  The {product.name}
                </h2>
                <div className="text-right font-mono tabular-nums">
                  {product.compareAtPkr && (
                    <span className="block text-[12px] text-[#8E8E87] line-through">
                      {formatPKR(product.compareAtPkr)}
                    </span>
                  )}
                  <span className="text-[20px] font-semibold text-[#111111]">
                    {formatPKR(product.pricePkr)}
                  </span>
                </div>
              </div>

              <p className="mt-3 text-[14px] text-[#3D3D38] leading-relaxed">
                {product.shortDescription} {product.editorialNote}
              </p>

              {/* Color Swatches */}
              <div className="mt-6">
                <p className="text-[12px] text-[#6E6E68] mb-2">
                  Colour: <span className="font-semibold text-[#111111]">{activeVariant?.colorName}</span>
                </p>
                <div className="flex items-center gap-2.5">
                  {product.variants.map((variant) => {
                    const active = variant.id === activeVariant?.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        aria-label={`Select color ${variant.colorName}`}
                        aria-pressed={active}
                        onClick={() => {
                          setShowVideo(false);
                          setSelectedVariantId(variant.id);
                        }}
                        className={`w-8 h-8 rounded-full p-0.5 border transition-transform ${
                          active ? 'border-[#111111] scale-110' : 'border-[#CFCFC7]'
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
              </div>

              {/* Size Selector */}
              <div className="mt-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[12px] text-[#6E6E68]">
                    Select Size: <span className="font-semibold text-[#111111]">{selectedSize}</span>
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSizeGuide}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#111111] underline underline-offset-4 hover:opacity-75"
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    <span>Size guide</span>
                  </button>
                </div>

                <div className="grid grid-cols-6 gap-2">
                  {(['XS', 'S', 'M', 'L', 'XL', 'XXL'] as HoodieSize[]).map((sz) => {
                    const available = product.sizes.includes(sz);
                    const active = selectedSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        disabled={!available}
                        onClick={() => setSelectedSize(sz)}
                        className={`py-2.5 text-[13px] font-mono font-medium rounded-xl border transition-colors ${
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
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-10 h-11 text-[16px] text-[#111111] hover:bg-[#EFEFEA] rounded-l-full"
                  >
                    −
                  </button>
                  <span className="w-8 text-center font-mono text-[13px] tabular-nums text-[#111111]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    className="w-10 h-11 text-[16px] text-[#111111] hover:bg-[#EFEFEA] rounded-r-full"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={() => {
                    if (activeVariant) {
                      onAddToBag(product, activeVariant.id, selectedSize, quantity);
                    }
                  }}
                  className="flex-1 py-3.5 px-6 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] disabled:bg-[#A8A8A0] transition-colors flex items-center justify-between"
                >
                  <span>{product.stock > 0 ? 'Add to Bag' : 'Out of Stock'}</span>
                  <span className="font-mono tabular-nums">
                    {formatPKR(product.pricePkr * quantity)}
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
                  14-day size exchange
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
