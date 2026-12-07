-- ============================================================
-- ZORVIQUE Storefront & Admin Console — Supabase SQL Schema
-- Run this entire script once in Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1. Hero Collections
create table if not exists public.store_collections (
  id text primary key,
  name text not null,
  hero_word text not null,
  tagline text not null default '',
  product_id text not null,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

-- 2. Hoodie Products
create table if not exists public.store_products (
  id text primary key,
  slug text not null,
  name text not null,
  hero_word text not null,
  category text not null,
  collection_id text,
  price_pkr integer not null check (price_pkr > 0),
  compare_at_pkr integer,
  gsm integer not null default 480,
  fabric_composition text not null default '100% Combed Pakistani Cotton Fleece',
  fit_label text not null default 'Boxy Dropped Shoulder',
  short_description text not null default '',
  editorial_note text not null default '',
  badge text,
  featured_in_hero boolean not null default false,
  is_new_arrival boolean not null default true,
  is_best_seller boolean not null default false,
  stock integer not null default 0 check (stock >= 0),
  sizes jsonb not null default '[]'::jsonb,
  specs jsonb not null default '{}'::jsonb,
  variants jsonb not null default '[]'::jsonb,
  images jsonb not null default '[]'::jsonb,
  videos jsonb not null default '[]'::jsonb,
  primary_image_url text,
  default_variant_id text,
  video_url text,
  recommendations jsonb not null default '{"betterDealEnabled":true,"similarProductsEnabled":true,"betterDealProductIds":[],"similarProductIds":[]}'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.store_products add column if not exists images jsonb not null default '[]'::jsonb;
alter table public.store_products add column if not exists videos jsonb not null default '[]'::jsonb;
alter table public.store_products add column if not exists primary_image_url text;
alter table public.store_products add column if not exists default_variant_id text;
alter table public.store_products add column if not exists recommendations jsonb not null default '{"betterDealEnabled":true,"similarProductsEnabled":true,"betterDealProductIds":[],"similarProductIds":[]}'::jsonb;

create index if not exists idx_store_products_collection on public.store_products (collection_id);
create index if not exists idx_store_products_sort on public.store_products (sort_order);

-- 2b. Normalized Product Variants, Images & Videos (Synced from Admin Catalog)
create table if not exists public.product_variants (
  id text primary key,
  product_id text not null references public.store_products(id) on delete cascade,
  color_name text not null,
  swatch_hex text not null default '#EDEBE4',
  secondary_hex text,
  sku text,
  stock integer not null default 0 check (stock >= 0),
  price_pkr integer,
  compare_at_pkr integer,
  primary_image_url text,
  images jsonb not null default '[]'::jsonb,
  video_url text,
  is_default boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_product_variants_product on public.product_variants (product_id, sort_order);

create table if not exists public.product_variant_sizes (
  id text primary key,
  product_id text not null references public.store_products(id) on delete cascade,
  variant_id text not null references public.product_variants(id) on delete cascade,
  size text not null,
  stock integer not null default 0 check (stock >= 0),
  available boolean not null default true,
  sku text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (variant_id, size)
);

create index if not exists idx_product_variant_sizes_variant on public.product_variant_sizes (variant_id, sort_order);
create index if not exists idx_product_variant_sizes_product on public.product_variant_sizes (product_id);

create table if not exists public.product_images (
  id text primary key,
  product_id text not null references public.store_products(id) on delete cascade,
  variant_id text references public.product_variants(id) on delete cascade,
  image_url text not null,
  is_primary boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_product_images_product on public.product_images (product_id, variant_id, sort_order);

create table if not exists public.product_videos (
  id text primary key,
  product_id text not null references public.store_products(id) on delete cascade,
  variant_id text references public.product_variants(id) on delete cascade,
  video_url text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.product_recommendations (
  id text primary key,
  product_id text not null references public.store_products(id) on delete cascade,
  recommended_product_id text not null references public.store_products(id) on delete cascade,
  section text not null check (section in ('better_deal', 'similar')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, section, recommended_product_id),
  check (product_id <> recommended_product_id)
);

create index if not exists idx_product_recommendations_lookup on public.product_recommendations (product_id, section, sort_order);

-- 3. Customer Orders (PKR)
create table if not exists public.store_orders (
  id text primary key,
  order_number text unique not null,
  created_at timestamptz not null default now(),
  status text not null default 'Pending',
  customer jsonb not null,
  items jsonb not null,
  subtotal_pkr integer not null default 0,
  discount_pkr integer,
  discount_pct integer,
  discount_type text,
  discounted_subtotal_pkr integer,
  threshold_min_subtotal_pkr integer,
  promo_code text,
  shipping_pkr integer not null default 0,
  total_pkr integer not null default 0,
  tracking_token text,
  cancelled_at timestamptz,
  cancelled_by text,
  cancellation_reason text,
  stock_restored boolean not null default false,
  status_history jsonb not null default '[]'::jsonb
);

alter table public.store_orders add column if not exists discount_pct integer;
alter table public.store_orders add column if not exists discount_type text;
alter table public.store_orders add column if not exists discounted_subtotal_pkr integer;
alter table public.store_orders add column if not exists threshold_min_subtotal_pkr integer;
alter table public.store_orders add column if not exists tracking_token text;
alter table public.store_orders add column if not exists cancelled_at timestamptz;
alter table public.store_orders add column if not exists cancelled_by text;
alter table public.store_orders add column if not exists cancellation_reason text;
alter table public.store_orders add column if not exists stock_restored boolean not null default false;
alter table public.store_orders add column if not exists status_history jsonb not null default '[]'::jsonb;

create index if not exists idx_store_orders_created_at on public.store_orders (created_at desc);
create index if not exists idx_store_orders_number on public.store_orders (order_number);

-- 3b. Order Status History Audit Log
create table if not exists public.order_status_history (
  id text primary key,
  order_id text not null references public.store_orders(id) on delete cascade,
  status text not null,
  actor text not null default 'system',
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_status_history_order on public.order_status_history (order_id, created_at);

-- 4. Storefront & Checkout Settings
create table if not exists public.store_settings (
  id text primary key default 'default',
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 5. Inner Circle Subscribers
create table if not exists public.store_subscribers (
  email text primary key,
  created_at timestamptz not null default now()
);

-- 6. Admin Auth Credential Hash (Server-only, protected by RLS)
create table if not exists public.store_admin_auth (
  id text primary key default 'primary',
  email text not null,
  salt text not null,
  password_hash text not null,
  updated_at timestamptz not null default now()
);

-- 7. Customer Accounts & Saved Wishlists (Server-only, protected by RLS)
create table if not exists public.customer_accounts (
  id text primary key,
  email text unique not null,
  full_name text not null,
  salt text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_customer_accounts_email on public.customer_accounts (email);

create table if not exists public.customer_wishlists (
  id text primary key,
  customer_id text not null references public.customer_accounts(id) on delete cascade,
  product_id text not null,
  variant_id text,
  size text,
  added_at timestamptz not null default now(),
  unique (customer_id, product_id)
);

create index if not exists idx_customer_wishlists_customer on public.customer_wishlists (customer_id, added_at desc);

-- 8. Verified Order Product Reviews (Public sees approved only)
create table if not exists public.product_reviews (
  id text primary key,
  order_id text not null references public.store_orders(id) on delete cascade,
  order_number text not null,
  product_id text not null,
  product_name text not null,
  variant_id text,
  color_name text,
  size text,
  customer_name text not null,
  rating integer not null check (rating between 1 and 5),
  comment text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  moderated_at timestamptz,
  unique (order_id, product_id)
);

create index if not exists idx_product_reviews_product_status on public.product_reviews (product_id, status, created_at desc);

-- ============================================================
-- Row Level Security (RLS)
-- ============================================================
alter table public.store_collections enable row level security;
alter table public.store_products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_variant_sizes enable row level security;
alter table public.product_images enable row level security;
alter table public.product_videos enable row level security;
alter table public.product_recommendations enable row level security;
alter table public.store_orders enable row level security;
alter table public.order_status_history enable row level security;
alter table public.store_settings enable row level security;
alter table public.store_subscribers enable row level security;
alter table public.store_admin_auth enable row level security;
alter table public.customer_accounts enable row level security;
alter table public.customer_wishlists enable row level security;
alter table public.product_reviews enable row level security;

-- Public read-only access for catalog & storefront settings
drop policy if exists "Public read store_collections" on public.store_collections;
create policy "Public read store_collections"
  on public.store_collections
  for select
  using (true);

drop policy if exists "Public read store_products" on public.store_products;
create policy "Public read store_products"
  on public.store_products
  for select
  using (true);

drop policy if exists "Public read product_variants" on public.product_variants;
create policy "Public read product_variants"
  on public.product_variants
  for select
  using (true);

drop policy if exists "Public read product_variant_sizes" on public.product_variant_sizes;
create policy "Public read product_variant_sizes"
  on public.product_variant_sizes
  for select
  using (true);

drop policy if exists "Public read product_images" on public.product_images;
create policy "Public read product_images"
  on public.product_images
  for select
  using (true);

drop policy if exists "Public read product_videos" on public.product_videos;
create policy "Public read product_videos"
  on public.product_videos
  for select
  using (true);

drop policy if exists "Public read product_recommendations" on public.product_recommendations;
create policy "Public read product_recommendations"
  on public.product_recommendations
  for select
  using (true);

drop policy if exists "Public read store_settings" on public.store_settings;
create policy "Public read store_settings"
  on public.store_settings
  for select
  using (true);

drop policy if exists "Public read approved product_reviews" on public.product_reviews;
create policy "Public read approved product_reviews"
  on public.product_reviews
  for select
  using (status = 'approved');

-- Note: store_orders, order_status_history, store_subscribers, store_admin_auth,
-- customer_accounts, and customer_wishlists have RLS enabled with NO anon public policies,
-- so only the backend server using SUPABASE_SERVICE_ROLE_KEY can access private customer data.

-- ============================================================
-- Supabase Storage Bucket for Admin Uploaded Photos & Videos
-- ============================================================
insert into storage.buckets (id, name, public)
values ('zorvique-media', 'zorvique-media', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read zorvique-media" on storage.objects;
create policy "Public read zorvique-media"
  on storage.objects
  for select
  using (bucket_id = 'zorvique-media');

-- ============================================================
-- 9. Secure Owner & Manager Access Control, Presence & Activity
-- ============================================================
create table if not exists public.admin_team_members (
  id text primary key,
  email text unique not null,
  name text not null default 'Store Manager',
  role text not null default 'manager' check (role in ('owner', 'manager')),
  status text not null default 'pending' check (status in ('pending', 'active', 'deactivated', 'removed')),
  supabase_user_id uuid,
  salt text,
  password_hash text,
  invite_token_hash text,
  invite_expires_at timestamptz,
  invited_by text not null,
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  last_active_at timestamptz,
  token_version integer not null default 1 check (token_version >= 1),
  revoked_at timestamptz,
  revoked_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_sessions (
  id text primary key,
  member_id text not null,
  email text not null,
  role text not null check (role in ('owner', 'manager')),
  token_version integer not null default 1,
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  expires_at timestamptz not null,
  disconnected_at timestamptz,
  revoked_at timestamptz,
  user_agent text
);

create table if not exists public.admin_activity_logs (
  id text primary key,
  actor_id text not null,
  actor_email text not null,
  actor_role text not null check (actor_role in ('owner', 'manager')),
  action text not null,
  target_type text,
  target_id text,
  summary text not null,
  created_at timestamptz not null default now()
);

alter table public.admin_team_members enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.admin_activity_logs enable row level security;
