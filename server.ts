import 'dotenv/config';
import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_COLLECTIONS,
  INITIAL_HOODIES,
  INITIAL_ORDERS,
} from './src/lib/catalog';
import {
  calculateCartTotals,
  deriveHeroWord,
  generateNextOrderNumber,
  validatePakistanCheckout,
} from './src/lib/commerce';
import {
  HeroCollection,
  HoodieProduct,
  OrderRecord,
  OrderStatus,
  StoreData,
  StoreSettings,
} from './src/lib/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'vfxsfxtool@gmail.com').trim().toLowerCase();
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function safeEqualHex(aHex: string, bHex: string): boolean {
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function hashPasswordScrypt(password: string, salt?: string): { salt: string; passwordHash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, passwordHash: derived };
}

function verifyEnvPasscode(candidate: string, expected: string): boolean {
  const candDigest = crypto.createHash('sha256').update(candidate).digest();
  const expDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(candDigest, expDigest);
}

function createAdminToken(email: string): string {
  const payload = {
    email,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigHex = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('hex');
  return `${payloadB64}.${sigHex}`;
}

function verifyAdminToken(authHeader?: string): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigHex] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('hex');
  if (!safeEqualHex(sigHex, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      email?: string;
      exp?: number;
    };
    if (!decoded.email || decoded.email !== ADMIN_EMAIL) return null;
    if (!decoded.exp || Date.now() > decoded.exp) return null;
    return decoded.email;
  } catch {
    return null;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const verifiedEmail = verifyAdminToken(req.headers.authorization);
  if (!verifiedEmail) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  next();
}

function loadStore(): StoreData {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      if (Array.isArray(parsed.products) && Array.isArray(parsed.orders)) {
        let needsSave = false;
        const collections: HeroCollection[] =
          Array.isArray(parsed.collections) && parsed.collections.length > 0
            ? parsed.collections
            : INITIAL_COLLECTIONS;
        if (!Array.isArray(parsed.collections) || parsed.collections.length === 0) {
          needsSave = true;
        }

        const products: HoodieProduct[] = parsed.products.map((prod) => {
          if (prod.collectionId) return prod;
          needsSave = true;
          const seededMatch = INITIAL_HOODIES.find((h) => h.id === prod.id);
          return {
            ...prod,
            collectionId: seededMatch?.collectionId || collections[0]?.id || 'col-daily-wear',
          };
        });

        const settings: StoreSettings = {
          ...DEFAULT_STORE_SETTINGS,
          ...(parsed.settings || {}),
        };
        if (
          !parsed.settings ||
          Object.keys(DEFAULT_STORE_SETTINGS).some(
            (key) => !Object.prototype.hasOwnProperty.call(parsed.settings, key)
          )
        ) {
          needsSave = true;
        }

        const normalized: StoreData = {
          products,
          collections,
          orders: parsed.orders,
          subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : [],
          settings,
          ...(parsed.adminAuth ? { adminAuth: parsed.adminAuth } : {}),
        };
        if (needsSave) {
          saveStore(normalized);
        }
        return normalized;
      }
    }
  } catch {
    // Fallback to initial seed data if store file is malformed
  }
  const initial: StoreData = {
    products: INITIAL_HOODIES,
    collections: INITIAL_COLLECTIONS,
    orders: INITIAL_ORDERS,
    subscribers: [],
    settings: { ...DEFAULT_STORE_SETTINGS },
  };
  saveStore(initial);
  return initial;
}

function saveStore(store: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  app.use('/uploads', express.static(UPLOADS_DIR));
  app.use(express.json({ limit: '2mb' }));

  const ALLOWED_UPLOAD_MIME: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov',
  };

  app.post(
    '/api/admin/upload',
    express.json({ limit: '25mb' }),
    requireAdmin,
    (req, res) => {
      const mimeType = String(req.body?.mimeType || '').trim().toLowerCase();
      const rawData = String(req.body?.dataBase64 || '').trim();
      const ext = ALLOWED_UPLOAD_MIME[mimeType];

      if (!ext) {
        res.status(400).json({ error: 'Unsupported file type. Upload JPG, PNG, WebP, MP4, or WebM.' });
        return;
      }
      if (!rawData) {
        res.status(400).json({ error: 'Empty file payload.' });
        return;
      }

      const base64Body = rawData.includes(',') ? rawData.split(',')[1] : rawData;
      const buffer = Buffer.from(base64Body, 'base64');
      if (buffer.length === 0 || buffer.length > 20 * 1024 * 1024) {
        res.status(400).json({ error: 'File must be non-empty and under 20 MB.' });
        return;
      }

      const fileName = `zrv-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buffer);
      res.status(201).json({ url: `/uploads/${fileName}` });
    }
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, brand: 'ZORVIQUE' });
  });

  app.get('/api/admin/auth/status', (_req, res) => {
    const store = loadStore();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    res.json({
      configured: Boolean(envPasscode || store.adminAuth),
      adminEmail: ADMIN_EMAIL,
    });
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const store = loadStore();
    if (envPasscode || store.adminAuth) {
      res.status(409).json({ error: 'Admin access is already configured. Please sign in.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (email !== ADMIN_EMAIL) {
      res.status(403).json({ error: 'Authorized admin email mismatch.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Passcode must be at least 8 characters long.' });
      return;
    }

    const { salt, passwordHash } = hashPasswordScrypt(password);
    store.adminAuth = { email: ADMIN_EMAIL, salt, passwordHash };
    saveStore(store);

    const token = createAdminToken(ADMIN_EMAIL);
    res.status(201).json({ token, email: ADMIN_EMAIL });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password || email !== ADMIN_EMAIL) {
      res.status(401).json({ error: 'Invalid admin email or password.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const store = loadStore();

    if (envPasscode) {
      if (!verifyEnvPasscode(password, envPasscode)) {
        res.status(401).json({ error: 'Invalid admin email or password.' });
        return;
      }
      res.json({ token: createAdminToken(ADMIN_EMAIL), email: ADMIN_EMAIL });
      return;
    }

    if (!store.adminAuth) {
      res.status(400).json({ error: 'Admin passcode not yet claimed. Complete first-time setup.' });
      return;
    }

    const { passwordHash } = hashPasswordScrypt(password, store.adminAuth.salt);
    if (!safeEqualHex(passwordHash, store.adminAuth.passwordHash)) {
      res.status(401).json({ error: 'Invalid admin email or password.' });
      return;
    }

    res.json({ token: createAdminToken(ADMIN_EMAIL), email: ADMIN_EMAIL });
  });

  app.get('/api/settings', (_req, res) => {
    const store = loadStore();
    res.json({ settings: store.settings || DEFAULT_STORE_SETTINGS });
  });

  app.patch('/api/settings', requireAdmin, (req, res) => {
    const body = (req.body || {}) as Partial<StoreSettings>;
    const store = loadStore();
    const current = store.settings || { ...DEFAULT_STORE_SETTINGS };

    const nextEnableCod = body.enableCod !== undefined ? Boolean(body.enableCod) : current.enableCod;
    const nextEnableJazzCash =
      body.enableJazzCash !== undefined ? Boolean(body.enableJazzCash) : current.enableJazzCash;
    const nextEnableEasypaisa =
      body.enableEasypaisa !== undefined ? Boolean(body.enableEasypaisa) : current.enableEasypaisa;

    if (!nextEnableCod && !nextEnableJazzCash && !nextEnableEasypaisa) {
      res.status(400).json({ error: 'At least one payment method must remain enabled.' });
      return;
    }

    const cleanThreshold =
      body.freeShippingThresholdPkr !== undefined
        ? Math.max(0, Math.round(Number(body.freeShippingThresholdPkr)))
        : current.freeShippingThresholdPkr;
    const cleanShippingFee =
      body.standardShippingPkr !== undefined
        ? Math.max(0, Math.round(Number(body.standardShippingPkr)))
        : current.standardShippingPkr;
    const cleanPromoPct =
      body.promoDiscountPct !== undefined
        ? Math.max(0, Math.min(80, Math.round(Number(body.promoDiscountPct))))
        : current.promoDiscountPct;

    const updated: StoreSettings = {
      ...current,
      ...(body.brandName !== undefined
        ? { brandName: String(body.brandName).trim().slice(0, 32) || current.brandName }
        : {}),
      ...(body.heroOriginLine1 !== undefined
        ? { heroOriginLine1: String(body.heroOriginLine1).trim().slice(0, 80) || current.heroOriginLine1 }
        : {}),
      ...(body.heroOriginLine2 !== undefined
        ? { heroOriginLine2: String(body.heroOriginLine2).trim().slice(0, 80) || current.heroOriginLine2 }
        : {}),
      ...(body.heroAutoRotate !== undefined ? { heroAutoRotate: Boolean(body.heroAutoRotate) } : {}),
      ...(body.announcementActive !== undefined
        ? { announcementActive: Boolean(body.announcementActive) }
        : {}),
      ...(body.announcementText !== undefined
        ? { announcementText: String(body.announcementText).trim().slice(0, 180) }
        : {}),
      ...(body.showBrandStatement !== undefined
        ? { showBrandStatement: Boolean(body.showBrandStatement) }
        : {}),
      ...(body.showNewArrivals !== undefined ? { showNewArrivals: Boolean(body.showNewArrivals) } : {}),
      ...(body.showCollectionsCampaign !== undefined
        ? { showCollectionsCampaign: Boolean(body.showCollectionsCampaign) }
        : {}),
      ...(body.showCraftBreakdown !== undefined
        ? { showCraftBreakdown: Boolean(body.showCraftBreakdown) }
        : {}),
      ...(body.showBestSellers !== undefined ? { showBestSellers: Boolean(body.showBestSellers) } : {}),
      ...(body.showAtelierSection !== undefined
        ? { showAtelierSection: Boolean(body.showAtelierSection) }
        : {}),
      ...(body.showWhatsappHelpline !== undefined
        ? { showWhatsappHelpline: Boolean(body.showWhatsappHelpline) }
        : {}),
      ...(body.newArrivalsSubtitle !== undefined
        ? { newArrivalsSubtitle: String(body.newArrivalsSubtitle).trim().slice(0, 240) || current.newArrivalsSubtitle }
        : {}),
      ...(body.exploreCollectionsSubtitle !== undefined
        ? {
            exploreCollectionsSubtitle:
              String(body.exploreCollectionsSubtitle).trim().slice(0, 240) ||
              current.exploreCollectionsSubtitle,
          }
        : {}),
      ...(body.wornAllDaySubtitle !== undefined
        ? { wornAllDaySubtitle: String(body.wornAllDaySubtitle).trim().slice(0, 240) || current.wornAllDaySubtitle }
        : {}),
      ...(body.bestSellersSubtitle !== undefined
        ? {
            bestSellersSubtitle:
              String(body.bestSellersSubtitle).trim().slice(0, 240) || current.bestSellersSubtitle,
          }
        : {}),
      ...(body.atelierStory !== undefined
        ? { atelierStory: String(body.atelierStory).trim().slice(0, 360) || current.atelierStory }
        : {}),
      ...(body.craftFeaturedProductId !== undefined
        ? { craftFeaturedProductId: String(body.craftFeaturedProductId).trim() || current.craftFeaturedProductId }
        : {}),
      ...(body.wornAllDayProductId !== undefined
        ? { wornAllDayProductId: String(body.wornAllDayProductId).trim() || current.wornAllDayProductId }
        : {}),
      ...(body.brandStatementImage1 !== undefined
        ? { brandStatementImage1: String(body.brandStatementImage1).trim() || current.brandStatementImage1 }
        : {}),
      ...(body.brandStatementImage2 !== undefined
        ? { brandStatementImage2: String(body.brandStatementImage2).trim() || current.brandStatementImage2 }
        : {}),
      ...(body.collectionCard1Image !== undefined
        ? { collectionCard1Image: String(body.collectionCard1Image).trim() || current.collectionCard1Image }
        : {}),
      ...(body.collectionCard2Image !== undefined
        ? { collectionCard2Image: String(body.collectionCard2Image).trim() || current.collectionCard2Image }
        : {}),
      ...(body.collectionCard3Image !== undefined
        ? { collectionCard3Image: String(body.collectionCard3Image).trim() || current.collectionCard3Image }
        : {}),
      ...(body.atelierMainImage !== undefined
        ? { atelierMainImage: String(body.atelierMainImage).trim() || current.atelierMainImage }
        : {}),
      ...(body.atelierDetailImage !== undefined
        ? { atelierDetailImage: String(body.atelierDetailImage).trim() || current.atelierDetailImage }
        : {}),
      freeShippingThresholdPkr: Number.isFinite(cleanThreshold)
        ? cleanThreshold
        : current.freeShippingThresholdPkr,
      standardShippingPkr: Number.isFinite(cleanShippingFee)
        ? cleanShippingFee
        : current.standardShippingPkr,
      ...(body.deliveryEstimateText !== undefined
        ? {
            deliveryEstimateText:
              String(body.deliveryEstimateText).trim().slice(0, 120) || current.deliveryEstimateText,
          }
        : {}),
      ...(body.returnPolicyText !== undefined
        ? {
            returnPolicyText:
              String(body.returnPolicyText).trim().slice(0, 120) || current.returnPolicyText,
          }
        : {}),
      ...(body.promoCode !== undefined
        ? {
            promoCode:
              String(body.promoCode)
                .trim()
                .toUpperCase()
                .replace(/[^A-Z0-9_-]/g, '')
                .slice(0, 24) || current.promoCode,
          }
        : {}),
      promoDiscountPct: Number.isFinite(cleanPromoPct) ? cleanPromoPct : current.promoDiscountPct,
      ...(body.promoActive !== undefined ? { promoActive: Boolean(body.promoActive) } : {}),
      enableCod: nextEnableCod,
      enableJazzCash: nextEnableJazzCash,
      enableEasypaisa: nextEnableEasypaisa,
      ...(body.paymentAccountHolder !== undefined
        ? {
            paymentAccountHolder:
              String(body.paymentAccountHolder).trim().slice(0, 60) || current.paymentAccountHolder,
          }
        : {}),
      ...(body.paymentAccountNumber !== undefined
        ? {
            paymentAccountNumber:
              String(body.paymentAccountNumber).trim().slice(0, 24) || current.paymentAccountNumber,
          }
        : {}),
      ...(body.whatsappNumber !== undefined
        ? {
            whatsappNumber:
              String(body.whatsappNumber).replace(/[^\d]/g, '').slice(0, 15) || current.whatsappNumber,
          }
        : {}),
      ...(body.supportHours !== undefined
        ? { supportHours: String(body.supportHours).trim().slice(0, 80) || current.supportHours }
        : {}),
      ...(body.footerTagline !== undefined
        ? { footerTagline: String(body.footerTagline).trim().slice(0, 200) || current.footerTagline }
        : {}),
      ...(body.footerCopyright !== undefined
        ? { footerCopyright: String(body.footerCopyright).trim().slice(0, 160) || current.footerCopyright }
        : {}),
    };

    store.settings = updated;
    saveStore(store);
    res.json({ settings: updated });
  });

  app.get('/api/admin/subscribers', requireAdmin, (_req, res) => {
    const store = loadStore();
    res.json({ subscribers: store.subscribers });
  });

  app.get('/api/collections', (_req, res) => {
    const store = loadStore();
    res.json({ collections: store.collections });
  });

  app.patch('/api/collections/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    const body = (req.body || {}) as Partial<HeroCollection>;
    const store = loadStore();
    const index = store.collections.findIndex((c) => c.id === id);

    if (index === -1) {
      res.status(404).json({ error: 'Collection not found.' });
      return;
    }

    const current = store.collections[index];
    let nextName = current.name;
    let nextHeroWord = current.heroWord;

    if (body.name !== undefined) {
      const cleanName = String(body.name).trim();
      if (cleanName.length < 2 || cleanName.length > 32) {
        res.status(400).json({ error: 'Collection name must be between 2 and 32 characters.' });
        return;
      }
      nextName = cleanName;
      nextHeroWord = deriveHeroWord(cleanName);
    }

    let nextProductId = current.productId;
    if (body.productId !== undefined) {
      const candidateId = String(body.productId).trim();
      const exists = store.products.some((p) => p.id === candidateId);
      if (!exists) {
        res.status(400).json({ error: 'Selected hoodie product was not found.' });
        return;
      }
      nextProductId = candidateId;
    }

    let nextTagline = current.tagline;
    if (body.tagline !== undefined) {
      nextTagline = String(body.tagline).trim().slice(0, 180) || current.tagline;
    }

    const updated: HeroCollection = {
      ...current,
      name: nextName,
      heroWord: nextHeroWord,
      productId: nextProductId,
      tagline: nextTagline,
    };

    store.collections[index] = updated;
    saveStore(store);
    res.json({ collection: updated });
  });

  app.get('/api/products', (_req, res) => {
    const store = loadStore();
    res.json({ products: store.products });
  });

  app.post('/api/products', requireAdmin, (req, res) => {
    const body = req.body as Partial<HoodieProduct>;
    if (!body.name || !body.category || !body.pricePkr || Number(body.pricePkr) <= 0) {
      res.status(400).json({ error: 'Name, category, and positive PKR price are required.' });
      return;
    }

    const store = loadStore();
    const id = `zrv-${Date.now().toString(36)}`;
    const cleanName = String(body.name).trim();
    const heroWord = (body.heroWord || cleanName).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'ZORVIQUE';
    const gsm = Number(body.gsm) || 480;
    const validCollectionId =
      body.collectionId && store.collections.some((c) => c.id === body.collectionId)
        ? body.collectionId
        : store.collections[0]?.id || 'col-daily-wear';

    const newProduct: HoodieProduct = {
      id,
      slug: cleanName.toLowerCase().replace(/\s+/g, '-'),
      name: cleanName,
      heroWord,
      category: body.category,
      collectionId: validCollectionId,
      pricePkr: Math.round(Number(body.pricePkr)),
      gsm,
      fabricComposition: body.fabricComposition || '100% Combed Pakistani Cotton Fleece',
      fitLabel: body.fitLabel || 'Boxy Dropped Shoulder',
      shortDescription:
        body.shortDescription ||
        `A ${gsm} GSM heavyweight hoodie knitted in Faisalabad with clean architectural seams.`,
      editorialNote:
        body.editorialNote || 'Crafted in small batches for year-round wear across Pakistan.',
      badge: body.badge || 'New',
      featuredInHero: Boolean(body.featuredInHero),
      isNewArrival: body.isNewArrival ?? true,
      isBestSeller: Boolean(body.isBestSeller),
      stock: Math.max(0, Math.round(Number(body.stock ?? 25))),
      sizes: Array.isArray(body.sizes) && body.sizes.length > 0 ? body.sizes : ['S', 'M', 'L', 'XL'],
      ...(typeof body.videoUrl === 'string' && body.videoUrl.trim()
        ? { videoUrl: body.videoUrl.trim() }
        : {}),
      specs: {
        weight: `${gsm} GSM`,
        cotton: '100% Cotton',
        shrinkage: 'Pre-shrunk',
      },
      variants:
        Array.isArray(body.variants) && body.variants.length > 0
          ? body.variants
          : [
              {
                id: `${id}-default`,
                colorName: 'Chalk / Raw',
                swatchHex: '#EDEBE4',
                imageUrl: INITIAL_HOODIES[0].variants[0].imageUrl,
              },
            ],
    };

    store.products = [newProduct, ...store.products];
    saveStore(store);
    res.status(201).json({ product: newProduct });
  });

  app.patch('/api/products/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    const updates = req.body as Partial<HoodieProduct>;
    const store = loadStore();
    const index = store.products.findIndex((p) => p.id === id);

    if (index === -1) {
      res.status(404).json({ error: 'Hoodie not found.' });
      return;
    }

    const current = store.products[index];
    const updated: HoodieProduct = {
      ...current,
      ...(updates.name ? { name: String(updates.name).trim() } : {}),
      ...(updates.category ? { category: updates.category } : {}),
      ...(updates.collectionId && store.collections.some((c) => c.id === updates.collectionId)
        ? { collectionId: updates.collectionId }
        : {}),
      ...(updates.pricePkr !== undefined && Number(updates.pricePkr) > 0
        ? { pricePkr: Math.round(Number(updates.pricePkr)) }
        : {}),
      ...(updates.stock !== undefined && Number(updates.stock) >= 0
        ? { stock: Math.round(Number(updates.stock)) }
        : {}),
      ...(updates.gsm !== undefined && Number(updates.gsm) > 0
        ? {
            gsm: Math.round(Number(updates.gsm)),
            specs: { ...current.specs, weight: `${Math.round(Number(updates.gsm))} GSM` },
          }
        : {}),
      ...(updates.badge !== undefined ? { badge: updates.badge } : {}),
      ...(updates.shortDescription ? { shortDescription: String(updates.shortDescription) } : {}),
      ...(updates.featuredInHero !== undefined ? { featuredInHero: Boolean(updates.featuredInHero) } : {}),
      ...(updates.isNewArrival !== undefined ? { isNewArrival: Boolean(updates.isNewArrival) } : {}),
      ...(updates.isBestSeller !== undefined ? { isBestSeller: Boolean(updates.isBestSeller) } : {}),
      ...(Array.isArray(updates.variants) && updates.variants.length > 0
        ? { variants: updates.variants }
        : {}),
      ...(typeof updates.videoUrl === 'string' ? { videoUrl: updates.videoUrl.trim() || undefined } : {}),
    };

    store.products[index] = updated;
    saveStore(store);
    res.json({ product: updated });
  });

  app.delete('/api/products/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    const store = loadStore();
    const nextProducts = store.products.filter((p) => p.id !== id);
    if (nextProducts.length === store.products.length) {
      res.status(404).json({ error: 'Hoodie not found.' });
      return;
    }
    store.products = nextProducts;
    saveStore(store);
    res.json({ deletedId: id });
  });

  app.get('/api/orders', (_req, res) => {
    const store = loadStore();
    res.json({ orders: store.orders });
  });

  app.post('/api/orders', (req, res) => {
    const { customer, items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Your shopping bag is empty.' });
      return;
    }

    const validation = validatePakistanCheckout(customer || {});
    if (!validation.valid) {
      res.status(400).json({ error: 'Invalid checkout details.', fieldErrors: validation.errors });
      return;
    }

    const store = loadStore();
    const settings = store.settings || DEFAULT_STORE_SETTINGS;

    const methodEnabled =
      (customer.paymentMethod === 'COD' && settings.enableCod) ||
      (customer.paymentMethod === 'JazzCash' && settings.enableJazzCash) ||
      (customer.paymentMethod === 'Easypaisa' && settings.enableEasypaisa);
    if (!methodEnabled) {
      res.status(400).json({ error: `${customer.paymentMethod} is currently disabled at checkout.` });
      return;
    }

    const submittedCode = String(customer?.promoCode || '').trim().toUpperCase();
    const promoApplied =
      settings.promoActive &&
      settings.promoCode &&
      submittedCode === settings.promoCode.toUpperCase();
    const discountPct = promoApplied ? settings.promoDiscountPct : 0;

    const totals = calculateCartTotals(
      items,
      settings.freeShippingThresholdPkr,
      settings.standardShippingPkr,
      discountPct
    );
    const orderNumber = generateNextOrderNumber(store.orders);
    const newOrder: OrderRecord = {
      id: `ord-${Date.now().toString(36)}`,
      orderNumber,
      createdAt: new Date().toISOString(),
      status: 'Pending',
      customer,
      items,
      subtotalPkr: totals.subtotalPkr,
      ...(totals.discountPkr > 0 ? { discountPkr: totals.discountPkr, promoCode: settings.promoCode } : {}),
      shippingPkr: totals.shippingPkr,
      totalPkr: totals.totalPkr,
    };

    // Decrement product stock cleanly
    for (const item of items) {
      const product = store.products.find((p) => p.id === item.productId);
      if (product) {
        product.stock = Math.max(0, product.stock - item.quantity);
      }
    }

    store.orders = [newOrder, ...store.orders];
    saveStore(store);
    res.status(201).json({ order: newOrder, products: store.products });
  });

  app.patch('/api/orders/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    const { status } = req.body as { status?: OrderStatus };
    const allowed: OrderStatus[] = ['Pending', 'Confirmed', 'Dispatched', 'Delivered'];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    const store = loadStore();
    const order = store.orders.find((o) => o.id === id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    order.status = status;
    saveStore(store);
    res.json({ order });
  });

  app.post('/api/newsletter', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const store = loadStore();
    if (!store.subscribers.includes(email)) {
      store.subscribers.push(email);
      saveStore(store);
    }
    res.status(201).json({ subscribed: true, email });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZORVIQUE storefront server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
