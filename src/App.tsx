import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccountAndAdminView } from './components/AccountAndAdminView';
import { AdminPortalView } from './components/AdminPortalView';
import { BestSellersAndAtelierSection } from './components/BestSellersAndAtelierSection';
import { BrandStatementSection } from './components/BrandStatementSection';
import { CartDrawer } from './components/CartDrawer';
import { CatalogPage } from './components/CatalogPage';
import { CheckoutModal } from './components/CheckoutModal';
import { CollectionsCampaignSection } from './components/CollectionsCampaignSection';
import { CraftBreakdownSection } from './components/CraftBreakdownSection';
import { CustomerAuthModal } from './components/CustomerAuthModal';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { InstagramFeed } from './components/InstagramFeed';
import { ActivePage, Navbar } from './components/Navbar';
import { NewArrivalsSection } from './components/NewArrivalsSection';
import { NewsletterPopup } from './components/NewsletterPopup';
import { NewsletterSignupSection } from './components/NewsletterSignupSection';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SearchOverlay } from './components/SearchOverlay';
import { SizeGuideModal } from './components/SizeGuideModal';
import { SocialProofToast } from './components/SocialProofToast';
import { WhatsAppHelpline } from './components/WhatsAppHelpline';
import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_COLLECTIONS,
  INITIAL_HOODIES,
} from './lib/catalog';
import {
  buildRepeatOrderCartItems,
  calculateCartTotals,
  getEffectiveVariantPricing,
  getThresholdDiscountOptions,
  getVariantImages,
  getVariantSizeStock,
  getVariantSku,
  normalizeCollections,
  normalizeProducts,
  normalizeStoreSettings,
  parseStoredCart,
} from './lib/commerce';
import { computeProductReviewStatsMap } from './lib/marketing';
import {
  AdminRole,
  CartItem,
  CustomerUser,
  HeroCollection,
  HoodieCategory,
  HoodieProduct,
  HoodieSize,
  OrderRecord,
  OrderStatus,
  ProductReview,
  ReviewStatus,
  StoreSettings,
  WishlistItem,
} from './lib/types';

const CART_STORAGE_KEY = 'zorvique_bag_v1';

type ConsoleRouteMode = 'none' | 'admin' | 'manager';

function getConsoleRouteMode(): ConsoleRouteMode {
  if (typeof window === 'undefined') return 'none';
  const normalized = window.location.pathname.replace(/\/+$/, '');
  if (normalized === '/manager') return 'manager';
  if (normalized === '/admin') return 'admin';
  return 'none';
}

export default function App() {
  const [consoleRouteMode, setConsoleRouteMode] = useState<ConsoleRouteMode>(getConsoleRouteMode);
  const isConsoleRoute = consoleRouteMode !== 'none';
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRole>('owner');
  const [adminUserEmail, setAdminUserEmail] = useState<string>('');
  const [adminMemberName, setAdminMemberName] = useState<string>('');
  const [adminSessionNotice, setAdminSessionNotice] = useState<string | null>(null);

  const [hoodies, setHoodies] = useState<HoodieProduct[]>(INITIAL_HOODIES);
  const [collections, setCollections] = useState<HeroCollection[]>(INITIAL_COLLECTIONS);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [subscribers, setSubscribers] = useState<string[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [adminReviews, setAdminReviews] = useState<ProductReview[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(() => {
    const base = normalizeStoreSettings(undefined, DEFAULT_STORE_SETTINGS);
    try {
      const cached = localStorage.getItem('zorvique_announcement_bar_cache_v1');
      if (cached) {
        const parsed = JSON.parse(cached) as {
          announcementActive?: boolean;
          announcementBar?: StoreSettings['announcementBar'];
        };
        if (parsed && parsed.announcementBar && typeof parsed.announcementBar === 'object') {
          return normalizeStoreSettings(
            {
              ...base,
              announcementActive:
                typeof parsed.announcementActive === 'boolean'
                  ? parsed.announcementActive
                  : Boolean(parsed.announcementBar.enabled),
              announcementBar: parsed.announcementBar,
            },
            DEFAULT_STORE_SETTINGS
          );
        }
      }
    } catch {
      // Ignore cache read errors
    }
    return base;
  });
  const [announcementReady, setAnnouncementReady] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem('zorvique_announcement_bar_cache_v1'));
    } catch {
      return false;
    }
  });

  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [catalogCategory, setCatalogCategory] = useState<HoodieCategory | 'All'>('All');

  const [selectedProduct, setSelectedProduct] = useState<HoodieProduct | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);

  const [bagOpen, setBagOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [repeatOrderNotice, setRepeatOrderNotice] = useState<string | null>(null);

  const [customerUser, setCustomerUser] = useState<CustomerUser | null>(null);
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingWishlistTarget, setPendingWishlistTarget] = useState<{
    product: HoodieProduct;
    variantId?: string;
    size?: HoodieSize;
  } | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      return parseStoredCart(localStorage.getItem(CART_STORAGE_KEY));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    const onPopState = () => {
      setConsoleRouteMode(getConsoleRouteMode());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const clearAdminSession = useCallback((notice?: string) => {
    setAdminToken(null);
    setAdminRole('owner');
    setAdminUserEmail('');
    setAdminMemberName('');
    setAdminSessionNotice(notice || null);
  }, []);

  const handleAdminSignOut = useCallback(
    (reason?: string) => {
      const currentToken = adminToken;
      if (currentToken && !reason) {
        void fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${currentToken}` },
        }).catch(() => null);
      }
      clearAdminSession(reason);
    },
    [adminToken, clearAdminSession]
  );

  const refreshFromServer = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const prodUrl = adminToken ? '/api/products?includeAll=1' : '/api/products';
        const prodInit: RequestInit = adminToken
          ? { signal, headers: { Authorization: `Bearer ${adminToken}` } }
          : { signal };
        const results = await Promise.allSettled([
          fetch(prodUrl, prodInit),
          fetch('/api/collections', { signal }),
          fetch('/api/settings', { signal }),
          fetch('/api/reviews', { signal }),
        ]);
        if (signal?.aborted) return;

        const [prodResult, colResult, setResult, revResult] = results;

        if (prodResult.status === 'fulfilled' && prodResult.value.ok) {
          const prodJson = await prodResult.value.json();
          if (!signal?.aborted) {
            setHoodies(normalizeProducts(prodJson.products, INITIAL_HOODIES));
          }
        }
        if (colResult.status === 'fulfilled' && colResult.value.ok) {
          const colJson = await colResult.value.json();
          if (!signal?.aborted) {
            setCollections(normalizeCollections(colJson.collections, INITIAL_COLLECTIONS));
          }
        }
        if (setResult.status === 'fulfilled' && setResult.value.ok) {
          const setJson = await setResult.value.json();
          if (!signal?.aborted && setJson.settings) {
            const nextSettings = normalizeStoreSettings(
              setJson.settings,
              DEFAULT_STORE_SETTINGS
            );
            setStoreSettings(nextSettings);
            try {
              localStorage.setItem(
                'zorvique_announcement_bar_cache_v1',
                JSON.stringify({
                  announcementActive: nextSettings.announcementActive,
                  announcementBar: nextSettings.announcementBar,
                })
              );
            } catch {
              // Ignore storage quota errors
            }
          }
        }
        if (!signal?.aborted) {
          setAnnouncementReady(true);
        }
        if (revResult.status === 'fulfilled' && revResult.value.ok) {
          const revJson = await revResult.value.json();
          if (!signal?.aborted && Array.isArray(revJson.reviews)) {
            setReviews(revJson.reviews);
          }
        }
        if (adminToken && !signal?.aborted) {
          const ordPromise = fetch('/api/orders', {
            headers: { Authorization: `Bearer ${adminToken}` },
            signal,
          });
          const ownerExtras =
            adminRole === 'owner'
              ? Promise.allSettled([
                  fetch('/api/admin/subscribers', {
                    headers: { Authorization: `Bearer ${adminToken}` },
                    signal,
                  }),
                  fetch('/api/admin/reviews', {
                    headers: { Authorization: `Bearer ${adminToken}` },
                    signal,
                  }),
                ])
              : Promise.resolve(null);

          const [ordRes, extras] = await Promise.all([ordPromise, ownerExtras]);
          if (ordRes.status === 401 && !signal?.aborted) {
            clearAdminSession(
              'Your session was revoked or expired. Please sign in again.'
            );
            return;
          }
          if (ordRes.ok && !signal?.aborted) {
            const ordJson = await ordRes.json();
            if (Array.isArray(ordJson.orders)) {
              setOrders(ordJson.orders);
            }
          }
          if (Array.isArray(extras)) {
            const [subRes, admRevRes] = extras;
            if (subRes.status === 'fulfilled' && subRes.value.ok && !signal?.aborted) {
              const subJson = await subRes.value.json();
              if (Array.isArray(subJson.subscribers)) {
                setSubscribers(subJson.subscribers);
              }
            }
            if (admRevRes.status === 'fulfilled' && admRevRes.value.ok && !signal?.aborted) {
              const admRevJson = await admRevRes.value.json();
              if (Array.isArray(admRevJson.reviews)) {
                setAdminReviews(admRevJson.reviews);
              }
            }
          }
        }
      } catch {
        // Keep initial state if offline or aborted
        if (!signal?.aborted) {
          setAnnouncementReady(true);
        }
      }
    },
    [adminToken, adminRole, clearAdminSession]
  );

  useEffect(() => {
    const controller = new AbortController();
    void refreshFromServer(controller.signal);
    return () => controller.abort();
  }, [refreshFromServer]);

  // Genuine Admin/Manager presence heartbeat + tab-close disconnect + immediate revocation check
  useEffect(() => {
    if (!isConsoleRoute || !adminToken) return;
    let active = true;

    const sendHeartbeat = async () => {
      try {
        const res = await fetch('/api/admin/auth/heartbeat', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.status === 401 && active) {
          clearAdminSession(
            'Your console session was revoked or access was removed by the Store Owner.'
          );
        }
      } catch {
        // Ignore transient network hiccups
      }
    };

    void sendHeartbeat();
    const timer = window.setInterval(() => {
      void sendHeartbeat();
    }, 10_000);

    const handleDisconnect = () => {
      try {
        void fetch('/api/admin/auth/disconnect', {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: adminToken }),
        });
      } catch {
        // Ignore unload failures
      }
    };

    window.addEventListener('pagehide', handleDisconnect);
    window.addEventListener('beforeunload', handleDisconnect);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('pagehide', handleDisconnect);
      window.removeEventListener('beforeunload', handleDisconnect);
    };
  }, [isConsoleRoute, adminToken, clearAdminSession]);

  const loadCustomerWishlist = useCallback(async (signal?: AbortSignal) => {
    try {
      const meRes = await fetch('/api/customer/auth/me', {
        credentials: 'include',
        signal,
      });
      if (!meRes.ok || signal?.aborted) return;
      const meData = await meRes.json();
      if (!meData?.customer) {
        setCustomerUser(null);
        setWishlist([]);
        return;
      }
      setCustomerUser(meData.customer as CustomerUser);
      const wishRes = await fetch('/api/wishlist', {
        credentials: 'include',
        signal,
      });
      if (wishRes.ok && !signal?.aborted) {
        const wishData = await wishRes.json();
        setWishlist(Array.isArray(wishData.wishlist) ? wishData.wishlist : []);
      }
    } catch {
      // Ignore network/abort errors
    }
  }, []);

  useEffect(() => {
    if (isConsoleRoute) return;
    const controller = new AbortController();
    void loadCustomerWishlist(controller.signal);
    return () => controller.abort();
  }, [isConsoleRoute, loadCustomerWishlist]);

  const wishlistIds = useMemo(
    () => new Set(wishlist.map((item) => item.productId)),
    [wishlist]
  );

  const saveWishlistTarget = useCallback(
    async (target: { product: HoodieProduct; variantId?: string; size?: HoodieSize }) => {
      const res = await fetch('/api/wishlist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({
          productId: target.product.id,
          ...(target.variantId ? { variantId: target.variantId } : {}),
          ...(target.size ? { size: target.size } : {}),
        }),
      });
      if (res.status === 401) {
        setCustomerUser(null);
        setWishlist([]);
        setPendingWishlistTarget(target);
        setAuthModalOpen(true);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setWishlist(Array.isArray(data.wishlist) ? data.wishlist : []);
      }
    },
    []
  );

  const handleRemoveWishlist = useCallback(async (productId: string) => {
    const res = await fetch(`/api/wishlist/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
    });
    if (res.status === 401) {
      setCustomerUser(null);
      setWishlist([]);
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setWishlist(Array.isArray(data.wishlist) ? data.wishlist : []);
    }
  }, []);

  const handleToggleWishlist = useCallback(
    (product: HoodieProduct, variantId?: string, size?: HoodieSize) => {
      if (!customerUser) {
        setPendingWishlistTarget({ product, variantId, size });
        setAuthModalOpen(true);
        return;
      }
      if (wishlistIds.has(product.id)) {
        void handleRemoveWishlist(product.id);
      } else {
        void saveWishlistTarget({ product, variantId, size });
      }
    },
    [customerUser, wishlistIds, handleRemoveWishlist, saveWishlistTarget]
  );

  const handleCustomerAuthenticated = useCallback(
    async (user: CustomerUser, serverWishlist: WishlistItem[]) => {
      setCustomerUser(user);
      setWishlist(serverWishlist);
      setAuthModalOpen(false);
      const pending = pendingWishlistTarget;
      setPendingWishlistTarget(null);
      if (pending) {
        await saveWishlistTarget(pending);
      }
    },
    [pendingWishlistTarget, saveWishlistTarget]
  );

  const handleCustomerLogout = useCallback(async () => {
    try {
      await fetch('/api/customer/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
      });
    } catch {
      // Ignore network errors on logout
    }
    setCustomerUser(null);
    setWishlist([]);
  }, []);

  const handleBackToStorefrontFromAdmin = () => {
    if (getConsoleRouteMode() !== 'none') {
      window.history.pushState({}, '', '/');
    }
    setConsoleRouteMode('none');
    setActivePage('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubscribed = useCallback((email: string) => {
    const clean = email.trim().toLowerCase();
    if (!clean) return;
    setSubscribers((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
  }, []);

  const handleNavigate = (page: ActivePage, sectionId?: string) => {
    setActivePage(page);
    if (page === 'home' && sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleExploreCategory = (category: HoodieCategory | 'All') => {
    setCatalogCategory(category);
    setActivePage('shop');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenProduct = (product: HoodieProduct, variantId?: string) => {
    setSelectedProduct(product);
    setSelectedVariantId(variantId);
  };

  const handleAddToBag = (
    product: HoodieProduct,
    variantId: string,
    size: HoodieSize,
    quantity: number
  ) => {
    const variant =
      product.variants.find((v) => v.id === variantId) || product.variants[0];
    if (!variant) return;

    const sizeStock = getVariantSizeStock(variant, product, size);
    if (sizeStock <= 0) return;

    const pricing = getEffectiveVariantPricing(product, variant);
    const variantImages = getVariantImages(variant, product);
    const leadImage = variantImages[0] || variant.imageUrl;
    const itemSku = getVariantSku(product, variant, size);

    const key = `${product.id}::${variant.id}::${size}`;
    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        const nextQty = Math.min(sizeStock, existing.quantity + quantity);
        return prev.map((item) =>
          item.key === key
            ? {
                ...item,
                quantity: nextQty,
                pricePkr: pricing.pricePkr,
                ...(pricing.compareAtPkr ? { compareAtPkr: pricing.compareAtPkr } : {}),
                imageUrl: leadImage,
                ...(itemSku ? { sku: itemSku } : {}),
              }
            : item
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          productName: product.name,
          category: product.category,
          variantId: variant.id,
          ...(itemSku ? { sku: itemSku } : {}),
          colorName: variant.colorName,
          imageUrl: leadImage,
          size,
          pricePkr: pricing.pricePkr,
          ...(pricing.compareAtPkr ? { compareAtPkr: pricing.compareAtPkr } : {}),
          quantity: Math.min(sizeStock, Math.max(1, quantity)),
        },
      ];
    });

    setSelectedProduct(null);
    setBagOpen(true);
  };

  const handleUpdateQuantity = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.key !== key) return item;
          const next = item.quantity + delta;
          if (delta > 0) {
            const prod = hoodies.find((p) => p.id === item.productId);
            const variant =
              prod?.variants.find((v) => v.id === item.variantId) || prod?.variants[0];
            if (prod) {
              const maxStock = getVariantSizeStock(variant, prod, item.size);
              return { ...item, quantity: Math.min(maxStock, next) };
            }
          }
          return { ...item, quantity: next };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const handleOrderPlaced = (_newOrder: OrderRecord, updatedProducts?: HoodieProduct[]) => {
    if (Array.isArray(updatedProducts) && updatedProducts.length > 0) {
      setHoodies(normalizeProducts(updatedProducts, INITIAL_HOODIES));
    }
    setCart([]);
    setRepeatOrderNotice(null);
    void refreshFromServer();
  };

  const handleRepeatOrder = useCallback(
    (order: OrderRecord) => {
      const result = buildRepeatOrderCartItems(order, hoodies);
      if (result.itemsToAdd.length === 0) {
        setRepeatOrderNotice(
          `None of the items from ${order.orderNumber} are currently in stock.`
        );
        return;
      }

      setCart((prev) => {
        const next = [...prev];
        for (const incoming of result.itemsToAdd) {
          const prod = hoodies.find((p) => p.id === incoming.productId);
          const variant = prod?.variants.find((v) => v.id === incoming.variantId) || prod?.variants[0];
          const maxStock = prod ? getVariantSizeStock(variant, prod, incoming.size) : incoming.quantity;
          const existingIdx = next.findIndex((item) => item.key === incoming.key);
          if (existingIdx >= 0) {
            const existing = next[existingIdx];
            next[existingIdx] = {
              ...existing,
              quantity: Math.min(Math.max(1, maxStock), existing.quantity + incoming.quantity),
              pricePkr: incoming.pricePkr,
              ...(incoming.compareAtPkr ? { compareAtPkr: incoming.compareAtPkr } : {}),
              imageUrl: incoming.imageUrl,
            };
          } else {
            next.push(incoming);
          }
        }
        return next;
      });

      const warnings: string[] = [];
      if (result.unavailableNames.length > 0) {
        warnings.push(`${result.unavailableNames.length} item(s) out of stock`);
      }
      if (result.adjustedNames.length > 0) {
        warnings.push(`${result.adjustedNames.length} quantity adjusted to available stock`);
      }
      setRepeatOrderNotice(
        warnings.length > 0
          ? `Added available items from ${order.orderNumber} (${warnings.join('; ')}).`
          : `Added items from ${order.orderNumber} to your bag.`
      );
      setBagOpen(true);
    },
    [hoodies]
  );

  const getAdminHeaders = (withJson = true): HeadersInit => {
    const headers: Record<string, string> = {};
    if (withJson) headers['Content-Type'] = 'application/json';
    if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;
    return headers;
  };

  const handleAdminUnauthorized = (status: number) => {
    if (status === 401) {
      clearAdminSession('Admin session expired or revoked. Please sign in again.');
      throw new Error('Admin session expired or revoked. Please sign in again.');
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    cancellationReason?: string
  ) => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: getAdminHeaders(true),
      body: JSON.stringify({ status, ...(cancellationReason ? { cancellationReason } : {}) }),
    });
    handleAdminUnauthorized(res.status);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update order status.');
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? data.order : o))
    );
    if (Array.isArray(data.products)) {
      setHoodies(normalizeProducts(data.products, INITIAL_HOODIES));
    }
  };

  const handleUpdateOrderWorkflow = async (
    orderId: string,
    updates: { assignedTo?: string; internalNote?: string }
  ): Promise<OrderRecord> => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: getAdminHeaders(true),
      body: JSON.stringify(updates),
    });
    handleAdminUnauthorized(res.status);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update order workflow.');
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? data.order : o))
    );
    return data.order as OrderRecord;
  };

  const handleBulkUpdateStock = async (
    adjustments: Array<{ productId: string; delta?: number; setStock?: number }>
  ) => {
    const res = await fetch('/api/admin/products/bulk-stock', {
      method: 'PATCH',
      headers: getAdminHeaders(true),
      body: JSON.stringify({ adjustments }),
    });
    handleAdminUnauthorized(res.status);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update stock levels.');
    }
    if (Array.isArray(data.products)) {
      setHoodies(normalizeProducts(data.products, INITIAL_HOODIES));
    }
  };

  const handleCreateProduct = async (
    input: Partial<HoodieProduct>
  ): Promise<HoodieProduct> => {
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: getAdminHeaders(true),
      body: JSON.stringify(input),
    });
    handleAdminUnauthorized(res.status);
    if (!res.ok) {
      throw new Error('Failed to create hoodie');
    }
    const data = await res.json();
    setHoodies((prev) => [data.product, ...prev]);
    return data.product as HoodieProduct;
  };

  const handleUpdateProduct = async (
    productId: string,
    updates: Partial<HoodieProduct>
  ) => {
    const res = await fetch(`/api/products/${productId}`, {
      method: 'PATCH',
      headers: getAdminHeaders(true),
      body: JSON.stringify(updates),
    });
    handleAdminUnauthorized(res.status);
    if (!res.ok) {
      throw new Error('Failed to update hoodie');
    }
    const data = await res.json();
    setHoodies((prev) =>
      prev.map((p) => (p.id === productId ? data.product : p))
    );
  };

  const handleUpdateCollection = async (
    collectionId: string,
    updates: { name: string; productId: string; tagline?: string }
  ) => {
    const res = await fetch(`/api/collections/${collectionId}`, {
      method: 'PATCH',
      headers: getAdminHeaders(true),
      body: JSON.stringify(updates),
    });
    handleAdminUnauthorized(res.status);
    if (!res.ok) {
      throw new Error('Failed to update collection');
    }
    const data = await res.json();
    setCollections((prev) =>
      prev.map((c) => (c.id === collectionId ? data.collection : c))
    );
  };

  const handleUpdateSettings = async (updates: Partial<StoreSettings>) => {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: getAdminHeaders(true),
      body: JSON.stringify(updates),
    });
    handleAdminUnauthorized(res.status);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update store settings');
    }
    const nextSettings = normalizeStoreSettings(data.settings, DEFAULT_STORE_SETTINGS);
    setStoreSettings(nextSettings);
    setAnnouncementReady(true);
    try {
      localStorage.setItem(
        'zorvique_announcement_bar_cache_v1',
        JSON.stringify({
          announcementActive: nextSettings.announcementActive,
          announcementBar: nextSettings.announcementBar,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleUploadMedia = async (file: File): Promise<string> => {
    const dataBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    });
    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: getAdminHeaders(true),
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type,
        dataBase64,
      }),
    });
    handleAdminUnauthorized(res.status);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to upload file.');
    }
    return data.url as string;
  };

  const handleDeleteProduct = async (productId: string) => {
    const res = await fetch(`/api/products/${productId}`, {
      method: 'DELETE',
      headers: getAdminHeaders(false),
    });
    handleAdminUnauthorized(res.status);
    if (res.ok) {
      setHoodies((prev) => prev.filter((p) => p.id !== productId));
    }
  };

  const handleCreateReview = async (payload: {
    productId: string;
    customerName: string;
    title?: string;
    rating: number;
    comment: string;
    photoUrls?: string[];
    status: ReviewStatus;
    verified: boolean;
    createdAt?: string;
  }) => {
    const res = await fetch('/api/admin/reviews', {
      method: 'POST',
      headers: getAdminHeaders(true),
      body: JSON.stringify(payload),
    });
    handleAdminUnauthorized(res.status);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to add review.');
    }
    setAdminReviews((prev) => [data.review, ...prev]);
    void refreshFromServer();
  };

  const handleUpdateReview = async (
    reviewId: string,
    updates: Partial<{
      productId: string;
      customerName: string;
      title: string;
      rating: number;
      comment: string;
      photoUrls: string[];
      status: ReviewStatus;
      verified: boolean;
      createdAt: string;
    }>
  ) => {
    const res = await fetch(`/api/admin/reviews/${reviewId}`, {
      method: 'PATCH',
      headers: getAdminHeaders(true),
      body: JSON.stringify(updates),
    });
    handleAdminUnauthorized(res.status);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update review.');
    }
    setAdminReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? data.review : r))
    );
    void refreshFromServer();
  };

  const handleModerateReview = async (reviewId: string, status: ReviewStatus) => {
    const res = await fetch(`/api/admin/reviews/${reviewId}`, {
      method: 'PATCH',
      headers: getAdminHeaders(true),
      body: JSON.stringify({ status }),
    });
    handleAdminUnauthorized(res.status);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to moderate review.');
    }
    setAdminReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? data.review : r))
    );
    void refreshFromServer();
  };

  const handleDeleteReview = async (reviewId: string) => {
    const res = await fetch(`/api/admin/reviews/${reviewId}`, {
      method: 'DELETE',
      headers: getAdminHeaders(false),
    });
    handleAdminUnauthorized(res.status);
    if (res.ok) {
      setAdminReviews((prev) => prev.filter((r) => r.id !== reviewId));
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    }
  };

  const reviewStats = useMemo(
    () => computeProductReviewStatsMap(reviews),
    [reviews]
  );

  const cartTotals = calculateCartTotals(
    cart,
    storeSettings.freeShippingThresholdPkr,
    storeSettings.standardShippingPkr,
    0,
    getThresholdDiscountOptions(storeSettings)
  );

  if (isConsoleRoute) {
    return (
      <div className="min-h-screen flex flex-col bg-[#0B0B0A] text-[#F5F5F2]">
        <AdminPortalView
          adminToken={adminToken}
          adminRole={adminRole}
          adminUserEmail={adminUserEmail}
          adminMemberName={adminMemberName}
          portalMode={consoleRouteMode === 'manager' ? 'manager' : 'admin'}
          sessionNotice={adminSessionNotice}
          onSwitchPortal={(target) => {
            window.history.pushState({}, '', target === 'manager' ? '/manager' : '/admin');
            setConsoleRouteMode(target);
          }}
          onAuthenticated={(auth) => {
            setAdminSessionNotice(null);
            setAdminToken(auth.token);
            setAdminRole(auth.role);
            setAdminUserEmail(auth.email);
            setAdminMemberName(auth.name);
          }}
          onSignOut={handleAdminSignOut}
          hoodies={hoodies}
          collections={collections}
          orders={orders}
          subscribers={subscribers}
          reviews={adminReviews}
          settings={storeSettings}
          onBackHome={handleBackToStorefrontFromAdmin}
          onSyncStore={() => refreshFromServer()}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onUpdateOrderWorkflow={handleUpdateOrderWorkflow}
          onBulkUpdateStock={handleBulkUpdateStock}
          onCreateProduct={handleCreateProduct}
          onUpdateProduct={handleUpdateProduct}
          onDeleteProduct={handleDeleteProduct}
          onUpdateCollection={handleUpdateCollection}
          onUpdateSettings={handleUpdateSettings}
          onCreateReview={handleCreateReview}
          onUpdateReview={handleUpdateReview}
          onModerateReview={handleModerateReview}
          onDeleteReview={handleDeleteReview}
          onUploadMedia={handleUploadMedia}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#111111]">
      <Navbar
        activePage={activePage}
        cartCount={cartTotals.itemCount}
        settings={storeSettings}
        announcementReady={announcementReady}
        onNavigate={handleNavigate}
        onSelectCategory={handleExploreCategory}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenBag={() => setBagOpen(true)}
      />

      <main className="flex-1">
        {activePage === 'home' && (
          <>
            <HeroSection
              collections={collections}
              hoodies={hoodies}
              settings={storeSettings}
              onSelectProduct={handleOpenProduct}
              onOpenSizeGuide={() => setSizeGuideOpen(true)}
            />
            {storeSettings.showBrandStatement && (
              <BrandStatementSection settings={storeSettings} />
            )}
            {storeSettings.showNewArrivals && (
              <NewArrivalsSection
                hoodies={hoodies}
                settings={storeSettings}
                reviewStats={reviewStats}
                wishlistIds={wishlistIds}
                onToggleWishlist={(p) => handleToggleWishlist(p)}
                onSelectProduct={handleOpenProduct}
              />
            )}
            {storeSettings.showCollectionsCampaign && (
              <CollectionsCampaignSection
                hoodies={hoodies}
                settings={storeSettings}
                onExploreCategory={handleExploreCategory}
                onSelectProduct={handleOpenProduct}
              />
            )}
            {storeSettings.showCraftBreakdown && (
              <CraftBreakdownSection
                hoodies={hoodies}
                settings={storeSettings}
                onSelectProduct={handleOpenProduct}
                onExploreAll={() => handleExploreCategory('All')}
              />
            )}
            {storeSettings.showInstagramFeed !== false && (
              <InstagramFeed
                hoodies={hoodies}
                settings={storeSettings}
                onSelectProduct={handleOpenProduct}
              />
            )}
            {(storeSettings.showBestSellers || storeSettings.showAtelierSection) && (
              <BestSellersAndAtelierSection
                hoodies={hoodies}
                settings={storeSettings}
                reviewStats={reviewStats}
                wishlistIds={wishlistIds}
                onToggleWishlist={(p) => handleToggleWishlist(p)}
                onSelectProduct={handleOpenProduct}
                onSeeAll={() => handleExploreCategory('All')}
              />
            )}
            <NewsletterSignupSection
              subscribers={subscribers}
              onSubscribed={handleSubscribed}
            />
          </>
        )}

        {activePage === 'shop' && (
          <CatalogPage
            key={catalogCategory}
            hoodies={hoodies}
            initialCategory={catalogCategory}
            reviewStats={reviewStats}
            freeShippingThresholdPkr={storeSettings.freeShippingThresholdPkr}
            wishlistIds={wishlistIds}
            onToggleWishlist={(p) => handleToggleWishlist(p)}
            onSelectProduct={handleOpenProduct}
            onBackHome={() => handleNavigate('home')}
          />
        )}

        {activePage === 'account' && (
          <AccountAndAdminView
            customerUser={customerUser}
            wishlistItems={wishlist}
            hoodies={hoodies}
            repeatOrderNotice={repeatOrderNotice}
            onClearRepeatOrderNotice={() => setRepeatOrderNotice(null)}
            onRepeatOrder={handleRepeatOrder}
            onOpenCustomerAuth={() => setAuthModalOpen(true)}
            onCustomerLogout={handleCustomerLogout}
            onRemoveWishlist={handleRemoveWishlist}
            onSelectProduct={handleOpenProduct}
            onBackHome={() => handleNavigate('home')}
          />
        )}
      </main>

      <Footer
        settings={storeSettings}
        onNavigate={handleNavigate}
        onExploreCategory={handleExploreCategory}
        onOpenSizeGuide={() => setSizeGuideOpen(true)}
        onSubscribed={handleSubscribed}
      />

      {/* Interactive Modals & Drawers */}
      <ProductDetailModal
        product={selectedProduct}
        products={hoodies}
        initialVariantId={selectedVariantId}
        lowStockThreshold={storeSettings.lowStockThreshold}
        reviews={reviews}
        isWishlisted={selectedProduct ? wishlistIds.has(selectedProduct.id) : false}
        onToggleWishlist={handleToggleWishlist}
        onSelectProduct={handleOpenProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToBag={handleAddToBag}
        onOpenSizeGuide={() => setSizeGuideOpen(true)}
      />

      <CustomerAuthModal
        open={authModalOpen}
        pendingProductName={pendingWishlistTarget?.product.name}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingWishlistTarget(null);
        }}
        onAuthenticated={handleCustomerAuthenticated}
      />

      <SizeGuideModal
        open={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
      />

      <SearchOverlay
        open={searchOpen}
        hoodies={hoodies}
        onClose={() => setSearchOpen(false)}
        onSelectProduct={handleOpenProduct}
      />

      <CartDrawer
        open={bagOpen}
        items={cart}
        hoodies={hoodies}
        settings={storeSettings}
        notice={repeatOrderNotice}
        onDismissNotice={() => setRepeatOrderNotice(null)}
        onClose={() => setBagOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onCheckout={() => {
          setBagOpen(false);
          setCheckoutOpen(true);
        }}
        onBrowseHoodies={() => handleExploreCategory('All')}
      />

      <CheckoutModal
        open={checkoutOpen}
        items={cart}
        settings={storeSettings}
        onClose={() => setCheckoutOpen(false)}
        onOrderPlaced={handleOrderPlaced}
      />

      <NewsletterPopup
        settings={storeSettings}
        blocked={Boolean(selectedProduct || bagOpen || checkoutOpen || authModalOpen || searchOpen || sizeGuideOpen)}
        onSubscribed={handleSubscribed}
      />

      <SocialProofToast
        settings={storeSettings}
        hoodies={hoodies}
        paused={Boolean(selectedProduct || bagOpen || checkoutOpen || authModalOpen || searchOpen)}
        onSelectProduct={handleOpenProduct}
      />

      {storeSettings.showWhatsappHelpline && (
        <WhatsAppHelpline
          whatsappNumber={storeSettings.whatsappNumber}
          variant="logo"
          hidden={Boolean(selectedProduct || bagOpen || checkoutOpen)}
        />
      )}
    </div>
  );
}
