-- ============================================================================
-- ZORVIQUE Additive Upgrade Migration:
--   1. Store Order Discount Snapshot Columns (Automatic Threshold & Promo)
--   2. Verified Order Product Reviews Table & RLS Policy
-- Safe to run repeatedly on live database; preserves all existing rows.
-- ============================================================================

begin;

alter table public.store_orders
  add column if not exists discount_pct integer;

alter table public.store_orders
  add column if not exists discount_type text;

alter table public.store_orders
  add column if not exists discounted_subtotal_pkr integer;

alter table public.store_orders
  add column if not exists threshold_min_subtotal_pkr integer;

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

alter table public.product_reviews enable row level security;

drop policy if exists "Public read approved product_reviews" on public.product_reviews;
create policy "Public read approved product_reviews"
  on public.product_reviews
  for select
  using (status = 'approved');

commit;
