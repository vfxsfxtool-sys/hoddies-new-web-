import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  Instagram,
  MapPin,
  X,
} from 'lucide-react';
import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import { formatPKR } from '../lib/commerce';
import {
  DEFAULT_INSTAGRAM_POSTS,
  enrichInstagramPostsWithCatalog,
  filterInstagramPosts,
  resolveSocialPostProduct,
  ZORVIQUE_INSTAGRAM_HANDLE,
  ZORVIQUE_INSTAGRAM_URL,
} from '../lib/socialFeed';
import {
  HoodieProduct,
  InstagramPost,
  SocialFeedCategory,
  SocialFeedResponse,
  StoreSettings,
} from '../lib/types';
import { SafeImage } from './SafeImage';

interface InstagramFeedProps {
  hoodies: HoodieProduct[];
  settings?: StoreSettings;
  onSelectProduct: (product: HoodieProduct, variantId?: string) => void;
}

const FEED_FILTERS: { id: SocialFeedCategory; label: string }[] = [
  { id: 'all', label: 'All Fits' },
  { id: 'street', label: 'Street' },
  { id: 'atelier', label: 'Atelier' },
];

export const InstagramFeed: React.FC<InstagramFeedProps> = ({
  hoodies,
  settings = DEFAULT_STORE_SETTINGS,
  onSelectProduct,
}) => {
  const [apiPosts, setApiPosts] = useState<InstagramPost[] | null>(null);
  const [feedHandle, setFeedHandle] = useState(ZORVIQUE_INSTAGRAM_HANDLE);
  const [instagramUrl, setInstagramUrl] = useState(ZORVIQUE_INSTAGRAM_URL);
  const [activeFilter, setActiveFilter] = useState<SocialFeedCategory>('all');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadFeed = async () => {
      try {
        const res = await fetch('/api/social-feed');
        if (!res.ok) return;
        const data = (await res.json()) as SocialFeedResponse;
        if (!cancelled && Array.isArray(data.posts) && data.posts.length > 0) {
          setApiPosts(data.posts);
          if (data.handle) setFeedHandle(data.handle);
          if (data.instagramUrl) setInstagramUrl(data.instagramUrl);
        }
      } catch {
        // Fallback posts remain rendered cleanly
      }
    };
    void loadFeed();
    return () => {
      cancelled = true;
    };
  }, []);

  const enrichedPosts = useMemo(
    () => enrichInstagramPostsWithCatalog(apiPosts || DEFAULT_INSTAGRAM_POSTS, hoodies),
    [apiPosts, hoodies]
  );

  const visiblePosts = useMemo(
    () => filterInstagramPosts(enrichedPosts, activeFilter),
    [enrichedPosts, activeFilter]
  );

  const selectedIndex = useMemo(
    () => (selectedPostId ? visiblePosts.findIndex((p) => p.id === selectedPostId) : -1),
    [selectedPostId, visiblePosts]
  );
  const selectedPost = selectedIndex >= 0 ? visiblePosts[selectedIndex] : null;
  const selectedProduct = selectedPost
    ? resolveSocialPostProduct(selectedPost, hoodies)
    : undefined;

  useEffect(() => {
    if (!selectedPost) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPostId(null);
      } else if (e.key === 'ArrowRight' && visiblePosts.length > 1) {
        setSelectedPostId(visiblePosts[(selectedIndex + 1) % visiblePosts.length].id);
      } else if (e.key === 'ArrowLeft' && visiblePosts.length > 1) {
        setSelectedPostId(
          visiblePosts[(selectedIndex - 1 + visiblePosts.length) % visiblePosts.length].id
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPost, selectedIndex, visiblePosts]);

  const handleOpenProductFromPost = (post: InstagramPost) => {
    const product = resolveSocialPostProduct(post, hoodies);
    if (!product) return;
    const variantMatch = post.variantLabel
      ? product.variants.find(
          (v) => v.colorName.toLowerCase() === post.variantLabel?.toLowerCase()
        )
      : undefined;
    setSelectedPostId(null);
    onSelectProduct(product, variantMatch?.id);
  };

  return (
    <section
      id="community-feed"
      aria-labelledby="instagram-feed-heading"
      data-testid="instagram-feed-section"
      className="w-full bg-[#FFFFFF] py-16 md:py-24 px-5 md:px-10 border-t border-[#E5E5DF]"
    >
      <div className="max-w-[1440px] mx-auto">
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10 md:mb-12">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-2 text-[12px] text-[#6E6E68]">
              <Instagram className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
              <span>Community Lookbook</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[#111111]">{feedHandle}</span>
            </div>

            <h2
              id="instagram-feed-heading"
              className="font-display font-bold uppercase tracking-[-0.03em] leading-[0.96] text-[clamp(2.25rem,4.5vw,3.5rem)]"
            >
              <span className="block text-[#A8A8A0]">WORN IN</span>
              <span className="block text-[#111111]">PAKISTAN</span>
            </h2>

            <p className="text-[14px] text-[#52524E] leading-relaxed max-w-xl">
              Real heavyweight fits across Lahore, Islamabad, Karachi, and our Faisalabad mills. Tag{' '}
              <span className="font-medium text-[#111111]">{feedHandle}</span> to feature your daily rotation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start lg:self-end">
            {/* Functional Category Filter Control */}
            <div
              role="group"
              aria-label="Filter community posts"
              className="inline-flex items-center gap-1 p-1 rounded-full bg-[#F3F3EE] border border-[#E5E5DF]"
            >
              {FEED_FILTERS.map((filter) => {
                const active = activeFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveFilter(filter.id)}
                    className={`px-3.5 py-1.5 text-[12px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#111111] text-[#F7F7F5]'
                        : 'text-[#52524E] hover:text-[#111111]'
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>

            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold rounded-full border border-[#111111] text-[#111111] hover:bg-[#111111] hover:text-[#F7F7F5] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Follow {feedHandle}</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* 6-Tile Responsive Lookbook Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {visiblePosts.map((post) => {
            const matchedProduct = resolveSocialPostProduct(post, hoodies);
            return (
              <button
                key={post.id}
                type="button"
                data-testid={`instagram-post-${post.id}`}
                onClick={() => setSelectedPostId(post.id)}
                aria-label={`View post by ${post.handle} in ${post.city} wearing ${matchedProduct?.name || post.productName || settings.brandName}`}
                className="group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2 rounded-2xl"
              >
                <div className="relative w-full aspect-[4/5] rounded-2xl overflow-hidden bg-[#EFEFEA] border border-[#E5E5DF]">
                  <SafeImage
                    src={post.imageUrl}
                    alt={post.alt}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                  />

                  {/* Measured Contrast Scrim on Hover / Focus */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 flex flex-col justify-end p-3.5 text-[#FFFFFF]">
                    <p className="text-[12px] font-medium line-clamp-2 leading-snug text-[#F7F7F5]">
                      {post.caption}
                    </p>
                    <div className="mt-2 pt-2 border-t border-white/20 flex items-center justify-between text-[11px] font-mono text-[#E5E5DF]">
                      <span className="truncate">
                        {matchedProduct ? `The ${matchedProduct.name}` : settings.brandName}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums shrink-0 ml-2">
                        <Heart className="w-3 h-3" aria-hidden="true" />
                        {post.likesCount}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quiet Unboxed Attribution Metadata Below Image */}
                <div className="mt-2.5 px-0.5 flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-medium text-[#111111] truncate">{post.handle}</span>
                  <span className="text-[#6E6E68] shrink-0">{post.city}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Social Post Detail Lightbox */}
      {selectedPost && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="instagram-lightbox-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 md:p-6"
          onClick={() => setSelectedPostId(null)}
        >
          <div
            className="relative w-full max-w-3xl bg-[#FFFFFF] text-[#111111] rounded-3xl overflow-hidden border border-[#E5E5DF] shadow-2xl grid grid-cols-1 md:grid-cols-12"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedPostId(null)}
              aria-label="Close post details"
              className="absolute top-3.5 right-3.5 z-10 w-10 h-10 rounded-full bg-[#FFFFFF]/90 border border-[#E5E5DF] text-[#111111] hover:bg-[#111111] hover:text-[#FFFFFF] inline-flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="md:col-span-6 bg-[#EFEFEA] aspect-[4/5] md:aspect-auto md:min-h-[460px]">
              <SafeImage
                src={selectedPost.imageUrl}
                alt={selectedPost.alt}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="md:col-span-6 p-6 md:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="pr-10">
                  <p
                    id="instagram-lightbox-title"
                    className="font-display text-[17px] font-bold text-[#111111]"
                  >
                    {selectedPost.handle}
                  </p>
                  <div className="flex items-center gap-2 text-[12px] text-[#6E6E68] mt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      {selectedPost.city}, Pakistan
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedPost.postedAtLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums inline-flex items-center gap-1">
                      <Heart className="w-3.5 h-3.5" aria-hidden="true" />
                      {selectedPost.likesCount}
                    </span>
                  </div>
                </div>

                <p className="text-[14px] text-[#353532] leading-relaxed">
                  {selectedPost.caption}
                </p>

                {selectedProduct && (
                  <div className="pt-4 border-t border-[#E5E5DF] space-y-3">
                    <div className="text-[12px] text-[#6E6E68]">
                      Featured Piece
                      {selectedPost.variantLabel ? (
                        <span> · {selectedPost.variantLabel}</span>
                      ) : null}
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-display text-[16px] font-semibold text-[#111111]">
                          The {selectedProduct.name}
                        </p>
                        <p className="font-mono text-[13px] text-[#52524E] tabular-nums">
                          {formatPKR(selectedProduct.pricePkr)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenProductFromPost(selectedPost)}
                        className="px-5 py-2.5 rounded-full bg-[#111111] text-[#F7F7F5] text-[12px] font-semibold hover:bg-[#2A2A27] transition-colors whitespace-nowrap shrink-0"
                      >
                        Shop Hoodie
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {visiblePosts.length > 1 && (
                <div className="flex items-center justify-between pt-4 border-t border-[#E5E5DF]">
                  <span className="font-mono text-[12px] text-[#6E6E68] tabular-nums">
                    {selectedIndex + 1} / {visiblePosts.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Previous lookbook post"
                      onClick={() =>
                        setSelectedPostId(
                          visiblePosts[
                            (selectedIndex - 1 + visiblePosts.length) % visiblePosts.length
                          ].id
                        )
                      }
                      className="w-10 h-10 rounded-full border border-[#E5E5DF] text-[#111111] hover:border-[#111111] inline-flex items-center justify-center transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next lookbook post"
                      onClick={() =>
                        setSelectedPostId(
                          visiblePosts[(selectedIndex + 1) % visiblePosts.length].id
                        )
                      }
                      className="w-10 h-10 rounded-full border border-[#E5E5DF] text-[#111111] hover:border-[#111111] inline-flex items-center justify-center transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
