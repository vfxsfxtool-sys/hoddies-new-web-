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
  buildSizeInventoryFromTotal,
  calculateCartTotals,
  dedupeMediaUrls,
  dedupeSizes,
  deriveHeroWord,
  generateNextOrderNumber,
  getThresholdDiscountOptions,
  getTotalProductStock,
  normalizeCartRewardMilestones,
  normalizeProducts,
  normalizeSizeLabel,
  normalizeStoreSettings,
  normalizeVariant,
  phonesMatch,
  restoreOrderStockOnce,
  sanitizeOrderForTracking,
  sanitizeProductRecommendationsConfig,
  validateAndApplyOrderStock,
  validatePakistanCheckout,
  validateProductReviewInput,
} from './src/lib/commerce';
import { computeCustomerGrowthTrends } from './src/lib/reports';
import {
  DEFAULT_INSTAGRAM_POSTS,
  enrichInstagramPostsWithCatalog,
  ZORVIQUE_INSTAGRAM_HANDLE,
  ZORVIQUE_INSTAGRAM_URL,
} from './src/lib/socialFeed';
import {
  buildPublicTeamMembers,
  createActivityLogEntry,
  isValidManagerInviteEmail,
  ONLINE_TIMEOUT_MS,
} from './src/lib/team';
import {
  AdminActivityLogEntry,
  AdminRole,
  AdminSessionPrincipal,
  AdminSessionRecord,
  AdminTeamMember,
  CartRewardMilestone,
  CustomerAccountRecord,
  CustomerUser,
  HeroCollection,
  HoodieProduct,
  HoodieVariant,
  OrderRecord,
  OrderStatus,
  OrderStatusHistoryEntry,
  ProductReview,
  ReviewStatus,
  StoreData,
  StoreSettings,
  WishlistItem,
} from './src/lib/types';
import {
  addSupabaseSubscriber,
  checkSupabaseHealth,
  deleteSupabaseProduct,
  deleteSupabaseReview,
  deleteSupabaseWishlistItem,
  getSupabaseUserByAccessToken,
  insertSupabaseActivityLog,
  insertSupabaseOrder,
  inviteSupabaseManagerUser,
  isSupabaseConfigured,
  loadStoreFromSupabase,
  lookupSupabaseManagerByEmail,
  revokeSupabaseMemberSessions,
  saveSupabaseAdminAuth,
  setSupabaseManagerBanState,
  updateSupabaseManagerPassword,
  updateSupabaseOrder,
  updateSupabaseProductStock,
  uploadMediaToSupabase,
  upsertSupabaseAdminSession,
  upsertSupabaseCollection,
  upsertSupabaseCustomer,
  upsertSupabaseDirectManagerUser,
  upsertSupabaseProduct,
  upsertSupabaseReview,
  upsertSupabaseSettings,
  upsertSupabaseTeamMember,
  upsertSupabaseWishlistItem,
  verifySupabaseUserPassword,
} from './supabase-store';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'vfxsfxtool@gmail.com').trim().toLowerCase();
const ENV_MANAGER_EMAIL = (process.env.MANAGER_EMAIL || '').trim().toLowerCase();
const ENV_MANAGER_PASSCODE = (process.env.MANAGER_PASSCODE || '').trim();
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function safeEqualHex(aHex: string, bHex: string): boolean {
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function safeEqualToken(a: string, b: string): boolean {
  if (!a || !b) return false;
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

let orderMutexQueue: Promise<void> = Promise.resolve();
async function withOrderLock<T>(fn: () => Promise<T>): Promise<T> {
  const previous = orderMutexQueue;
  let release!: () => void;
  orderMutexQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await fn();
  } finally {
    release();
  }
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

const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

interface AdminTokenPayload {
  role: AdminRole;
  memberId: string;
  email: string;
  name: string;
  sessionId: string;
  tokenVersion: number;
  exp: number;
}

const requestAdminAuth = new WeakMap<
  Request,
  { principal: AdminSessionPrincipal; store: StoreData; session: AdminSessionRecord }
>();

const ownerSseClients = new Set<Response>();

function broadcastOwnerEvent(eventName: string, data: Record<string, unknown>): void {
  if (ownerSseClients.size === 0) return;
  const payload = `event: ${eventName}\ndata: ${JSON.stringify({ ...data, at: new Date().toISOString() })}\n\n`;
  for (const client of ownerSseClients) {
    try {
      client.write(payload);
    } catch {
      ownerSseClients.delete(client);
    }
  }
}

function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function createAdminSessionToken(payload: AdminTokenPayload): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigHex = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`adm:${payloadB64}`)
    .digest('hex');
  return `${payloadB64}.${sigHex}`;
}

function parseAdminTokenString(token?: string): AdminTokenPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigHex] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`adm:${payloadB64}`)
    .digest('hex');
  if (!safeEqualHex(sigHex, expectedSig)) return null;
  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<AdminTokenPayload>;
    if (
      !decoded.role ||
      (decoded.role !== 'owner' && decoded.role !== 'manager') ||
      !decoded.memberId ||
      !decoded.email ||
      !decoded.sessionId ||
      !decoded.exp ||
      Date.now() > decoded.exp
    ) {
      return null;
    }
    return {
      role: decoded.role,
      memberId: decoded.memberId,
      email: decoded.email.toLowerCase(),
      name: decoded.name || (decoded.role === 'owner' ? 'Store Owner' : 'Store Manager'),
      sessionId: decoded.sessionId,
      tokenVersion: Number(decoded.tokenVersion) || 1,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  return token || null;
}

async function authenticateAdminSession(
  rawToken: string | null
): Promise<{
  principal: AdminSessionPrincipal;
  store: StoreData;
  session: AdminSessionRecord;
} | null> {
  if (!rawToken) return null;
  const decoded = parseAdminTokenString(rawToken);
  if (!decoded) return null;

  const store = await loadActiveStore();
  const sessions = store.adminSessions || [];
  const session = sessions.find((s) => s.id === decoded.sessionId);
  if (!session || session.revokedAt) return null;
  const expMs = Date.parse(session.expiresAt);
  if (!Number.isFinite(expMs) || expMs <= Date.now()) return null;

  if (decoded.role === 'owner') {
    if (decoded.email !== ADMIN_EMAIL || session.role !== 'owner') return null;
    return {
      principal: {
        authenticated: true,
        role: 'owner',
        memberId: 'owner',
        email: ADMIN_EMAIL,
        name: 'Store Owner',
        sessionId: session.id,
      },
      store,
      session,
    };
  }

  // Manager validation: must be active and matching current tokenVersion
  const member = (store.teamMembers || []).find((m) => m.id === decoded.memberId);
  if (
    !member ||
    member.status !== 'active' ||
    member.tokenVersion !== decoded.tokenVersion ||
    session.tokenVersion !== member.tokenVersion ||
    member.email.toLowerCase() !== decoded.email
  ) {
    return null;
  }

  return {
    principal: {
      authenticated: true,
      role: 'manager',
      memberId: member.id,
      email: member.email,
      name: member.name || 'Store Manager',
      sessionId: session.id,
    },
    store,
    session,
  };
}

async function recordActivityLog(
  store: StoreData,
  params: {
    actorId: string;
    actorEmail: string;
    actorRole: AdminRole;
    action: string;
    targetType?: AdminActivityLogEntry['targetType'];
    targetId?: string;
    summary: string;
  }
): Promise<AdminActivityLogEntry> {
  const entry = createActivityLogEntry({
    id: `log-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    ...params,
  });
  store.adminActivityLogs = [entry, ...(store.adminActivityLogs || [])].slice(0, 250);
  saveStore(store);
  await insertSupabaseActivityLog(entry);
  return entry;
}

const CUSTOMER_COOKIE_NAME = 'zrv_customer_session';
const CUSTOMER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function createCustomerToken(customer: CustomerUser): string {
  const payload = {
    sub: customer.id,
    email: customer.email,
    fullName: customer.fullName,
    exp: Date.now() + CUSTOMER_SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigHex = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`cust:${payloadB64}`)
    .digest('hex');
  return `${payloadB64}.${sigHex}`;
}

function verifyCustomerToken(token?: string): CustomerUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigHex] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`cust:${payloadB64}`)
    .digest('hex');
  if (!safeEqualHex(sigHex, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      email?: string;
      fullName?: string;
      exp?: number;
    };
    if (!decoded.sub || !decoded.email || !decoded.exp || Date.now() > decoded.exp) return null;
    return {
      id: decoded.sub,
      email: decoded.email,
      fullName: decoded.fullName || '',
    };
  } catch {
    return null;
  }
}

function isRequestHttps(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || xfProto === 'https';
}

function setCustomerSessionCookie(req: Request, res: Response, customer: CustomerUser): void {
  const token = createCustomerToken(customer);
  const maxAgeSec = Math.floor(CUSTOMER_SESSION_TTL_MS / 1000);
  const parts = [
    `${CUSTOMER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
  ];
  if (isRequestHttps(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearCustomerSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${CUSTOMER_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
  ];
  if (isRequestHttps(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getAuthenticatedCustomer(req: Request): CustomerUser | null {
  const cookies = parseCookies(req.headers.cookie);
  return verifyCustomerToken(cookies[CUSTOMER_COOKIE_NAME]);
}

function requireCsrfHeader(req: Request, res: Response): boolean {
  const xhr = String(req.headers['x-requested-with'] || '');
  if (xhr === 'XMLHttpRequest') return true;
  const origin = String(req.headers.origin || '');
  const host = String(req.headers.host || '');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      // Fall through
    }
  }
  res.status(403).json({ error: 'Invalid request origin.' });
  return false;
}

async function requireAdminOrManager(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = await authenticateAdminSession(extractBearerToken(req.headers.authorization));
    if (!auth) {
      res.status(401).json({
        error: 'Session expired or revoked. Please sign in again.',
        revoked: true,
      });
      return;
    }
    requestAdminAuth.set(req, auth);
    next();
  } catch (err) {
    next(err);
  }
}

async function requireOwner(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = await authenticateAdminSession(extractBearerToken(req.headers.authorization));
    if (!auth) {
      res.status(401).json({
        error: 'Session expired or revoked. Please sign in again.',
        revoked: true,
      });
      return;
    }
    if (auth.principal.role !== 'owner') {
      res.status(403).json({
        error: 'Owner permissions required. Managers have access to reports, product inventory, and order fulfillment.',
      });
      return;
    }
    requestAdminAuth.set(req, auth);
    next();
  } catch (err) {
    next(err);
  }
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

        const rawProducts: HoodieProduct[] = parsed.products.map((prod) => {
          if (prod.collectionId) return prod;
          needsSave = true;
          const seededMatch = INITIAL_HOODIES.find((h) => h.id === prod.id);
          return {
            ...prod,
            collectionId: seededMatch?.collectionId || collections[0]?.id || 'col-daily-wear',
          };
        });
        const products = normalizeProducts(rawProducts, INITIAL_HOODIES);

        const settings = normalizeStoreSettings(parsed.settings, DEFAULT_STORE_SETTINGS);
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
          customers: Array.isArray(parsed.customers) ? parsed.customers : [],
          wishlists:
            parsed.wishlists && typeof parsed.wishlists === 'object' ? parsed.wishlists : {},
          reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
          teamMembers: Array.isArray(parsed.teamMembers) ? parsed.teamMembers : [],
          adminSessions: Array.isArray(parsed.adminSessions) ? parsed.adminSessions : [],
          adminActivityLogs: Array.isArray(parsed.adminActivityLogs)
            ? parsed.adminActivityLogs
            : [],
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
    customers: [],
    wishlists: {},
    reviews: [],
    teamMembers: [],
    adminSessions: [],
    adminActivityLogs: [],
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

async function loadActiveStore(): Promise<StoreData> {
  const localStore = loadStore();
  if (!isSupabaseConfigured()) {
    return localStore;
  }
  const remoteStore = await loadStoreFromSupabase(localStore);
  return remoteStore || localStore;
}

async function startServer() {
  const app = express();
  const portFlagIndex = process.argv.indexOf('--port');
  const cliPort =
    portFlagIndex !== -1 ? Number(process.argv[portFlagIndex + 1]) : NaN;
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;
  const PORT =
    Number.isFinite(cliPort) && cliPort > 0
      ? cliPort
      : Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort
        ? envPort
        : defaultAppPort;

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
    requireAdminOrManager,
    async (req, res, next) => {
      try {
        const mimeType = String(req.body?.mimeType || '').trim().toLowerCase();
        const rawData = String(req.body?.dataBase64 || '').trim();
        const ext = ALLOWED_UPLOAD_MIME[mimeType];

        if (!ext) {
          res.status(400).json({ error: 'Unsupported file type. Upload JPG, PNG, WebP, MP4, WebM, or MOV.' });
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
        let finalUrl: string | null = null;
        if (isSupabaseConfigured()) {
          finalUrl = await uploadMediaToSupabase(fileName, buffer, mimeType);
        }

        if (!finalUrl) {
          const targetPath = path.resolve(UPLOADS_DIR, fileName);
          if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
            res.status(400).json({ error: 'Invalid upload destination.' });
            return;
          }
          fs.writeFileSync(targetPath, buffer);
          finalUrl = `/uploads/${fileName}`;
        }

        const auth = requestAdminAuth.get(req);
        if (auth && auth.principal.role === 'manager') {
          await recordActivityLog(auth.store, {
            actorId: auth.principal.memberId,
            actorEmail: auth.principal.email,
            actorRole: 'manager',
            action: 'uploaded_media',
            targetType: 'media',
            summary: `Uploaded product ${mimeType.startsWith('video/') ? 'video' : 'photo'} (${fileName})`,
          });
          broadcastOwnerEvent('presence', { memberId: auth.principal.memberId, reason: 'activity' });
        }

        res.status(201).json({ url: finalUrl });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get('/api/health', async (req, res) => {
    const configured = isSupabaseConfigured();
    if (req.query.deep === '1') {
      const supabase = await checkSupabaseHealth();
      res.json({
        ok: true,
        brand: 'ZORVIQUE',
        database: configured && supabase.tablesReady ? 'supabase' : 'local-json',
        supabase,
      });
      return;
    }
    res.json({
      ok: true,
      brand: 'ZORVIQUE',
      database: configured ? 'supabase' : 'local-json',
    });
  });

  app.get('/api/admin/auth/status', async (_req, res, next) => {
    try {
      const store = await loadActiveStore();
      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      res.json({
        configured: Boolean(envPasscode || store.adminAuth),
        adminEmail: ADMIN_EMAIL,
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/auth/session', async (req, res, next) => {
    try {
      const auth = await authenticateAdminSession(extractBearerToken(req.headers.authorization));
      if (!auth) {
        res.status(401).json({
          error: 'Session expired or revoked. Please sign in again.',
          revoked: true,
        });
        return;
      }
      res.json(auth.principal);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/auth/setup', async (req, res, next) => {
    try {
      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      const store = await loadActiveStore();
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

      const nowIso = new Date().toISOString();
      const sessionId = `sess-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
      const sessionRecord: AdminSessionRecord = {
        id: sessionId,
        memberId: 'owner',
        email: ADMIN_EMAIL,
        role: 'owner',
        tokenVersion: 1,
        createdAt: nowIso,
        lastActiveAt: nowIso,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
        userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
      };
      store.adminSessions = [sessionRecord, ...(store.adminSessions || [])].slice(0, 200);
      saveStore(store);
      await Promise.all([
        saveSupabaseAdminAuth(store.adminAuth),
        upsertSupabaseAdminSession(sessionRecord),
      ]);

      const token = createAdminSessionToken({
        role: 'owner',
        memberId: 'owner',
        email: ADMIN_EMAIL,
        name: 'Store Owner',
        sessionId,
        tokenVersion: 1,
        exp: Date.now() + SESSION_TTL_MS,
      });
      res.status(201).json({
        token,
        role: 'owner' as AdminRole,
        memberId: 'owner',
        email: ADMIN_EMAIL,
        name: 'Store Owner',
        sessionId,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/auth/login', async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const portal = req.body?.portal === 'manager' ? 'manager' : 'admin';

      if (!email || !password) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      if (portal === 'manager' && email === ADMIN_EMAIL) {
        res.status(403).json({
          error: 'Store Owner accounts must sign in at /admin.',
        });
        return;
      }

      const store = await loadActiveStore();
      const nowIso = new Date().toISOString();
      const userAgent = String(req.headers['user-agent'] || '').slice(0, 180);

      // 1. Primary Store Owner Authentication (/admin only)
      if (email === ADMIN_EMAIL) {
        const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
        if (envPasscode) {
          if (!verifyEnvPasscode(password, envPasscode)) {
            res.status(401).json({ error: 'Invalid admin email or password.' });
            return;
          }
        } else {
          if (!store.adminAuth) {
            res.status(400).json({ error: 'Admin passcode not yet claimed. Complete first-time setup.' });
            return;
          }
          const { passwordHash } = hashPasswordScrypt(password, store.adminAuth.salt);
          if (!safeEqualHex(passwordHash, store.adminAuth.passwordHash)) {
            res.status(401).json({ error: 'Invalid admin email or password.' });
            return;
          }
        }

        const sessionId = `sess-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
        const sessionRecord: AdminSessionRecord = {
          id: sessionId,
          memberId: 'owner',
          email: ADMIN_EMAIL,
          role: 'owner',
          tokenVersion: 1,
          createdAt: nowIso,
          lastActiveAt: nowIso,
          expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
          ...(userAgent ? { userAgent } : {}),
        };
        store.adminSessions = [sessionRecord, ...(store.adminSessions || [])].slice(0, 200);
        saveStore(store);
        await upsertSupabaseAdminSession(sessionRecord);

        const token = createAdminSessionToken({
          role: 'owner',
          memberId: 'owner',
          email: ADMIN_EMAIL,
          name: 'Store Owner',
          sessionId,
          tokenVersion: 1,
          exp: Date.now() + SESSION_TTL_MS,
        });
        res.json({
          token,
          role: 'owner' as AdminRole,
          memberId: 'owner',
          email: ADMIN_EMAIL,
          name: 'Store Owner',
          sessionId,
        });
        return;
      }

      // 2. Store Manager Authentication (/manager or /admin)
      const members = store.teamMembers || [];
      let memberIdx = members.findIndex((m) => m.email.toLowerCase() === email);

      // Optional env-configured manager fallback (only if not explicitly deactivated/removed)
      if (
        memberIdx === -1 &&
        ENV_MANAGER_EMAIL &&
        ENV_MANAGER_PASSCODE &&
        email === ENV_MANAGER_EMAIL &&
        verifyEnvPasscode(password, ENV_MANAGER_PASSCODE)
      ) {
        const { salt, passwordHash } = hashPasswordScrypt(password);
        const seededEnvManager: AdminTeamMember = {
          id: 'mgr-env-primary',
          email: ENV_MANAGER_EMAIL,
          name: 'Store Manager',
          role: 'manager',
          status: 'active',
          salt,
          passwordHash,
          invitedBy: ADMIN_EMAIL,
          invitedAt: nowIso,
          joinedAt: nowIso,
          lastActiveAt: nowIso,
          tokenVersion: 1,
        };
        members.unshift(seededEnvManager);
        store.teamMembers = members;
        memberIdx = 0;
      }

      // Supabase Auth sync fallback if team table was empty or reset after container restart
      if (memberIdx === -1 && isSupabaseConfigured()) {
        const supaMgr = await lookupSupabaseManagerByEmail(email);
        if (supaMgr && !supaMgr.banned) {
          const validSupaPass = await verifySupabaseUserPassword(email, password);
          if (validSupaPass) {
            const { salt, passwordHash } = hashPasswordScrypt(password);
            const syncedMember: AdminTeamMember = {
              id: `mgr-sb-${supaMgr.id.slice(0, 12)}`,
              email: supaMgr.email,
              name: supaMgr.name || 'Store Manager',
              role: 'manager',
              status: 'active',
              supabaseUserId: supaMgr.id,
              salt,
              passwordHash,
              invitedBy: ADMIN_EMAIL,
              invitedAt: nowIso,
              joinedAt: nowIso,
              lastActiveAt: nowIso,
              tokenVersion: 1,
            };
            members.unshift(syncedMember);
            store.teamMembers = members;
            memberIdx = 0;
          }
        }
      }

      if (memberIdx === -1) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      const member = members[memberIdx];

      if (member.status === 'pending') {
        res.status(403).json({
          error: 'Manager account is pending activation. Ask the Store Owner to set a direct password or send an activation link.',
        });
        return;
      }
      if (member.status === 'deactivated') {
        res.status(403).json({
          error: 'Your Manager access has been deactivated by the Store Owner.',
        });
        return;
      }
      if (member.status === 'removed') {
        res.status(403).json({
          error: 'Your Manager access has been permanently revoked by the Store Owner.',
        });
        return;
      }

      let passwordValid = false;
      if (member.salt && member.passwordHash) {
        const { passwordHash } = hashPasswordScrypt(password, member.salt);
        passwordValid = safeEqualHex(passwordHash, member.passwordHash);
      }
      if (
        !passwordValid &&
        ENV_MANAGER_EMAIL &&
        ENV_MANAGER_PASSCODE &&
        email === ENV_MANAGER_EMAIL
      ) {
        passwordValid = verifyEnvPasscode(password, ENV_MANAGER_PASSCODE);
      }
      if (!passwordValid && member.supabaseUserId && isSupabaseConfigured()) {
        passwordValid = await verifySupabaseUserPassword(member.email, password);
      }
      if (!passwordValid) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const sessionId = `sess-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
      const sessionRecord: AdminSessionRecord = {
        id: sessionId,
        memberId: member.id,
        email: member.email.toLowerCase(),
        role: 'manager',
        tokenVersion: member.tokenVersion,
        createdAt: nowIso,
        lastActiveAt: nowIso,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
        ...(userAgent ? { userAgent } : {}),
      };
      const updatedMember: AdminTeamMember = {
        ...member,
        lastActiveAt: nowIso,
      };
      members[memberIdx] = updatedMember;
      store.teamMembers = members;
      store.adminSessions = [sessionRecord, ...(store.adminSessions || [])].slice(0, 200);

      await recordActivityLog(store, {
        actorId: updatedMember.id,
        actorEmail: updatedMember.email,
        actorRole: 'manager',
        action: 'signed_in',
        targetType: 'session',
        targetId: sessionId,
        summary: `${updatedMember.name} signed into Manager Console`,
      });
      await Promise.all([
        upsertSupabaseTeamMember(updatedMember),
        upsertSupabaseAdminSession(sessionRecord),
      ]);
      broadcastOwnerEvent('presence', { memberId: updatedMember.id, reason: 'signed_in' });

      const token = createAdminSessionToken({
        role: 'manager',
        memberId: updatedMember.id,
        email: updatedMember.email,
        name: updatedMember.name || 'Store Manager',
        sessionId,
        tokenVersion: updatedMember.tokenVersion,
        exp: Date.now() + SESSION_TTL_MS,
      });

      res.json({
        token,
        role: 'manager' as AdminRole,
        memberId: updatedMember.id,
        email: updatedMember.email,
        name: updatedMember.name || 'Store Manager',
        sessionId,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/auth/heartbeat', requireAdminOrManager, async (req, res, next) => {
    try {
      const auth = requestAdminAuth.get(req);
      if (!auth) {
        res.status(401).json({ error: 'Session expired or revoked.', revoked: true });
        return;
      }
      const { principal, store, session } = auth;
      const nowIso = new Date().toISOString();
      const prevMs = Date.parse(session.lastActiveAt || '');
      const wasDisconnectedOrStale =
        Boolean(session.disconnectedAt) ||
        !Number.isFinite(prevMs) ||
        Date.now() - prevMs > ONLINE_TIMEOUT_MS / 2;

      session.lastActiveAt = nowIso;
      delete session.disconnectedAt;
      const sessions = store.adminSessions || [];
      const sessIdx = sessions.findIndex((s) => s.id === session.id);
      if (sessIdx !== -1) {
        sessions[sessIdx] = session;
      }

      if (principal.role === 'manager') {
        const members = store.teamMembers || [];
        const mIdx = members.findIndex((m) => m.id === principal.memberId);
        if (mIdx !== -1) {
          members[mIdx] = { ...members[mIdx], lastActiveAt: nowIso };
          store.teamMembers = members;
          await upsertSupabaseTeamMember(members[mIdx]);
        }
      }
      saveStore(store);
      await upsertSupabaseAdminSession(session);
      if (wasDisconnectedOrStale && principal.role === 'manager') {
        broadcastOwnerEvent('presence', { memberId: principal.memberId, reason: 'heartbeat' });
      }
      res.json({ ok: true, role: principal.role, status: 'active', serverTime: nowIso });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/auth/disconnect', async (req, res, next) => {
    try {
      const rawToken =
        extractBearerToken(req.headers.authorization) ||
        (typeof req.body?.token === 'string' ? req.body.token.trim() : null);
      const auth = await authenticateAdminSession(rawToken);
      if (!auth) {
        res.json({ ok: true });
        return;
      }
      const nowIso = new Date().toISOString();
      const { principal, store, session } = auth;
      session.disconnectedAt = nowIso;
      session.lastActiveAt = nowIso;
      const sessions = store.adminSessions || [];
      const sIdx = sessions.findIndex((s) => s.id === session.id);
      if (sIdx !== -1) {
        sessions[sIdx] = session;
      }
      if (principal.role === 'manager') {
        const members = store.teamMembers || [];
        const mIdx = members.findIndex((m) => m.id === principal.memberId);
        if (mIdx !== -1) {
          members[mIdx] = { ...members[mIdx], lastActiveAt: nowIso };
          await upsertSupabaseTeamMember(members[mIdx]);
        }
      }
      saveStore(store);
      await upsertSupabaseAdminSession(session);
      if (principal.role === 'manager') {
        broadcastOwnerEvent('presence', { memberId: principal.memberId, reason: 'disconnected' });
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/auth/logout', requireAdminOrManager, async (req, res, next) => {
    try {
      const auth = requestAdminAuth.get(req);
      if (!auth) {
        res.json({ ok: true });
        return;
      }
      const { principal, store, session } = auth;
      const nowIso = new Date().toISOString();
      session.revokedAt = nowIso;
      session.disconnectedAt = nowIso;
      session.lastActiveAt = nowIso;
      const sessions = store.adminSessions || [];
      const sIdx = sessions.findIndex((s) => s.id === session.id);
      if (sIdx !== -1) {
        sessions[sIdx] = session;
      }
      if (principal.role === 'manager') {
        const members = store.teamMembers || [];
        const mIdx = members.findIndex((m) => m.id === principal.memberId);
        if (mIdx !== -1) {
          members[mIdx] = { ...members[mIdx], lastActiveAt: nowIso };
          await upsertSupabaseTeamMember(members[mIdx]);
        }
        await recordActivityLog(store, {
          actorId: principal.memberId,
          actorEmail: principal.email,
          actorRole: 'manager',
          action: 'signed_out',
          targetType: 'session',
          targetId: session.id,
          summary: `${principal.name} signed out`,
        });
        broadcastOwnerEvent('presence', { memberId: principal.memberId, reason: 'signed_out' });
      } else {
        saveStore(store);
      }
      await upsertSupabaseAdminSession(session);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Manager Invitation Validation & Acceptance
  app.get('/api/admin/manager/invite/validate', async (req, res, next) => {
    try {
      const rawToken = String(req.query.token || '').trim();
      if (!rawToken) {
        res.status(400).json({ error: 'Invitation token is required.' });
        return;
      }
      const tokenHash = hashInviteToken(rawToken);
      const store = await loadActiveStore();
      const member = (store.teamMembers || []).find(
        (m) => m.inviteTokenHash && safeEqualHex(m.inviteTokenHash, tokenHash)
      );
      if (!member) {
        res.status(404).json({ error: 'Invitation link is invalid or has already been used.' });
        return;
      }
      if (member.status !== 'pending') {
        res.status(410).json({
          error:
            member.status === 'active'
              ? 'This invitation has already been accepted. Please sign in.'
              : 'This invitation has been revoked.',
        });
        return;
      }
      if (member.inviteExpiresAt && Date.parse(member.inviteExpiresAt) < Date.now()) {
        res.status(410).json({ error: 'This invitation link has expired. Request a new invite from the Owner.' });
        return;
      }
      res.json({
        valid: true,
        email: member.email,
        name: member.name,
        expiresAt: member.inviteExpiresAt,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/manager/accept-invite', async (req, res, next) => {
    try {
      const result = await withOrderLock(async () => {
        const rawToken = String(req.body?.token || '').trim();
        const supabaseAccessToken = String(req.body?.supabaseAccessToken || '').trim();
        const password = String(req.body?.password || '');
        const customName = String(req.body?.name || '').trim().slice(0, 60);

        if (password.length < 8) {
          return {
            status: 400,
            body: { error: 'Password must be at least 8 characters long.' },
          };
        }

        const store = await loadActiveStore();
        const members = store.teamMembers || [];
        let memberIdx = -1;

        if (rawToken) {
          const tokenHash = hashInviteToken(rawToken);
          memberIdx = members.findIndex(
            (m) => m.inviteTokenHash && safeEqualHex(m.inviteTokenHash, tokenHash)
          );
        } else if (supabaseAccessToken && isSupabaseConfigured()) {
          const supaUser = await getSupabaseUserByAccessToken(supabaseAccessToken);
          if (supaUser) {
            memberIdx = members.findIndex(
              (m) => m.email.toLowerCase() === supaUser.email.toLowerCase()
            );
            if (memberIdx !== -1 && !members[memberIdx].supabaseUserId) {
              members[memberIdx] = { ...members[memberIdx], supabaseUserId: supaUser.id };
            }
          }
        }

        if (memberIdx === -1) {
          return {
            status: 404,
            body: { error: 'Invalid or expired Manager invitation link.' },
          };
        }

        const member = members[memberIdx];
        if (member.status === 'removed' || member.status === 'deactivated') {
          return {
            status: 403,
            body: { error: 'This invitation was revoked by the Store Owner.' },
          };
        }
        if (
          rawToken &&
          member.inviteExpiresAt &&
          Date.parse(member.inviteExpiresAt) < Date.now()
        ) {
          return {
            status: 410,
            body: { error: 'Invitation has expired. Ask the Store Owner to send a fresh invite.' },
          };
        }

        const nowIso = new Date().toISOString();
        const { salt, passwordHash } = hashPasswordScrypt(password);
        const resolvedName = customName || member.name || 'Store Manager';
        const nextTokenVersion = Math.max(1, member.tokenVersion || 1);

        if (member.supabaseUserId && isSupabaseConfigured()) {
          await updateSupabaseManagerPassword(member.supabaseUserId, password);
        }

        const updatedMember: AdminTeamMember = {
          ...member,
          name: resolvedName,
          status: 'active',
          salt,
          passwordHash,
          inviteTokenHash: undefined,
          inviteExpiresAt: undefined,
          joinedAt: member.joinedAt || nowIso,
          lastActiveAt: nowIso,
          tokenVersion: nextTokenVersion,
          revokedAt: undefined,
          revokedBy: undefined,
        };
        members[memberIdx] = updatedMember;
        store.teamMembers = members;

        const sessionId = `sess-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
        const sessionRecord: AdminSessionRecord = {
          id: sessionId,
          memberId: updatedMember.id,
          email: updatedMember.email.toLowerCase(),
          role: 'manager',
          tokenVersion: nextTokenVersion,
          createdAt: nowIso,
          lastActiveAt: nowIso,
          expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
          userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
        };
        store.adminSessions = [sessionRecord, ...(store.adminSessions || [])].slice(0, 200);

        await recordActivityLog(store, {
          actorId: updatedMember.id,
          actorEmail: updatedMember.email,
          actorRole: 'manager',
          action: 'invite_accepted',
          targetType: 'team',
          targetId: updatedMember.id,
          summary: `${updatedMember.name} accepted Manager invitation and activated account`,
        });
        await Promise.all([
          upsertSupabaseTeamMember(updatedMember),
          upsertSupabaseAdminSession(sessionRecord),
        ]);
        broadcastOwnerEvent('presence', { memberId: updatedMember.id, reason: 'invite_accepted' });

        const token = createAdminSessionToken({
          role: 'manager',
          memberId: updatedMember.id,
          email: updatedMember.email,
          name: updatedMember.name,
          sessionId,
          tokenVersion: nextTokenVersion,
          exp: Date.now() + SESSION_TTL_MS,
        });

        return {
          status: 201,
          body: {
            token,
            role: 'manager' as AdminRole,
            memberId: updatedMember.id,
            email: updatedMember.email,
            name: updatedMember.name,
            sessionId,
          },
        };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // Owner-Only Team Management, Real-Time Presence SSE & Growth Analytics
  // =========================================================================
  app.get('/api/admin/team/stream', requireOwner, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, at: new Date().toISOString() })}\n\n`);
    ownerSseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        ownerSseClients.delete(res);
      }
    }, 15_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      ownerSseClients.delete(res);
    });
  });

  app.get('/api/admin/team', requireOwner, async (_req, res, next) => {
    try {
      const store = await loadActiveStore();
      const nowMs = Date.now();
      const members = buildPublicTeamMembers(
        store.teamMembers || [],
        store.adminSessions || [],
        nowMs,
        ONLINE_TIMEOUT_MS
      );
      res.json({
        ownerEmail: ADMIN_EMAIL,
        supabaseConfigured: isSupabaseConfigured(),
        onlineTimeoutMs: ONLINE_TIMEOUT_MS,
        members,
        activityLogs: (store.adminActivityLogs || []).slice(0, 80),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/team/invite', requireOwner, async (req, res, next) => {
    try {
      const auth = requestAdminAuth.get(req);
      const rawEmail = String(req.body?.email || '');
      const rawName = String(req.body?.name || '').trim().slice(0, 60) || 'Store Manager';
      const emailCheck = isValidManagerInviteEmail(rawEmail, ADMIN_EMAIL);
      if (!emailCheck.ok) {
        res.status(400).json({ error: emailCheck.error });
        return;
      }

      const targetEmail = emailCheck.email;
      const rawInviteToken = crypto.randomBytes(24).toString('base64url');
      const inviteTokenHash = hashInviteToken(rawInviteToken);
      const nowIso = new Date().toISOString();
      const inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();

      const originHeader = String(req.headers.origin || '').trim();
      const hostHeader = String(req.headers.host || '').trim();
      const proto = isRequestHttps(req) ? 'https' : 'http';
      const baseUrl = originHeader || (hostHeader ? `${proto}://${hostHeader}` : 'http://localhost:3000');
      const redirectTo = `${baseUrl.replace(/\/+$/, '')}/admin`;

      let supaResult: { ok: boolean; supabaseUserId?: string; emailSent: boolean; error?: string } = {
        ok: false,
        emailSent: false,
      };
      if (isSupabaseConfigured()) {
        supaResult = await inviteSupabaseManagerUser(targetEmail, rawName, redirectTo);
      }

      const store = await loadActiveStore();
      const members = store.teamMembers || [];
      const existingIdx = members.findIndex((m) => m.email.toLowerCase() === targetEmail);

      let savedMember: AdminTeamMember;
      if (existingIdx !== -1) {
        const prev = members[existingIdx];
        const bumpedVersion = (prev.tokenVersion || 1) + 1;
        // Revoke any prior sessions when issuing a fresh/replacement invitation
        store.adminSessions = (store.adminSessions || []).map((s) =>
          s.memberId === prev.id && !s.revokedAt ? { ...s, revokedAt: nowIso, disconnectedAt: nowIso } : s
        );
        savedMember = {
          ...prev,
          name: rawName,
          status: 'pending',
          supabaseUserId: supaResult.supabaseUserId || prev.supabaseUserId,
          salt: undefined,
          passwordHash: undefined,
          inviteTokenHash,
          inviteExpiresAt,
          invitedBy: auth?.principal.email || ADMIN_EMAIL,
          invitedAt: nowIso,
          tokenVersion: bumpedVersion,
          revokedAt: undefined,
          revokedBy: undefined,
        };
        members[existingIdx] = savedMember;
        await revokeSupabaseMemberSessions(prev.id, nowIso);
      } else {
        savedMember = {
          id: `mgr-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
          email: targetEmail,
          name: rawName,
          role: 'manager',
          status: 'pending',
          ...(supaResult.supabaseUserId ? { supabaseUserId: supaResult.supabaseUserId } : {}),
          inviteTokenHash,
          inviteExpiresAt,
          invitedBy: auth?.principal.email || ADMIN_EMAIL,
          invitedAt: nowIso,
          tokenVersion: 1,
        };
        members.unshift(savedMember);
      }

      store.teamMembers = members;
      await recordActivityLog(store, {
        actorId: 'owner',
        actorEmail: auth?.principal.email || ADMIN_EMAIL,
        actorRole: 'owner',
        action: 'invite_created',
        targetType: 'team',
        targetId: savedMember.id,
        summary: `Invited ${targetEmail} (${rawName}) as Store Manager`,
      });
      await upsertSupabaseTeamMember(savedMember);
      broadcastOwnerEvent('presence', { memberId: savedMember.id, reason: 'invited' });

      const publicViews = buildPublicTeamMembers(
        store.teamMembers,
        store.adminSessions || [],
        Date.now(),
        ONLINE_TIMEOUT_MS
      );
      const publicMember = publicViews.find((m) => m.id === savedMember.id);

      res.status(201).json({
        member: publicMember,
        invitePath: `/admin?invite=${encodeURIComponent(rawInviteToken)}`,
        deliveryMethod: supaResult.emailSent ? 'supabase_email_and_link' : 'secure_invite_link',
        supabaseEmailSent: supaResult.emailSent,
      });
    } catch (err) {
      next(err);
    }
  });

  // Direct Active Manager Creation (zero SMTP invite failures; Manager signs in at /manager)
  app.post('/api/admin/team/create', requireOwner, async (req, res, next) => {
    try {
      const auth = requestAdminAuth.get(req);
      const rawEmail = String(req.body?.email || '');
      const rawName = String(req.body?.name || '').trim().slice(0, 60) || 'Store Manager';
      const password = String(req.body?.password || '');

      const emailCheck = isValidManagerInviteEmail(rawEmail, ADMIN_EMAIL);
      if (!emailCheck.ok) {
        res.status(400).json({ error: emailCheck.error });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Manager password must be at least 8 characters long.' });
        return;
      }

      const targetEmail = emailCheck.email;
      const nowIso = new Date().toISOString();
      const { salt, passwordHash } = hashPasswordScrypt(password);

      let supaUserId: string | undefined;
      if (isSupabaseConfigured()) {
        const supaRes = await upsertSupabaseDirectManagerUser(targetEmail, password, rawName);
        if (supaRes.supabaseUserId) {
          supaUserId = supaRes.supabaseUserId;
        }
      }

      const store = await loadActiveStore();
      const members = store.teamMembers || [];
      const existingIdx = members.findIndex((m) => m.email.toLowerCase() === targetEmail);

      let savedMember: AdminTeamMember;
      if (existingIdx !== -1) {
        const prev = members[existingIdx];
        const bumpedVersion = (prev.tokenVersion || 1) + 1;
        store.adminSessions = (store.adminSessions || []).map((s) =>
          s.memberId === prev.id && !s.revokedAt ? { ...s, revokedAt: nowIso, disconnectedAt: nowIso } : s
        );
        savedMember = {
          ...prev,
          name: rawName,
          status: 'active',
          supabaseUserId: supaUserId || prev.supabaseUserId,
          salt,
          passwordHash,
          inviteTokenHash: undefined,
          inviteExpiresAt: undefined,
          invitedBy: auth?.principal.email || ADMIN_EMAIL,
          joinedAt: prev.joinedAt || nowIso,
          tokenVersion: bumpedVersion,
          revokedAt: undefined,
          revokedBy: undefined,
        };
        members[existingIdx] = savedMember;
        await revokeSupabaseMemberSessions(prev.id, nowIso);
      } else {
        savedMember = {
          id: `mgr-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
          email: targetEmail,
          name: rawName,
          role: 'manager',
          status: 'active',
          ...(supaUserId ? { supabaseUserId: supaUserId } : {}),
          salt,
          passwordHash,
          invitedBy: auth?.principal.email || ADMIN_EMAIL,
          invitedAt: nowIso,
          joinedAt: nowIso,
          tokenVersion: 1,
        };
        members.unshift(savedMember);
      }

      store.teamMembers = members;
      await recordActivityLog(store, {
        actorId: 'owner',
        actorEmail: auth?.principal.email || ADMIN_EMAIL,
        actorRole: 'owner',
        action: 'manager_created',
        targetType: 'team',
        targetId: savedMember.id,
        summary: `Configured active Manager account for ${targetEmail} (${rawName})`,
      });
      await upsertSupabaseTeamMember(savedMember);
      broadcastOwnerEvent('presence', { memberId: savedMember.id, reason: 'manager_created' });

      const publicViews = buildPublicTeamMembers(
        store.teamMembers,
        store.adminSessions || [],
        Date.now(),
        ONLINE_TIMEOUT_MS
      );
      const publicMember = publicViews.find((m) => m.id === savedMember.id);

      res.status(201).json({
        member: publicMember,
        loginPath: '/manager',
      });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/team/:id/password', requireOwner, async (req, res, next) => {
    try {
      const auth = requestAdminAuth.get(req);
      const id = String(req.params.id || '').trim();
      const password = String(req.body?.password || '');

      if (password.length < 8) {
        res.status(400).json({ error: 'New password must be at least 8 characters long.' });
        return;
      }

      const store = await loadActiveStore();
      const members = store.teamMembers || [];
      const idx = members.findIndex((m) => m.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Manager account not found.' });
        return;
      }

      const member = members[idx];
      if (member.email.toLowerCase() === ADMIN_EMAIL) {
        res.status(403).json({ error: 'The primary Store Owner account cannot be modified here.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const { salt, passwordHash } = hashPasswordScrypt(password);
      const updated: AdminTeamMember = {
        ...member,
        status: 'active',
        salt,
        passwordHash,
        inviteTokenHash: undefined,
        inviteExpiresAt: undefined,
        joinedAt: member.joinedAt || nowIso,
        tokenVersion: (member.tokenVersion || 1) + 1,
        revokedAt: undefined,
        revokedBy: undefined,
      };
      members[idx] = updated;
      store.teamMembers = members;
      store.adminSessions = (store.adminSessions || []).map((s) =>
        s.memberId === member.id && !s.revokedAt
          ? { ...s, revokedAt: nowIso, disconnectedAt: nowIso }
          : s
      );

      if (updated.supabaseUserId && isSupabaseConfigured()) {
        await updateSupabaseManagerPassword(updated.supabaseUserId, password);
      } else if (isSupabaseConfigured()) {
        const supaRes = await upsertSupabaseDirectManagerUser(updated.email, password, updated.name);
        if (supaRes.supabaseUserId) {
          updated.supabaseUserId = supaRes.supabaseUserId;
          members[idx] = updated;
        }
      }

      await recordActivityLog(store, {
        actorId: 'owner',
        actorEmail: auth?.principal.email || ADMIN_EMAIL,
        actorRole: 'owner',
        action: 'password_reset',
        targetType: 'team',
        targetId: updated.id,
        summary: `Updated password and activated Manager access for ${updated.email}`,
      });
      await Promise.all([
        upsertSupabaseTeamMember(updated),
        revokeSupabaseMemberSessions(member.id, nowIso),
      ]);
      broadcastOwnerEvent('presence', { memberId: updated.id, reason: 'password_reset' });

      const view = buildPublicTeamMembers(
        [updated],
        store.adminSessions || [],
        Date.now(),
        ONLINE_TIMEOUT_MS
      )[0];
      res.json({ member: view });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/team/:id/status', requireOwner, async (req, res, next) => {
    try {
      const auth = requestAdminAuth.get(req);
      const id = String(req.params.id || '').trim();
      const targetStatus = String(req.body?.status || '').trim();
      if (targetStatus !== 'active' && targetStatus !== 'deactivated') {
        res.status(400).json({ error: 'Status must be "active" or "deactivated".' });
        return;
      }

      const store = await loadActiveStore();
      const members = store.teamMembers || [];
      const idx = members.findIndex((m) => m.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Manager account not found.' });
        return;
      }
      const member = members[idx];
      if (member.email.toLowerCase() === ADMIN_EMAIL) {
        res.status(403).json({ error: 'The primary Store Owner account cannot be modified.' });
        return;
      }

      const nowIso = new Date().toISOString();
      if (targetStatus === 'active' && !member.passwordHash && !member.supabaseUserId) {
        res.status(400).json({
          error: 'Manager has not accepted their invitation yet. Send or resend the invite link instead.',
        });
        return;
      }

      let updated: AdminTeamMember;
      if (targetStatus === 'deactivated') {
        updated = {
          ...member,
          status: 'deactivated',
          tokenVersion: (member.tokenVersion || 1) + 1,
          revokedAt: nowIso,
          revokedBy: auth?.principal.email || ADMIN_EMAIL,
        };
        store.adminSessions = (store.adminSessions || []).map((s) =>
          s.memberId === member.id && !s.revokedAt
            ? { ...s, revokedAt: nowIso, disconnectedAt: nowIso }
            : s
        );
        await revokeSupabaseMemberSessions(member.id, nowIso);
        if (member.supabaseUserId) {
          await setSupabaseManagerBanState(member.supabaseUserId, true);
        }
      } else {
        updated = {
          ...member,
          status: 'active',
          revokedAt: undefined,
          revokedBy: undefined,
        };
        if (member.supabaseUserId) {
          await setSupabaseManagerBanState(member.supabaseUserId, false);
        }
      }

      members[idx] = updated;
      store.teamMembers = members;
      await recordActivityLog(store, {
        actorId: 'owner',
        actorEmail: auth?.principal.email || ADMIN_EMAIL,
        actorRole: 'owner',
        action: targetStatus === 'deactivated' ? 'access_deactivated' : 'access_reactivated',
        targetType: 'team',
        targetId: updated.id,
        summary: `${targetStatus === 'deactivated' ? 'Deactivated' : 'Reactivated'} Manager access for ${updated.email}`,
      });
      await upsertSupabaseTeamMember(updated);
      broadcastOwnerEvent('presence', { memberId: updated.id, reason: targetStatus });

      const view = buildPublicTeamMembers(
        [updated],
        store.adminSessions || [],
        Date.now(),
        ONLINE_TIMEOUT_MS
      )[0];
      res.json({ member: view });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/team/:id/revoke', requireOwner, async (req, res, next) => {
    try {
      const auth = requestAdminAuth.get(req);
      const id = String(req.params.id || '').trim();
      const store = await loadActiveStore();
      const members = store.teamMembers || [];
      const idx = members.findIndex((m) => m.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Manager account not found.' });
        return;
      }

      const member = members[idx];
      const nowIso = new Date().toISOString();
      const updated: AdminTeamMember = {
        ...member,
        tokenVersion: (member.tokenVersion || 1) + 1,
      };
      members[idx] = updated;
      store.teamMembers = members;
      store.adminSessions = (store.adminSessions || []).map((s) =>
        s.memberId === member.id && !s.revokedAt
          ? { ...s, revokedAt: nowIso, disconnectedAt: nowIso }
          : s
      );

      await recordActivityLog(store, {
        actorId: 'owner',
        actorEmail: auth?.principal.email || ADMIN_EMAIL,
        actorRole: 'owner',
        action: 'sessions_revoked',
        targetType: 'session',
        targetId: updated.id,
        summary: `Forced logout and revoked active sessions for ${updated.email}`,
      });
      await Promise.all([
        upsertSupabaseTeamMember(updated),
        revokeSupabaseMemberSessions(member.id, nowIso),
      ]);
      broadcastOwnerEvent('presence', { memberId: updated.id, reason: 'sessions_revoked' });

      const view = buildPublicTeamMembers(
        [updated],
        store.adminSessions || [],
        Date.now(),
        ONLINE_TIMEOUT_MS
      )[0];
      res.json({ member: view });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/team/:id', requireOwner, async (req, res, next) => {
    try {
      const auth = requestAdminAuth.get(req);
      const id = String(req.params.id || '').trim();
      const store = await loadActiveStore();
      const members = store.teamMembers || [];
      const idx = members.findIndex((m) => m.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Manager account not found.' });
        return;
      }

      const member = members[idx];
      if (member.email.toLowerCase() === ADMIN_EMAIL) {
        res.status(403).json({ error: 'The primary Store Owner account can never be removed.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const removedMember: AdminTeamMember = {
        ...member,
        status: 'removed',
        tokenVersion: (member.tokenVersion || 1) + 1,
        inviteTokenHash: undefined,
        inviteExpiresAt: undefined,
        revokedAt: nowIso,
        revokedBy: auth?.principal.email || ADMIN_EMAIL,
      };
      members[idx] = removedMember;
      store.teamMembers = members;
      store.adminSessions = (store.adminSessions || []).map((s) =>
        s.memberId === member.id && !s.revokedAt
          ? { ...s, revokedAt: nowIso, disconnectedAt: nowIso }
          : s
      );

      await recordActivityLog(store, {
        actorId: 'owner',
        actorEmail: auth?.principal.email || ADMIN_EMAIL,
        actorRole: 'owner',
        action: 'access_removed',
        targetType: 'team',
        targetId: removedMember.id,
        summary: `Removed Manager access and kicked ${removedMember.email} (store data preserved)`,
      });
      await Promise.all([
        upsertSupabaseTeamMember(removedMember),
        revokeSupabaseMemberSessions(member.id, nowIso),
        member.supabaseUserId ? setSupabaseManagerBanState(member.supabaseUserId, true) : Promise.resolve(false),
      ]);
      broadcastOwnerEvent('presence', { memberId: removedMember.id, reason: 'removed' });

      const view = buildPublicTeamMembers(
        [removedMember],
        store.adminSessions || [],
        Date.now(),
        ONLINE_TIMEOUT_MS
      )[0];
      res.json({ member: view, removedId: removedMember.id });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/analytics/customer-growth', requireOwner, async (req, res, next) => {
    try {
      const rawRange = String(req.query.range || '6m').trim();
      const range = (['30d', '6m', '12m', 'all'].includes(rawRange) ? rawRange : '6m') as
        | '30d'
        | '6m'
        | '12m'
        | 'all';
      const store = await loadActiveStore();
      const analytics = computeCustomerGrowthTrends(
        store.orders,
        store.customers || [],
        range,
        new Date()
      );
      res.json(analytics);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/settings', async (_req, res, next) => {
    try {
      const store = await loadActiveStore();
      res.json({ settings: store.settings || DEFAULT_STORE_SETTINGS });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/settings', requireOwner, async (req, res, next) => {
    try {
      const body = (req.body || {}) as Partial<StoreSettings>;
      const store = await loadActiveStore();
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
    const cleanLowStockThreshold =
      body.lowStockThreshold !== undefined
        ? Math.max(1, Math.min(100, Math.round(Number(body.lowStockThreshold))))
        : current.lowStockThreshold ?? DEFAULT_STORE_SETTINGS.lowStockThreshold;
    const cleanPromoPct =
      body.promoDiscountPct !== undefined
        ? Math.max(0, Math.min(80, Math.round(Number(body.promoDiscountPct))))
        : current.promoDiscountPct;
    const cleanThresholdDiscMin =
      body.thresholdDiscountMinSubtotalPkr !== undefined
        ? Math.max(0, Math.min(10000000, Math.round(Number(body.thresholdDiscountMinSubtotalPkr))))
        : current.thresholdDiscountMinSubtotalPkr;
    const cleanThresholdDiscPct =
      body.thresholdDiscountPct !== undefined
        ? Math.max(0, Math.min(80, Math.round(Number(body.thresholdDiscountPct))))
        : current.thresholdDiscountPct;
    const cleanThresholdDiscMax =
      body.thresholdDiscountMaxPkr !== undefined
        ? Math.max(0, Math.min(10000000, Math.round(Number(body.thresholdDiscountMaxPkr))))
        : current.thresholdDiscountMaxPkr ?? 0;

    const nextCartRewardsEnabled =
      body.cartRewardsEnabled !== undefined
        ? Boolean(body.cartRewardsEnabled)
        : current.cartRewardsEnabled ?? true;
    const nextRotatingMessagesEnabled =
      body.cartRewardsRotatingMessagesEnabled !== undefined
        ? Boolean(body.cartRewardsRotatingMessagesEnabled)
        : current.cartRewardsRotatingMessagesEnabled ?? true;

    let nextMilestones: CartRewardMilestone[];
    if (Array.isArray(body.cartRewardMilestones)) {
      nextMilestones = normalizeCartRewardMilestones(body.cartRewardMilestones, {
        ...current,
        freeShippingThresholdPkr: cleanThreshold,
        thresholdDiscountActive:
          body.thresholdDiscountActive !== undefined
            ? Boolean(body.thresholdDiscountActive)
            : current.thresholdDiscountActive,
        thresholdDiscountMinSubtotalPkr: cleanThresholdDiscMin,
        thresholdDiscountPct: cleanThresholdDiscPct,
        thresholdDiscountMaxPkr: cleanThresholdDiscMax,
      });
    } else {
      nextMilestones = normalizeCartRewardMilestones(current.cartRewardMilestones, current);
      if (body.freeShippingThresholdPkr !== undefined) {
        const fsIdx = nextMilestones.findIndex((m) => m.rewardType === 'free_shipping');
        if (fsIdx !== -1 && cleanThreshold > 0) {
          nextMilestones[fsIdx] = {
            ...nextMilestones[fsIdx],
            targetSubtotalPkr: cleanThreshold,
          };
        } else if (fsIdx === -1 && cleanThreshold > 0) {
          nextMilestones.push({
            id: 'rw-free-shipping',
            enabled: true,
            targetSubtotalPkr: cleanThreshold,
            rewardType: 'free_shipping',
            title: 'FREE SHIPPING',
            message: 'Free Nationwide Delivery unlocked across Pakistan.',
            order: 0,
          });
        }
      }
      if (
        body.thresholdDiscountActive !== undefined ||
        body.thresholdDiscountMinSubtotalPkr !== undefined ||
        body.thresholdDiscountPct !== undefined ||
        body.thresholdDiscountMaxPkr !== undefined
      ) {
        const pctIdx = nextMilestones.findIndex((m) => m.rewardType === 'percentage_discount');
        const nextActive =
          body.thresholdDiscountActive !== undefined
            ? Boolean(body.thresholdDiscountActive)
            : current.thresholdDiscountActive;
        if (pctIdx !== -1) {
          nextMilestones[pctIdx] = {
            ...nextMilestones[pctIdx],
            enabled: nextActive,
            targetSubtotalPkr: Math.max(1, cleanThresholdDiscMin),
            discountPct: Math.max(1, cleanThresholdDiscPct),
            maxDiscountPkr: cleanThresholdDiscMax,
            title: `${Math.max(1, cleanThresholdDiscPct)}% OFF`,
          };
        }
      }
      nextMilestones = normalizeCartRewardMilestones(nextMilestones, current);
    }

    const syncedFreeShipMilestone = nextMilestones.find(
      (m) => m.enabled && m.rewardType === 'free_shipping'
    );
    const resolvedFreeShipThreshold =
      Array.isArray(body.cartRewardMilestones) &&
      body.freeShippingThresholdPkr === undefined &&
      syncedFreeShipMilestone
        ? syncedFreeShipMilestone.targetSubtotalPkr
        : Number.isFinite(cleanThreshold)
          ? cleanThreshold
          : current.freeShippingThresholdPkr;

    const firstEnabledPctDiscount = nextMilestones.find(
      (m) => m.enabled && m.rewardType === 'percentage_discount'
    );
    const resolvedThresholdActive = Array.isArray(body.cartRewardMilestones)
      ? Boolean(firstEnabledPctDiscount)
      : body.thresholdDiscountActive !== undefined
        ? Boolean(body.thresholdDiscountActive)
        : current.thresholdDiscountActive;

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
      ...(body.showInstagramFeed !== undefined
        ? { showInstagramFeed: Boolean(body.showInstagramFeed) }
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
      freeShippingThresholdPkr: resolvedFreeShipThreshold,
      standardShippingPkr: Number.isFinite(cleanShippingFee)
        ? cleanShippingFee
        : current.standardShippingPkr,
      lowStockThreshold: Number.isFinite(cleanLowStockThreshold)
        ? cleanLowStockThreshold
        : current.lowStockThreshold ?? DEFAULT_STORE_SETTINGS.lowStockThreshold,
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
      thresholdDiscountActive: resolvedThresholdActive,
      thresholdDiscountMinSubtotalPkr:
        Array.isArray(body.cartRewardMilestones) && firstEnabledPctDiscount
          ? firstEnabledPctDiscount.targetSubtotalPkr
          : Number.isFinite(cleanThresholdDiscMin)
            ? cleanThresholdDiscMin
            : current.thresholdDiscountMinSubtotalPkr,
      thresholdDiscountPct:
        Array.isArray(body.cartRewardMilestones) && firstEnabledPctDiscount?.discountPct
          ? firstEnabledPctDiscount.discountPct
          : Number.isFinite(cleanThresholdDiscPct)
            ? cleanThresholdDiscPct
            : current.thresholdDiscountPct,
      thresholdDiscountMaxPkr:
        Array.isArray(body.cartRewardMilestones) && firstEnabledPctDiscount
          ? firstEnabledPctDiscount.maxDiscountPkr ?? 0
          : Number.isFinite(cleanThresholdDiscMax)
            ? cleanThresholdDiscMax
            : current.thresholdDiscountMaxPkr ?? 0,
      ...(body.thresholdDiscountMessage !== undefined
        ? {
            thresholdDiscountMessage: String(body.thresholdDiscountMessage).trim().slice(0, 180),
          }
        : {}),
      cartRewardsEnabled: nextCartRewardsEnabled,
      cartRewardsRotatingMessagesEnabled: nextRotatingMessagesEnabled,
      cartRewardMilestones: nextMilestones,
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

      const normalizedUpdated = normalizeStoreSettings(updated, DEFAULT_STORE_SETTINGS);
      store.settings = normalizedUpdated;
      saveStore(store);
      await upsertSupabaseSettings(normalizedUpdated);
      res.json({ settings: normalizedUpdated });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/subscribers', requireOwner, async (_req, res, next) => {
    try {
      const store = await loadActiveStore();
      res.json({ subscribers: store.subscribers });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/collections', async (_req, res, next) => {
    try {
      const store = await loadActiveStore();
      res.json({ collections: store.collections });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/social-feed', async (_req, res, next) => {
    try {
      const store = await loadActiveStore();
      const posts = enrichInstagramPostsWithCatalog(DEFAULT_INSTAGRAM_POSTS, store.products);
      res.json({
        handle: ZORVIQUE_INSTAGRAM_HANDLE,
        instagramUrl: ZORVIQUE_INSTAGRAM_URL,
        posts,
        source: 'api',
      });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/collections/:id', requireOwner, async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const body = (req.body || {}) as Partial<HeroCollection>;
      const store = await loadActiveStore();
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
      await upsertSupabaseCollection(updated, index);
      res.json({ collection: updated });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/products', async (_req, res, next) => {
    try {
      const store = await loadActiveStore();
      res.json({ products: store.products });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/products', requireAdminOrManager, async (req, res, next) => {
    try {
      const body = req.body as Partial<HoodieProduct>;
      if (!body.name || !body.category || !body.pricePkr || Number(body.pricePkr) <= 0) {
        res.status(400).json({ error: 'Name, category, and positive PKR price are required.' });
        return;
      }

      const store = await loadActiveStore();
      const id = `zrv-${Date.now().toString(36)}`;
      const cleanName = String(body.name).trim();
      const heroWord =
        (body.heroWord || cleanName).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'ZORVIQUE';
      const weightUnit: 'GSM' | 'g' | 'kg' =
        body.weightUnit === 'g' || body.weightUnit === 'kg' ? body.weightUnit : 'GSM';
      const hasExplicitWeightValue = 'weightValue' in body;
      const rawWeightValue = body.weightValue;
      const explicitSpecsWeight =
        body.specs && typeof body.specs.weight === 'string' ? body.specs.weight.trim() : undefined;

      let gsm: number;
      let weightValue: number | null | undefined;
      let specsWeight: string;

      if (rawWeightValue === null || (explicitSpecsWeight === '' && (!body.gsm || Number(body.gsm) === 0))) {
        gsm = 0;
        weightValue = null;
        specsWeight = '';
      } else if (
        hasExplicitWeightValue &&
        typeof rawWeightValue === 'number' &&
        Number.isFinite(rawWeightValue) &&
        rawWeightValue > 0
      ) {
        weightValue =
          weightUnit === 'kg'
            ? Number(rawWeightValue.toFixed(3))
            : Math.round(rawWeightValue * 100) / 100;
        gsm = weightUnit === 'kg' ? Math.round(weightValue * 1000) : Math.round(weightValue);
        specsWeight = `${weightValue} ${weightUnit}`;
      } else {
        gsm =
          body.gsm !== undefined && body.gsm !== null && Number.isFinite(Number(body.gsm))
            ? Math.max(0, Math.round(Number(body.gsm)))
            : 480;
        specsWeight =
          explicitSpecsWeight !== undefined
            ? explicitSpecsWeight
            : gsm > 0
              ? `${gsm} GSM`
              : '';
        weightValue = gsm > 0 ? gsm : null;
      }

      const validCollectionId =
        body.collectionId && store.collections.some((c) => c.id === body.collectionId)
          ? body.collectionId
          : store.collections[0]?.id || 'col-daily-wear';

      const sellingPrice = Math.round(Number(body.pricePkr));
      const rawCompareAt =
        body.compareAtPkr !== undefined && body.compareAtPkr !== null
          ? Math.round(Number(body.compareAtPkr))
          : undefined;
      const compareAtPkr =
        rawCompareAt && Number.isFinite(rawCompareAt) && rawCompareAt > sellingPrice
          ? rawCompareAt
          : undefined;

      const productImages = dedupeMediaUrls([
        body.primaryImageUrl,
        ...(Array.isArray(body.images) ? body.images : []),
      ]);
      const productVideos = dedupeMediaUrls([
        body.videoUrl,
        ...(Array.isArray(body.videos) ? body.videos : []),
      ]);

      const requestedSizes =
        Array.isArray(body.sizes) && body.sizes.length > 0
          ? dedupeSizes(body.sizes)
          : ['S', 'M', 'L', 'XL', 'XXL'];

      const fallbackImg = productImages[0] || INITIAL_HOODIES[0].variants[0].imageUrl;
      const normalizedVariants: HoodieVariant[] =
        Array.isArray(body.variants) && body.variants.length > 0
          ? body.variants.map((v, idx) => normalizeVariant(v, idx, fallbackImg))
          : [
              {
                id: `${id}-default`,
                colorName: 'Chalk / Raw',
                swatchHex: '#EDEBE4',
                imageUrl: fallbackImg,
                sizeInventory: buildSizeInventoryFromTotal(
                  requestedSizes,
                  Math.max(0, Math.round(Number(body.stock ?? 25))),
                  `ZRV-${heroWord.slice(0, 4)}-CHK`
                ),
                stock: Math.max(0, Math.round(Number(body.stock ?? 25))),
              },
            ];

      const variantSizes = dedupeSizes(
        normalizedVariants.flatMap((v) =>
          Array.isArray(v.sizeInventory) ? v.sizeInventory.map((s) => s.size) : []
        )
      );
      const effectiveSizes = variantSizes.length > 0 ? variantSizes : requestedSizes;

      const defaultVariantId =
        body.defaultVariantId && normalizedVariants.some((v) => v.id === body.defaultVariantId)
          ? body.defaultVariantId
          : normalizedVariants[0]?.id;

      const hasFabricInput =
        'fabricComposition' in body || (body.specs && 'cotton' in body.specs);
      const fabricComposition =
        typeof body.fabricComposition === 'string'
          ? body.fabricComposition.trim()
          : typeof body.specs?.cotton === 'string'
            ? body.specs.cotton.trim()
            : '100% Combed Pakistani Cotton Fleece';
      const specsCotton =
        typeof body.specs?.cotton === 'string'
          ? body.specs.cotton.trim()
          : hasFabricInput
            ? fabricComposition
            : '100% Cotton';
      const specsShrinkage =
        typeof body.specs?.shrinkage === 'string' && body.specs.shrinkage.trim()
          ? body.specs.shrinkage.trim()
          : 'Pre-shrunk';

      const draftProduct: HoodieProduct = {
        id,
        slug: cleanName.toLowerCase().replace(/\s+/g, '-'),
        name: cleanName,
        heroWord,
        category: body.category,
        collectionId: validCollectionId,
        pricePkr: sellingPrice,
        ...(compareAtPkr ? { compareAtPkr } : {}),
        gsm,
        ...(weightValue !== undefined ? { weightValue } : {}),
        weightUnit,
        fabricComposition,
        fitLabel: body.fitLabel || 'Boxy Dropped Shoulder',
        shortDescription:
          body.shortDescription ||
          (specsWeight
            ? `A ${specsWeight} heavyweight hoodie knitted in Faisalabad with clean architectural seams.`
            : 'A heavyweight studio hoodie knitted in Faisalabad with clean architectural seams.'),
        editorialNote:
          body.editorialNote || 'Crafted in small batches for year-round wear across Pakistan.',
        badge: body.badge || 'New',
        featuredInHero: Boolean(body.featuredInHero),
        isNewArrival: body.isNewArrival ?? true,
        isBestSeller: Boolean(body.isBestSeller),
        stock: Math.max(0, Math.round(Number(body.stock ?? 25))),
        sizes: effectiveSizes,
        ...(defaultVariantId ? { defaultVariantId } : {}),
        ...(productImages.length > 0
          ? {
              images: productImages,
              primaryImageUrl:
                body.primaryImageUrl && productImages.includes(body.primaryImageUrl)
                  ? body.primaryImageUrl
                  : productImages[0],
            }
          : {}),
        ...(productVideos.length > 0
          ? { videos: productVideos, videoUrl: productVideos[0] }
          : {}),
        ...(body.recommendations && typeof body.recommendations === 'object'
          ? { recommendations: sanitizeProductRecommendationsConfig(body.recommendations, id) }
          : {}),
        specs: {
          weight: specsWeight,
          cotton: specsCotton,
          shrinkage: specsShrinkage,
        },
        variants: normalizedVariants,
      };

      const newProduct: HoodieProduct = {
        ...draftProduct,
        stock: getTotalProductStock(draftProduct),
      };

      store.products = [newProduct, ...store.products];
      const auth = requestAdminAuth.get(req);
      if (auth) {
        await recordActivityLog(store, {
          actorId: auth.principal.memberId,
          actorEmail: auth.principal.email,
          actorRole: auth.principal.role,
          action: 'created_product',
          targetType: 'product',
          targetId: newProduct.id,
          summary: `Added product "The ${newProduct.name}" (${newProduct.category})`,
        });
        broadcastOwnerEvent('store_update', { reason: 'product_created', productId: newProduct.id });
      } else {
        saveStore(store);
      }
      await upsertSupabaseProduct(newProduct, -store.products.length);
      res.status(201).json({ product: newProduct });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/products/:id', requireAdminOrManager, async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const updates = req.body as Partial<HoodieProduct>;
      const store = await loadActiveStore();
      const index = store.products.findIndex((p) => p.id === id);

      if (index === -1) {
        res.status(404).json({ error: 'Hoodie not found.' });
        return;
      }

      const current = store.products[index];
      const nextPrice =
        updates.pricePkr !== undefined && Number(updates.pricePkr) > 0
          ? Math.round(Number(updates.pricePkr))
          : current.pricePkr;

      let nextCompareAt = current.compareAtPkr;
      if ('compareAtPkr' in updates) {
        const candidate = Number(updates.compareAtPkr);
        nextCompareAt =
          Number.isFinite(candidate) && candidate > nextPrice ? Math.round(candidate) : undefined;
      } else if (nextCompareAt && nextCompareAt <= nextPrice) {
        nextCompareAt = undefined;
      }

      const nextImages = Array.isArray(updates.images)
        ? dedupeMediaUrls([updates.primaryImageUrl, ...updates.images])
        : current.images;
      const nextPrimaryImage =
        updates.primaryImageUrl !== undefined
          ? updates.primaryImageUrl || nextImages?.[0]
          : current.primaryImageUrl;

      const nextVideos = Array.isArray(updates.videos)
        ? dedupeMediaUrls(updates.videos)
        : typeof updates.videoUrl === 'string'
          ? dedupeMediaUrls([updates.videoUrl])
          : current.videos;

      const fallbackImg =
        nextPrimaryImage || nextImages?.[0] || current.variants[0]?.imageUrl || INITIAL_HOODIES[0].variants[0].imageUrl;

      const nextVariants =
        Array.isArray(updates.variants) && updates.variants.length > 0
          ? updates.variants.map((v, idx) => normalizeVariant(v, idx, fallbackImg))
          : current.variants;

      const nextDefaultVariantId =
        updates.defaultVariantId !== undefined
          ? nextVariants.some((v) => v.id === updates.defaultVariantId)
            ? updates.defaultVariantId
            : nextVariants[0]?.id
          : current.defaultVariantId;

      const updatedVariantSizes = dedupeSizes(
        nextVariants.flatMap((v) =>
          Array.isArray(v.sizeInventory) ? v.sizeInventory.map((s) => s.size) : []
        )
      );
      const nextSizes =
        updatedVariantSizes.length > 0
          ? updatedVariantSizes
          : Array.isArray(updates.sizes) && updates.sizes.length > 0
            ? dedupeSizes(updates.sizes)
            : current.sizes;

      const nextWeightUnit: 'GSM' | 'g' | 'kg' =
        updates.weightUnit === 'g' || updates.weightUnit === 'kg' || updates.weightUnit === 'GSM'
          ? updates.weightUnit
          : current.weightUnit || 'GSM';

      let nextGsm = current.gsm;
      let nextWeightValue = current.weightValue;
      let nextSpecsWeight = current.specs?.weight ?? (current.gsm > 0 ? `${current.gsm} GSM` : '');

      if (
        'weightValue' in updates ||
        'weightUnit' in updates ||
        'gsm' in updates ||
        (updates.specs && 'weight' in updates.specs)
      ) {
        if (updates.weightValue === null) {
          nextWeightValue = null;
          nextGsm = 0;
          nextSpecsWeight = '';
        } else if (
          typeof updates.weightValue === 'number' &&
          Number.isFinite(updates.weightValue) &&
          updates.weightValue > 0
        ) {
          nextWeightValue =
            nextWeightUnit === 'kg'
              ? Number(updates.weightValue.toFixed(3))
              : Math.round(updates.weightValue * 100) / 100;
          nextGsm =
            nextWeightUnit === 'kg'
              ? Math.round(nextWeightValue * 1000)
              : Math.round(nextWeightValue);
          nextSpecsWeight = `${nextWeightValue} ${nextWeightUnit}`;
        } else if (
          updates.gsm !== undefined &&
          Number.isFinite(Number(updates.gsm)) &&
          Number(updates.gsm) >= 0
        ) {
          nextGsm = Math.round(Number(updates.gsm));
          nextWeightValue = nextGsm > 0 ? nextGsm : null;
          nextSpecsWeight =
            updates.specs && typeof updates.specs.weight === 'string'
              ? updates.specs.weight.trim()
              : nextGsm > 0
                ? `${nextGsm} ${nextWeightUnit}`
                : '';
        } else if (updates.specs && typeof updates.specs.weight === 'string') {
          nextSpecsWeight = updates.specs.weight.trim();
        }
      }

      const nextFabric =
        typeof updates.fabricComposition === 'string'
          ? updates.fabricComposition.trim()
          : updates.specs && typeof updates.specs.cotton === 'string'
            ? updates.specs.cotton.trim()
            : current.fabricComposition;
      const nextSpecsCotton =
        updates.specs && typeof updates.specs.cotton === 'string'
          ? updates.specs.cotton.trim()
          : typeof updates.fabricComposition === 'string'
            ? updates.fabricComposition.trim()
            : current.specs?.cotton ?? nextFabric;

      const draftUpdated: HoodieProduct = {
        ...current,
        ...(updates.name ? { name: String(updates.name).trim() } : {}),
        ...(updates.category ? { category: updates.category } : {}),
        ...(updates.collectionId && store.collections.some((c) => c.id === updates.collectionId)
          ? { collectionId: updates.collectionId }
          : {}),
        pricePkr: nextPrice,
        ...(nextCompareAt ? { compareAtPkr: nextCompareAt } : { compareAtPkr: undefined }),
        ...(updates.stock !== undefined && Number(updates.stock) >= 0
          ? { stock: Math.round(Number(updates.stock)) }
          : {}),
        sizes: nextSizes,
        gsm: nextGsm,
        ...(nextWeightValue !== undefined ? { weightValue: nextWeightValue } : {}),
        weightUnit: nextWeightUnit,
        fabricComposition: nextFabric,
        specs: {
          weight: nextSpecsWeight,
          cotton: nextSpecsCotton,
          shrinkage:
            updates.specs && typeof updates.specs.shrinkage === 'string' && updates.specs.shrinkage.trim()
              ? updates.specs.shrinkage.trim()
              : current.specs?.shrinkage || 'Pre-shrunk',
        },
        ...(updates.badge !== undefined ? { badge: updates.badge } : {}),
        ...(updates.shortDescription ? { shortDescription: String(updates.shortDescription) } : {}),
        ...(updates.featuredInHero !== undefined ? { featuredInHero: Boolean(updates.featuredInHero) } : {}),
        ...(updates.isNewArrival !== undefined ? { isNewArrival: Boolean(updates.isNewArrival) } : {}),
        ...(updates.isBestSeller !== undefined ? { isBestSeller: Boolean(updates.isBestSeller) } : {}),
        variants: nextVariants,
        ...(nextDefaultVariantId ? { defaultVariantId: nextDefaultVariantId } : {}),
        ...(nextImages ? { images: nextImages } : {}),
        ...(nextPrimaryImage !== undefined ? { primaryImageUrl: nextPrimaryImage || undefined } : {}),
        ...(nextVideos && nextVideos.length > 0
          ? { videos: nextVideos, videoUrl: nextVideos[0] }
          : typeof updates.videoUrl === 'string' && !updates.videoUrl.trim()
            ? { videos: undefined, videoUrl: undefined }
            : {}),
        ...('recommendations' in updates
          ? {
              recommendations: sanitizeProductRecommendationsConfig(
                updates.recommendations,
                current.id
              ),
            }
          : current.recommendations
            ? { recommendations: current.recommendations }
            : {}),
      };

      const updated: HoodieProduct = {
        ...draftUpdated,
        stock: getTotalProductStock(draftUpdated),
      };

      store.products[index] = updated;
      const auth = requestAdminAuth.get(req);
      if (auth) {
        await recordActivityLog(store, {
          actorId: auth.principal.memberId,
          actorEmail: auth.principal.email,
          actorRole: auth.principal.role,
          action: 'updated_product',
          targetType: 'product',
          targetId: updated.id,
          summary: `Updated product "The ${updated.name}" (PKR ${updated.pricePkr}, stock ${updated.stock})`,
        });
        broadcastOwnerEvent('store_update', { reason: 'product_updated', productId: updated.id });
      } else {
        saveStore(store);
      }
      await upsertSupabaseProduct(updated, index);
      res.json({ product: updated });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/products/:id', requireAdminOrManager, async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const store = await loadActiveStore();
      const targetProd = store.products.find((p) => p.id === id);
      const nextProducts = store.products.filter((p) => p.id !== id);
      if (nextProducts.length === store.products.length) {
        res.status(404).json({ error: 'Hoodie not found.' });
        return;
      }
      store.products = nextProducts;
      const auth = requestAdminAuth.get(req);
      if (auth) {
        await recordActivityLog(store, {
          actorId: auth.principal.memberId,
          actorEmail: auth.principal.email,
          actorRole: auth.principal.role,
          action: 'deleted_product',
          targetType: 'product',
          targetId: id,
          summary: `Deleted product "The ${targetProd?.name || id}"`,
        });
        broadcastOwnerEvent('store_update', { reason: 'product_deleted', productId: id });
      } else {
        saveStore(store);
      }
      await deleteSupabaseProduct(id);
      res.json({ deletedId: id });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders', requireAdminOrManager, async (req, res, next) => {
    try {
      const auth = requestAdminAuth.get(req);
      const store = auth?.store || (await loadActiveStore());
      if (auth && auth.principal.role === 'manager') {
        const recentOrderViewLog = (store.adminActivityLogs || []).find(
          (l) =>
            l.actorId === auth.principal.memberId &&
            l.action === 'viewed_orders' &&
            Date.now() - Date.parse(l.createdAt) < 2 * 60 * 1000
        );
        if (!recentOrderViewLog) {
          await recordActivityLog(store, {
            actorId: auth.principal.memberId,
            actorEmail: auth.principal.email,
            actorRole: 'manager',
            action: 'viewed_orders',
            targetType: 'order',
            summary: `Viewed customer orders list (${store.orders.length} orders)`,
          });
          broadcastOwnerEvent('presence', { memberId: auth.principal.memberId, reason: 'activity' });
        }
      }
      res.json({ orders: store.orders });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders/track', async (req, res, next) => {
    try {
      const rawQuery = String(req.query.q || '').trim();
      const rawOrderId = String(req.query.orderId || '').trim();
      const rawPhone = String(req.query.phone || '').trim();
      const rawToken = String(req.query.token || '').trim();

      const store = await loadActiveStore();

      if (rawToken) {
        const tokenOrder = store.orders.find(
          (o) => o.trackingToken && safeEqualToken(o.trackingToken, rawToken)
        );
        if (!tokenOrder) {
          res.json({ orders: [], verified: false });
          return;
        }
        res.json({
          orders: [sanitizeOrderForTracking(tokenOrder, { verified: true })],
          verified: true,
        });
        return;
      }

      if (rawOrderId && rawPhone) {
        const idLower = rawOrderId.toLowerCase();
        const match = store.orders.find(
          (o) =>
            (o.orderNumber.toLowerCase() === idLower || o.id.toLowerCase() === idLower) &&
            phonesMatch(rawPhone, o.customer?.phone || '')
        );
        if (!match) {
          res.json({ orders: [], verified: false, verificationFailed: true });
          return;
        }
        res.json({
          orders: [sanitizeOrderForTracking(match, { verified: true })],
          verified: true,
        });
        return;
      }

      if (rawQuery.length < 4) {
        res.json({ orders: [] });
        return;
      }

      const queryLower = rawQuery.toLowerCase();
      const queryDigits = rawQuery.replace(/[^\d]/g, '');
      const looksLikePhoneLookup =
        queryDigits.length >= 7 && !/^zrv-/i.test(rawQuery) && !/^ord-/i.test(rawQuery);

      if (looksLikePhoneLookup) {
        // Privacy safeguard: phone number alone never exposes customer records without matching Order ID.
        res.json({
          orders: [],
          requiresOrderIdVerification: true,
        });
        return;
      }

      const matchedOrder = store.orders.find(
        (order) =>
          order.orderNumber.toLowerCase() === queryLower ||
          order.id.toLowerCase() === queryLower
      );

      if (!matchedOrder) {
        res.json({ orders: [] });
        return;
      }

      const verified = rawPhone
        ? phonesMatch(rawPhone, matchedOrder.customer?.phone || '')
        : false;

      res.json({
        orders: [sanitizeOrderForTracking(matchedOrder, { verified })],
        verified,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders', async (req, res, next) => {
    try {
      const result = await withOrderLock(async () => {
        const { customer, items } = req.body || {};
        if (!Array.isArray(items) || items.length === 0) {
          return { status: 400, body: { error: 'Your shopping bag is empty.' } };
        }

        const validation = validatePakistanCheckout(customer || {});
        if (!validation.valid) {
          return {
            status: 400,
            body: { error: 'Invalid checkout details.', fieldErrors: validation.errors },
          };
        }

        const store = await loadActiveStore();
        const settings = store.settings || DEFAULT_STORE_SETTINGS;

        const methodEnabled =
          (customer.paymentMethod === 'COD' && settings.enableCod) ||
          (customer.paymentMethod === 'JazzCash' && settings.enableJazzCash) ||
          (customer.paymentMethod === 'Easypaisa' && settings.enableEasypaisa);
        if (!methodEnabled) {
          return {
            status: 400,
            body: { error: `${customer.paymentMethod} is currently disabled at checkout.` },
          };
        }

        const stockApplication = validateAndApplyOrderStock(store.products, items);
        if (!stockApplication.ok) {
          return { status: 400, body: { error: stockApplication.error } };
        }

        const submittedCode = String(customer?.promoCode || '').trim().toUpperCase();
        const promoApplied =
          settings.promoActive &&
          settings.promoCode &&
          submittedCode === settings.promoCode.toUpperCase();
        const promoPct = promoApplied ? settings.promoDiscountPct : 0;

        const totals = calculateCartTotals(
          stockApplication.snapshotItems,
          settings.freeShippingThresholdPkr,
          settings.standardShippingPkr,
          promoPct,
          getThresholdDiscountOptions(settings)
        );
        const nowIso = new Date().toISOString();
        const orderNumber = generateNextOrderNumber(store.orders);
        const trackingToken = crypto.randomBytes(16).toString('hex');
        const orderRewardSnapshot =
          totals.discountType === 'promo'
            ? {
                freeShippingUnlocked: totals.rewards.freeShippingUnlocked,
                ...(totals.rewards.freeShippingMilestone?.id
                  ? { freeShippingMilestoneId: totals.rewards.freeShippingMilestone.id }
                  : {}),
                unlockedMilestoneIds: totals.rewards.unlockedMilestones
                  .filter((m) => m.rewardType === 'free_shipping')
                  .map((m) => m.id),
              }
            : totals.rewards.rewardSnapshot;

        const newOrder: OrderRecord = {
          id: `ord-${Date.now().toString(36)}`,
          orderNumber,
          createdAt: nowIso,
          status: 'Pending',
          customer,
          items: stockApplication.snapshotItems,
          subtotalPkr: totals.subtotalPkr,
          ...(totals.discountPkr > 0
            ? {
                discountPkr: totals.discountPkr,
                discountPct: totals.discountPct,
                discountType: totals.discountType,
                discountedSubtotalPkr: totals.discountedSubtotalPkr,
                ...(totals.discountType === 'threshold' || totals.discountType === 'fixed'
                  ? {
                      thresholdMinSubtotalPkr:
                        totals.rewards.highestDiscountMilestone?.targetSubtotalPkr ??
                        totals.thresholdDiscountMinSubtotalPkr,
                    }
                  : {}),
                ...(totals.discountType === 'promo' ? { promoCode: settings.promoCode } : {}),
              }
            : { discountedSubtotalPkr: totals.discountedSubtotalPkr }),
          ...(orderRewardSnapshot.unlockedMilestoneIds.length > 0 ||
          orderRewardSnapshot.freeShippingUnlocked
            ? { rewardSnapshot: orderRewardSnapshot }
            : {}),
          shippingPkr: totals.shippingPkr,
          totalPkr: totals.totalPkr,
          trackingToken,
          stockRestored: false,
          statusHistory: [
            {
              status: 'Pending',
              at: nowIso,
              actor: 'customer',
              note: 'Order placed via ZORVIQUE checkout',
            },
          ],
        };

        for (const updatedProd of stockApplication.updatedProducts) {
          const idx = store.products.findIndex((p) => p.id === updatedProd.id);
          if (idx !== -1) store.products[idx] = updatedProd;
        }

        store.orders = [newOrder, ...store.orders];
        saveStore(store);
        await insertSupabaseOrder(newOrder);
        await Promise.all(
          stockApplication.updatedProducts.map((p) =>
            updateSupabaseProductStock(p.id, p.stock, p.variants)
          )
        );
        broadcastOwnerEvent('store_update', {
          reason: 'new_order',
          orderNumber: newOrder.orderNumber,
        });
        return { status: 201, body: { order: newOrder, products: store.products } };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  // Customer self-cancellation is disabled; only authorized Owners can cancel orders via /api/orders/:id.
  app.post('/api/orders/cancel', async (req, res, next) => {
    try {
      const auth = await authenticateAdminSession(extractBearerToken(req.headers.authorization));
      if (!auth || auth.principal.role !== 'owner') {
        res.status(403).json({
          error: 'Online order cancellation is restricted to the Store Owner.',
        });
        return;
      }
      res.status(400).json({
        error: 'Use PATCH /api/orders/:id with status="Cancelled" from the Admin Console.',
      });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/orders/:id', requireAdminOrManager, async (req, res, next) => {
    try {
      const auth = requestAdminAuth.get(req);
      const result = await withOrderLock(async () => {
        const id = String(req.params.id);
        const { status, cancellationReason } = req.body as {
          status?: OrderStatus;
          cancellationReason?: string;
        };
        const allowed: OrderStatus[] = [
          'Pending',
          'Confirmed',
          'Dispatched',
          'Delivered',
          'Cancelled',
        ];
        if (!status || !allowed.includes(status)) {
          return { status: 400, body: { error: 'Invalid order status.' } };
        }

        const store = await loadActiveStore();
        const order = store.orders.find((o) => o.id === id);
        if (!order) {
          return { status: 404, body: { error: 'Order not found.' } };
        }

        if (order.status === 'Cancelled' && status !== 'Cancelled') {
          return {
            status: 400,
            body: { error: 'Cancelled orders cannot be reopened once inventory is restored.' },
          };
        }

        const nowIso = new Date().toISOString();
        let restoredProducts: HoodieProduct[] = [];

        if (status === 'Cancelled' && order.status !== 'Cancelled') {
          const restoration = restoreOrderStockOnce(store.products, order);
          if (restoration.restored) {
            restoredProducts = restoration.updatedProducts;
            for (const updatedProd of restoredProducts) {
              const idx = store.products.findIndex((p) => p.id === updatedProd.id);
              if (idx !== -1) store.products[idx] = updatedProd;
            }
          }
          order.cancelledAt = nowIso;
          order.cancelledBy = 'admin';
          order.cancellationReason =
            String(cancellationReason || '').trim().slice(0, 240) ||
            (auth?.principal.role === 'manager'
              ? 'Cancelled by store manager'
              : 'Cancelled by store admin');
          order.stockRestored = true;
        }

        order.status = status;
        const history: OrderStatusHistoryEntry[] = Array.isArray(order.statusHistory)
          ? [...order.statusHistory]
          : [];
        history.push({
          status,
          at: nowIso,
          actor: 'admin',
          ...(status === 'Cancelled' && order.cancellationReason
            ? { note: order.cancellationReason }
            : {}),
        });
        order.statusHistory = history;

        if (auth && auth.principal.role === 'manager') {
          await recordActivityLog(store, {
            actorId: auth.principal.memberId,
            actorEmail: auth.principal.email,
            actorRole: 'manager',
            action: 'updated_order_status',
            targetType: 'order',
            targetId: order.id,
            summary: `Updated order ${order.orderNumber} status to ${status}`,
          });
          broadcastOwnerEvent('presence', { memberId: auth.principal.memberId, reason: 'activity' });
        } else {
          saveStore(store);
        }
        await updateSupabaseOrder(order);
        if (restoredProducts.length > 0) {
          await Promise.all(
            restoredProducts.map((p) => updateSupabaseProductStock(p.id, p.stock, p.variants))
          );
        }

        return { status: 200, body: { order, products: store.products } };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // Authenticated Customer Accounts & Cross-Session Wishlist API
  // =========================================================================
  app.get('/api/customer/auth/me', async (req, res, next) => {
    try {
      const sessionCustomer = getAuthenticatedCustomer(req);
      if (!sessionCustomer) {
        res.json({ customer: null });
        return;
      }
      const store = await loadActiveStore();
      const customerRecord = (store.customers || []).find((c) => c.id === sessionCustomer.id);
      if (!customerRecord) {
        clearCustomerSessionCookie(req, res);
        res.json({ customer: null });
        return;
      }
      res.json({
        customer: {
          id: customerRecord.id,
          email: customerRecord.email,
          fullName: customerRecord.fullName,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/customer/auth/register', async (req, res, next) => {
    try {
      const result = await withOrderLock(async () => {
        const fullName = String(req.body?.fullName || '').trim().slice(0, 80);
        const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 140);
        const password = String(req.body?.password || '');

        if (fullName.length < 2) {
          return { status: 400, body: { error: 'Enter your full name (at least 2 characters).' } };
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return { status: 400, body: { error: 'Enter a valid email address.' } };
        }
        if (password.length < 8) {
          return { status: 400, body: { error: 'Password must be at least 8 characters long.' } };
        }

        const store = await loadActiveStore();
        const customers = store.customers || [];
        if (customers.some((c) => c.email.toLowerCase() === email)) {
          return {
            status: 409,
            body: { error: 'An account with this email already exists. Please sign in.' },
          };
        }

        const { salt, passwordHash } = hashPasswordScrypt(password);
        const customerRecord: CustomerAccountRecord = {
          id: `cust-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
          email,
          fullName,
          salt,
          passwordHash,
          createdAt: new Date().toISOString(),
        };

        store.customers = [...customers, customerRecord];
        store.wishlists = store.wishlists || {};
        store.wishlists[customerRecord.id] = store.wishlists[customerRecord.id] || [];
        saveStore(store);
        await upsertSupabaseCustomer(customerRecord);

        const publicUser: CustomerUser = {
          id: customerRecord.id,
          email: customerRecord.email,
          fullName: customerRecord.fullName,
        };
        setCustomerSessionCookie(req, res, publicUser);
        return {
          status: 201,
          body: { customer: publicUser, wishlist: store.wishlists[customerRecord.id] },
        };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/customer/auth/login', async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!email || !password) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const store = await loadActiveStore();
      const customerRecord = (store.customers || []).find(
        (c) => c.email.toLowerCase() === email
      );
      if (!customerRecord) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const { passwordHash } = hashPasswordScrypt(password, customerRecord.salt);
      if (!safeEqualHex(passwordHash, customerRecord.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const publicUser: CustomerUser = {
        id: customerRecord.id,
        email: customerRecord.email,
        fullName: customerRecord.fullName,
      };
      setCustomerSessionCookie(req, res, publicUser);
      const validIds = new Set(store.products.map((p) => p.id));
      const wishlist = ((store.wishlists || {})[customerRecord.id] || []).filter((w) =>
        validIds.has(w.productId)
      );
      res.json({ customer: publicUser, wishlist });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/customer/auth/logout', (req, res) => {
    if (!requireCsrfHeader(req, res)) return;
    clearCustomerSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/wishlist', async (req, res, next) => {
    try {
      const sessionCustomer = getAuthenticatedCustomer(req);
      if (!sessionCustomer) {
        res.status(401).json({ error: 'Please sign in to view your Wishlist.' });
        return;
      }
      const store = await loadActiveStore();
      const exists = (store.customers || []).some((c) => c.id === sessionCustomer.id);
      if (!exists) {
        clearCustomerSessionCookie(req, res);
        res.status(401).json({ error: 'Please sign in to view your Wishlist.' });
        return;
      }
      const validIds = new Set(store.products.map((p) => p.id));
      const items = ((store.wishlists || {})[sessionCustomer.id] || []).filter((w) =>
        validIds.has(w.productId)
      );
      res.json({ wishlist: items });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/wishlist', async (req, res, next) => {
    try {
      if (!requireCsrfHeader(req, res)) return;
      const sessionCustomer = getAuthenticatedCustomer(req);
      if (!sessionCustomer) {
        res.status(401).json({ error: 'Please sign in to save hoodies to your Wishlist.' });
        return;
      }

      const result = await withOrderLock(async () => {
        const productId = String(req.body?.productId || '').trim();
        const variantId = String(req.body?.variantId || '').trim();
        const rawSize = req.body?.size ? normalizeSizeLabel(String(req.body.size)) : '';

        if (!productId) {
          return { status: 400, body: { error: 'Product ID is required.' } };
        }

        const store = await loadActiveStore();
        const customerExists = (store.customers || []).some((c) => c.id === sessionCustomer.id);
        if (!customerExists) {
          clearCustomerSessionCookie(req, res);
          return { status: 401, body: { error: 'Please sign in to save hoodies to your Wishlist.' } };
        }

        const product = store.products.find((p) => p.id === productId);
        if (!product) {
          return { status: 404, body: { error: 'Product not found.' } };
        }

        const safeVariantId =
          variantId && product.variants.some((v) => v.id === variantId)
            ? variantId
            : product.defaultVariantId || product.variants[0]?.id;

        store.wishlists = store.wishlists || {};
        const currentList = store.wishlists[sessionCustomer.id] || [];
        const existingIdx = currentList.findIndex((w) => w.productId === productId);
        const nowIso = new Date().toISOString();

        const entry: WishlistItem = {
          id:
            existingIdx >= 0
              ? currentList[existingIdx].id
              : `wish-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
          productId,
          ...(safeVariantId ? { variantId: safeVariantId } : {}),
          ...(rawSize ? { size: rawSize } : {}),
          addedAt: existingIdx >= 0 ? currentList[existingIdx].addedAt : nowIso,
        };

        const nextList =
          existingIdx >= 0
            ? currentList.map((w, idx) => (idx === existingIdx ? entry : w))
            : [entry, ...currentList];

        store.wishlists[sessionCustomer.id] = nextList;
        saveStore(store);
        await upsertSupabaseWishlistItem(sessionCustomer.id, entry);

        const validIds = new Set(store.products.map((p) => p.id));
        return {
          status: 201,
          body: { wishlist: nextList.filter((w) => validIds.has(w.productId)) },
        };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/wishlist/:productId', async (req, res, next) => {
    try {
      if (!requireCsrfHeader(req, res)) return;
      const sessionCustomer = getAuthenticatedCustomer(req);
      if (!sessionCustomer) {
        res.status(401).json({ error: 'Please sign in to manage your Wishlist.' });
        return;
      }

      const result = await withOrderLock(async () => {
        const productId = String(req.params.productId || '').trim();
        const store = await loadActiveStore();
        const customerExists = (store.customers || []).some((c) => c.id === sessionCustomer.id);
        if (!customerExists) {
          clearCustomerSessionCookie(req, res);
          return { status: 401, body: { error: 'Please sign in to manage your Wishlist.' } };
        }

        store.wishlists = store.wishlists || {};
        const currentList = store.wishlists[sessionCustomer.id] || [];
        const nextList = currentList.filter((w) => w.productId !== productId);
        store.wishlists[sessionCustomer.id] = nextList;
        saveStore(store);
        await deleteSupabaseWishlistItem(sessionCustomer.id, productId);

        const validIds = new Set(store.products.map((p) => p.id));
        return {
          status: 200,
          body: { wishlist: nextList.filter((w) => validIds.has(w.productId)) },
        };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // Verified Order Product Reviews & Admin Moderation API
  // =========================================================================
  app.get('/api/reviews', async (req, res, next) => {
    try {
      const productId = String(req.query.productId || '').trim();
      const store = await loadActiveStore();
      const approved = (store.reviews || []).filter(
        (r) => r.status === 'approved' && (!productId || r.productId === productId)
      );
      res.json({ reviews: approved });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reviews', async (req, res, next) => {
    try {
      const result = await withOrderLock(async () => {
        const orderId = String(req.body?.orderId || '').trim();
        const orderNumber = String(req.body?.orderNumber || '').trim();
        const trackingToken = String(req.body?.trackingToken || '').trim();
        const phone = String(req.body?.phone || '').trim();
        const productId = String(req.body?.productId || '').trim();
        const rating = Number(req.body?.rating);
        const comment = String(req.body?.comment || '').trim();
        const rawName = String(req.body?.customerName || '').trim();

        const validation = validateProductReviewInput({
          rating,
          comment,
          customerName: rawName,
          productId,
        });
        if (!validation.valid) {
          const firstMsg =
            validation.errors.rating ||
            validation.errors.comment ||
            validation.errors.customerName ||
            validation.errors.productId ||
            'Invalid review submission.';
          return { status: 400, body: { error: firstMsg, fieldErrors: validation.errors } };
        }

        if (!orderId && !orderNumber) {
          return { status: 400, body: { error: 'Order reference is required to submit a review.' } };
        }

        const store = await loadActiveStore();
        const order = store.orders.find((o) => {
          if (orderId && o.id === orderId) return true;
          if (orderNumber && o.orderNumber.toLowerCase() === orderNumber.toLowerCase()) return true;
          return false;
        });

        if (!order) {
          return { status: 404, body: { error: 'Order could not be found.' } };
        }

        const authorizedByToken = Boolean(
          trackingToken && order.trackingToken && safeEqualToken(trackingToken, order.trackingToken)
        );
        const authorizedByPhone = Boolean(
          phone && order.customer?.phone && phonesMatch(phone, order.customer.phone)
        );
        if (!authorizedByToken && !authorizedByPhone) {
          return {
            status: 403,
            body: { error: 'Order verification failed. Reviews are restricted to verified buyers.' },
          };
        }

        if (order.status === 'Cancelled') {
          return { status: 400, body: { error: 'Cancelled orders cannot be reviewed.' } };
        }

        const purchasedItem = order.items.find((item) => item.productId === productId);
        if (!purchasedItem) {
          return { status: 400, body: { error: 'Selected product does not belong to this order.' } };
        }

        const reviews = store.reviews || [];
        const duplicate = reviews.some(
          (r) => r.orderId === order.id && r.productId === productId
        );
        if (duplicate) {
          return {
            status: 409,
            body: {
              error: `You have already submitted a review for The ${purchasedItem.productName} on order ${order.orderNumber}.`,
            },
          };
        }

        const nowIso = new Date().toISOString();
        const review: ProductReview = {
          id: `rev-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
          orderId: order.id,
          orderNumber: order.orderNumber,
          productId: purchasedItem.productId,
          productName: purchasedItem.productName,
          ...(purchasedItem.variantId ? { variantId: purchasedItem.variantId } : {}),
          ...(purchasedItem.colorName ? { colorName: purchasedItem.colorName } : {}),
          ...(purchasedItem.size ? { size: purchasedItem.size } : {}),
          customerName: (rawName || order.customer?.fullName || 'Verified Customer').slice(0, 60),
          rating: Math.max(1, Math.min(5, Math.round(rating))),
          comment: comment.slice(0, 1000),
          status: 'pending',
          createdAt: nowIso,
        };

        store.reviews = [review, ...reviews];
        saveStore(store);
        await upsertSupabaseReview(review);

        return { status: 201, body: { review } };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/reviews', requireOwner, async (_req, res, next) => {
    try {
      const store = await loadActiveStore();
      res.json({ reviews: store.reviews || [] });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/reviews/:id', requireOwner, async (req, res, next) => {
    try {
      const id = String(req.params.id || '').trim();
      const status = String(req.body?.status || '').trim() as ReviewStatus;
      if (!['pending', 'approved', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'Invalid review moderation status.' });
        return;
      }

      const store = await loadActiveStore();
      const reviews = store.reviews || [];
      const idx = reviews.findIndex((r) => r.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Review not found.' });
        return;
      }

      const updated: ProductReview = {
        ...reviews[idx],
        status,
        moderatedAt: new Date().toISOString(),
      };
      reviews[idx] = updated;
      store.reviews = reviews;
      saveStore(store);
      await upsertSupabaseReview(updated);
      res.json({ review: updated });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/reviews/:id', requireOwner, async (req, res, next) => {
    try {
      const id = String(req.params.id || '').trim();
      const store = await loadActiveStore();
      const reviews = store.reviews || [];
      const nextReviews = reviews.filter((r) => r.id !== id);
      if (nextReviews.length === reviews.length) {
        res.status(404).json({ error: 'Review not found.' });
        return;
      }
      store.reviews = nextReviews;
      saveStore(store);
      await deleteSupabaseReview(id);
      res.json({ deletedId: id });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/newsletter', async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      const store = await loadActiveStore();
      if (!store.subscribers.includes(email)) {
        store.subscribers.push(email);
        saveStore(store);
      }
      await addSupabaseSubscriber(email);
      res.status(201).json({ subscribed: true, email });
    } catch (err) {
      next(err);
    }
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Server Error]', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = process.env.DISABLE_HMR || 'true';
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) {
  return url;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay {}
`);
    });
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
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
