-- ============================================================
-- ZORVIQUE Additive Migration: Variants, Media, Cancellation & Tracking
-- Safe & idempotent — preserves all existing products, collections & orders.
-- ============================================================

alter table public.store_products add column if not exists images jsonb not null default '[]'::jsonb;
alter table public.store_products add column if not exists videos jsonb not null default '[]'::jsonb;
alter table public.store_products add column if not exists primary_image_url text;
alter table public.store_products add column if not exists default_variant_id text;

create table if not exists public.product_variants (
  id text primary key,
  product_id text not null references public.store_products(id) on delete cascade,
  color_name text not null,
  swatch_hex text not null default '#EDEBE4',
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

alter table public.store_orders add column if not exists tracking_token text;
alter table public.store_orders add column if not exists cancelled_at timestamptz;
alter table public.store_orders add column if not exists cancelled_by text;
alter table public.store_orders add column if not exists cancellation_reason text;
alter table public.store_orders add column if not exists stock_restored boolean not null default false;
alter table public.store_orders add column if not exists status_history jsonb not null default '[]'::jsonb;

create index if not exists idx_store_orders_number on public.store_orders (order_number);

create table if not exists public.order_status_history (
  id text primary key,
  order_id text not null references public.store_orders(id) on delete cascade,
  status text not null,
  actor text not null default 'system',
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_status_history_order on public.order_status_history (order_id, created_at);

alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;
alter table public.product_videos enable row level security;
alter table public.order_status_history enable row level security;

drop policy if exists "Public read product_variants" on public.product_variants;
create policy "Public read product_variants" on public.product_variants for select using (true);

drop policy if exists "Public read product_images" on public.product_images;
create policy "Public read product_images" on public.product_images for select using (true);

drop policy if exists "Public read product_videos" on public.product_videos;
create policy "Public read product_videos" on public.product_videos for select using (true);
