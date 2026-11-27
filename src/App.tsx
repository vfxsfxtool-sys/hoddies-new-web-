import { useCallback, useEffect, useState } from 'react';
import { AccountAndAdminView } from './components/AccountAndAdminView';
import { AdminPortalView } from './components/AdminPortalView';
import { BestSellersAndAtelierSection } from './components/BestSellersAndAtelierSection';
import { BrandStatementSection } from './components/BrandStatementSection';
import { CartDrawer } from './components/CartDrawer';
import { CatalogPage } from './components/CatalogPage';
import { CheckoutModal } from './components/CheckoutModal';
import { CollectionsCampaignSection } from './components/CollectionsCampaignSection';
import { CraftBreakdownSection } from './components/CraftBreakdownSection';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { ActivePage, Navbar } from './components/Navbar';
import { NewArrivalsSection } from './components/NewArrivalsSection';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SearchOverlay } from './components/SearchOverlay';
import { SizeGuideModal } from './components/SizeGuideModal';
import { WhatsAppHelpline } from './components/WhatsAppHelpline';
import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_COLLECTIONS,
  INITIAL_HOODIES,
  INITIAL_ORDERS,
} from './lib/catalog';
import {
  calculateCartTotals,
  normalizeCollections,
  normalizeProducts,
  normalizeStoreSettings,
  parseStoredCart,
} from './lib/commerce';
import {
  CartItem,
  HeroCollection,
  HoodieCategory,
  HoodieProduct,
  HoodieSize,
  OrderRecord,
  OrderStatus,
  StoreSettings,
} from './lib/types';

const CART_STORAGE_KEY = 'zorvique_bag_v1';

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/admin';
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(isAdminPath);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [hoodies, setHoodies] = useState<HoodieProduct[]>(INITIAL_HOODIES);
  const [collections, setCollections] = useState<HeroCollection[]>(INITIAL_COLLECTIONS);
  const [orders, setOrders] = useState<OrderRecord[]>(INITIAL_ORDERS);
  const [subscribers, setSubscribers] = useState<string[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(() =>
    normalizeStoreSettings(undefined, DEFAULT_STORE_SETTINGS)
  );

  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [catalogCategory, setCatalogCategory] = useState<HoodieCategory | 'All'>('All');

  const [selectedProduct, setSelectedProduct] = useState<HoodieProduct | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);

  const [bagOpen, setBagOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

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
      setIsAdminRoute(isAdminPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshFromServer = useCallback(async (signal?: AbortSignal) => {
    try {
      const results = await Promise.allSettled([
        fetch('/api/products', { signal }),
        fetch('/api/collections', { signal }),
        fetch('/api/orders', { signal }),
        fetch('/api/settings', { signal }),
      ]);
      if (signal?.aborted) return;

      const [prodResult, colResult, ordResult, setResult] = results;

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
      if (ordResult.status === 'fulfilled' && ordResult.value.ok) {
        const ordJson = await ordResult.value.json();
        if (!signal?.aborted && Array.isArray(ordJson.orders)) {
          setOrders(ordJson.orders);
        }
      }
      if (setResult.status === 'fulfilled' && setResult.value.ok) {
        const setJson = await setResult.value.json();
        if (!signal?.aborted && setJson.settings) {
          setStoreSettings(
            normalizeStoreSettings(setJson.settings, DEFAULT_STORE_SETTINGS)
          );
        }
      }
      if (adminToken && !signal?.aborted) {
        const subRes = await fetch('/api/admin/subscribers', {
          headers: { Authorization: `Bearer ${adminToken}` },
          signal,
        });
        if (subRes.ok && !signal?.aborted) {
          const subJson = await subRes.json();
          if (Array.isArray(subJson.subscribers)) {
            setSubscribers(subJson.subscribers);
          }
        }
      }
    } catch {
      // Keep initial state if offline or aborted
    }
  }, [adminToken]);

  useEffect(() => {
    const controller = new AbortController();
    void refreshFromServer(controller.signal);
    return () => controller.abort();
  }, [refreshFromServer]);

  const handleBackToStorefrontFromAdmin = () => {
    if (isAdminPath()) {
      window.history.pushState({}, '', '/');
    }
    setIsAdminRoute(false);
    setActivePage('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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

    const key = `${product.id}::${variant.id}::${size}`;
    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + quantity } : item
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
          colorName: variant.colorName,
          imageUrl: variant.imageUrl,
          size,
          pricePkr: product.pricePkr,
          quantity,
        },
      ];
    });

    setSelectedProduct(null);
    setBagOpen(true);
  };

  const handleUpdateQuantity = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const handleOrderPlaced = (newOrder: OrderRecord) => {
    setOrders((prev) => [newOrder, ...prev]);
    setCart([]);
    void refreshFromServer();
  };

  const getAdminHeaders = (withJson = true): HeadersInit => {
    const headers: Record<string, string> = {};
    if (withJson) headers['Content-Type'] = 'application/json';
    if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;
    return headers;
  };

  const handleAdminUnauthorized = (status: number) => {
    if (status === 401) {
      setAdminToken(null);
      throw new Error('Admin session expired. Please sign in again.');
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: getAdminHeaders(true),
      body: JSON.stringify({ status }),
    });
    handleAdminUnauthorized(res.status);
    if (res.ok) {
      const data = await res.json();
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? data.order : o))
      );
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
    setStoreSettings(
      normalizeStoreSettings(data.settings, DEFAULT_STORE_SETTINGS)
    );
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

  const cartTotals = calculateCartTotals(
    cart,
    storeSettings.freeShippingThresholdPkr,
    storeSettings.standardShippingPkr
  );

  if (isAdminRoute) {
    return (
      <div className="min-h-screen flex flex-col bg-[#0B0B0A] text-[#F5F5F2]">
        <AdminPortalView
          adminToken={adminToken}
          onAuthenticated={(token) => setAdminToken(token)}
          onSignOut={() => setAdminToken(null)}
          hoodies={hoodies}
          collections={collections}
          orders={orders}
          subscribers={subscribers}
          settings={storeSettings}
          onBackHome={handleBackToStorefrontFromAdmin}
          onSyncStore={() => refreshFromServer()}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onCreateProduct={handleCreateProduct}
          onUpdateProduct={handleUpdateProduct}
          onDeleteProduct={handleDeleteProduct}
          onUpdateCollection={handleUpdateCollection}
          onUpdateSettings={handleUpdateSettings}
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
        onNavigate={handleNavigate}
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
            {(storeSettings.showBestSellers || storeSettings.showAtelierSection) && (
              <BestSellersAndAtelierSection
                hoodies={hoodies}
                settings={storeSettings}
                onSelectProduct={handleOpenProduct}
                onSeeAll={() => handleExploreCategory('All')}
              />
            )}
          </>
        )}

        {activePage === 'shop' && (
          <CatalogPage
            key={catalogCategory}
            hoodies={hoodies}
            initialCategory={catalogCategory}
            onSelectProduct={handleOpenProduct}
            onBackHome={() => handleNavigate('home')}
          />
        )}

        {activePage === 'account' && (
          <AccountAndAdminView
            orders={orders}
            onOrdersSynced={setOrders}
            onBackHome={() => handleNavigate('home')}
          />
        )}
      </main>

      <Footer
        settings={storeSettings}
        onNavigate={handleNavigate}
        onExploreCategory={handleExploreCategory}
        onOpenSizeGuide={() => setSizeGuideOpen(true)}
      />

      {/* Interactive Modals & Drawers */}
      <ProductDetailModal
        product={selectedProduct}
        initialVariantId={selectedVariantId}
        onClose={() => setSelectedProduct(null)}
        onAddToBag={handleAddToBag}
        onOpenSizeGuide={() => setSizeGuideOpen(true)}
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
        settings={storeSettings}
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

      {storeSettings.showWhatsappHelpline && (
        <WhatsAppHelpline whatsappNumber={storeSettings.whatsappNumber} />
      )}
    </div>
  );
}
