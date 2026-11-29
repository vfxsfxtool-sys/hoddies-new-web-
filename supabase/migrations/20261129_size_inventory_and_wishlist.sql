-- ============================================================
-- ZORVIQUE Migration: Size-Wise Inventory & Customer Wishlists
-- Safe & non-destructive: preserves all existing products, variants, and orders.
-- ============================================================

-- 1. Normalized Size-Wise Variant Inventory Table (Product -> Color -> Size -> Stock)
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

alter table public.product_variant_sizes enable row level security;

drop policy if exists "Public read product_variant_sizes" on public.product_variant_sizes;
create policy "Public read product_variant_sizes"
  on public.product_variant_sizes
  for select
  using (true);

-- 2. Authenticated Customer Accounts & Persistent Wishlists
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

alter table public.customer_accounts enable row level security;
alter table public.customer_wishlists enable row level security;
