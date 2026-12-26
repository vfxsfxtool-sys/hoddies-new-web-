-- ZORVIQUE Marketing & Conversion + Product Visibility Upgrade
-- Additive & non-destructive migration. Safe to run multiple times.

-- 1. Product publication status and storefront visibility toggle
alter table if exists public.store_products
  add column if not exists status text not null default 'Active',
  add column if not exists show_on_storefront boolean not null default true;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'store_products_status_check'
  ) then
    alter table public.store_products
      add constraint store_products_status_check
      check (status in ('Active', 'Draft', 'Archived'));
  end if;
exception when undefined_table then
  null;
end $$;

-- 2. Rich subscriber metadata while preserving existing store_subscribers emails
alter table if exists public.store_subscribers
  add column if not exists status text not null default 'subscribed',
  add column if not exists source text not null default 'legacy',
  add column if not exists subscribed_at timestamptz not null default now(),
  add column if not exists unsubscribed_at timestamptz,
  add column if not exists consent_accepted boolean not null default true,
  add column if not exists unsubscribe_token text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'store_subscribers_status_check'
  ) then
    alter table public.store_subscribers
      add constraint store_subscribers_status_check
      check (status in ('subscribed', 'unsubscribed'));
  end if;
exception when undefined_table then
  null;
end $$;

-- Backfill unique unsubscribe tokens for any legacy rows missing one
update public.store_subscribers
set unsubscribe_token = encode(gen_random_bytes(24), 'hex')
where unsubscribe_token is null or unsubscribe_token = '';

create unique index if not exists idx_store_subscribers_unsubscribe_token
  on public.store_subscribers (unsubscribe_token)
  where unsubscribe_token is not null;

-- 3. Email campaigns table (server-side service_role access only)
create table if not exists public.email_campaigns (
  id text primary key,
  subject text not null,
  preview_text text not null default '',
  body_text text not null,
  cta_label text,
  cta_url text,
  featured_product_id text references public.store_products(id) on delete set null,
  audience text not null default 'all_active' check (audience in ('all_active', 'recent_30d', 'selected')),
  selected_emails jsonb not null default '[]'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sending', 'sent', 'partial', 'failed')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text not null default '',
  total_recipients integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  provider_name text not null default 'none',
  error_summary text,
  logs jsonb not null default '[]'::jsonb
);

create index if not exists idx_email_campaigns_status_scheduled
  on public.email_campaigns (status, scheduled_at);

-- 4. Email campaign delivery logs table
create table if not exists public.email_campaign_logs (
  id text primary key,
  campaign_id text not null references public.email_campaigns(id) on delete cascade,
  email text not null,
  status text not null check (status in ('sent', 'failed', 'skipped')),
  provider_message_id text,
  error text,
  sent_at timestamptz not null default now()
);

create index if not exists idx_email_campaign_logs_campaign_id
  on public.email_campaign_logs (campaign_id);

-- 5. Lock down new tables with RLS (no public anon read/write policies)
alter table if exists public.email_campaigns enable row level security;
alter table if exists public.email_campaign_logs enable row level security;
