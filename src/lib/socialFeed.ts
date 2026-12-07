import {
  HoodieProduct,
  InstagramPost,
  SocialFeedCategory,
} from './types';

export const ZORVIQUE_INSTAGRAM_HANDLE = '@zorvique.pk';
export const ZORVIQUE_INSTAGRAM_URL = 'https://www.instagram.com/';

export const DEFAULT_INSTAGRAM_POSTS: InstagramPost[] = [
  {
    id: 'ig-lahore-terrace',
    handle: '@hamza.gulberg',
    city: 'Lahore',
    category: 'street',
    imageUrl: '/src/assets/images/social_lahore_terrace_1796663475193.jpg',
    alt: 'ZORVIQUE The Kora Chalk heavyweight cotton hoodie worn at an outdoor cafe terrace in Lahore',
    caption:
      'Morning espresso in Gulberg. The 480 GSM Chalk cotton keeps its boxy shoulder line even after a full winter of wear.',
    postedAtLabel: '2 days ago',
    likesCount: 342,
    productId: 'zrv-kora',
    productName: 'Kora',
    variantLabel: 'Chalk / Raw',
  },
  {
    id: 'ig-islamabad-dusk',
    handle: '@ayesha.isb',
    city: 'Islamabad',
    category: 'street',
    imageUrl: '/src/assets/images/social_islamabad_dusk_1796663474768.jpg',
    alt: 'ZORVIQUE The Monolith Concrete Slate oversized hoodie worn during an autumn walk in Islamabad',
    caption:
      'Margalla dusk chill calls for 520 GSM fleece. Zero drawcords, double-lined hood frames clean on its own.',
    postedAtLabel: '4 days ago',
    likesCount: 418,
    productId: 'zrv-monolith',
    productName: 'Monolith',
    variantLabel: 'Concrete / Slate',
  },
  {
    id: 'ig-karachi-evening',
    handle: '@zain.clifton',
    city: 'Karachi',
    category: 'street',
    imageUrl: '/src/assets/images/social_karachi_evening_1796663475062.jpg',
    alt: 'ZORVIQUE The Vesper Obsidian full-zip heavyweight hoodie worn on concrete steps in Karachi',
    caption:
      'Clean matte Obsidian zip-up for late coastal breezes. Heavy two-way ribbing holds right at the wrist.',
    postedAtLabel: '6 days ago',
    likesCount: 289,
    productId: 'zrv-vesper',
    productName: 'Vesper',
    variantLabel: 'Obsidian / Matte',
  },
  {
    id: 'ig-faisalabad-flatlay',
    handle: '@zorvique.atelier',
    city: 'Faisalabad',
    category: 'atelier',
    imageUrl: '/src/assets/images/social_faisalabad_flatlay_1796663476820.jpg',
    alt: 'ZORVIQUE The Drift Indus Cobalt hoodie folded beside raw Pakistani cotton and studio swatches in Faisalabad',
    caption:
      'Straight off the inspection table in Faisalabad: 100% combed long-staple cotton before garment-dye batching.',
    postedAtLabel: '1 week ago',
    likesCount: 516,
    productId: 'zrv-drift',
    productName: 'Drift',
    variantLabel: 'Indus / Cobalt',
  },
  {
    id: 'ig-lahore-alley',
    handle: '@saad.dha',
    city: 'Lahore',
    category: 'street',
    imageUrl: '/src/assets/images/lifestyle_lahore_street_1795369648656.jpg',
    alt: 'ZORVIQUE editorial streetwear shot in Lahore featuring heavyweight fleece silhouettes',
    caption:
      'Built for real winters instead of thin fast-fashion fleece. Easy Cash on Delivery in Lahore within 24 hours.',
    postedAtLabel: '1 week ago',
    likesCount: 274,
    productId: 'zrv-kora',
    productName: 'Kora',
    variantLabel: 'Moss / Olive',
  },
  {
    id: 'ig-mill-inspection',
    handle: '@loom.faisalabad',
    city: 'Faisalabad',
    category: 'atelier',
    imageUrl: '/src/assets/images/lifestyle_studio_atelier_1795369648371.jpg',
    alt: 'ZORVIQUE Faisalabad textile atelier fleece inspection and fabric weight calibration',
    caption:
      'Every small-batch roll is enzyme pre-shrunk (<1% shrinkage) and calibrated for uniform GSM density before cutting.',
    postedAtLabel: '2 weeks ago',
    likesCount: 395,
    productId: 'zrv-onyx',
    productName: 'Onyx',
    variantLabel: 'Desert / Sand',
  },
];

export function filterInstagramPosts(
  posts: InstagramPost[],
  filter: SocialFeedCategory
): InstagramPost[] {
  if (filter === 'all') return posts;
  return posts.filter((post) => post.category === filter);
}

export function resolveSocialPostProduct(
  post: InstagramPost,
  products: HoodieProduct[]
): HoodieProduct | undefined {
  if (!Array.isArray(products) || products.length === 0) return undefined;
  const directMatch = products.find((p) => p.id === post.productId);
  if (directMatch) return directMatch;

  if (post.productName) {
    const normalizedName = post.productName.trim().toLowerCase();
    const byName = products.find((p) => p.name.trim().toLowerCase() === normalizedName);
    if (byName) return byName;
  }

  return products[0];
}

export function enrichInstagramPostsWithCatalog(
  posts: InstagramPost[],
  products: HoodieProduct[]
): InstagramPost[] {
  return posts.map((post) => {
    const matched = resolveSocialPostProduct(post, products);
    if (!matched) return post;
    return {
      ...post,
      productId: matched.id,
      productName: matched.name,
      productPricePkr: matched.pricePkr,
    };
  });
}
