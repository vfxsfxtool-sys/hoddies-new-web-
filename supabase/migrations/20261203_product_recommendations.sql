-- ============================================================================
-- ZORVIQUE Additive Upgrade Migration:
--   Product Recommendations ("Better Deal" & "Similar Products")
-- Safe & non-destructive: preserves all existing products, variants, and orders.
-- ============================================================================

begin;

-- 1. Store per-product recommendation settings & ordered manual IDs on store_products
alter table public.store_products
  add column if not exists recommendations jsonb not null default
    '{"betterDealEnabled":true,"similarProductsEnabled":true,"betterDealProductIds":[],"similarProductIds":[]}'::jsonb;

-- 2. Normalized product_recommendations join table (synced by Store Admin API)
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

create index if not exists idx_product_recommendations_lookup
  on public.product_recommendations (product_id, section, sort_order);

-- 3. Non-destructive backfill if any product already stored recommendations in specs->__media
update public.store_products
set recommendations = specs->'__media'->'recommendations'
where (specs->'__media'->'recommendations') is not null
  and (
    recommendations is null
    or recommendations = '{"betterDealEnabled":true,"similarProductsEnabled":true,"betterDealProductIds":[],"similarProductIds":[]}'::jsonb
  );

-- 4. Row Level Security: public read-only catalog visibility; writes via service role only
alter table public.product_recommendations enable row level security;

drop policy if exists "Public read product_recommendations" on public.product_recommendations;
create policy "Public read product_recommendations"
  on public.product_recommendations
  for select
  using (true);

commit;
