-- ============================================================================
-- ZORVIQUE_SUPABASE_MIGRATION.sql
-- Safe, Additive, Non-Destructive Supabase Migration
-- Audited against live project: https://ovlxgmzchltegcbuqflf.supabase.co
--
-- What ALREADY exists (left untouched):
--   - public.store_collections
--   - public.store_products (base columns)
--   - public.store_orders (base columns)
--   - public.store_settings
--   - public.store_subscribers
--   - public.store_admin_auth
--   - storage.buckets ('zorvique-media')
--
-- What this migration adds safely (without deleting/overwriting existing rows):
--   1. Extended product media/variant columns on public.store_products
--   2. Normalized tables: product_variants, product_variant_sizes,
--      product_images, product_videos
--   3. Extended cancellation/tracking/audit columns on public.store_orders
--      + public.order_status_history
--   4. Trigger guard preventing order reopen or duplicate stock restoration
--   5. Authenticated customer wishlist tables: customer_accounts, customer_wishlists
--   6. Strict Row Level Security (RLS) & storage bucket MIME/size configuration
--   7. Safe, idempotent backfill of existing product & order records
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Extend public.store_products (Multi-Image, Multi-Video, Default Variant)
-- ----------------------------------------------------------------------------
alter table public.store_products
  add column if not exists images jsonb not null default '[]'::jsonb;

alter table public.store_products
  add column if not exists videos jsonb not null default '[]'::jsonb;

alter table public.store_products
  add column if not exists primary_image_url text;

alter table public.store_products
  add column if not exists default_variant_id text;

-- ----------------------------------------------------------------------------
-- 2. Normalized Color Variants, Size Inventory, Galleries & Videos
-- ----------------------------------------------------------------------------
create table if not exists public.product_variants (
  id text primary key,
  product_id text not null references public.store_products(id) on delete cascade,
  color_name text not null,
  swatch_hex text not null default '#EDEBE4',
  secondary_hex text,
  sku text,
  stock integer not null default 0 check (stock >= 0),
  price_pkr integer check (price_pkr is null or price_pkr > 0),
  compare_at_pkr integer,
  primary_image_url text,
  images jsonb not null default '[]'::jsonb,
  video_url text,
  is_default boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.product_variants add column if not exists secondary_hex text;

create index if not exists idx_product_variants_product
  on public.product_variants (product_id, sort_order);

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

create index if not exists idx_product_variant_sizes_variant
  on public.product_variant_sizes (variant_id, sort_order);

create index if not exists idx_product_variant_sizes_product
  on public.product_variant_sizes (product_id);

create table if not exists public.product_images (
  id text primary key,
  product_id text not null references public.store_products(id) on delete cascade,
  variant_id text references public.product_variants(id) on delete cascade,
  image_url text not null,
  is_primary boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_product_images_product
  on public.product_images (product_id, variant_id, sort_order);

create table if not exists public.product_videos (
  id text primary key,
  product_id text not null references public.store_products(id) on delete cascade,
  variant_id text references public.product_variants(id) on delete cascade,
  video_url text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_product_videos_product
  on public.product_videos (product_id, variant_id, sort_order);

-- ----------------------------------------------------------------------------
-- 3. Extend public.store_orders (Tracking Token, Cancellation, Stock Guard)
-- ----------------------------------------------------------------------------
alter table public.store_orders
  add column if not exists discount_pct integer;

alter table public.store_orders
  add column if not exists discount_type text;

alter table public.store_orders
  add column if not exists discounted_subtotal_pkr integer;

alter table public.store_orders
  add column if not exists threshold_min_subtotal_pkr integer;

alter table public.store_orders
  add column if not exists reward_snapshot jsonb;

alter table public.store_orders
  add column if not exists tracking_token text;

alter table public.store_orders
  add column if not exists cancelled_at timestamptz;

alter table public.store_orders
  add column if not exists cancelled_by text;

alter table public.store_orders
  add column if not exists cancellation_reason text;

alter table public.store_orders
  add column if not exists stock_restored boolean not null default false;

alter table public.store_orders
  add column if not exists status_history jsonb not null default '[]'::jsonb;

create index if not exists idx_store_orders_number
  on public.store_orders (order_number);

create index if not exists idx_store_orders_tracking_token
  on public.store_orders (tracking_token)
  where tracking_token is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'chk_store_orders_status'
  ) then
    alter table public.store_orders
      add constraint chk_store_orders_status
      check (status in ('Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled')) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'chk_store_orders_cancelled_by'
  ) then
    alter table public.store_orders
      add constraint chk_store_orders_cancelled_by
      check (cancelled_by is null or cancelled_by in ('customer', 'admin')) not valid;
  end if;
end $$;

create table if not exists public.order_status_history (
  id text primary key,
  order_id text not null references public.store_orders(id) on delete cascade,
  status text not null,
  actor text not null default 'system',
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_status_history_order
  on public.order_status_history (order_id, created_at);

-- Database-level guard preventing reopened cancellations or duplicate stock restoration
create or replace function public.zorvique_guard_order_update()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'Cancelled' and new.status <> 'Cancelled' then
    raise exception 'Cancelled order % cannot be reopened after inventory restoration.', old.order_number;
  end if;

  if old.stock_restored = true and new.stock_restored = false then
    raise exception 'Duplicate stock restoration guard: stock_restored on order % cannot revert to false.', old.order_number;
  end if;

  if new.status = 'Cancelled' and old.status <> 'Cancelled' then
    if new.cancelled_at is null then
      new.cancelled_at := now();
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_zorvique_guard_order_update on public.store_orders;
create trigger trg_zorvique_guard_order_update
  before update on public.store_orders
  for each row
  execute function public.zorvique_guard_order_update();

-- ----------------------------------------------------------------------------
-- 4. Authenticated Customer Accounts & Persistent Wishlists
-- ----------------------------------------------------------------------------
create table if not exists public.customer_accounts (
  id text primary key,
  email text unique not null,
  full_name text not null,
  salt text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_customer_accounts_email
  on public.customer_accounts (email);

create table if not exists public.customer_wishlists (
  id text primary key,
  customer_id text not null references public.customer_accounts(id) on delete cascade,
  product_id text not null,
  variant_id text,
  size text,
  added_at timestamptz not null default now(),
  unique (customer_id, product_id)
);

create index if not exists idx_customer_wishlists_customer
  on public.customer_wishlists (customer_id, added_at desc);

-- ----------------------------------------------------------------------------
-- 4b. Verified Order Product Reviews (Public sees approved only)
-- ----------------------------------------------------------------------------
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

create index if not exists idx_product_reviews_product_status
  on public.product_reviews (product_id, status, created_at desc);

-- ----------------------------------------------------------------------------
-- 5. Row Level Security (RLS) & Privacy Hardening
-- ----------------------------------------------------------------------------
alter table public.product_variants enable row level security;
alter table public.product_variant_sizes enable row level security;
alter table public.product_images enable row level security;
alter table public.product_videos enable row level security;
alter table public.order_status_history enable row level security;
alter table public.customer_accounts enable row level security;
alter table public.customer_wishlists enable row level security;
alter table public.product_reviews enable row level security;

-- Ensure RLS remains enabled on existing private tables
alter table public.store_orders enable row level security;
alter table public.store_subscribers enable row level security;
alter table public.store_admin_auth enable row level security;

-- Public read-only catalog access for storefront display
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

drop policy if exists "Public read approved product_reviews" on public.product_reviews;
create policy "Public read approved product_reviews"
  on public.product_reviews
  for select
  using (status = 'approved');

-- Explicitly remove any permissive public policies if present on private tables
drop policy if exists "Public read store_orders" on public.store_orders;
drop policy if exists "Public read order_status_history" on public.order_status_history;
drop policy if exists "Public read customer_accounts" on public.customer_accounts;
drop policy if exists "Public read customer_wishlists" on public.customer_wishlists;
drop policy if exists "Public read store_admin_auth" on public.store_admin_auth;
drop policy if exists "Public read store_subscribers" on public.store_subscribers;

-- Note: store_orders, order_status_history, customer_accounts, customer_wishlists,
-- store_subscribers, and store_admin_auth have ZERO anon/public policies.
-- Only the backend Express server using SUPABASE_SERVICE_ROLE_KEY can read/write them.

-- ----------------------------------------------------------------------------
-- 6. Storage Bucket Configuration & Policies (zorvique-media)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'zorvique-media',
  'zorvique-media',
  true,
  20971520,
  array[
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
)
on conflict (id) do update
  set public = true,
      file_size_limit = 20971520,
      allowed_mime_types = array[
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'video/mp4',
        'video/webm',
        'video/quicktime'
      ];

drop policy if exists "Public read zorvique-media" on storage.objects;
create policy "Public read zorvique-media"
  on storage.objects
  for select
  using (bucket_id = 'zorvique-media');

-- ----------------------------------------------------------------------------
-- 7. Safe, Non-Destructive Backfill of Existing Products & Orders
-- ----------------------------------------------------------------------------

-- 7a. Backfill store_products extended columns ONLY where currently null/empty
update public.store_products p
set
  primary_image_url = coalesce(
    p.primary_image_url,
    nullif(p.specs->'__media'->>'primaryImageUrl', ''),
    nullif(p.variants->0->>'imageUrl', '')
  ),
  default_variant_id = coalesce(
    p.default_variant_id,
    nullif(p.specs->'__media'->>'defaultVariantId', ''),
    nullif(p.variants->0->>'id', '')
  ),
  images = case
    when jsonb_typeof(p.images) = 'array' and jsonb_array_length(p.images) > 0 then p.images
    when jsonb_typeof(p.specs->'__media'->'images') = 'array' and jsonb_array_length(p.specs->'__media'->'images') > 0
      then p.specs->'__media'->'images'
    when nullif(p.variants->0->>'imageUrl', '') is not null
      then jsonb_build_array(p.variants->0->>'imageUrl')
    else p.images
  end,
  videos = case
    when jsonb_typeof(p.videos) = 'array' and jsonb_array_length(p.videos) > 0 then p.videos
    when jsonb_typeof(p.specs->'__media'->'videos') = 'array' and jsonb_array_length(p.specs->'__media'->'videos') > 0
      then p.specs->'__media'->'videos'
    when nullif(p.video_url, '') is not null
      then jsonb_build_array(p.video_url)
    else p.videos
  end
where
  p.primary_image_url is null
  or p.default_variant_id is null
  or jsonb_array_length(coalesce(p.images, '[]'::jsonb)) = 0
  or jsonb_array_length(coalesce(p.videos, '[]'::jsonb)) = 0;

-- 7b. Backfill product_variants from existing store_products.variants JSONB
insert into public.product_variants (
  id,
  product_id,
  color_name,
  swatch_hex,
  secondary_hex,
  sku,
  stock,
  price_pkr,
  compare_at_pkr,
  primary_image_url,
  images,
  video_url,
  is_default,
  sort_order
)
select
  coalesce(nullif(v.elem->>'id', ''), p.id || '-var-' || (v.ord - 1)::text),
  p.id,
  coalesce(nullif(v.elem->>'colorName', ''), 'Chalk / Raw'),
  coalesce(nullif(v.elem->>'swatchHex', ''), '#EDEBE4'),
  nullif(v.elem->>'secondaryHex', ''),
  nullif(v.elem->>'sku', ''),
  greatest(0, coalesce(nullif(v.elem->>'stock', '')::numeric::integer, p.stock, 0)),
  case
    when nullif(v.elem->>'pricePkr', '') is not null and (v.elem->>'pricePkr')::numeric > 0
      then (v.elem->>'pricePkr')::numeric::integer
    else null
  end,
  case
    when nullif(v.elem->>'compareAtPkr', '') is not null
      and (v.elem->>'compareAtPkr')::numeric > coalesce(nullif(v.elem->>'pricePkr', '')::numeric, p.price_pkr)
      then (v.elem->>'compareAtPkr')::numeric::integer
    else null
  end,
  nullif(v.elem->>'imageUrl', ''),
  case
    when jsonb_typeof(v.elem->'images') = 'array' and jsonb_array_length(v.elem->'images') > 0
      then v.elem->'images'
    when nullif(v.elem->>'imageUrl', '') is not null
      then jsonb_build_array(v.elem->>'imageUrl')
    else '[]'::jsonb
  end,
  nullif(v.elem->>'videoUrl', ''),
  (v.ord = 1 or (v.elem->>'id') = p.default_variant_id),
  (v.ord - 1)::integer
from public.store_products p
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(p.variants) = 'array' then p.variants else '[]'::jsonb end
) with ordinality as v(elem, ord)
on conflict (id) do nothing;

-- 7c. Backfill product_variant_sizes where variants already carry sizeInventory
insert into public.product_variant_sizes (
  id,
  product_id,
  variant_id,
  size,
  stock,
  available,
  sku,
  sort_order
)
select
  coalesce(nullif(v.elem->>'id', ''), p.id || '-var-' || (v.ord - 1)::text) || '::' || upper(trim(s.elem->>'size')),
  p.id,
  coalesce(nullif(v.elem->>'id', ''), p.id || '-var-' || (v.ord - 1)::text),
  upper(trim(s.elem->>'size')),
  greatest(0, coalesce(nullif(s.elem->>'stock', '')::numeric::integer, 0)),
  coalesce((s.elem->>'available')::boolean, true),
  nullif(s.elem->>'sku', ''),
  (s.ord - 1)::integer
from public.store_products p
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(p.variants) = 'array' then p.variants else '[]'::jsonb end
) with ordinality as v(elem, ord)
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(v.elem->'sizeInventory') = 'array' then v.elem->'sizeInventory' else '[]'::jsonb end
) with ordinality as s(elem, ord)
where nullif(trim(s.elem->>'size'), '') is not null
on conflict (variant_id, size) do nothing;

-- 7d. Backfill product_images (variant galleries)
insert into public.product_images (
  id,
  product_id,
  variant_id,
  image_url,
  is_primary,
  sort_order
)
select
  pv.id || '::img::' || (img.ord - 1)::text,
  pv.product_id,
  pv.id,
  img.url,
  (img.ord = 1),
  (img.ord - 1)::integer
from public.product_variants pv
cross join lateral jsonb_array_elements_text(
  case when jsonb_typeof(pv.images) = 'array' then pv.images else '[]'::jsonb end
) with ordinality as img(url, ord)
where nullif(trim(img.url), '') is not null
on conflict (id) do nothing;

-- 7e. Backfill product_videos (product & variant videos)
insert into public.product_videos (
  id,
  product_id,
  variant_id,
  video_url,
  sort_order
)
select
  p.id || '::vid::' || (vid.ord - 1)::text,
  p.id,
  null,
  vid.url,
  (vid.ord - 1)::integer
from public.store_products p
cross join lateral jsonb_array_elements_text(
  case when jsonb_typeof(p.videos) = 'array' then p.videos else '[]'::jsonb end
) with ordinality as vid(url, ord)
where nullif(trim(vid.url), '') is not null
on conflict (id) do nothing;

-- 7f. Backfill store_orders metadata & order_status_history without overwriting existing orders
update public.store_orders o
set
  tracking_token = coalesce(
    o.tracking_token,
    nullif(o.customer->'_meta'->>'trackingToken', ''),
    replace(gen_random_uuid()::text, '-', '')
  ),
  cancelled_at = coalesce(
    o.cancelled_at,
    case
      when nullif(o.customer->'_meta'->>'cancelledAt', '') is not null
        then (o.customer->'_meta'->>'cancelledAt')::timestamptz
      else null
    end
  ),
  cancelled_by = coalesce(
    o.cancelled_by,
    nullif(o.customer->'_meta'->>'cancelledBy', '')
  ),
  cancellation_reason = coalesce(
    o.cancellation_reason,
    nullif(o.customer->'_meta'->>'cancellationReason', '')
  ),
  stock_restored = (
    o.stock_restored or coalesce((o.customer->'_meta'->>'stockRestored')::boolean, false)
  ),
  status_history = case
    when jsonb_typeof(o.status_history) = 'array' and jsonb_array_length(o.status_history) > 0
      then o.status_history
    when jsonb_typeof(o.customer->'_meta'->'statusHistory') = 'array'
      and jsonb_array_length(o.customer->'_meta'->'statusHistory') > 0
      then o.customer->'_meta'->'statusHistory'
    else jsonb_build_array(
      jsonb_build_object(
        'status', o.status,
        'at', o.created_at,
        'actor', 'system',
        'note', 'Initial order state'
      )
    )
  end
where
  o.tracking_token is null
  or jsonb_array_length(coalesce(o.status_history, '[]'::jsonb)) = 0
  or (o.stock_restored = false and coalesce((o.customer->'_meta'->>'stockRestored')::boolean, false) = true);

insert into public.order_status_history (
  id,
  order_id,
  status,
  actor,
  note,
  created_at
)
select
  o.id || '::hist::' || (h.ord - 1)::text,
  o.id,
  coalesce(nullif(h.elem->>'status', ''), o.status),
  coalesce(nullif(h.elem->>'actor', ''), 'system'),
  nullif(h.elem->>'note', ''),
  coalesce(
    case when nullif(h.elem->>'at', '') is not null then (h.elem->>'at')::timestamptz else null end,
    o.created_at
  )
from public.store_orders o
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(o.status_history) = 'array' then o.status_history else '[]'::jsonb end
) with ordinality as h(elem, ord)
on conflict (id) do nothing;

commit;
