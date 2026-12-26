import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ImagePlus,
  Palette,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { CAMPAIGN_IMAGES } from '../lib/catalog';
import {
  ALL_STANDARD_SIZES,
  buildSizeInventoryFromTotal,
  DEFAULT_CONFIGURABLE_SIZES,
  dedupeMediaUrls,
  dedupeSizes,
  formatPKR,
  getPrimaryProductImage,
  getSizeInventoryStatus,
  getTotalProductStock,
  hasVariantSizeInventory,
  normalizeSizeLabel,
  parseProductWeightFields,
  sanitizeProductRecommendationsConfig,
  WEIGHT_UNITS,
} from '../lib/commerce';
import {
  HeroCollection,
  HoodieCategory,
  HoodieProduct,
  HoodieSize,
  HoodieVariant,
  ProductStatus,
  VariantSizeInventory,
  WeightUnit,
} from '../lib/types';
import { SafeImage } from './SafeImage';

const CATEGORIES: HoodieCategory[] = ['Heavyweight', 'Oversized', 'Zip-Up', 'Essential'];
const FABRIC_PRESETS = [
  '100% Cotton',
  'Fleece',
  'French Terry',
  'Cotton Polyester Blend',
  '100% Polyester',
  'Ribbed Cotton',
];
const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

interface EditableSizeRow {
  size: HoodieSize;
  stock: string;
  available: boolean;
  sku: string;
}

interface EditableVariant {
  id: string;
  colorName: string;
  swatchHex: string;
  sku: string;
  pricePkr: string;
  compareAtPkr: string;
  images: string[];
  videoUrl: string;
  sizeRows: EditableSizeRow[];
}

interface AdminProductFormModalProps {
  open: boolean;
  editingProduct: HoodieProduct | null;
  allProducts?: HoodieProduct[];
  collections: HeroCollection[];
  lowStockThreshold?: number;
  onClose: () => void;
  onCreateProduct: (input: Partial<HoodieProduct>) => Promise<HoodieProduct | void>;
  onUpdateProduct: (productId: string, updates: Partial<HoodieProduct>) => Promise<void>;
  onUploadMedia?: (file: File) => Promise<string>;
}

function createSizeRowsForSizes(
  sizes: HoodieSize[],
  defaultStockPerSize = 6
): EditableSizeRow[] {
  const cleanSizes = dedupeSizes(sizes.length > 0 ? sizes : DEFAULT_CONFIGURABLE_SIZES);
  return cleanSizes.map((size) => ({
    size,
    stock: String(defaultStockPerSize),
    available: true,
    sku: '',
  }));
}

function createEmptyVariant(idx: number, activeSizes: HoodieSize[] = DEFAULT_CONFIGURABLE_SIZES): EditableVariant {
  return {
    id: `var-${Date.now().toString(36)}-${idx}`,
    colorName: idx === 0 ? 'Chalk / Raw' : `Color ${idx + 1}`,
    swatchHex: idx === 0 ? '#EDEBE4' : '#181817',
    sku: '',
    pricePkr: '',
    compareAtPkr: '',
    images: [],
    videoUrl: '',
    sizeRows: createSizeRowsForSizes(activeSizes, 5),
  };
}

function getVariantRowTotalStock(v: EditableVariant): number {
  return v.sizeRows.reduce((sum, row) => {
    if (!row.available) return sum;
    return sum + Math.max(0, Math.round(Number(row.stock) || 0));
  }, 0);
}

function moveItem<T>(arr: T[], fromIdx: number, toIdx: number): T[] {
  if (toIdx < 0 || toIdx >= arr.length) return arr;
  const next = [...arr];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export const AdminProductFormModal: React.FC<AdminProductFormModalProps> = ({
  open,
  editingProduct,
  allProducts = [],
  collections,
  lowStockThreshold = 5,
  onClose,
  onCreateProduct,
  onUpdateProduct,
  onUploadMedia,
}) => {
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<HoodieCategory>('Heavyweight');
  const [formCollectionId, setFormCollectionId] = useState(
    collections[0]?.id || 'col-daily-wear'
  );
  const [formWeightValue, setFormWeightValue] = useState('480');
  const [formWeightUnit, setFormWeightUnit] = useState<WeightUnit>('GSM');
  const [formFabric, setFormFabric] = useState('100% Cotton');
  const [formPrice, setFormPrice] = useState('9800');
  const [formCompareAtPrice, setFormCompareAtPrice] = useState('');
  const [formSizes, setFormSizes] = useState<HoodieSize[]>([...DEFAULT_CONFIGURABLE_SIZES]);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formEditorialNote, setFormEditorialNote] = useState('');
  const [formBadge, setFormBadge] = useState<HoodieProduct['badge'] | ''>('New');
  const [formFeaturedHero, setFormFeaturedHero] = useState(false);
  const [formNewArrival, setFormNewArrival] = useState(true);
  const [formBestSeller, setFormBestSeller] = useState(false);
  const [formStatus, setFormStatus] = useState<ProductStatus>('Active');
  const [formShowOnStorefront, setFormShowOnStorefront] = useState(true);

  const [recBetterDealEnabled, setRecBetterDealEnabled] = useState(true);
  const [recSimilarEnabled, setRecSimilarEnabled] = useState(true);
  const [recBetterDealIds, setRecBetterDealIds] = useState<string[]>([]);
  const [recSimilarIds, setRecSimilarIds] = useState<string[]>([]);
  const [recSearchQuery, setRecSearchQuery] = useState('');

  const [productImages, setProductImages] = useState<string[]>([]);
  const [primaryImageUrl, setPrimaryImageUrl] = useState('');
  const [productVideos, setProductVideos] = useState<string[]>([]);
  const [manualImageUrl, setManualImageUrl] = useState('');
  const [manualVideoUrl, setManualVideoUrl] = useState('');

  const [variants, setVariants] = useState<EditableVariant[]>([
    createEmptyVariant(0, DEFAULT_CONFIGURABLE_SIZES),
  ]);
  const [defaultVariantId, setDefaultVariantId] = useState('');

  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadProgressPct, setUploadProgressPct] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setUploadStatus(null);
    setUploadProgressPct(null);
    setManualImageUrl('');
    setManualVideoUrl('');
    setCustomSizeInput('');
    setRecSearchQuery('');

    if (editingProduct) {
      setFormName(editingProduct.name);
      setFormCategory(editingProduct.category);
      setFormCollectionId(
        editingProduct.collectionId || collections[0]?.id || 'col-daily-wear'
      );
      const parsedWeight = parseProductWeightFields(editingProduct);
      setFormWeightValue(parsedWeight.weightValue);
      setFormWeightUnit(parsedWeight.weightUnit);
      setFormFabric(
        (editingProduct.fabricComposition || editingProduct.specs?.cotton || '').trim()
      );
      setFormPrice(String(editingProduct.pricePkr));
      setFormCompareAtPrice(
        editingProduct.compareAtPkr ? String(editingProduct.compareAtPkr) : ''
      );

      const variantSizeNames = editingProduct.variants.flatMap((v) =>
        Array.isArray(v.sizeInventory) ? v.sizeInventory.map((s) => s.size) : []
      );
      const initialSizes = dedupeSizes(
        variantSizeNames.length > 0
          ? variantSizeNames
          : editingProduct.sizes.length > 0
            ? editingProduct.sizes
            : DEFAULT_CONFIGURABLE_SIZES
      );
      setFormSizes(initialSizes);

      setFormDesc(editingProduct.shortDescription);
      setFormEditorialNote(editingProduct.editorialNote || '');
      setFormBadge(editingProduct.badge || '');
      setFormFeaturedHero(editingProduct.featuredInHero);
      setFormNewArrival(editingProduct.isNewArrival);
      setFormBestSeller(editingProduct.isBestSeller);
      setFormStatus(
        editingProduct.status === 'Draft' || editingProduct.status === 'Archived'
          ? editingProduct.status
          : 'Active'
      );
      setFormShowOnStorefront(editingProduct.showOnStorefront !== false);

      const initialProdImages = dedupeMediaUrls([
        editingProduct.primaryImageUrl,
        ...(Array.isArray(editingProduct.images) ? editingProduct.images : []),
      ]);
      setProductImages(initialProdImages);
      setPrimaryImageUrl(
        editingProduct.primaryImageUrl || initialProdImages[0] || ''
      );

      const initialProdVideos = dedupeMediaUrls([
        editingProduct.videoUrl,
        ...(Array.isArray(editingProduct.videos) ? editingProduct.videos : []),
      ]);
      setProductVideos(initialProdVideos);

      const mappedVariants: EditableVariant[] =
        editingProduct.variants.length > 0
          ? editingProduct.variants.map((v) => {
              const fallbackTotal =
                typeof v.stock === 'number' && Number.isFinite(v.stock)
                  ? Math.max(0, Math.round(v.stock))
                  : Math.max(
                      0,
                      Math.round(
                        editingProduct.stock / Math.max(1, editingProduct.variants.length)
                      )
                    );
              const existingMatrix = hasVariantSizeInventory(v)
                ? v.sizeInventory!
                : buildSizeInventoryFromTotal(initialSizes, fallbackTotal, v.sku);
              const bySize = new Map(
                existingMatrix.map((entry) => [normalizeSizeLabel(String(entry.size)), entry])
              );
              const rows: EditableSizeRow[] = initialSizes.map((sz) => {
                const match = bySize.get(normalizeSizeLabel(String(sz)));
                return match
                  ? {
                      size: sz,
                      stock: String(Math.max(0, Math.round(Number(match.stock) || 0))),
                      available: match.available !== false,
                      sku: match.sku || '',
                    }
                  : {
                      size: sz,
                      stock: '0',
                      available: true,
                      sku: '',
                    };
              });

              const explicitVariantImgs = Array.isArray(v.images) ? dedupeMediaUrls(v.images) : [];
              const prodLead = initialProdImages[0] || '';
              const mergedVarImgs = dedupeMediaUrls([
                ...(v.imageUrl &&
                (!prodLead || v.imageUrl !== prodLead || explicitVariantImgs.includes(v.imageUrl))
                  ? [v.imageUrl]
                  : []),
                ...explicitVariantImgs,
              ]);
              const isAutoFallbackCopy =
                mergedVarImgs.length === 1 &&
                initialProdImages.length > 1 &&
                Boolean(prodLead) &&
                mergedVarImgs[0] === prodLead;

              return {
                id: v.id,
                colorName: v.colorName,
                swatchHex: v.swatchHex || '#EDEBE4',
                sku: v.sku || '',
                pricePkr: v.pricePkr ? String(v.pricePkr) : '',
                compareAtPkr: v.compareAtPkr ? String(v.compareAtPkr) : '',
                images: isAutoFallbackCopy ? [] : mergedVarImgs,
                videoUrl: v.videoUrl || '',
                sizeRows: rows,
              };
            })
          : [createEmptyVariant(0, initialSizes)];
      setVariants(mappedVariants);
      setDefaultVariantId(
        editingProduct.defaultVariantId || mappedVariants[0]?.id || ''
      );
      const sanitizedRec = sanitizeProductRecommendationsConfig(
        editingProduct.recommendations,
        editingProduct.id
      );
      setRecBetterDealEnabled(sanitizedRec.betterDealEnabled !== false);
      setRecSimilarEnabled(sanitizedRec.similarProductsEnabled !== false);
      setRecBetterDealIds(sanitizedRec.betterDealProductIds || []);
      setRecSimilarIds(sanitizedRec.similarProductIds || []);
    } else {
      const initialSizes = [...DEFAULT_CONFIGURABLE_SIZES];
      const initialVariant = createEmptyVariant(0, initialSizes);
      setFormName('');
      setFormCategory('Heavyweight');
      setFormCollectionId(collections[0]?.id || 'col-daily-wear');
      setFormWeightValue('480');
      setFormWeightUnit('GSM');
      setFormFabric('100% Cotton');
      setFormPrice('9800');
      setFormCompareAtPrice('');
      setFormSizes(initialSizes);
      setFormDesc('');
      setFormEditorialNote('');
      setFormBadge('New');
      setFormFeaturedHero(false);
      setFormNewArrival(true);
      setFormBestSeller(false);
      setFormStatus('Active');
      setFormShowOnStorefront(true);
      setProductImages([]);
      setPrimaryImageUrl('');
      setProductVideos([]);
      setVariants([initialVariant]);
      setDefaultVariantId(initialVariant.id);
      setRecBetterDealEnabled(true);
      setRecSimilarEnabled(true);
      setRecBetterDealIds([]);
      setRecSimilarIds([]);
    }
  }, [open, editingProduct, collections]);

  const candidateCatalogProducts = useMemo(
    () =>
      allProducts.filter((p) => p && (!editingProduct || p.id !== editingProduct.id)),
    [allProducts, editingProduct]
  );

  const candidateById = useMemo(
    () => new Map(candidateCatalogProducts.map((p) => [p.id, p])),
    [candidateCatalogProducts]
  );

  const filteredRecommendationResults = useMemo(() => {
    const q = recSearchQuery.trim().toLowerCase();
    if (!q) return candidateCatalogProducts.slice(0, 8);
    return candidateCatalogProducts
      .filter((p) => {
        if (p.name.toLowerCase().includes(q)) return true;
        if (p.slug.toLowerCase().includes(q)) return true;
        if (p.category.toLowerCase().includes(q)) return true;
        return p.variants.some(
          (v) =>
            (v.sku || '').toLowerCase().includes(q) ||
            (v.colorName || '').toLowerCase().includes(q) ||
            (Array.isArray(v.sizeInventory) &&
              v.sizeInventory.some((s) => (s.sku || '').toLowerCase().includes(q)))
        );
      })
      .slice(0, 12);
  }, [candidateCatalogProducts, recSearchQuery]);

  if (!open) return null;

  const uploadBatchFiles = async (
    files: FileList | null,
    kind: 'image' | 'video',
    onUrlsUploaded: (urls: string[]) => void
  ) => {
    if (!files || files.length === 0 || !onUploadMedia) return;
    setError(null);

    const fileList = Array.from(files);
    const allowedSet = kind === 'image' ? IMAGE_MIME_TYPES : VIDEO_MIME_TYPES;
    const validFiles: File[] = [];

    for (const file of fileList) {
      const mime = file.type.toLowerCase();
      if (!allowedSet.has(mime)) {
        setError(
          kind === 'image'
            ? `"${file.name}" is not a supported image. Upload JPG, PNG, or WebP.`
            : `"${file.name}" is not a supported video. Upload MP4, WebM, or MOV.`
        );
        return;
      }
      if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
        setError(`"${file.name}" must be non-empty and under 20 MB.`);
        return;
      }
      validFiles.push(file);
    }

    const uploadedUrls: string[] = [];
    setUploadProgressPct(0);
    setUploadStatus(`Uploading 0/${validFiles.length} ${kind}${validFiles.length > 1 ? 's' : ''}...`);

    try {
      for (let i = 0; i < validFiles.length; i += 1) {
        const url = await onUploadMedia(validFiles[i]);
        uploadedUrls.push(url);
        const pct = Math.round(((i + 1) / validFiles.length) * 100);
        setUploadProgressPct(pct);
        setUploadStatus(
          `Uploaded ${i + 1}/${validFiles.length} ${kind}${validFiles.length > 1 ? 's' : ''}`
        );
      }
      onUrlsUploaded(uploadedUrls);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to upload ${kind}.`);
    } finally {
      window.setTimeout(() => {
        setUploadStatus(null);
        setUploadProgressPct(null);
      }, 1500);
    }
  };

  const handleProductImagesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    await uploadBatchFiles(files, 'image', (urls) => {
      setProductImages((prev) => {
        const next = dedupeMediaUrls([...prev, ...urls]);
        if (!primaryImageUrl && next.length > 0) {
          setPrimaryImageUrl(next[0]);
        }
        return next;
      });
    });
    e.target.value = '';
  };

  const handleProductVideosUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    await uploadBatchFiles(files, 'video', (urls) => {
      setProductVideos((prev) => dedupeMediaUrls([...prev, ...urls]));
    });
    e.target.value = '';
  };

  const handleVariantImagesUpload = async (
    variantIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    await uploadBatchFiles(files, 'image', (urls) => {
      setVariants((prev) =>
        prev.map((v, idx) =>
          idx === variantIdx
            ? { ...v, images: dedupeMediaUrls([...v.images, ...urls]) }
            : v
        )
      );
    });
    e.target.value = '';
  };

  const handleVariantVideoUpload = async (
    variantIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    await uploadBatchFiles(files, 'video', (urls) => {
      if (urls[0]) {
        setVariants((prev) =>
          prev.map((v, idx) =>
            idx === variantIdx ? { ...v, videoUrl: urls[0] } : v
          )
        );
      }
    });
    e.target.value = '';
  };

  const syncVariantSizes = (nextSizes: HoodieSize[]) => {
    setFormSizes(nextSizes);
    setVariants((prev) =>
      prev.map((v) => {
        const existingMap = new Map(
          v.sizeRows.map((row) => [normalizeSizeLabel(String(row.size)), row])
        );
        const syncedRows: EditableSizeRow[] = nextSizes.map((sz) => {
          const hit = existingMap.get(normalizeSizeLabel(String(sz)));
          return hit || { size: sz, stock: '5', available: true, sku: '' };
        });
        return { ...v, sizeRows: syncedRows };
      })
    );
  };

  const toggleSize = (sz: HoodieSize) => {
    if (formSizes.includes(sz)) {
      if (formSizes.length <= 1) return;
      syncVariantSizes(formSizes.filter((s) => s !== sz));
    } else {
      const merged = dedupeSizes([...formSizes, sz]);
      const ordered = [
        ...ALL_STANDARD_SIZES.filter((s) => merged.includes(s)),
        ...merged.filter((s) => !ALL_STANDARD_SIZES.includes(s)),
      ];
      syncVariantSizes(ordered);
    }
  };

  const handleAddCustomSize = () => {
    const clean = normalizeSizeLabel(customSizeInput);
    if (!clean) return;
    if (!formSizes.includes(clean)) {
      syncVariantSizes([...formSizes, clean]);
    }
    setCustomSizeInput('');
  };

  const totalVariantStock = variants.reduce(
    (sum, v) => sum + getVariantRowTotalStock(v),
    0
  );

  const sellingNum = Math.round(Number(formPrice) || 0);
  const compareAtNum = Math.round(Number(formCompareAtPrice) || 0);
  const previewDiscountPct =
    compareAtNum > sellingNum && sellingNum > 0
      ? Math.round(((compareAtNum - sellingNum) / compareAtNum) * 100)
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formName.trim()) {
      setError('Enter a silhouette / hoodie name.');
      return;
    }
    if (sellingNum <= 0) {
      setError('Selling price must be greater than 0 PKR.');
      return;
    }
    if (formCompareAtPrice.trim() && compareAtNum <= sellingNum) {
      setError('Compare-at price must be higher than the selling price (or leave blank).');
      return;
    }
    const trimmedWeight = formWeightValue.trim();
    if (trimmedWeight !== '') {
      const parsedWeightNum = Number(trimmedWeight);
      if (!Number.isFinite(parsedWeightNum) || parsedWeightNum < 0) {
        setError('Product weight must be 0 or greater (or leave blank).');
        return;
      }
    }
    if (variants.length === 0) {
      setError('Add at least one color variant.');
      return;
    }

    for (let i = 0; i < variants.length; i += 1) {
      const v = variants[i];
      if (!v.colorName.trim()) {
        setError(`Color variant #${i + 1} requires a color name.`);
        return;
      }
      if (v.sizeRows.length === 0) {
        setError(`Color variant "${v.colorName}" requires at least one size.`);
        return;
      }
      for (const row of v.sizeRows) {
        const qty = Number(row.stock);
        if (!Number.isFinite(qty) || qty < 0) {
          setError(`Size ${row.size} stock on "${v.colorName}" must be 0 or greater.`);
          return;
        }
      }
      const vPrice = v.pricePkr.trim() ? Math.round(Number(v.pricePkr)) : 0;
      const vCompare = v.compareAtPkr.trim() ? Math.round(Number(v.compareAtPkr)) : 0;
      if (v.pricePkr.trim() && vPrice <= 0) {
        setError(`Variant "${v.colorName}" selling price must be greater than 0.`);
        return;
      }
      if (v.compareAtPkr.trim() && vCompare <= (vPrice > 0 ? vPrice : sellingNum)) {
        setError(
          `Variant "${v.colorName}" compare-at price must be greater than its selling price.`
        );
        return;
      }
    }

    const fallbackImg =
      primaryImageUrl || productImages[0] || CAMPAIGN_IMAGES.koraChalk;

    const preparedVariants: HoodieVariant[] = variants.map((v) => {
      const imgs = dedupeMediaUrls(v.images);
      const lead = imgs[0] || fallbackImg;
      const sizeInventory: VariantSizeInventory[] = v.sizeRows.map((row) => ({
        size: row.size,
        stock: Math.max(0, Math.round(Number(row.stock) || 0)),
        available: row.available,
        ...(row.sku.trim() ? { sku: row.sku.trim().toUpperCase() } : {}),
      }));
      const vStock = sizeInventory.reduce(
        (sum, s) => (s.available ? sum + s.stock : sum),
        0
      );
      const vPrice = v.pricePkr.trim() ? Math.round(Number(v.pricePkr)) : undefined;
      const vCompare = v.compareAtPkr.trim()
        ? Math.round(Number(v.compareAtPkr))
        : undefined;

      return {
        id: v.id,
        colorName: v.colorName.trim(),
        swatchHex: /^#[0-9A-Fa-f]{3,8}$/.test(v.swatchHex.trim())
          ? v.swatchHex.trim()
          : '#EDEBE4',
        imageUrl: lead,
        images: imgs,
        ...(v.videoUrl.trim() ? { videoUrl: v.videoUrl.trim() } : {}),
        ...(v.sku.trim() ? { sku: v.sku.trim().toUpperCase() } : {}),
        sizeInventory,
        stock: vStock,
        ...(vPrice && vPrice > 0 ? { pricePkr: vPrice } : {}),
        ...(vCompare && vCompare > (vPrice || sellingNum)
          ? { compareAtPkr: vCompare }
          : {}),
      };
    });

    const cleanedProductImages = dedupeMediaUrls([
      primaryImageUrl,
      ...productImages,
    ]);
    const cleanedPrimary =
      primaryImageUrl && cleanedProductImages.includes(primaryImageUrl)
        ? primaryImageUrl
        : cleanedProductImages[0] || preparedVariants[0]?.imageUrl || fallbackImg;

    const cleanedVideos = dedupeMediaUrls(productVideos);
    const cleanedFabric = formFabric.trim();
    const hasWeightValue = trimmedWeight !== '' && Number(trimmedWeight) > 0;
    const rawWeightNum = hasWeightValue ? Number(trimmedWeight) : null;
    const normalizedWeightVal =
      rawWeightNum !== null
        ? formWeightUnit === 'kg'
          ? Number(rawWeightNum.toFixed(3))
          : Math.round(rawWeightNum * 100) / 100
        : null;
    const computedGsm =
      normalizedWeightVal !== null
        ? formWeightUnit === 'kg'
          ? Math.round(normalizedWeightVal * 1000)
          : Math.round(normalizedWeightVal)
        : 0;
    const formattedWeightStr =
      normalizedWeightVal !== null ? `${normalizedWeightVal} ${formWeightUnit}` : '';

    const payload: Partial<HoodieProduct> = {
      name: formName.trim(),
      category: formCategory,
      collectionId: formCollectionId,
      pricePkr: sellingNum,
      ...(compareAtNum > sellingNum ? { compareAtPkr: compareAtNum } : { compareAtPkr: undefined }),
      gsm: computedGsm,
      weightValue: normalizedWeightVal,
      weightUnit: formWeightUnit,
      fabricComposition: cleanedFabric,
      specs: {
        weight: formattedWeightStr,
        cotton: cleanedFabric,
        shrinkage: editingProduct?.specs?.shrinkage || 'Pre-shrunk',
      },
      stock: totalVariantStock,
      sizes: dedupeSizes(
        preparedVariants.flatMap((v) => v.sizeInventory?.map((s) => s.size) || formSizes)
      ),
      badge: formBadge || undefined,
      featuredInHero: formFeaturedHero,
      isNewArrival: formNewArrival,
      isBestSeller: formBestSeller,
      status: formStatus,
      showOnStorefront: formShowOnStorefront,
      shortDescription:
        formDesc.trim() ||
        (formattedWeightStr
          ? `A ${formattedWeightStr} heavyweight hoodie knitted in Faisalabad.`
          : 'A heavyweight studio hoodie knitted in Faisalabad.'),
      ...(formEditorialNote.trim() ? { editorialNote: formEditorialNote.trim() } : {}),
      variants: preparedVariants,
      defaultVariantId:
        defaultVariantId && preparedVariants.some((v) => v.id === defaultVariantId)
          ? defaultVariantId
          : preparedVariants[0]?.id,
      images: cleanedProductImages,
      primaryImageUrl: cleanedPrimary,
      videos: cleanedVideos,
      videoUrl: cleanedVideos[0] || '',
      recommendations: sanitizeProductRecommendationsConfig(
        {
          betterDealEnabled: recBetterDealEnabled,
          similarProductsEnabled: recSimilarEnabled,
          betterDealProductIds: recBetterDealIds,
          similarProductIds: recSimilarIds,
        },
        editingProduct?.id
      ),
    };

    setSaving(true);
    try {
      if (editingProduct) {
        await onUpdateProduct(editingProduct.id, payload);
      } else {
        await onCreateProduct(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save hoodie.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-[#141413] rounded-2xl border border-[#2D2D2A] p-5 sm:p-7 space-y-6"
    >
      <div className="flex items-center justify-between pb-3 border-b border-[#242422]">
        <div>
          <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
            {editingProduct ? `Edit Hoodie · ${editingProduct.name}` : 'Add New Hoodie SKU'}
          </h2>
          <p className="text-[12px] text-[#8E8E87] mt-0.5">
            Upload multiple photos &amp; videos, set selling/compare-at pricing, and configure color variants.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[12px] text-[#A1A19A] hover:text-[#FFFFFF]"
        >
          Cancel
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-[#3B1816] border border-[#991B1B]/60 text-[12px] text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      {uploadStatus && (
        <div className="p-3 rounded-xl bg-[#1C1C1A] border border-[#FF7300]/50 space-y-1.5">
          <div className="flex items-center justify-between text-[12px] text-[#FF9D4D]">
            <span>{uploadStatus}</span>
            {uploadProgressPct !== null && (
              <span className="font-mono">{uploadProgressPct}%</span>
            )}
          </div>
          {uploadProgressPct !== null && (
            <div className="w-full h-1.5 rounded-full bg-[#2A2A27] overflow-hidden">
              <div
                className="h-full bg-[#FF7300] transition-all duration-200"
                style={{ width: `${uploadProgressPct}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Core Identity */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <label htmlFor="adm-name" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
            Silhouette Name
          </label>
          <input
            id="adm-name"
            type="text"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            placeholder="e.g. Karak"
            className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
          />
        </div>
        <div>
          <label htmlFor="adm-cat" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
            Category
          </label>
          <select
            id="adm-cat"
            value={formCategory}
            onChange={(e) => setFormCategory(e.target.value as HoodieCategory)}
            className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="adm-col" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
            Collection
          </label>
          <select
            id="adm-col"
            value={formCollectionId}
            onChange={(e) => setFormCollectionId(e.target.value)}
            className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
          >
            {collections.map((col) => (
              <option key={col.id} value={col.id}>
                {col.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="adm-badge" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
            Badge Label
          </label>
          <select
            id="adm-badge"
            value={formBadge}
            onChange={(e) => setFormBadge(e.target.value as HoodieProduct['badge'] | '')}
            className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
          >
            <option value="">None (GSM)</option>
            <option value="New">New</option>
            <option value="Best seller">Best seller</option>
            <option value="Limited Run">Limited Run</option>
            <option value="Sale">Sale</option>
          </select>
        </div>
      </div>

      {/* Pricing, Weight/Unit, Fabric & Stock */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label htmlFor="adm-price" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
            Selling Price (PKR)
          </label>
          <input
            id="adm-price"
            type="number"
            min={500}
            value={formPrice}
            onChange={(e) => setFormPrice(e.target.value)}
            className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
          />
        </div>
        <div>
          <label htmlFor="adm-compare-price" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
            Compare-at Price (PKR){' '}
            {previewDiscountPct > 0 && (
              <span className="text-[#FF9D4D] font-mono ml-1">({previewDiscountPct}% OFF)</span>
            )}
          </label>
          <input
            id="adm-compare-price"
            type="number"
            min={0}
            value={formCompareAtPrice}
            onChange={(e) => setFormCompareAtPrice(e.target.value)}
            placeholder="Optional original price"
            className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
          />
        </div>
        <div>
          <label htmlFor="adm-weight-val" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
            Weight &amp; Measurement Unit (Optional)
          </label>
          <div className="flex items-stretch gap-2">
            <input
              id="adm-weight-val"
              type="number"
              min={0}
              step="any"
              value={formWeightValue}
              onChange={(e) => setFormWeightValue(e.target.value)}
              placeholder="Optional"
              className="w-full min-w-0 flex-1 px-3 py-2.5 text-[13px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
            />
            <select
              id="adm-weight-unit"
              aria-label="Weight measurement unit"
              value={formWeightUnit}
              onChange={(e) => setFormWeightUnit(e.target.value as WeightUnit)}
              className="px-2.5 py-2.5 text-[12px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300] shrink-0"
            >
              {WEIGHT_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit === 'g' ? 'g (Grams)' : unit === 'kg' ? 'kg' : 'GSM'}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <span className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
            Total Variant Stock
          </span>
          <div className="px-3.5 py-2.5 text-[13px] font-mono bg-[#181816] border border-[#2D2D2A] rounded-xl text-[#FF9D4D]">
            {totalVariantStock} units across {variants.length} color{variants.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Fabric Composition (Presets + Custom Input) */}
      <div className="p-4 rounded-xl bg-[#181816] border border-[#2D2D2A] space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <label htmlFor="adm-fabric" className="block text-[12px] font-semibold text-[#F5F5F2]">
              Fabric Composition (Optional)
            </label>
            <p className="text-[11px] text-[#8E8E87]">
              Select a common fabric preset or enter any custom fabric specification.
            </p>
          </div>
          <input
            id="adm-fabric"
            type="text"
            list="adm-fabric-presets"
            value={formFabric}
            onChange={(e) => setFormFabric(e.target.value)}
            placeholder="e.g. French Terry, 100% Cotton, Fleece..."
            className="sm:w-80 px-3.5 py-2 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
          />
          <datalist id="adm-fabric-presets">
            {FABRIC_PRESETS.map((preset) => (
              <option key={preset} value={preset} />
            ))}
          </datalist>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {FABRIC_PRESETS.map((preset) => {
            const active = formFabric.trim().toLowerCase() === preset.toLowerCase();
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setFormFabric(preset)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors ${
                  active
                    ? 'bg-[#FF7300] text-[#0D0D0C] border-[#FF7300] font-semibold'
                    : 'bg-[#1C1C1A] text-[#B5B5AE] border-[#2D2D2A] hover:text-[#FFFFFF]'
                }`}
              >
                {preset}
              </button>
            );
          })}
          {formFabric.trim() !== '' && (
            <button
              type="button"
              onClick={() => setFormFabric('')}
              className="px-2.5 py-1 text-[11px] text-[#8E8E87] hover:text-[#FFFFFF] underline underline-offset-2"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Configurable Sizes */}
      <div className="p-4 rounded-xl bg-[#181816] border border-[#2D2D2A] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="block text-[12px] font-semibold text-[#F5F5F2]">
              Configured Product Sizes
            </span>
            <p className="text-[11px] text-[#8E8E87]">
              Toggle standard sizes or add custom sizes (synced to each color&apos;s Size &amp; Inventory table below).
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={customSizeInput}
              onChange={(e) => setCustomSizeInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomSize();
                }
              }}
              placeholder="Custom (e.g. 3XL)"
              maxLength={12}
              className="w-32 px-2.5 py-1.5 text-[11px] font-mono uppercase bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
            />
            <button
              type="button"
              onClick={handleAddCustomSize}
              className="px-3 py-1.5 text-[11px] font-bold rounded-lg bg-[#262624] text-[#FFFFFF] hover:bg-[#333330]"
            >
              + Add Size
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {dedupeSizes([...ALL_STANDARD_SIZES, ...formSizes]).map((sz) => {
            const active = formSizes.includes(sz);
            return (
              <button
                key={sz}
                type="button"
                onClick={() => toggleSize(sz)}
                aria-pressed={active}
                className={`px-3.5 py-1.5 text-[12px] font-mono font-semibold rounded-lg border transition-colors ${
                  active
                    ? 'bg-[#FF7300] text-[#0D0D0C] border-[#FF7300]'
                    : 'bg-[#1C1C1A] text-[#A1A19A] border-[#2D2D2A] hover:text-[#FFFFFF]'
                }`}
              >
                {sz}
              </button>
            );
          })}
        </div>
      </div>

      {/* Multiple Product Photos & Videos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Multiple Photos */}
        <div className="p-4 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[#F5F5F2] inline-flex items-center gap-1.5">
              <ImagePlus className="w-4 h-4 text-[#FF7300]" />
              Product Photos (JPG / PNG / WebP · Multiple)
            </span>
            <label
              htmlFor="adm-photo-upload"
              className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] cursor-pointer"
            >
              + Upload Photos
            </label>
            <input
              id="adm-photo-upload"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleProductImagesUpload(e)}
              className="sr-only"
            />
          </div>

          <div className="flex gap-2">
            <input
              type="url"
              value={manualImageUrl}
              onChange={(e) => setManualImageUrl(e.target.value)}
              placeholder="Or paste photo URL..."
              className="flex-1 px-3 py-1.5 text-[12px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
            />
            <button
              type="button"
              onClick={() => {
                const u = manualImageUrl.trim();
                if (!u) return;
                setProductImages((prev) => {
                  const next = dedupeMediaUrls([...prev, u]);
                  if (!primaryImageUrl) setPrimaryImageUrl(next[0] || '');
                  return next;
                });
                setManualImageUrl('');
              }}
              className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#262624] text-[#FFFFFF] hover:bg-[#333330]"
            >
              Add URL
            </button>
          </div>

          {productImages.length > 0 && (
            <div className="columns-2 sm:columns-3 md:columns-4 gap-2.5 pt-1">
              {productImages.map((url, idx) => {
                const isPrimary = (primaryImageUrl || productImages[0]) === url;
                return (
                  <div
                    key={`${url}-${idx}`}
                    className={`break-inside-avoid mb-2.5 rounded-xl overflow-hidden border bg-[#141413] p-1.5 space-y-1.5 ${
                      isPrimary ? 'border-[#FF7300]' : 'border-[#2D2D2A]'
                    }`}
                  >
                    <div className="relative rounded-lg overflow-hidden bg-[#0B0B0A]">
                      <SafeImage src={url} alt={`Product photo ${idx + 1}`} className="w-full h-auto block" />
                      {isPrimary && (
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#FF7300] text-[#0D0D0C] text-[9px] font-bold">
                          Primary
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => setProductImages((prev) => moveItem(prev, idx, idx - 1))}
                        disabled={idx === 0}
                        aria-label={`Move photo ${idx + 1} left`}
                        className="p-1 text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-30"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrimaryImageUrl(url)}
                        aria-label={`Set photo ${idx + 1} as primary`}
                        title="Set as primary image"
                        className={`p-1 ${isPrimary ? 'text-[#FF7300]' : 'text-[#A1A19A] hover:text-[#FFFFFF]'}`}
                      >
                        <Star className="w-3 h-3 fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductImages((prev) => moveItem(prev, idx, idx + 1))}
                        disabled={idx === productImages.length - 1}
                        aria-label={`Move photo ${idx + 1} right`}
                        className="p-1 text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-30"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProductImages((prev) => {
                            const next = prev.filter((_, i) => i !== idx);
                            if (primaryImageUrl === url) {
                              setPrimaryImageUrl(next[0] || '');
                            }
                            return next;
                          });
                        }}
                        aria-label={`Remove product photo ${idx + 1}`}
                        className="p-1 text-[#A1A19A] hover:text-[#FCA5A5]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Multiple Videos */}
        <div className="p-4 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[#F5F5F2] inline-flex items-center gap-1.5">
              <Video className="w-4 h-4 text-[#FF7300]" />
              Product Videos (MP4 / WebM / MOV · Multiple)
            </span>
            <label
              htmlFor="adm-video-upload"
              className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] cursor-pointer"
            >
              + Upload Videos
            </label>
            <input
              id="adm-video-upload"
              type="file"
              multiple
              accept="video/mp4,video/webm,video/quicktime"
              onChange={(e) => void handleProductVideosUpload(e)}
              className="sr-only"
            />
          </div>

          <div className="flex gap-2">
            <input
              type="url"
              value={manualVideoUrl}
              onChange={(e) => setManualVideoUrl(e.target.value)}
              placeholder="Or paste MP4/WebM video URL..."
              className="flex-1 px-3 py-1.5 text-[12px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
            />
            <button
              type="button"
              onClick={() => {
                const u = manualVideoUrl.trim();
                if (!u) return;
                setProductVideos((prev) => dedupeMediaUrls([...prev, u]));
                setManualVideoUrl('');
              }}
              className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#262624] text-[#FFFFFF] hover:bg-[#333330]"
            >
              Add URL
            </button>
          </div>

          {productVideos.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {productVideos.map((vUrl, idx) => (
                <div
                  key={`${vUrl}-${idx}`}
                  className="rounded-xl overflow-hidden border border-[#2D2D2A] bg-[#141413] p-2 space-y-1.5"
                >
                  <video
                    src={vUrl}
                    controls
                    muted
                    className="w-full h-24 rounded-lg object-cover bg-black"
                  />
                  <div className="flex items-center justify-between text-[11px] text-[#A1A19A]">
                    <span className="font-mono">Video {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setProductVideos((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove product video ${idx + 1}`}
                      className="text-[#FCA5A5] hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Color Variants Manager */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#181816] border border-[#2D2D2A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#FF7300]" />
              <h3 className="font-display text-[15px] font-bold text-[#FFFFFF]">
                Color Variants ({variants.length})
              </h3>
            </div>
            <p className="text-[12px] text-[#8E8E87] mt-0.5">
              Each color maintains its own gallery photos, optional video, SKU, stock, and optional variant price.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = createEmptyVariant(variants.length, formSizes);
              setVariants((prev) => [...prev, next]);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-bold rounded-full bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Color Variant</span>
          </button>
        </div>

        <div className="space-y-4">
          {variants.map((variant, vIdx) => {
            const isDefault = (defaultVariantId || variants[0]?.id) === variant.id;
            return (
              <div
                key={variant.id}
                className={`p-4 rounded-xl border bg-[#141413] space-y-4 ${
                  isDefault ? 'border-[#FF7300]/70' : 'border-[#2D2D2A]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#242422]">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-5 h-5 rounded-full border border-white/20 shrink-0"
                      style={{ backgroundColor: variant.swatchHex }}
                    />
                    <span className="font-display text-[14px] font-bold text-[#FFFFFF]">
                      Variant #{vIdx + 1}: {variant.colorName || 'Untitled Color'}
                    </span>
                    {isDefault && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#271B10] text-[#FF9D4D] border border-[#FF7300]/40">
                        Default Color
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDefaultVariantId(variant.id)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border ${
                        isDefault
                          ? 'bg-[#FF7300] text-[#0D0D0C] border-[#FF7300]'
                          : 'bg-[#1C1C1A] text-[#D4D4CE] border-[#2D2D2A] hover:text-[#FFFFFF]'
                      }`}
                    >
                      {isDefault ? 'Default Selected' : 'Set Default'}
                    </button>
                    <button
                      type="button"
                      disabled={vIdx === 0}
                      onClick={() => setVariants((prev) => moveItem(prev, vIdx, vIdx - 1))}
                      aria-label={`Move color ${variant.colorName} up`}
                      className="p-1.5 rounded-lg bg-[#1C1C1A] text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={vIdx === variants.length - 1}
                      onClick={() => setVariants((prev) => moveItem(prev, vIdx, vIdx + 1))}
                      aria-label={`Move color ${variant.colorName} down`}
                      className="p-1.5 rounded-lg bg-[#1C1C1A] text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {variants.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setVariants((prev) => {
                            const next = prev.filter((_, idx) => idx !== vIdx);
                            if (defaultVariantId === variant.id) {
                              setDefaultVariantId(next[0]?.id || '');
                            }
                            return next;
                          });
                        }}
                        aria-label={`Delete color ${variant.colorName}`}
                        className="p-1.5 rounded-lg bg-[#1C1C1A] text-[#A1A19A] hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <div className="lg:col-span-2">
                    <label
                      htmlFor={`var-name-${variant.id}`}
                      className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                    >
                      Color Name
                    </label>
                    <input
                      id={`var-name-${variant.id}`}
                      type="text"
                      value={variant.colorName}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((v, i) =>
                            i === vIdx ? { ...v, colorName: e.target.value } : v
                          )
                        )
                      }
                      placeholder="e.g. Black"
                      className="w-full px-3 py-2 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`var-hex-${variant.id}`}
                      className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                    >
                      Swatch Hex
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        aria-label={`Pick swatch color for ${variant.colorName}`}
                        value={
                          /^#[0-9A-Fa-f]{6}$/.test(variant.swatchHex)
                            ? variant.swatchHex
                            : '#EDEBE4'
                        }
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((v, i) =>
                              i === vIdx ? { ...v, swatchHex: e.target.value } : v
                            )
                          )
                        }
                        className="w-9 h-9 rounded-lg border border-[#2D2D2A] bg-transparent cursor-pointer shrink-0"
                      />
                      <input
                        id={`var-hex-${variant.id}`}
                        type="text"
                        value={variant.swatchHex}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((v, i) =>
                              i === vIdx ? { ...v, swatchHex: e.target.value } : v
                            )
                          )
                        }
                        className="w-full px-2.5 py-2 text-[12px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`var-sku-${variant.id}`}
                      className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                    >
                      Variant SKU
                    </label>
                    <input
                      id={`var-sku-${variant.id}`}
                      type="text"
                      value={variant.sku}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((v, i) =>
                            i === vIdx ? { ...v, sku: e.target.value.toUpperCase() } : v
                          )
                        )
                      }
                      placeholder="ZRV-KORA-BLK"
                      className="w-full px-3 py-2 text-[12px] font-mono uppercase bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                    />
                  </div>

                  <div>
                    <span className="block text-[11px] font-medium text-[#D4D4CE] mb-1">
                      Color Total Stock
                    </span>
                    <div className="px-3 py-2 text-[12px] font-mono bg-[#181816] border border-[#2D2D2A] rounded-lg text-[#FF9D4D]">
                      {getVariantRowTotalStock(variant)} units
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`var-price-${variant.id}`}
                      className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                    >
                      Variant Price (Opt.)
                    </label>
                    <input
                      id={`var-price-${variant.id}`}
                      type="number"
                      min={0}
                      value={variant.pricePkr}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((v, i) =>
                            i === vIdx ? { ...v, pricePkr: e.target.value } : v
                          )
                        )
                      }
                      placeholder={formPrice ? `${formPrice}` : 'Parent price'}
                      className="w-full px-3 py-2 text-[12px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                    />
                  </div>
                </div>

                {/* Size & Inventory Management (Per-Size Stock, Availability, Optional SKU) */}
                <div className="p-3.5 rounded-xl bg-[#181816] border border-[#2D2D2A] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-[12px] font-bold text-[#FFFFFF]">
                        Size &amp; Inventory Management
                      </h4>
                      <p className="text-[11px] text-[#8E8E87]">
                        Manage stock quantity, status, and optional SKU independently for each size of {variant.colorName || 'this color'}.
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-[#A1A19A]">
                      Low stock threshold: &lt;{lowStockThreshold}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#2D2D2A] text-[10px] font-mono uppercase text-[#8E8E87]">
                          <th className="py-2 pr-3">Size</th>
                          <th className="py-2 px-3">Stock Quantity</th>
                          <th className="py-2 px-3">Size SKU (Optional)</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 pl-3 text-right">Controls</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#242422] text-[12px]">
                        {variant.sizeRows.map((row, rIdx) => {
                          const qtyNum = Math.max(0, Math.round(Number(row.stock) || 0));
                          const status = getSizeInventoryStatus(
                            { stock: qtyNum, available: row.available },
                            lowStockThreshold
                          );
                          const badgeClass =
                            status === 'In Stock'
                              ? 'bg-[#0E3323] text-[#6EE7B7] border-[#065F46]'
                              : status === 'Low Stock'
                                ? 'bg-[#33240C] text-[#FCD34D] border-[#92400E]/70'
                                : status === 'Out of Stock'
                                  ? 'bg-[#3B1816] text-[#FCA5A5] border-[#991B1B]/70'
                                  : 'bg-[#242422] text-[#A1A19A] border-[#3A3A36]';

                          return (
                            <tr key={`${variant.id}-sz-${row.size}`}>
                              <td className="py-2 pr-3 font-mono font-bold text-[#FFFFFF]">
                                {row.size}
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  min={0}
                                  aria-label={`${variant.colorName} size ${row.size} stock quantity`}
                                  value={row.stock}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setVariants((prev) =>
                                      prev.map((v, i) =>
                                        i === vIdx
                                          ? {
                                              ...v,
                                              sizeRows: v.sizeRows.map((sr, k) =>
                                                k === rIdx ? { ...sr, stock: val } : sr
                                              ),
                                            }
                                          : v
                                      )
                                    );
                                  }}
                                  className="w-24 px-2.5 py-1.5 text-[12px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="text"
                                  aria-label={`${variant.colorName} size ${row.size} SKU`}
                                  value={row.sku}
                                  onChange={(e) => {
                                    const val = e.target.value.toUpperCase();
                                    setVariants((prev) =>
                                      prev.map((v, i) =>
                                        i === vIdx
                                          ? {
                                              ...v,
                                              sizeRows: v.sizeRows.map((sr, k) =>
                                                k === rIdx ? { ...sr, sku: val } : sr
                                              ),
                                            }
                                          : v
                                      )
                                    );
                                  }}
                                  placeholder={
                                    variant.sku ? `${variant.sku}-${row.size}` : `Optional SKU`
                                  }
                                  className="w-36 px-2.5 py-1.5 text-[11px] font-mono uppercase bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${badgeClass}`}
                                >
                                  {status}
                                </span>
                              </td>
                              <td className="py-2 pl-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setVariants((prev) =>
                                        prev.map((v, i) =>
                                          i === vIdx
                                            ? {
                                                ...v,
                                                sizeRows: v.sizeRows.map((sr, k) =>
                                                  k === rIdx
                                                    ? { ...sr, available: !sr.available }
                                                    : sr
                                                ),
                                              }
                                            : v
                                        )
                                      )
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                                      row.available
                                        ? 'bg-[#1C1C1A] text-[#D4D4CE] border-[#2D2D2A] hover:border-[#991B1B] hover:text-[#FCA5A5]'
                                        : 'bg-[#0E3323] text-[#6EE7B7] border-[#065F46]'
                                    }`}
                                  >
                                    {row.available ? 'Disable' : 'Reactivate'}
                                  </button>
                                  {variant.sizeRows.length > 1 && (
                                    <button
                                      type="button"
                                      aria-label={`Remove size ${row.size} from ${variant.colorName}`}
                                      onClick={() =>
                                        setVariants((prev) =>
                                          prev.map((v, i) =>
                                            i === vIdx
                                              ? {
                                                  ...v,
                                                  sizeRows: v.sizeRows.filter((_, k) => k !== rIdx),
                                                }
                                              : v
                                          )
                                        )
                                      }
                                      className="p-1 text-[#8E8E87] hover:text-[#FCA5A5]"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Variant-specific Compare-at + Photos + Video */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
                  <div className="lg:col-span-3">
                    <label
                      htmlFor={`var-cmp-${variant.id}`}
                      className="block text-[11px] font-medium text-[#D4D4CE] mb-1"
                    >
                      Variant Compare-at (Opt.)
                    </label>
                    <input
                      id={`var-cmp-${variant.id}`}
                      type="number"
                      min={0}
                      value={variant.compareAtPkr}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((v, i) =>
                            i === vIdx ? { ...v, compareAtPkr: e.target.value } : v
                          )
                        )
                      }
                      placeholder="Optional"
                      className="w-full px-3 py-2 text-[12px] font-mono bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
                    />
                  </div>

                  <div className="lg:col-span-6 p-3 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#F5F5F2]">
                        {variant.colorName || 'Color'} Photos ({variant.images.length})
                      </span>
                      <label
                        htmlFor={`var-img-upload-${variant.id}`}
                        className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#FF7300] text-[#0D0D0C] hover:bg-[#FF851F] cursor-pointer"
                      >
                        + Upload Color Photos
                      </label>
                      <input
                        id={`var-img-upload-${variant.id}`}
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => void handleVariantImagesUpload(vIdx, e)}
                        className="sr-only"
                      />
                    </div>

                    {variant.images.length > 0 && (
                      <div className="flex flex-wrap items-start gap-2">
                        {variant.images.map((imgUrl, imgIdx) => (
                          <div
                            key={`${variant.id}-img-${imgIdx}`}
                            className="rounded-lg border border-[#2D2D2A] bg-[#141413] p-1 space-y-1"
                          >
                            <div className="rounded overflow-hidden bg-[#0B0B0A]">
                              <SafeImage
                                src={imgUrl}
                                alt={`${variant.colorName} ${imgIdx + 1}`}
                                className="h-20 w-auto max-w-[96px] block"
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <button
                                type="button"
                                disabled={imgIdx === 0}
                                onClick={() =>
                                  setVariants((prev) =>
                                    prev.map((v, i) =>
                                      i === vIdx
                                        ? { ...v, images: moveItem(v.images, imgIdx, imgIdx - 1) }
                                        : v
                                    )
                                  )
                                }
                                aria-label={`Move ${variant.colorName} image ${imgIdx + 1} left`}
                                className="text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-30"
                              >
                                <ArrowLeft className="w-2.5 h-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setVariants((prev) =>
                                    prev.map((v, i) =>
                                      i === vIdx
                                        ? {
                                            ...v,
                                            images: v.images.filter((_, k) => k !== imgIdx),
                                          }
                                        : v
                                    )
                                  )
                                }
                                aria-label={`Remove ${variant.colorName} image ${imgIdx + 1}`}
                                className="text-[#A1A19A] hover:text-[#FCA5A5]"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-3 p-3 rounded-xl bg-[#1C1C1A] border border-[#2D2D2A] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#F5F5F2]">
                        Color Video
                      </span>
                      <label
                        htmlFor={`var-vid-upload-${variant.id}`}
                        className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#262624] text-[#FFFFFF] hover:bg-[#333330] cursor-pointer"
                      >
                        Upload
                      </label>
                      <input
                        id={`var-vid-upload-${variant.id}`}
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        onChange={(e) => void handleVariantVideoUpload(vIdx, e)}
                        className="sr-only"
                      />
                    </div>
                    {variant.videoUrl ? (
                      <div className="space-y-1">
                        <video
                          src={variant.videoUrl}
                          muted
                          controls
                          className="w-full h-14 rounded object-cover bg-black"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setVariants((prev) =>
                              prev.map((v, i) =>
                                i === vIdx ? { ...v, videoUrl: '' } : v
                              )
                            )
                          }
                          className="text-[10px] text-[#FCA5A5] hover:underline"
                        >
                          Remove video
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#6E6E68]">Optional MP4/WebM</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Related Products & Better Deal Recommendations */}
      <div
        data-testid="admin-recommendations-section"
        className="p-4 sm:p-5 rounded-2xl bg-[#181816] border border-[#2D2D2A] space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF7300]" />
              <h3 className="font-display text-[15px] font-bold text-[#FFFFFF]">
                Related Products &amp; Better Deal
              </h3>
            </div>
            <p className="text-[12px] text-[#8E8E87] mt-0.5">
              When products are attached to a section, ONLY your manually selected items appear in this order. Leave empty to use automatic suggestions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#D4D4CE]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={recBetterDealEnabled}
                onChange={(e) => setRecBetterDealEnabled(e.target.checked)}
                className="accent-[#FF7300]"
              />
              <span>Show Better Deal</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={recSimilarEnabled}
                onChange={(e) => setRecSimilarEnabled(e.target.checked)}
                className="accent-[#FF7300]"
              />
              <span>Show Similar Products</span>
            </label>
          </div>
        </div>

        {candidateCatalogProducts.length === 0 ? (
          <p className="text-[12px] text-[#8E8E87]">
            Publish at least two products to attach cross-product recommendations.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8E8E87] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                data-testid="admin-rec-search-input"
                aria-label="Search store products by name or SKU to recommend"
                value={recSearchQuery}
                onChange={(e) => setRecSearchQuery(e.target.value)}
                placeholder="Search products by name or variant SKU (e.g. ZRV-...)..."
                className="w-full pl-10 pr-4 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
              {filteredRecommendationResults.length === 0 ? (
                <p className="text-[12px] text-[#8E8E87] col-span-full py-2">
                  No matching store products found for &ldquo;{recSearchQuery}&rdquo;.
                </p>
              ) : (
                filteredRecommendationResults.map((cand) => {
                  const isBetterAttached = recBetterDealIds.includes(cand.id);
                  const isSimilarAttached = recSimilarIds.includes(cand.id);
                  const candStock = getTotalProductStock(cand);
                  const candSku = cand.variants[0]?.sku || '';
                  return (
                    <div
                      key={cand.id}
                      data-testid={`admin-rec-candidate-${cand.id}`}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#141413] border border-[#262624]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="h-10 w-auto max-w-[48px] rounded-lg overflow-hidden bg-[#1C1C1A] shrink-0">
                          <SafeImage
                            src={getPrimaryProductImage(cand)}
                            alt={cand.name}
                            className="h-10 w-auto max-w-full block"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-semibold text-[#FFFFFF] truncate">
                            {cand.name}
                          </p>
                          <p className="text-[11px] font-mono text-[#8E8E87] truncate">
                            {formatPKR(cand.pricePkr)}
                            {candSku ? ` · ${candSku}` : ''}
                            {candStock <= 0 ? ' · Out of stock' : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setRecBetterDealIds((prev) =>
                              prev.includes(cand.id)
                                ? prev.filter((id) => id !== cand.id)
                                : [...prev, cand.id]
                            )
                          }
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors whitespace-nowrap ${
                            isBetterAttached
                              ? 'bg-[#FF7300] text-[#0D0D0C] border-[#FF7300]'
                              : 'bg-[#1C1C1A] text-[#D4D4CE] border-[#2D2D2A] hover:border-[#FF7300]'
                          }`}
                        >
                          {isBetterAttached ? '✓ Better Deal' : '+ Better Deal'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRecSimilarIds((prev) =>
                              prev.includes(cand.id)
                                ? prev.filter((id) => id !== cand.id)
                                : [...prev, cand.id]
                            )
                          }
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors whitespace-nowrap ${
                            isSimilarAttached
                              ? 'bg-[#FFFFFF] text-[#0D0D0C] border-[#FFFFFF]'
                              : 'bg-[#1C1C1A] text-[#D4D4CE] border-[#2D2D2A] hover:border-[#FFFFFF]'
                          }`}
                        >
                          {isSimilarAttached ? '✓ Similar' : '+ Similar'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
              {/* Better Deal Manual Queue */}
              <div
                data-testid="admin-rec-better-list"
                className="p-3.5 rounded-xl bg-[#141413] border border-[#262624] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[#FFFFFF]">
                    Better Deal Attachments ({recBetterDealIds.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#8E8E87]">
                    {recBetterDealIds.length > 0 ? 'Manual Only' : 'Auto Fallback'}
                  </span>
                </div>
                {recBetterDealIds.length === 0 ? (
                  <p className="text-[11px] text-[#6E6E68]">
                    Empty — automatically highlights the best lower-priced in-stock alternative.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {recBetterDealIds.map((pid, idx) => {
                      const item = candidateById.get(pid);
                      if (!item) return null;
                      const stock = getTotalProductStock(item);
                      return (
                        <div
                          key={`bd-${pid}`}
                          className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A]"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="text-[10px] font-mono text-[#8E8E87] w-4">
                              {idx + 1}.
                            </span>
                            <div className="h-8 w-auto max-w-[40px] rounded overflow-hidden bg-[#141413] shrink-0">
                              <SafeImage
                                src={getPrimaryProductImage(item)}
                                alt={item.name}
                                className="h-8 w-auto max-w-full block"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[12px] font-medium text-[#FFFFFF] truncate">
                                {item.name}
                              </p>
                              <p className="text-[10px] font-mono text-[#8E8E87]">
                                {formatPKR(item.pricePkr)}
                                {stock <= 0 ? ' · OOS (hidden)' : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                setRecBetterDealIds((prev) => moveItem(prev, idx, idx - 1))
                              }
                              aria-label={`Move ${item.name} up in Better Deal`}
                              className="p-1 text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === recBetterDealIds.length - 1}
                              onClick={() =>
                                setRecBetterDealIds((prev) => moveItem(prev, idx, idx + 1))
                              }
                              aria-label={`Move ${item.name} down in Better Deal`}
                              className="p-1 text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setRecBetterDealIds((prev) => prev.filter((id) => id !== pid))
                              }
                              aria-label={`Remove ${item.name} from Better Deal`}
                              className="p-1 text-[#A1A19A] hover:text-[#FCA5A5]"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Similar Products Manual Queue */}
              <div
                data-testid="admin-rec-similar-list"
                className="p-3.5 rounded-xl bg-[#141413] border border-[#262624] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[#FFFFFF]">
                    Similar Products Attachments ({recSimilarIds.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#8E8E87]">
                    {recSimilarIds.length > 0 ? 'Manual Only' : 'Auto Fallback'}
                  </span>
                </div>
                {recSimilarIds.length === 0 ? (
                  <p className="text-[11px] text-[#6E6E68]">
                    Empty — automatically suggests matching in-stock hoodies from the catalog.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {recSimilarIds.map((pid, idx) => {
                      const item = candidateById.get(pid);
                      if (!item) return null;
                      const stock = getTotalProductStock(item);
                      return (
                        <div
                          key={`sim-${pid}`}
                          className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#1C1C1A] border border-[#2D2D2A]"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="text-[10px] font-mono text-[#8E8E87] w-4">
                              {idx + 1}.
                            </span>
                            <div className="h-8 w-auto max-w-[40px] rounded overflow-hidden bg-[#141413] shrink-0">
                              <SafeImage
                                src={getPrimaryProductImage(item)}
                                alt={item.name}
                                className="h-8 w-auto max-w-full block"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[12px] font-medium text-[#FFFFFF] truncate">
                                {item.name}
                              </p>
                              <p className="text-[10px] font-mono text-[#8E8E87]">
                                {formatPKR(item.pricePkr)}
                                {stock <= 0 ? ' · OOS (hidden)' : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                setRecSimilarIds((prev) => moveItem(prev, idx, idx - 1))
                              }
                              aria-label={`Move ${item.name} up in Similar Products`}
                              className="p-1 text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === recSimilarIds.length - 1}
                              onClick={() =>
                                setRecSimilarIds((prev) => moveItem(prev, idx, idx + 1))
                              }
                              aria-label={`Move ${item.name} down in Similar Products`}
                              className="p-1 text-[#A1A19A] hover:text-[#FFFFFF] disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setRecSimilarIds((prev) => prev.filter((id) => id !== pid))
                              }
                              aria-label={`Remove ${item.name} from Similar Products`}
                              className="p-1 text-[#A1A19A] hover:text-[#FCA5A5]"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Editorial Note */}
      <div>
        <label htmlFor="adm-desc" className="block text-[12px] font-medium text-[#D4D4CE] mb-1">
          Short Editorial Note
        </label>
        <textarea
          id="adm-desc"
          rows={2}
          value={formDesc}
          onChange={(e) => setFormDesc(e.target.value)}
          placeholder="480 GSM loop-back French terry knitted in Faisalabad..."
          className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] focus:outline-none focus:border-[#FF7300]"
        />
      </div>

      {/* Merchandising Flags & Save */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#242422]">
        <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#D4D4CE]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={formNewArrival}
              onChange={(e) => setFormNewArrival(e.target.checked)}
              className="accent-[#FF7300]"
            />
            <span>New Arrival</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={formBestSeller}
              onChange={(e) => setFormBestSeller(e.target.checked)}
              className="accent-[#FF7300]"
            />
            <span>Best Seller</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={formFeaturedHero}
              onChange={(e) => setFormFeaturedHero(e.target.checked)}
              className="accent-[#FF7300]"
            />
            <span>Hero Eligible</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <span className="text-[#8E8E87]">Status:</span>
            <select
              aria-label="Product publication status"
              value={formStatus}
              onChange={(e) => setFormStatus(e.target.value as ProductStatus)}
              className="px-2.5 py-1 text-[12px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-lg text-[#FFFFFF]"
            >
              <option value="Active">Active</option>
              <option value="Draft">Draft</option>
              <option value="Archived">Archived</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={formShowOnStorefront}
              onChange={(e) => setFormShowOnStorefront(e.target.checked)}
              className="accent-[#FF7300]"
            />
            <span>Visible on Storefront</span>
          </label>
        </div>

        <div className="flex items-center gap-3">
          {sellingNum > 0 && (
            <span className="text-[12px] font-mono text-[#A1A19A]">
              {compareAtNum > sellingNum && (
                <span className="line-through mr-2 text-[#6E6E68]">
                  {formatPKR(compareAtNum)}
                </span>
              )}
              <span className="text-[#FFFFFF] font-semibold">{formatPKR(sellingNum)}</span>
            </span>
          )}
          <button
            type="submit"
            disabled={saving || uploadProgressPct !== null}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-[13px] font-bold bg-[#FF7300] text-[#0D0D0C] rounded-full hover:bg-[#FF851F] disabled:opacity-60 transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>
              {saving
                ? 'Saving...'
                : editingProduct
                  ? 'Save Hoodie Changes'
                  : 'Publish to Storefront'}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
};
