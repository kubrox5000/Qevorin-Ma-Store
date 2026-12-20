import fs from 'fs';
import path from 'path';
import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { createPool, db, isDatabaseAvailable, markDatabaseUnavailable } from './index.ts';
import {
  categories as categoriesTable,
  deletedOrders as deletedOrdersTable,
  mediaAssets as mediaAssetsTable,
  mediaChunks as mediaChunksTable,
  orders as ordersTable,
  products as productsTable,
  reviews as reviewsTable,
  securityLogs as securityLogsTable,
  storeSettings as storeSettingsTable,
} from './schema.ts';
import type {
  Category,
  Order,
  OrderSecuritySettings,
  Product,
  PromoCode,
  Review,
  SecurityBlockLog,
  StoreSettings,
  TrackingPixelsSettings,
  WatchVideo,
} from '../types.ts';

function normalizeMoroccanCityName(city: string): string {
  const trimmed = String(city || '').trim();
  if (!trimmed) return '';
  if (trimmed === 'الدار') return 'الدار البيضاء';
  if (trimmed === 'بني') return 'بني ملال';
  if (trimmed === 'القصر') return 'القصر الكبير';
  return trimmed;
}

function resolveSeedFile(): string {
  const candidates = [
    path.resolve(process.cwd(), 'data/store.json'),
    path.resolve(process.cwd(), '../data/store.json'),
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      // ignore
    }
  }
  return candidates[0];
}

const IS_SERVERLESS = Boolean(
  process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.VERCEL
);

export const DEFAULT_ORDER_SECURITY: OrderSecuritySettings = {
  preventDuplicates: true,
  duplicateWindowHours: 24,
  rapidCooldownMinutes: 5,
  preventFakeOrders: true,
  preventBots: true,
  requireHumanCheck: false,
  autoBlockHighCancelPhones: true,
  autoBlockCancelThreshold: 2,
  maxOrdersPerIpPerHour: 4,
  blockedPhones: [],
};

export const DEFAULT_TRACKING_PIXELS: TrackingPixelsSettings = {
  facebookEnabled: false,
  facebookPixelId: '',
  googleEnabled: false,
  googleTagId: '',
  googleAdsConversionLabel: '',
  tiktokEnabled: false,
  tiktokPixelId: '',
};

export const DEFAULT_PROMO_CODES: PromoCode[] = [
  {
    code: 'QEVORIN10',
    type: 'percent',
    value: 10,
    active: true,
    minOrderAmount: 0,
  },
  {
    code: 'NOBLE10',
    type: 'percent',
    value: 10,
    active: true,
    minOrderAmount: 0,
  },
];

export interface StoreDatabaseSnapshot {
  settings: StoreSettings & { adminPasswordHash?: string };
  categories: Category[];
  products: Product[];
  orders: Order[];
  reviews: Review[];
  securityLogs: SecurityBlockLog[];
  deletedOrderIds: string[];
}

// Fast in-memory read-through cache kept warm across mutations
let cachedSnapshot: StoreDatabaseSnapshot | null = null;
let cachedSnapshotAt = 0;
const PUBLIC_CATALOG_CACHE_TTL_MS = 3000;
let memorySnapshot: StoreDatabaseSnapshot | null = null;
const memoryMediaAssets = new Map<
  string,
  { filename: string; mimeType: string; buffer: Buffer; size: number; createdAt: Date }
>();
const memoryMediaChunks = new Map<string, Map<number, Buffer>>();
let cacheVersion = 1;
let seedPromise: Promise<void> | null = null;

export function getStoreCacheVersion(): number {
  return cacheVersion;
}

export function bumpStoreCacheVersion() {
  cacheVersion += 1;
}

export function invalidateStoreCache() {
  cachedSnapshot = null;
  cachedSnapshotAt = 0;
  cacheVersion += 1;
}

function recalculateSnapshotCategoryCounts(snapshot: StoreDatabaseSnapshot | null) {
  if (!snapshot) return;
  const products = snapshot.products || [];
  snapshot.categories = (snapshot.categories || []).map((cat) => {
    if (cat.id === 'all' || cat.slug === 'all') {
      return { ...cat, count: products.filter((p) => p.isPublished).length };
    }
    const count = products.filter(
      (p) =>
        p.isPublished &&
        (p.category === cat.id ||
          (Array.isArray(p.categories) && p.categories.includes(cat.id)))
    ).length;
    return { ...cat, count };
  });
}

function recalculateCachedCategoryCounts() {
  recalculateSnapshotCategoryCounts(cachedSnapshot);
  recalculateSnapshotCategoryCounts(memorySnapshot);
}

function buildMemorySnapshotFromSeed(): StoreDatabaseSnapshot {
  if (memorySnapshot) return memorySnapshot;

  let json: any = {};
  const seedFilePath = resolveSeedFile();
  if (fs.existsSync(seedFilePath)) {
    try {
      json = JSON.parse(fs.readFileSync(seedFilePath, 'utf-8'));
    } catch (err) {
      console.error('Failed to parse data/store.json for in-memory fallback:', err);
    }
  }

  const s = json.settings || {};
  const settings = buildSettingsObject({
    id: 1,
    storeName: s.storeName || 'Qevorin',
    tagline: s.tagline || '',
    announcementText: s.announcementText || '',
    currency: s.currency || 'د.م.',
    whatsappNumber: s.whatsappNumber || '',
    contactPhone: s.contactPhone || '',
    contactEmail: s.contactEmail || '',
    city: s.city || 'الدار البيضاء',
    heroTitle: s.heroTitle || '',
    heroSubtitle: s.heroSubtitle || '',
    heroBadge: s.heroBadge || '',
    heroImage: s.heroImage || '/assets/qevorin_hero.jpg',
    heroCtaText: s.heroCtaText || 'اكتشف المجموعة الآن',
    heroSecondaryText: s.heroSecondaryText || 'تواصل عبر واتساب',
    freeShippingThreshold: Number(s.freeShippingThreshold) || 0,
    adminPasswordHash: s.adminPasswordHash || 'admin123',
    socialLinks: s.socialLinks || {},
    orderSecurity: { ...DEFAULT_ORDER_SECURITY, ...(s.orderSecurity || {}) },
    trackingPixels: { ...DEFAULT_TRACKING_PIXELS, ...(s.trackingPixels || {}) },
    faqs: Array.isArray(s.faqs) ? s.faqs : [],
    policies: s.policies || {},
    updatedAt: new Date(),
  });

  const categories: Category[] = [
    {
      id: 'all',
      name: 'جميع المنتجات',
      nameFr: 'Tous les produits',
      slug: 'all',
      count: 0,
    },
  ];

  memorySnapshot = {
    settings,
    categories,
    products: [],
    orders: [],
    reviews: [],
    securityLogs: [],
    deletedOrderIds: [],
  };
  return memorySnapshot;
}

function buildSettingsObject(row: typeof storeSettingsTable.$inferSelect | undefined): StoreSettings & { adminPasswordHash?: string } {
  const rawSec = (row?.orderSecurity as Partial<OrderSecuritySettings>) || {};
  const sec = {
    ...DEFAULT_ORDER_SECURITY,
    ...rawSec,
  };
  const promoCodes: PromoCode[] = Array.isArray(rawSec.promoCodes)
    ? rawSec.promoCodes
    : DEFAULT_PROMO_CODES;
  const trackingPixels: TrackingPixelsSettings = {
    ...DEFAULT_TRACKING_PIXELS,
    ...((row?.trackingPixels as Partial<TrackingPixelsSettings>) || {}),
  };
  const stripBidi = (val?: string | null) =>
    String(val || '')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      .trim();
  const cleanWhatsApp = stripBidi(row?.whatsappNumber);
  const rawSocial = ((row?.socialLinks as any) || {}) as Record<string, string>;
  return {
    storeName: row?.storeName || 'Qevorin',
    tagline: row?.tagline || '',
    announcementText: row?.announcementText || '',
    currency: row?.currency || 'د.م.',
    whatsappNumber: cleanWhatsApp,
    contactPhone: stripBidi(row?.contactPhone),
    contactEmail: row?.contactEmail || '',
    city: row?.city || 'الدار البيضاء',
    heroTitle: row?.heroTitle || '',
    heroSubtitle: row?.heroSubtitle || '',
    heroBadge: row?.heroBadge || '',
    heroImage: row?.heroImage || '/assets/qevorin_hero.jpg',
    heroCtaText: row?.heroCtaText || 'اكتشف المجموعة الآن',
    heroSecondaryText: row?.heroSecondaryText || 'تواصل عبر واتساب',
    freeShippingThreshold: row?.freeShippingThreshold ?? 0,
    adminPasswordHash: row?.adminPasswordHash || 'admin123',
    socialLinks: {
      ...rawSocial,
      whatsapp: cleanWhatsApp || stripBidi(rawSocial.whatsapp),
    },
    orderSecurity: sec,
    trackingPixels,
    promoCodes,
    faqs: Array.isArray(row?.faqs) ? row.faqs : [],
    policies: (row?.policies as any) || {
      privacy: '',
      terms: '',
      shipping: '',
      returns: '',
      warranty: '',
    },
  };
}

function mapProductRow(row: typeof productsTable.$inferSelect): Product {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    subtitle: row.subtitle || '',
    category: row.category,
    categories: Array.isArray(row.categories) ? row.categories : [row.category],
    price: Number(row.price),
    wholesalePrice: Number(row.wholesalePrice || 0),
    shippingCostPerOrder: Number(row.shippingCostPerOrder || 0),
    originalPrice: Number(row.originalPrice),
    discountPercent: Number(row.discountPercent || 0),
    rating: Number(row.rating || 5),
    reviewCount: Number(row.reviewCount || 0),
    stock: Number(row.stock ?? 10),
    isNew: Boolean(row.isNew),
    isSpecialOffer: Boolean(row.isSpecialOffer),
    isPublished: Boolean(row.isPublished),
    colors: Array.isArray(row.colors) ? row.colors : [],
    images: Array.isArray(row.images) ? row.images : [],
    videos: Array.isArray(row.videos) ? row.videos : [],
    specs: (row.specs as any) || {},
    boxContents: Array.isArray(row.boxContents) ? row.boxContents : [],
    description: row.description || '',
    features: Array.isArray(row.features) ? row.features : [],
    tieredPricing: row.tieredPricing || undefined,
  };
}

function mapOrderRow(row: typeof ordersTable.$inferSelect): Order & { clientIp?: string } {
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    date: row.date,
    customerName: row.customerName,
    phone: row.phone,
    city: normalizeMoroccanCityName(row.city),
    address: row.address,
    notes: row.notes || '',
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal),
    shippingFee: Number(row.shippingFee || 0),
    totalAmount: Number(row.totalAmount),
    paymentMethod: row.paymentMethod,
    status: row.status as any,
    adminNotes: row.adminNotes || '',
    history: Array.isArray(row.history) ? row.history : [],
    whatsappSent: Boolean(row.whatsappSent),
    whatsappSentDate: row.whatsappSentDate || undefined,
    confirmedAt: row.confirmedAt || undefined,
    customerAction: (row.customerAction as any) || 'pending',
    clientIp: row.clientIp || undefined,
  };
}

function mapReviewRow(row: typeof reviewsTable.$inferSelect): Review {
  return {
    id: row.id,
    productId: row.productId,
    author: row.author,
    city: normalizeMoroccanCityName(row.city || 'المغرب'),
    rating: Number(row.rating || 5),
    date: row.date,
    comment: row.comment,
    isVerified: Boolean(row.isVerified),
    isApproved: Boolean(row.isApproved),
    customerPhoto: row.customerPhoto || undefined,
  };
}

let schemaEnsured = false;

export async function ensureDatabaseSchema(): Promise<void> {
  if (!isDatabaseAvailable()) {
    schemaEnsured = true;
    return;
  }
  if (schemaEnsured) return;

  try {
    await db.execute(sql`CREATE SCHEMA IF NOT EXISTS qevorin;`);

    const regCheck = await db.execute(sql`
      SELECT
        to_regclass('qevorin.store_settings') AS has_settings,
        to_regclass('qevorin.products') AS has_products,
        to_regclass('qevorin.media_assets') AS has_media_assets,
        to_regclass('qevorin.media_chunks') AS has_media_chunks,
        EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = 'qevorin'
            AND table_name = 'store_settings'
            AND column_name = 'tracking_pixels'
        ) AS has_tracking_pixels
    `);
    const row = (regCheck as any)?.rows?.[0] || {};
    if (
      row.has_settings &&
      row.has_products &&
      row.has_media_assets &&
      row.has_media_chunks &&
      row.has_tracking_pixels
    ) {
      schemaEnsured = true;
      return;
    }

    if (row.has_settings && !row.has_tracking_pixels) {
      await db.execute(sql`
        ALTER TABLE qevorin.store_settings
        ADD COLUMN IF NOT EXISTS tracking_pixels jsonb NOT NULL DEFAULT '{}'::jsonb;
      `);
    }

    if (!row.has_settings || !row.has_products) {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS qevorin.users (
          id serial PRIMARY KEY,
          uid text NOT NULL UNIQUE,
          email text NOT NULL,
          display_name text,
          role text NOT NULL DEFAULT 'customer',
          created_at timestamp DEFAULT now()
        );
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS qevorin.store_settings (
          id integer PRIMARY KEY,
          store_name text NOT NULL DEFAULT 'Qevorin',
          tagline text NOT NULL DEFAULT '',
          announcement_text text NOT NULL DEFAULT '',
          currency text NOT NULL DEFAULT 'د.م.',
          whatsapp_number text NOT NULL DEFAULT '',
          contact_phone text NOT NULL DEFAULT '',
          contact_email text NOT NULL DEFAULT '',
          city text NOT NULL DEFAULT 'الدار البيضاء',
          hero_title text NOT NULL DEFAULT '',
          hero_subtitle text NOT NULL DEFAULT '',
          hero_badge text NOT NULL DEFAULT '',
          hero_image text NOT NULL DEFAULT '/assets/qevorin_hero.jpg',
          hero_cta_text text NOT NULL DEFAULT 'اكتشف المجموعة الآن',
          hero_secondary_text text NOT NULL DEFAULT 'تواصل عبر واتساب',
          free_shipping_threshold integer NOT NULL DEFAULT 0,
          admin_password_hash text NOT NULL DEFAULT 'admin123',
          social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
          order_security jsonb NOT NULL DEFAULT '{}'::jsonb,
          tracking_pixels jsonb NOT NULL DEFAULT '{}'::jsonb,
          faqs jsonb NOT NULL DEFAULT '[]'::jsonb,
          policies jsonb NOT NULL DEFAULT '{}'::jsonb,
          updated_at timestamp DEFAULT now()
        );
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS qevorin.categories (
          id text PRIMARY KEY,
          name text NOT NULL,
          slug text NOT NULL,
          count integer NOT NULL DEFAULT 0,
          sort_order integer NOT NULL DEFAULT 0
        );
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS qevorin.products (
          id text PRIMARY KEY,
          sku text NOT NULL,
          name text NOT NULL,
          subtitle text NOT NULL DEFAULT '',
          category text NOT NULL,
          categories jsonb NOT NULL DEFAULT '[]'::jsonb,
          price double precision NOT NULL,
          wholesale_price double precision NOT NULL DEFAULT 0,
          shipping_cost_per_order double precision NOT NULL DEFAULT 0,
          original_price double precision NOT NULL,
          discount_percent integer NOT NULL DEFAULT 0,
          rating double precision NOT NULL DEFAULT 5,
          review_count integer NOT NULL DEFAULT 0,
          stock integer NOT NULL DEFAULT 10,
          is_new boolean NOT NULL DEFAULT false,
          is_special_offer boolean NOT NULL DEFAULT false,
          is_published boolean NOT NULL DEFAULT true,
          colors jsonb NOT NULL DEFAULT '[]'::jsonb,
          images jsonb NOT NULL DEFAULT '[]'::jsonb,
          videos jsonb NOT NULL DEFAULT '[]'::jsonb,
          specs jsonb NOT NULL DEFAULT '{}'::jsonb,
          box_contents jsonb NOT NULL DEFAULT '[]'::jsonb,
          description text NOT NULL DEFAULT '',
          features jsonb NOT NULL DEFAULT '[]'::jsonb,
          tiered_pricing jsonb,
          sort_order integer NOT NULL DEFAULT 0,
          created_at timestamp DEFAULT now()
        );
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS qevorin.orders (
          id text PRIMARY KEY,
          order_number text NOT NULL UNIQUE,
          date text NOT NULL,
          customer_name text NOT NULL,
          phone text NOT NULL,
          city text NOT NULL,
          address text NOT NULL,
          notes text NOT NULL DEFAULT '',
          items jsonb NOT NULL DEFAULT '[]'::jsonb,
          subtotal double precision NOT NULL,
          shipping_fee double precision NOT NULL DEFAULT 0,
          total_amount double precision NOT NULL,
          payment_method text NOT NULL DEFAULT 'COD (الدفع عند الاستلام)',
          status text NOT NULL DEFAULT 'جديد',
          admin_notes text NOT NULL DEFAULT '',
          history jsonb NOT NULL DEFAULT '[]'::jsonb,
          whatsapp_sent boolean NOT NULL DEFAULT false,
          whatsapp_sent_date text,
          confirmed_at text,
          customer_action text NOT NULL DEFAULT 'pending',
          client_ip text,
          created_at timestamp DEFAULT now()
        );
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS qevorin.reviews (
          id text PRIMARY KEY,
          product_id text NOT NULL,
          author text NOT NULL,
          city text NOT NULL DEFAULT 'المغرب',
          rating integer NOT NULL DEFAULT 5,
          date text NOT NULL,
          comment text NOT NULL,
          is_verified boolean NOT NULL DEFAULT true,
          is_approved boolean NOT NULL DEFAULT true,
          customer_photo text,
          created_at timestamp DEFAULT now()
        );
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS qevorin.deleted_orders (
          id text PRIMARY KEY,
          deleted_at timestamp DEFAULT now()
        );
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS qevorin.security_logs (
          id text PRIMARY KEY,
          time text NOT NULL,
          reason_type text NOT NULL,
          reason_message text NOT NULL,
          customer_name text,
          phone text,
          city text,
          ip text,
          created_at timestamp DEFAULT now()
        );
      `);
    }

    if (!row.has_media_assets) {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS qevorin.media_assets (
          filename text PRIMARY KEY,
          mime_type text NOT NULL,
          data_base64 text NOT NULL,
          size integer NOT NULL DEFAULT 0,
          created_at timestamp DEFAULT now()
        );
      `);
    }

    if (!row.has_media_chunks) {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS qevorin.media_chunks (
          id text PRIMARY KEY,
          upload_id text NOT NULL,
          chunk_index integer NOT NULL,
          data_base64 text NOT NULL,
          created_at timestamp DEFAULT now()
        );
      `);
    }
  } catch (err: any) {
    // Non-owner roles in managed Cloud SQL disallow runtime DDL; schema is managed via drizzle-kit
    const code = err?.code || err?.cause?.code;
    if (code === '42501') {
      console.warn('Skipping runtime DDL due to restricted DB role privileges.');
    } else {
      markDatabaseUnavailable(err);
    }
  }

  schemaEnsured = true;
}

let hasPublicCatalogCache: boolean | null = null;

async function hasPublicCatalogTables(): Promise<boolean> {
  if (!isDatabaseAvailable()) return false;
  if (hasPublicCatalogCache !== null) return hasPublicCatalogCache;
  try {
    const res = await db.execute(sql`
      SELECT
        to_regclass('public.products') IS NOT NULL AS has_pub_products,
        to_regclass('public.categories') IS NOT NULL AS has_pub_categories
    `);
    const row = (res as any)?.rows?.[0] || {};
    hasPublicCatalogCache = Boolean(row.has_pub_products && row.has_pub_categories);
  } catch {
    hasPublicCatalogCache = false;
  }
  return hasPublicCatalogCache;
}

async function ensureProductVideosTable(pool: NonNullable<ReturnType<typeof createPool>>): Promise<void> {
  await pool.query('CREATE SCHEMA IF NOT EXISTS qevorin');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS qevorin.product_videos (
      product_id text PRIMARY KEY,
      videos jsonb NOT NULL DEFAULT '[]'::jsonb,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

function normalizeDbVideos(raw: unknown): WatchVideo[] {
  let list: unknown = raw;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((v: any) => v && typeof v.url === 'string' && v.url.trim().length > 0)
    .map((v: any) => ({
      title: String(v.title || '').trim(),
      url: String(v.url).trim(),
      poster: String(v.poster || ''),
      ...(v.duration ? { duration: String(v.duration) } : {}),
      ...(v.aspect === '9:16' || v.aspect === '16:9' ? { aspect: v.aspect } : {}),
    }));
}

async function ensureProductMetaTable(pool: NonNullable<ReturnType<typeof createPool>>): Promise<void> {
  await pool.query('CREATE SCHEMA IF NOT EXISTS qevorin');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS qevorin.product_meta (
      product_id text PRIMARY KEY,
      colors jsonb,
      tiered_pricing jsonb,
      features jsonb,
      stock integer,
      wholesale_price double precision,
      shipping_cost_per_order double precision,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

function parseJsonMaybe<T>(raw: unknown): T | undefined {
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }
  return raw as T;
}

async function saveProductMeta(
  pool: NonNullable<ReturnType<typeof createPool>>,
  product: Product
): Promise<void> {
  await ensureProductMetaTable(pool);
  const colors = Array.isArray(product.colors)
    ? product.colors.filter((c) => c && String(c.name || '').trim() !== '')
    : [];
  const features = Array.isArray(product.features)
    ? product.features.map((f) => String(f || '').trim()).filter(Boolean)
    : [];
  const stock = Number.isFinite(Number(product.stock))
    ? Math.max(0, Math.floor(Number(product.stock)))
    : 25;
  const wholesalePrice = Number.isFinite(Number(product.wholesalePrice))
    ? Math.max(0, Number(product.wholesalePrice))
    : 0;
  const shippingCostPerOrder = Number.isFinite(Number(product.shippingCostPerOrder))
    ? Math.max(0, Number(product.shippingCostPerOrder))
    : 0;
  const tieredPricingJson = product.tieredPricing
    ? JSON.stringify(product.tieredPricing)
    : null;

  await pool.query(
    `INSERT INTO qevorin.product_meta (
      product_id, colors, tiered_pricing, features, stock, wholesale_price, shipping_cost_per_order, updated_at
    ) VALUES ($1, $2::jsonb, $3::jsonb, $4::jsonb, $5, $6, $7, now())
    ON CONFLICT (product_id) DO UPDATE SET
      colors = EXCLUDED.colors,
      tiered_pricing = EXCLUDED.tiered_pricing,
      features = EXCLUDED.features,
      stock = EXCLUDED.stock,
      wholesale_price = EXCLUDED.wholesale_price,
      shipping_cost_per_order = EXCLUDED.shipping_cost_per_order,
      updated_at = now()`,
    [
      product.id,
      JSON.stringify(colors),
      tieredPricingJson,
      JSON.stringify(features),
      stock,
      wholesalePrice,
      shippingCostPerOrder,
    ]
  );
}

async function fetchPublicCatalogFromDb(): Promise<{
  categories: Category[];
  products: Product[];
} | null> {
  const pool = createPool();
  if (!pool) return null;

  const [catRes, prodRes, varCheckRes] = await Promise.all([
    pool.query('SELECT id, name, name_fr, slug, icon, description, description_fr, product_count FROM public.categories ORDER BY created_at ASC'),
    pool.query('SELECT id, title, title_fr, slug, description, description_fr, category_id, category_name, category_name_fr, price, compare_at_price, images, video_url, badge, rating, review_count, is_published, created_at FROM public.products ORDER BY created_at DESC'),
    pool.query("SELECT to_regclass('public.product_variants') IS NOT NULL AS has_variants, to_regclass('public.product_specifications') IS NOT NULL AS has_specs, to_regclass('qevorin.product_videos') IS NOT NULL AS has_product_videos, to_regclass('qevorin.product_meta') IS NOT NULL AS has_product_meta"),
  ]);

  const { has_variants, has_specs, has_product_videos, has_product_meta } = varCheckRes.rows[0] || {};
  const [varRes, specRes, videosRes, metaRes] = await Promise.all([
    has_variants
      ? pool.query('SELECT id, product_id, name, name_fr, sku, price, compare_at_price, color_hex, size FROM public.product_variants ORDER BY created_at ASC')
      : Promise.resolve({ rows: [] as any[] }),
    has_specs
      ? pool.query('SELECT id, product_id, spec_key, spec_value, spec_key_fr, spec_value_fr FROM public.product_specifications ORDER BY id ASC')
      : Promise.resolve({ rows: [] as any[] }),
    has_product_videos
      ? pool.query('SELECT product_id, videos FROM qevorin.product_videos')
      : Promise.resolve({ rows: [] as any[] }),
    has_product_meta
      ? pool.query('SELECT product_id, colors, tiered_pricing, features, stock, wholesale_price, shipping_cost_per_order FROM qevorin.product_meta')
      : Promise.resolve({ rows: [] as any[] }),
  ]);

  const variantsByProduct = new Map<string, any[]>();
  for (const v of varRes.rows) {
    const list = variantsByProduct.get(v.product_id) || [];
    list.push(v);
    variantsByProduct.set(v.product_id, list);
  }

  const specsByProduct = new Map<string, any[]>();
  for (const sp of specRes.rows) {
    const list = specsByProduct.get(sp.product_id) || [];
    list.push(sp);
    specsByProduct.set(sp.product_id, list);
  }

  const videosByProduct = new Map<string, WatchVideo[]>();
  for (const vr of videosRes.rows) {
    videosByProduct.set(String(vr.product_id), normalizeDbVideos(vr.videos));
  }

  const metaByProduct = new Map<string, any>();
  for (const mr of metaRes.rows) {
    metaByProduct.set(String(mr.product_id), mr);
  }

  const mappedProducts: Product[] = prodRes.rows.map((row: any, idx: number) => {
    const images: string[] = Array.isArray(row.images) ? row.images.filter(Boolean) : [];
    const price = Number(row.price) || 0;
    const originalPrice = Number(row.compare_at_price) || price;
    const discountPercent =
      originalPrice > price && originalPrice > 0
        ? Math.round(((originalPrice - price) / originalPrice) * 100)
        : 0;
    const prodVariants = variantsByProduct.get(row.id) || [];
    const prodSpecs = specsByProduct.get(row.id) || [];
    const categoryId = String(row.category_id || 'electronics');

    const prodMeta = metaByProduct.get(String(row.id));
    const metaColors = parseJsonMaybe<any[]>(prodMeta?.colors);
    const metaFeatures = parseJsonMaybe<string[]>(prodMeta?.features);
    const metaTieredPricing = parseJsonMaybe<any>(prodMeta?.tiered_pricing);

    const colors = Array.isArray(metaColors)
      ? metaColors
          .filter((c: any) => c && String(c.name || '').trim() !== '')
          .map((c: any) => ({
            name: String(c.name).trim(),
            code: String(c.code || '#18181b'),
            accent: String(c.accent || c.code || '#c5a869'),
            imageIndex:
              typeof c.imageIndex === 'number' && Number.isFinite(c.imageIndex)
                ? Math.max(0, Math.min(c.imageIndex, Math.max(0, images.length - 1)))
                : 0,
          }))
      : prodVariants.map((v: any, vIdx: number) => ({
          name: String(v.name || v.name_fr || `خيار ${vIdx + 1}`),
          code: String(v.color_hex || '#18181b'),
          accent: String(v.color_hex || '#c5a869'),
          imageIndex: Math.min(vIdx, Math.max(0, images.length - 1)),
        }));

    const specMap: Record<string, string> = {
      brand: 'Qevorin',
      model: String(row.title || ''),
      movement: '',
      caseMaterial: '',
      strapMaterial: '',
      dialColor: '',
      caseDiameter: '',
      caseThickness: '',
      glass: '',
      clasp: '',
      waterResistance: '',
      battery: '',
      warranty: 'ضمان رسمي لمدة سنة كاملة',
    };
    const specFeatures: string[] = [];
    for (const sp of prodSpecs) {
      const k = String(sp.spec_key || '').trim();
      const v = String(sp.spec_value || '').trim();
      if (k && v) {
        specFeatures.push(`${k}: ${v}`);
      }
      if (k.includes('بطارية') || k.toLowerCase().includes('battery')) specMap.battery = v;
      else if (k.includes('شاشة') || k.toLowerCase().includes('screen') || k.toLowerCase().includes('display')) specMap.glass = v;
      else if (k.includes('مادة') || k.includes('هيكل') || k.toLowerCase().includes('material')) specMap.caseMaterial = v;
      else if (k.includes('مقاس') || k.includes('حجم')) specMap.caseDiameter = v;
      else if (k.includes('ماء') || k.toLowerCase().includes('water')) specMap.waterResistance = v;
    }

    const features = Array.isArray(metaFeatures)
      ? metaFeatures.map((f) => String(f || '').trim()).filter(Boolean)
      : specFeatures;

    return {
      id: String(row.id),
      sku: String(prodVariants[0]?.sku || row.slug || `QEV-${idx + 1}`),
      name: String(row.title || 'منتج'),
      subtitle: String(row.title_fr || row.category_name || ''),
      category: categoryId,
      categories: [categoryId],
      price,
      wholesalePrice:
        prodMeta?.wholesale_price !== null && prodMeta?.wholesale_price !== undefined
          ? Number(prodMeta.wholesale_price) || 0
          : 0,
      shippingCostPerOrder:
        prodMeta?.shipping_cost_per_order !== null && prodMeta?.shipping_cost_per_order !== undefined
          ? Number(prodMeta.shipping_cost_per_order) || 0
          : 0,
      originalPrice,
      discountPercent,
      rating: Number(row.rating) || 5,
      reviewCount: Number(row.review_count) || 0,
      stock:
        prodMeta?.stock !== null && prodMeta?.stock !== undefined
          ? Math.max(0, Math.floor(Number(prodMeta.stock) || 0))
          : 25,
      isNew: row.badge === 'new',
      isSpecialOffer: row.badge === 'bestseller' || discountPercent > 0,
      isPublished: row.is_published !== false,
      colors,
      images,
      videos: videosByProduct.has(String(row.id))
        ? (videosByProduct.get(String(row.id)) || []).map((v) => ({
            ...v,
            title: v.title || String(row.title || ''),
            poster: v.poster || images[0] || '',
          }))
        : row.video_url
          ? [{ title: String(row.title || ''), url: String(row.video_url), poster: images[0] || '' }]
          : [],
      specs: specMap as any,
      boxContents: ['المنتج الأصلي في العلبة', 'دليل الاستخدام', 'بطاقة الضمان الرسمية'],
      description: String(row.description || ''),
      features,
      ...(metaTieredPricing && typeof metaTieredPricing === 'object'
        ? { tieredPricing: metaTieredPricing }
        : {}),
    };
  });

  const publishedProducts = mappedProducts.filter((p) => p.isPublished);
  const mappedCategories: Category[] = [
    {
      id: 'all',
      name: 'جميع المنتجات',
      nameFr: 'Tous les produits',
      slug: 'all',
      count: publishedProducts.length,
    },
    ...catRes.rows.map((c: any) => {
      const catId = String(c.id);
      const count = publishedProducts.filter(
        (p) => p.category === catId || (Array.isArray(p.categories) && p.categories.includes(catId))
      ).length;
      return {
        id: catId,
        name: String(c.name || catId),
        nameFr: c.name_fr ? String(c.name_fr) : undefined,
        slug: String(c.slug || catId),
        icon: c.icon ? String(c.icon) : undefined,
        description: c.description ? String(c.description) : undefined,
        descriptionFr: c.description_fr ? String(c.description_fr) : undefined,
        count,
      };
    }),
  ];

  return {
    categories: mappedCategories,
    products: mappedProducts,
  };
}

// Initialize store_settings only if empty (no automatic watch/bracelet product seeding)
async function seedDatabaseIfEmpty(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }
  seedPromise = (async () => {
    try {
      await ensureDatabaseSchema();

      const [settingsCountRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(storeSettingsTable);

      if ((settingsCountRow?.count || 0) > 0) {
        return;
      }

      let s: any = {};
      const seedFilePath = resolveSeedFile();
      if (fs.existsSync(seedFilePath)) {
        try {
          const json = JSON.parse(fs.readFileSync(seedFilePath, 'utf-8'));
          s = json.settings || {};
        } catch {
          // ignore
        }
      }

      await db
        .insert(storeSettingsTable)
        .values({
          id: 1,
          storeName: 'Qevorin',
          tagline: s.tagline || 'متجر إكسسوارات السيارات ومستلزمات المنزل والإلكترونيات',
          announcementText: s.announcementText || 'توصيل مجاني لجميع أنحاء المغرب 🇲🇦 والدفع عند الاستلام',
          currency: s.currency || 'MAD',
          whatsappNumber: s.whatsappNumber || '',
          contactPhone: s.contactPhone || '',
          contactEmail: s.contactEmail || 'contact@qevorin.ma',
          city: s.city || 'الدار البيضاء، المغرب',
          heroTitle: s.heroTitle || '',
          heroSubtitle: s.heroSubtitle || '',
          heroBadge: s.heroBadge || '',
          heroImage: s.heroImage || '/assets/qevorin_hero.jpg',
          heroCtaText: s.heroCtaText || 'اكتشف المجموعة الآن',
          heroSecondaryText: s.heroSecondaryText || 'تواصل عبر واتساب',
          freeShippingThreshold: Number(s.freeShippingThreshold) || 0,
          adminPasswordHash: s.adminPasswordHash || 'admin123',
          socialLinks: s.socialLinks || {},
          orderSecurity: { ...DEFAULT_ORDER_SECURITY, ...(s.orderSecurity || {}) },
          trackingPixels: { ...DEFAULT_TRACKING_PIXELS, ...(s.trackingPixels || {}) },
          faqs: Array.isArray(s.faqs) ? s.faqs : [],
          policies: s.policies || {},
        })
        .onConflictDoNothing();
    } catch (error) {
      seedPromise = null;
      console.error('Database settings init failed:', error);
      throw new Error('Failed to initialize store database.', { cause: error });
    }
  })();

  return seedPromise;
}

export async function getStoreSnapshot(): Promise<StoreDatabaseSnapshot> {
  if (!isDatabaseAvailable()) {
    return buildMemorySnapshotFromSeed();
  }
  const usePublicCatalog = await hasPublicCatalogTables();
  if (
    !IS_SERVERLESS &&
    cachedSnapshot &&
    (!usePublicCatalog || Date.now() - cachedSnapshotAt < PUBLIC_CATALOG_CACHE_TTL_MS)
  ) {
    return cachedSnapshot;
  }
  try {
    await seedDatabaseIfEmpty();
    if (!isDatabaseAvailable()) {
      return buildMemorySnapshotFromSeed();
    }

    const [
      settingsRows,
      categoryRows,
      productRows,
      orderRows,
      reviewRows,
      deletedRows,
      secRows,
      publicCatalog,
    ] = await Promise.all([
      db.select().from(storeSettingsTable).where(eq(storeSettingsTable.id, 1)),
      usePublicCatalog
        ? Promise.resolve([])
        : db.select().from(categoriesTable).orderBy(asc(categoriesTable.sortOrder)),
      usePublicCatalog
        ? Promise.resolve([])
        : db.select().from(productsTable).orderBy(asc(productsTable.sortOrder), desc(productsTable.createdAt)),
      db.select().from(ordersTable).orderBy(desc(ordersTable.date)),
      db.select().from(reviewsTable).orderBy(desc(reviewsTable.createdAt)),
      db.select().from(deletedOrdersTable),
      db.select().from(securityLogsTable).orderBy(desc(securityLogsTable.time)).limit(150),
      usePublicCatalog ? fetchPublicCatalogFromDb() : Promise.resolve(null),
    ]);

    const deletedSet = new Set(deletedRows.map((d) => d.id));
    const cleanOrders = orderRows
      .filter((o) => !deletedSet.has(o.id) && !deletedSet.has(o.orderNumber))
      .map(mapOrderRow);

    const mappedProducts = publicCatalog
      ? publicCatalog.products
      : productRows.map(mapProductRow);

    const mappedCategories = publicCatalog
      ? publicCatalog.categories
      : categoryRows.map((c) => {
          if (c.id === 'all' || c.slug === 'all') {
            return {
              id: c.id,
              name: c.name,
              slug: c.slug,
              count: mappedProducts.filter((p) => p.isPublished).length,
            };
          }
          const computedCount = mappedProducts.filter(
            (p) =>
              p.isPublished &&
              (p.category === c.id ||
                (Array.isArray(p.categories) && p.categories.includes(c.id)))
          ).length;
          return {
            id: c.id,
            name: c.name,
            slug: c.slug,
            count: computedCount,
          };
        });

    const snapshot: StoreDatabaseSnapshot = {
      settings: buildSettingsObject(settingsRows[0]),
      categories: mappedCategories,
      products: mappedProducts,
      orders: cleanOrders,
      reviews: reviewRows.map(mapReviewRow),
      securityLogs: secRows.map((l) => ({
        id: l.id,
        time: l.time,
        reasonType: l.reasonType as any,
        reasonMessage: l.reasonMessage,
        customerName: l.customerName || undefined,
        phone: l.phone || undefined,
        city: l.city || undefined,
        ip: l.ip || undefined,
      })),
      deletedOrderIds: Array.from(deletedSet),
    };

    if (!IS_SERVERLESS) {
      cachedSnapshot = snapshot;
      cachedSnapshotAt = Date.now();
    }

    return snapshot;
  } catch (error) {
    markDatabaseUnavailable(error);
    return buildMemorySnapshotFromSeed();
  }
}

export async function insertSecurityLogDb(entry: SecurityBlockLog): Promise<void> {
  if (!isDatabaseAvailable()) {
    const snap = buildMemorySnapshotFromSeed();
    snap.securityLogs = [entry, ...(snap.securityLogs || [])].slice(0, 150);
    return;
  }
  try {
    await db.insert(securityLogsTable).values({
      id: entry.id,
      time: entry.time,
      reasonType: entry.reasonType,
      reasonMessage: entry.reasonMessage,
      customerName: entry.customerName || null,
      phone: entry.phone || null,
      city: entry.city || null,
      ip: entry.ip || null,
    });
    if (cachedSnapshot) {
      cachedSnapshot.securityLogs = [entry, ...(cachedSnapshot.securityLogs || [])].slice(0, 150);
    }
  } catch (error) {
    console.error('Failed to insert security log:', error);
  }
}

export async function clearSecurityLogsDb(): Promise<void> {
  if (!isDatabaseAvailable()) {
    const snap = buildMemorySnapshotFromSeed();
    snap.securityLogs = [];
    return;
  }
  try {
    await db.delete(securityLogsTable);
    if (cachedSnapshot) {
      cachedSnapshot.securityLogs = [];
    }
  } catch (error) {
    markDatabaseUnavailable(error);
    const snap = buildMemorySnapshotFromSeed();
    snap.securityLogs = [];
  }
}

export async function createOrderDb(
  newOrder: Order & { clientIp?: string },
  stockUpdates: Array<{ id: string; stock: number }>
): Promise<Order> {
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    const normalizedOrder = {
      ...newOrder,
      city: normalizeMoroccanCityName(newOrder.city),
    };
    snap.orders = [normalizedOrder, ...(snap.orders || []).filter((o) => o.id !== newOrder.id)];
    if (stockUpdates.length > 0) {
      const stockMap = new Map(stockUpdates.map((u) => [u.id, u.stock]));
      snap.products = snap.products.map((p) =>
        stockMap.has(p.id) ? { ...p, stock: stockMap.get(p.id)! } : p
      );
    }
    bumpStoreCacheVersion();
    return newOrder;
  };

  if (!isDatabaseAvailable()) {
    return applyMemory();
  }
  try {
    await db.insert(ordersTable).values({
      id: newOrder.id,
      orderNumber: newOrder.orderNumber,
      date: newOrder.date,
      customerName: newOrder.customerName,
      phone: newOrder.phone,
      city: newOrder.city,
      address: newOrder.address,
      notes: newOrder.notes || '',
      items: newOrder.items,
      subtotal: newOrder.subtotal,
      shippingFee: newOrder.shippingFee,
      totalAmount: newOrder.totalAmount,
      paymentMethod: newOrder.paymentMethod,
      status: newOrder.status,
      adminNotes: newOrder.adminNotes || '',
      history: newOrder.history,
      whatsappSent: Boolean(newOrder.whatsappSent),
      whatsappSentDate: newOrder.whatsappSentDate || null,
      confirmedAt: newOrder.confirmedAt || null,
      customerAction: newOrder.customerAction || 'pending',
      clientIp: newOrder.clientIp || null,
    });

    if (stockUpdates.length > 0) {
      await Promise.all(
        stockUpdates.map((upd) =>
          db
            .update(productsTable)
            .set({ stock: upd.stock })
            .where(eq(productsTable.id, upd.id))
        )
      );
    }

    if (cachedSnapshot) {
      const normalizedOrder = {
        ...newOrder,
        city: normalizeMoroccanCityName(newOrder.city),
      };
      cachedSnapshot.orders = [
        normalizedOrder,
        ...(cachedSnapshot.orders || []).filter((o) => o.id !== newOrder.id),
      ];
      if (stockUpdates.length > 0) {
        const stockMap = new Map(stockUpdates.map((u) => [u.id, u.stock]));
        cachedSnapshot.products = cachedSnapshot.products.map((p) =>
          stockMap.has(p.id) ? { ...p, stock: stockMap.get(p.id)! } : p
        );
      }
    }
    bumpStoreCacheVersion();
    return newOrder;
  } catch (error) {
    markDatabaseUnavailable(error);
    return applyMemory();
  }
}

export async function updateOrderDb(order: Order & { clientIp?: string }): Promise<Order> {
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    const normalizedOrder = {
      ...order,
      city: normalizeMoroccanCityName(order.city),
    };
    snap.orders = (snap.orders || []).map((o) =>
      o.id === order.id ? normalizedOrder : o
    );
    bumpStoreCacheVersion();
    return order;
  };
  if (!isDatabaseAvailable()) {
    return applyMemory();
  }
  try {
    await db
      .update(ordersTable)
      .set({
        customerName: order.customerName,
        phone: order.phone,
        city: order.city,
        address: order.address,
        notes: order.notes || '',
        items: order.items,
        subtotal: order.subtotal,
        shippingFee: order.shippingFee,
        totalAmount: order.totalAmount,
        status: order.status,
        adminNotes: order.adminNotes || '',
        history: order.history,
        whatsappSent: Boolean(order.whatsappSent),
        whatsappSentDate: order.whatsappSentDate || null,
        confirmedAt: order.confirmedAt || null,
        customerAction: order.customerAction || 'pending',
      })
      .where(eq(ordersTable.id, order.id));

    if (cachedSnapshot) {
      const normalizedOrder = {
        ...order,
        city: normalizeMoroccanCityName(order.city),
      };
      cachedSnapshot.orders = (cachedSnapshot.orders || []).map((o) =>
        o.id === order.id ? normalizedOrder : o
      );
    }
    bumpStoreCacheVersion();
    return order;
  } catch (error) {
    markDatabaseUnavailable(error);
    return applyMemory();
  }
}

export async function deleteOrderDb(idOrNumber: string, matchedOrder?: Order): Promise<void> {
  const idsToBlacklist = [idOrNumber];
  if (matchedOrder?.id && !idsToBlacklist.includes(matchedOrder.id)) idsToBlacklist.push(matchedOrder.id);
  if (matchedOrder?.orderNumber && !idsToBlacklist.includes(matchedOrder.orderNumber)) {
    idsToBlacklist.push(matchedOrder.orderNumber);
  }
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    const delSet = new Set(idsToBlacklist);
    snap.deletedOrderIds = Array.from(
      new Set([...(snap.deletedOrderIds || []), ...idsToBlacklist])
    );
    snap.orders = (snap.orders || []).filter(
      (o) => !delSet.has(o.id) && !delSet.has(o.orderNumber)
    );
    bumpStoreCacheVersion();
  };
  if (!isDatabaseAvailable()) {
    applyMemory();
    return;
  }
  try {
    await db
      .insert(deletedOrdersTable)
      .values(idsToBlacklist.map((id) => ({ id })))
      .onConflictDoNothing();

    if (matchedOrder) {
      await db.delete(ordersTable).where(eq(ordersTable.id, matchedOrder.id));
    } else {
      await Promise.all([
        db.delete(ordersTable).where(inArray(ordersTable.id, idsToBlacklist)),
        db.delete(ordersTable).where(inArray(ordersTable.orderNumber, idsToBlacklist)),
      ]);
    }

    if (cachedSnapshot) {
      const delSet = new Set(idsToBlacklist);
      cachedSnapshot.deletedOrderIds = Array.from(
        new Set([...(cachedSnapshot.deletedOrderIds || []), ...idsToBlacklist])
      );
      cachedSnapshot.orders = (cachedSnapshot.orders || []).filter(
        (o) => !delSet.has(o.id) && !delSet.has(o.orderNumber)
      );
    }
    bumpStoreCacheVersion();
  } catch (error) {
    markDatabaseUnavailable(error);
    applyMemory();
  }
}

export async function clearAllOrdersDb(existingOrders: Order[]): Promise<void> {
  const idsToBlacklist: string[] = [];
  for (const o of existingOrders) {
    if (o.id) idsToBlacklist.push(o.id);
    if (o.orderNumber) idsToBlacklist.push(o.orderNumber);
  }
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    snap.deletedOrderIds = Array.from(
      new Set([...(snap.deletedOrderIds || []), ...idsToBlacklist])
    );
    snap.orders = [];
    bumpStoreCacheVersion();
  };
  if (!isDatabaseAvailable()) {
    applyMemory();
    return;
  }
  try {
    if (idsToBlacklist.length > 0) {
      await db
        .insert(deletedOrdersTable)
        .values(Array.from(new Set(idsToBlacklist)).map((id) => ({ id })))
        .onConflictDoNothing();
    }
    await db.delete(ordersTable);
    if (cachedSnapshot) {
      cachedSnapshot.deletedOrderIds = Array.from(
        new Set([...(cachedSnapshot.deletedOrderIds || []), ...idsToBlacklist])
      );
      cachedSnapshot.orders = [];
    }
    bumpStoreCacheVersion();
  } catch (error) {
    markDatabaseUnavailable(error);
    applyMemory();
  }
}

export async function createProductDb(product: Product): Promise<Product> {
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    snap.products = [
      product,
      ...(snap.products || []).filter((p) => p.id !== product.id),
    ];
    recalculateSnapshotCategoryCounts(snap);
    bumpStoreCacheVersion();
    return product;
  };
  if (!isDatabaseAvailable()) {
    return applyMemory();
  }
  try {
    if (await hasPublicCatalogTables()) {
      const pool = createPool();
      if (pool) {
        const slug = String(product.sku || product.id)
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '') || product.id;
        const catRes = await pool.query(
          'SELECT name, name_fr FROM public.categories WHERE id = $1 LIMIT 1',
          [product.category]
        );
        const catRow = catRes.rows[0];
        await pool.query(
          `INSERT INTO public.products (
            id, title, title_fr, slug, description, description_fr,
            category_id, category_name, category_name_fr,
            price, compare_at_price, images, video_url, badge, rating, review_count, is_published
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
          ON CONFLICT (id) DO UPDATE SET
            title = EXCLUDED.title,
            title_fr = EXCLUDED.title_fr,
            description = EXCLUDED.description,
            category_id = EXCLUDED.category_id,
            category_name = EXCLUDED.category_name,
            category_name_fr = EXCLUDED.category_name_fr,
            price = EXCLUDED.price,
            compare_at_price = EXCLUDED.compare_at_price,
            images = EXCLUDED.images,
            video_url = EXCLUDED.video_url,
            badge = EXCLUDED.badge,
            is_published = EXCLUDED.is_published,
            updated_at = now()`,
          [
            product.id,
            product.name,
            product.subtitle || product.name,
            slug,
            product.description || '',
            product.description || '',
            product.category,
            catRow?.name || product.category,
            catRow?.name_fr || product.category,
            Number(product.price) || 0,
            Number(product.originalPrice) || Number(product.price) || 0,
            Array.isArray(product.images) ? product.images : [],
            product.videos?.[0]?.url || null,
            product.isNew ? 'new' : product.isSpecialOffer ? 'bestseller' : null,
            Number(product.rating) || 5,
            Number(product.reviewCount) || 0,
            product.isPublished !== false,
          ]
        );
        await ensureProductVideosTable(pool);
        await pool.query(
          `INSERT INTO qevorin.product_videos (product_id, videos, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (product_id) DO UPDATE SET
             videos = EXCLUDED.videos,
             updated_at = now()`,
          [product.id, JSON.stringify(Array.isArray(product.videos) ? product.videos : [])]
        );
        await saveProductMeta(pool, product);
        invalidateStoreCache();
        return product;
      }
    }

    await db.insert(productsTable).values({
      id: product.id,
      sku: product.sku,
      name: product.name,
      subtitle: product.subtitle || '',
      category: product.category,
      categories: product.categories,
      price: product.price,
      wholesalePrice: product.wholesalePrice || 0,
      shippingCostPerOrder: product.shippingCostPerOrder || 0,
      originalPrice: product.originalPrice,
      discountPercent: product.discountPercent,
      rating: product.rating,
      reviewCount: product.reviewCount,
      stock: product.stock,
      isNew: product.isNew,
      isSpecialOffer: product.isSpecialOffer,
      isPublished: product.isPublished,
      colors: product.colors,
      images: product.images,
      videos: product.videos,
      specs: product.specs,
      boxContents: product.boxContents,
      description: product.description,
      features: product.features,
      tieredPricing: product.tieredPricing || null,
      sortOrder: -1,
    });
    if (cachedSnapshot) {
      cachedSnapshot.products = [
        product,
        ...(cachedSnapshot.products || []).filter((p) => p.id !== product.id),
      ];
      recalculateCachedCategoryCounts();
    }
    bumpStoreCacheVersion();
    return product;
  } catch (error) {
    markDatabaseUnavailable(error);
    return applyMemory();
  }
}

export async function updateProductDb(product: Product): Promise<Product> {
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    snap.products = (snap.products || []).map((p) =>
      p.id === product.id ? product : p
    );
    recalculateSnapshotCategoryCounts(snap);
    bumpStoreCacheVersion();
    return product;
  };
  if (!isDatabaseAvailable()) {
    return applyMemory();
  }
  try {
    if (await hasPublicCatalogTables()) {
      const pool = createPool();
      if (pool) {
        const catRes = await pool.query(
          'SELECT name, name_fr FROM public.categories WHERE id = $1 LIMIT 1',
          [product.category]
        );
        const catRow = catRes.rows[0];
        await pool.query(
          `UPDATE public.products SET
            title = $2,
            title_fr = $3,
            description = $4,
            category_id = $5,
            category_name = $6,
            category_name_fr = $7,
            price = $8,
            compare_at_price = $9,
            images = $10,
            video_url = $11,
            badge = $12,
            rating = $13,
            review_count = $14,
            is_published = $15,
            updated_at = now()
          WHERE id = $1`,
          [
            product.id,
            product.name,
            product.subtitle || product.name,
            product.description || '',
            product.category,
            catRow?.name || product.category,
            catRow?.name_fr || product.category,
            Number(product.price) || 0,
            Number(product.originalPrice) || Number(product.price) || 0,
            Array.isArray(product.images) ? product.images : [],
            product.videos?.[0]?.url || null,
            product.isNew ? 'new' : product.isSpecialOffer ? 'bestseller' : null,
            Number(product.rating) || 5,
            Number(product.reviewCount) || 0,
            product.isPublished !== false,
          ]
        );
        await ensureProductVideosTable(pool);
        await pool.query(
          `INSERT INTO qevorin.product_videos (product_id, videos, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (product_id) DO UPDATE SET
             videos = EXCLUDED.videos,
             updated_at = now()`,
          [product.id, JSON.stringify(Array.isArray(product.videos) ? product.videos : [])]
        );
        await saveProductMeta(pool, product);
        invalidateStoreCache();
        return product;
      }
    }

    await db
      .update(productsTable)
      .set({
        sku: product.sku,
        name: product.name,
        subtitle: product.subtitle || '',
        category: product.category,
        categories: product.categories,
        price: product.price,
        wholesalePrice: product.wholesalePrice || 0,
        shippingCostPerOrder: product.shippingCostPerOrder || 0,
        originalPrice: product.originalPrice,
        discountPercent: product.discountPercent,
        rating: product.rating,
        reviewCount: product.reviewCount,
        stock: product.stock,
        isNew: product.isNew,
        isSpecialOffer: product.isSpecialOffer,
        isPublished: product.isPublished,
        colors: product.colors,
        images: product.images,
        videos: product.videos,
        specs: product.specs,
        boxContents: product.boxContents,
        description: product.description,
        features: product.features,
        tieredPricing: product.tieredPricing || null,
      })
      .where(eq(productsTable.id, product.id));

    if (cachedSnapshot) {
      cachedSnapshot.products = (cachedSnapshot.products || []).map((p) =>
        p.id === product.id ? product : p
      );
      recalculateCachedCategoryCounts();
    }
    bumpStoreCacheVersion();
    return product;
  } catch (error) {
    markDatabaseUnavailable(error);
    return applyMemory();
  }
}

export async function deleteProductDb(id: string): Promise<boolean> {
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    const before = snap.products.length;
    snap.products = (snap.products || []).filter((p) => p.id !== id);
    recalculateSnapshotCategoryCounts(snap);
    bumpStoreCacheVersion();
    return snap.products.length < before;
  };
  if (!isDatabaseAvailable()) {
    return applyMemory();
  }
  try {
    if (await hasPublicCatalogTables()) {
      const pool = createPool();
      if (pool) {
        const res = await pool.query('DELETE FROM public.products WHERE id = $1 RETURNING id', [id]);
        invalidateStoreCache();
        return res.rows.length > 0;
      }
    }
    const res = await db.delete(productsTable).where(eq(productsTable.id, id)).returning();
    if (cachedSnapshot) {
      cachedSnapshot.products = (cachedSnapshot.products || []).filter((p) => p.id !== id);
      recalculateCachedCategoryCounts();
    }
    bumpStoreCacheVersion();
    return res.length > 0;
  } catch (error) {
    markDatabaseUnavailable(error);
    return applyMemory();
  }
}

export async function createReviewDb(
  review: Review,
  productRatingUpdate?: { productId: string; rating: number; reviewCount: number }
): Promise<Review> {
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    const normalizedReview = {
      ...review,
      city: normalizeMoroccanCityName(review.city || 'المغرب'),
    };
    snap.reviews = [normalizedReview, ...(snap.reviews || [])];
    if (productRatingUpdate) {
      snap.products = (snap.products || []).map((p) =>
        p.id === productRatingUpdate.productId
          ? {
              ...p,
              rating: productRatingUpdate.rating,
              reviewCount: productRatingUpdate.reviewCount,
            }
          : p
      );
    }
    bumpStoreCacheVersion();
    return review;
  };
  if (!isDatabaseAvailable()) {
    return applyMemory();
  }
  try {
    await db.insert(reviewsTable).values({
      id: review.id,
      productId: review.productId,
      author: review.author,
      city: review.city,
      rating: review.rating,
      date: review.date,
      comment: review.comment,
      isVerified: review.isVerified,
      isApproved: review.isApproved,
      customerPhoto: review.customerPhoto || null,
    });

    if (productRatingUpdate) {
      await db
        .update(productsTable)
        .set({
          rating: productRatingUpdate.rating,
          reviewCount: productRatingUpdate.reviewCount,
        })
        .where(eq(productsTable.id, productRatingUpdate.productId));
    }

    if (cachedSnapshot) {
      const normalizedReview = {
        ...review,
        city: normalizeMoroccanCityName(review.city || 'المغرب'),
      };
      cachedSnapshot.reviews = [normalizedReview, ...(cachedSnapshot.reviews || [])];
      if (productRatingUpdate) {
        cachedSnapshot.products = (cachedSnapshot.products || []).map((p) =>
          p.id === productRatingUpdate.productId
            ? {
                ...p,
                rating: productRatingUpdate.rating,
                reviewCount: productRatingUpdate.reviewCount,
              }
            : p
        );
      }
    }
    bumpStoreCacheVersion();
    return review;
  } catch (error) {
    markDatabaseUnavailable(error);
    return applyMemory();
  }
}

export async function updateReviewApprovalDb(id: string, isApproved: boolean): Promise<Review | null> {
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    let found: Review | null = null;
    snap.reviews = (snap.reviews || []).map((r) => {
      if (r.id === id) {
        found = { ...r, isApproved };
        return found;
      }
      return r;
    });
    bumpStoreCacheVersion();
    return found;
  };
  if (!isDatabaseAvailable()) {
    return applyMemory();
  }
  try {
    const updated = await db
      .update(reviewsTable)
      .set({ isApproved })
      .where(eq(reviewsTable.id, id))
      .returning();
    const mapped = updated[0] ? mapReviewRow(updated[0]) : null;
    if (cachedSnapshot && mapped) {
      cachedSnapshot.reviews = (cachedSnapshot.reviews || []).map((r) =>
        r.id === id ? mapped : r
      );
    }
    bumpStoreCacheVersion();
    return mapped;
  } catch (error) {
    markDatabaseUnavailable(error);
    return applyMemory();
  }
}

export async function deleteReviewDb(id: string): Promise<void> {
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    snap.reviews = (snap.reviews || []).filter((r) => r.id !== id);
    bumpStoreCacheVersion();
  };
  if (!isDatabaseAvailable()) {
    applyMemory();
    return;
  }
  try {
    await db.delete(reviewsTable).where(eq(reviewsTable.id, id));
    if (cachedSnapshot) {
      cachedSnapshot.reviews = (cachedSnapshot.reviews || []).filter((r) => r.id !== id);
    }
    bumpStoreCacheVersion();
  } catch (error) {
    markDatabaseUnavailable(error);
    applyMemory();
  }
}

export async function updateSettingsDb(merged: StoreSettings & { adminPasswordHash?: string }): Promise<void> {
  const persistedPromoCodes = Array.isArray(merged.promoCodes)
    ? merged.promoCodes
    : Array.isArray(merged.orderSecurity?.promoCodes)
    ? merged.orderSecurity.promoCodes
    : DEFAULT_PROMO_CODES;
  const persistedOrderSecurity: OrderSecuritySettings = {
    ...DEFAULT_ORDER_SECURITY,
    ...(merged.orderSecurity || {}),
    promoCodes: persistedPromoCodes,
  };
  const persistedTrackingPixels: TrackingPixelsSettings = {
    ...DEFAULT_TRACKING_PIXELS,
    ...(merged.trackingPixels || {}),
  };
  const persistedSocialLinks = merged.socialLinks || {};

  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    snap.settings = {
      ...snap.settings,
      ...merged,
      socialLinks: persistedSocialLinks,
      orderSecurity: persistedOrderSecurity,
      promoCodes: persistedPromoCodes,
      trackingPixels: persistedTrackingPixels,
    };
    bumpStoreCacheVersion();
  };

  if (!isDatabaseAvailable()) {
    applyMemory();
    return;
  }

  try {
    await db
      .insert(storeSettingsTable)
      .values({
        id: 1,
        storeName: merged.storeName,
        tagline: merged.tagline,
        announcementText: merged.announcementText,
        currency: merged.currency,
        whatsappNumber: merged.whatsappNumber,
        contactPhone: merged.contactPhone,
        contactEmail: merged.contactEmail,
        city: merged.city,
        heroTitle: merged.heroTitle,
        heroSubtitle: merged.heroSubtitle,
        heroBadge: merged.heroBadge,
        heroImage: merged.heroImage,
        heroCtaText: merged.heroCtaText,
        heroSecondaryText: merged.heroSecondaryText,
        freeShippingThreshold: Number(merged.freeShippingThreshold) || 0,
        adminPasswordHash: merged.adminPasswordHash || 'admin123',
        socialLinks: persistedSocialLinks,
        orderSecurity: persistedOrderSecurity,
        trackingPixels: persistedTrackingPixels,
        faqs: merged.faqs || [],
        policies: merged.policies || {
          privacy: '',
          terms: '',
          shipping: '',
          returns: '',
          warranty: '',
        },
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: storeSettingsTable.id,
        set: {
          storeName: merged.storeName,
          tagline: merged.tagline,
          announcementText: merged.announcementText,
          currency: merged.currency,
          whatsappNumber: merged.whatsappNumber,
          contactPhone: merged.contactPhone,
          contactEmail: merged.contactEmail,
          city: merged.city,
          heroTitle: merged.heroTitle,
          heroSubtitle: merged.heroSubtitle,
          heroBadge: merged.heroBadge,
          heroImage: merged.heroImage,
          heroCtaText: merged.heroCtaText,
          heroSecondaryText: merged.heroSecondaryText,
          freeShippingThreshold: Number(merged.freeShippingThreshold) || 0,
          adminPasswordHash: merged.adminPasswordHash || 'admin123',
          socialLinks: persistedSocialLinks,
          orderSecurity: persistedOrderSecurity,
          trackingPixels: persistedTrackingPixels,
          faqs: merged.faqs || [],
          policies: merged.policies || {
            privacy: '',
            terms: '',
            shipping: '',
            returns: '',
            warranty: '',
          },
          updatedAt: new Date(),
        },
      });
    if (cachedSnapshot) {
      cachedSnapshot.settings = {
        ...cachedSnapshot.settings,
        ...merged,
        socialLinks: persistedSocialLinks,
        orderSecurity: persistedOrderSecurity,
        promoCodes: persistedPromoCodes,
        trackingPixels: persistedTrackingPixels,
      };
    }
    bumpStoreCacheVersion();
  } catch (error) {
    markDatabaseUnavailable(error);
    applyMemory();
  }
}

export async function syncStoreDataDb(payload: {
  products?: Product[];
  categories?: Category[];
  settings?: StoreSettings & { adminPasswordHash?: string };
  orders?: Array<Order & { clientIp?: string }>;
}): Promise<void> {
  const applyMemory = () => {
    const snap = buildMemorySnapshotFromSeed();
    if (Array.isArray(payload.products) && payload.products.length > 0) {
      snap.products = payload.products;
    }
    if (Array.isArray(payload.categories) && payload.categories.length > 0) {
      snap.categories = payload.categories;
    }
    if (payload.settings) {
      snap.settings = { ...snap.settings, ...payload.settings };
    }
    if (Array.isArray(payload.orders)) {
      snap.orders = payload.orders;
    }
    recalculateSnapshotCategoryCounts(snap);
    bumpStoreCacheVersion();
  };

  if (!isDatabaseAvailable()) {
    applyMemory();
    return;
  }

  try {
    if (Array.isArray(payload.products) && payload.products.length > 0) {
      for (let idx = 0; idx < payload.products.length; idx++) {
        const p = payload.products[idx];
        await db
          .insert(productsTable)
          .values({
            id: p.id,
            sku: p.sku,
            name: p.name,
            subtitle: p.subtitle || '',
            category: p.category,
            categories: p.categories || [p.category],
            price: Number(p.price),
            wholesalePrice: Number(p.wholesalePrice || 0),
            shippingCostPerOrder: Number(p.shippingCostPerOrder || 0),
            originalPrice: Number(p.originalPrice),
            discountPercent: Number(p.discountPercent || 0),
            rating: Number(p.rating || 5),
            reviewCount: Number(p.reviewCount || 0),
            stock: Number(p.stock ?? 10),
            isNew: Boolean(p.isNew),
            isSpecialOffer: Boolean(p.isSpecialOffer),
            isPublished: p.isPublished !== undefined ? Boolean(p.isPublished) : true,
            colors: p.colors || [],
            images: p.images || [],
            videos: p.videos || [],
            specs: p.specs || ({} as any),
            boxContents: p.boxContents || [],
            description: p.description || '',
            features: p.features || [],
            tieredPricing: p.tieredPricing || null,
            sortOrder: idx,
          })
          .onConflictDoUpdate({
            target: productsTable.id,
            set: {
              sku: p.sku,
              name: p.name,
              subtitle: p.subtitle || '',
              category: p.category,
              categories: p.categories || [p.category],
              price: Number(p.price),
              wholesalePrice: Number(p.wholesalePrice || 0),
              shippingCostPerOrder: Number(p.shippingCostPerOrder || 0),
              originalPrice: Number(p.originalPrice),
              discountPercent: Number(p.discountPercent || 0),
              rating: Number(p.rating || 5),
              reviewCount: Number(p.reviewCount || 0),
              stock: Number(p.stock ?? 10),
              isNew: Boolean(p.isNew),
              isSpecialOffer: Boolean(p.isSpecialOffer),
              isPublished: p.isPublished !== undefined ? Boolean(p.isPublished) : true,
              colors: p.colors || [],
              images: p.images || [],
              videos: p.videos || [],
              specs: p.specs || ({} as any),
              boxContents: p.boxContents || [],
              description: p.description || '',
              features: p.features || [],
              tieredPricing: p.tieredPricing || null,
              sortOrder: idx,
            },
          });
      }
      if (cachedSnapshot) {
        cachedSnapshot.products = payload.products;
      }
    }

    if (Array.isArray(payload.categories) && payload.categories.length > 0) {
      for (let idx = 0; idx < payload.categories.length; idx++) {
        const c = payload.categories[idx];
        await db
          .insert(categoriesTable)
          .values({
            id: c.id,
            name: c.name,
            slug: c.slug,
            count: Number(c.count) || 0,
            sortOrder: idx,
          })
          .onConflictDoUpdate({
            target: categoriesTable.id,
            set: {
              name: c.name,
              slug: c.slug,
              count: Number(c.count) || 0,
              sortOrder: idx,
            },
          });
      }
      if (cachedSnapshot) {
        cachedSnapshot.categories = payload.categories;
      }
    }

    if (payload.settings) {
      await updateSettingsDb(payload.settings);
    }

    if (Array.isArray(payload.orders)) {
      for (const o of payload.orders) {
        await db
          .insert(ordersTable)
          .values({
            id: o.id,
            orderNumber: o.orderNumber,
            date: o.date,
            customerName: o.customerName,
            phone: o.phone,
            city: o.city,
            address: o.address,
            notes: o.notes || '',
            items: o.items,
            subtotal: Number(o.subtotal),
            shippingFee: Number(o.shippingFee || 0),
            totalAmount: Number(o.totalAmount),
            paymentMethod: o.paymentMethod || 'COD (الدفع عند الاستلام)',
            status: o.status,
            adminNotes: o.adminNotes || '',
            history: o.history || [],
            whatsappSent: Boolean(o.whatsappSent),
            whatsappSentDate: o.whatsappSentDate || null,
            confirmedAt: o.confirmedAt || null,
            customerAction: o.customerAction || 'pending',
            clientIp: o.clientIp || null,
          })
          .onConflictDoUpdate({
            target: ordersTable.id,
            set: {
              status: o.status,
              adminNotes: o.adminNotes || '',
              history: o.history || [],
              whatsappSent: Boolean(o.whatsappSent),
              whatsappSentDate: o.whatsappSentDate || null,
              confirmedAt: o.confirmedAt || null,
              customerAction: o.customerAction || 'pending',
            },
          });
      }
    }

    bumpStoreCacheVersion();
  } catch (error) {
    markDatabaseUnavailable(error);
    applyMemory();
  }
}

// ---------------- PERSISTENT POSTGRESQL MEDIA STORAGE ---------------- //

export async function saveMediaAssetDb(asset: {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<void> {
  if (!isDatabaseAvailable()) {
    memoryMediaAssets.set(asset.filename, {
      filename: asset.filename,
      mimeType: asset.mimeType,
      buffer: asset.buffer,
      size: asset.buffer.length,
      createdAt: new Date(),
    });
    return;
  }
  try {
    await ensureDatabaseSchema();
    const dataBase64 = asset.buffer.toString('base64');
    await db
      .insert(mediaAssetsTable)
      .values({
        filename: asset.filename,
        mimeType: asset.mimeType,
        dataBase64,
        size: asset.buffer.length,
      })
      .onConflictDoUpdate({
        target: mediaAssetsTable.filename,
        set: {
          mimeType: asset.mimeType,
          dataBase64,
          size: asset.buffer.length,
        },
      });
  } catch (error) {
    markDatabaseUnavailable(error);
    memoryMediaAssets.set(asset.filename, {
      filename: asset.filename,
      mimeType: asset.mimeType,
      buffer: asset.buffer,
      size: asset.buffer.length,
      createdAt: new Date(),
    });
  }
}

export async function getMediaAssetDb(filename: string): Promise<{
  filename: string;
  mimeType: string;
  buffer: Buffer;
  size: number;
} | null> {
  if (!isDatabaseAvailable()) {
    const found = memoryMediaAssets.get(filename);
    return found
      ? { filename: found.filename, mimeType: found.mimeType, buffer: found.buffer, size: found.size }
      : null;
  }
  try {
    await ensureDatabaseSchema();
    const rows = await db
      .select()
      .from(mediaAssetsTable)
      .where(eq(mediaAssetsTable.filename, filename))
      .limit(1);
    if (!rows[0]) return null;
    return {
      filename: rows[0].filename,
      mimeType: rows[0].mimeType,
      buffer: Buffer.from(rows[0].dataBase64, 'base64'),
      size: rows[0].size,
    };
  } catch (error) {
    markDatabaseUnavailable(error);
    const found = memoryMediaAssets.get(filename);
    return found
      ? { filename: found.filename, mimeType: found.mimeType, buffer: found.buffer, size: found.size }
      : null;
  }
}

export async function listMediaAssetsDb(): Promise<
  Array<{ name: string; url: string; size: number; createdAt: Date | null }>
> {
  if (!isDatabaseAvailable()) {
    return Array.from(memoryMediaAssets.values()).map((r) => ({
      name: r.filename,
      url: `/uploads/${r.filename}`,
      size: r.size,
      createdAt: r.createdAt,
    }));
  }
  try {
    await ensureDatabaseSchema();
    const rows = await db
      .select({
        filename: mediaAssetsTable.filename,
        size: mediaAssetsTable.size,
        createdAt: mediaAssetsTable.createdAt,
      })
      .from(mediaAssetsTable)
      .orderBy(desc(mediaAssetsTable.createdAt));

    return rows.map((r) => ({
      name: r.filename,
      url: `/uploads/${r.filename}`,
      size: r.size,
      createdAt: r.createdAt,
    }));
  } catch (error) {
    markDatabaseUnavailable(error);
    return Array.from(memoryMediaAssets.values()).map((r) => ({
      name: r.filename,
      url: `/uploads/${r.filename}`,
      size: r.size,
      createdAt: r.createdAt,
    }));
  }
}

export async function deleteMediaAssetDb(filename: string): Promise<boolean> {
  if (!isDatabaseAvailable()) {
    return memoryMediaAssets.delete(filename);
  }
  try {
    await ensureDatabaseSchema();
    const deleted = await db
      .delete(mediaAssetsTable)
      .where(eq(mediaAssetsTable.filename, filename))
      .returning({ filename: mediaAssetsTable.filename });
    return deleted.length > 0;
  } catch (error) {
    markDatabaseUnavailable(error);
    return memoryMediaAssets.delete(filename);
  }
}

export async function saveMediaChunkDb(
  uploadId: string,
  chunkIndex: number,
  buffer: Buffer
): Promise<void> {
  if (!isDatabaseAvailable()) {
    let map = memoryMediaChunks.get(uploadId);
    if (!map) {
      map = new Map<number, Buffer>();
      memoryMediaChunks.set(uploadId, map);
    }
    map.set(chunkIndex, buffer);
    return;
  }
  await ensureDatabaseSchema();
  const id = `${uploadId}:${chunkIndex}`;
  const dataBase64 = buffer.toString('base64');
  await db
    .insert(mediaChunksTable)
    .values({
      id,
      uploadId,
      chunkIndex,
      dataBase64,
    })
    .onConflictDoUpdate({
      target: mediaChunksTable.id,
      set: { dataBase64 },
    });
}

export async function assembleMediaChunksDb(
  uploadId: string,
  expectedTotalChunks?: number
): Promise<{ buffer: Buffer; receivedIndices: number[]; missingIndices: number[] }> {
  const validateAndBuild = (entries: Array<{ chunkIndex: number; buffer: Buffer }>) => {
    const sorted = [...entries].sort((a, b) => a.chunkIndex - b.chunkIndex);
    const receivedSet = new Set(sorted.map((e) => e.chunkIndex));
    const missingIndices: number[] = [];
    if (expectedTotalChunks && expectedTotalChunks > 0) {
      for (let i = 0; i < expectedTotalChunks; i++) {
        if (!receivedSet.has(i)) missingIndices.push(i);
      }
    }
    return {
      buffer: missingIndices.length === 0 ? Buffer.concat(sorted.map((e) => e.buffer)) : Buffer.alloc(0),
      receivedIndices: sorted.map((e) => e.chunkIndex),
      missingIndices,
    };
  };

  if (!isDatabaseAvailable()) {
    const map = memoryMediaChunks.get(uploadId);
    if (!map) {
      const missingIndices = expectedTotalChunks
        ? Array.from({ length: expectedTotalChunks }, (_, i) => i)
        : [];
      return { buffer: Buffer.alloc(0), receivedIndices: [], missingIndices };
    }
    const result = validateAndBuild(
      Array.from(map.entries()).map(([chunkIndex, buffer]) => ({ chunkIndex, buffer }))
    );
    if (result.missingIndices.length === 0) {
      memoryMediaChunks.delete(uploadId);
    }
    return result;
  }

  await ensureDatabaseSchema();
  const chunks = await db
    .select()
    .from(mediaChunksTable)
    .where(eq(mediaChunksTable.uploadId, uploadId))
    .orderBy(asc(mediaChunksTable.chunkIndex));

  const result = validateAndBuild(
    chunks.map((c) => ({
      chunkIndex: c.chunkIndex,
      buffer: Buffer.from(c.dataBase64, 'base64'),
    }))
  );
  if (result.missingIndices.length === 0) {
    await db.delete(mediaChunksTable).where(eq(mediaChunksTable.uploadId, uploadId));
  }
  return result;
}

