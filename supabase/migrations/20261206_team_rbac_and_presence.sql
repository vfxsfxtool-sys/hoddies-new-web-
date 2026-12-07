-- ============================================================================
-- ZORVIQUE Secure Owner & Manager Account System — Additive Migration
-- File: supabase/migrations/20261206_team_rbac_and_presence.sql
-- Safe to run on an existing live ZORVIQUE Supabase database:
--   * Does NOT delete, truncate, or overwrite products, orders, or owner auth
--   * Adds admin_team_members, admin_sessions, admin_activity_logs
--   * Enforces strict Row Level Security (RLS) and anti-escalation triggers
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Team Members & Manager Invitation Registry
-- ----------------------------------------------------------------------------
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

create index if not exists idx_admin_team_members_email
  on public.admin_team_members (lower(email));

create index if not exists idx_admin_team_members_supabase_uid
  on public.admin_team_members (supabase_user_id)
  where supabase_user_id is not null;

create index if not exists idx_admin_team_members_status
  on public.admin_team_members (status);

-- ----------------------------------------------------------------------------
-- 2. Authenticated Admin & Manager Sessions (Genuine Presence + Revocation)
-- ----------------------------------------------------------------------------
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

create index if not exists idx_admin_sessions_member_active
  on public.admin_sessions (member_id, revoked_at, last_active_at desc);

create index if not exists idx_admin_sessions_expires
  on public.admin_sessions (expires_at);

-- ----------------------------------------------------------------------------
-- 3. Immutable Manager & Access Control Activity Logs
-- ----------------------------------------------------------------------------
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

create index if not exists idx_admin_activity_logs_created
  on public.admin_activity_logs (created_at desc);

-- ----------------------------------------------------------------------------
-- 4. Database-Level Privilege & Escalation Protection
-- ----------------------------------------------------------------------------
create or replace function public.zorvique_guard_team_member_mutation()
returns trigger
language plpgsql
as $$
declare
  primary_owner_email text;
begin
  select lower(email) into primary_owner_email
  from public.store_admin_auth
  where id = 'primary'
  limit 1;

  if tg_op = 'DELETE' then
    if old.role = 'owner' or (primary_owner_email is not null and lower(old.email) = primary_owner_email) then
      raise exception 'Primary Owner account cannot be deleted.';
    end if;
    return old;
  end if;

  if new.email is not null then
    new.email := lower(trim(new.email));
  end if;

  if tg_op = 'INSERT' then
    if new.role = 'owner' and primary_owner_email is not null and new.email <> primary_owner_email then
      raise exception 'Only the primary store owner may hold the owner role.';
    end if;
  elsif tg_op = 'UPDATE' then
    if old.role = 'owner' and (new.role <> 'owner' or new.status in ('deactivated', 'removed')) then
      raise exception 'Primary Owner role or status cannot be downgraded or revoked.';
    end if;
    if old.role = 'manager' and new.role = 'owner' then
      raise exception 'Privilege escalation blocked: managers cannot be promoted to owner via direct update.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_zorvique_guard_team_member on public.admin_team_members;
create trigger trg_zorvique_guard_team_member
  before insert or update or delete on public.admin_team_members
  for each row
  execute function public.zorvique_guard_team_member_mutation();

-- Helper function for Supabase Auth JWT-backed RLS checks
create or replace function public.zorvique_current_admin_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then null
    when exists (
      select 1
      from public.store_admin_auth a
      join auth.users u on lower(u.email) = lower(a.email)
      where u.id = auth.uid()
        and a.id = 'primary'
    ) then 'owner'
    else (
      select m.role
      from public.admin_team_members m
      where m.supabase_user_id = auth.uid()
        and m.status = 'active'
        and m.revoked_at is null
      limit 1
    )
  end;
$$;

-- ----------------------------------------------------------------------------
-- 5. Strict Row Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.admin_team_members enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.admin_activity_logs enable row level security;
alter table public.store_settings enable row level security;
alter table public.store_collections enable row level security;
alter table public.store_products enable row level security;
alter table public.store_orders enable row level security;

-- Clean out any permissive anon access on admin RBAC tables
drop policy if exists "Owner manage admin_team_members" on public.admin_team_members;
create policy "Owner manage admin_team_members"
  on public.admin_team_members
  for all
  using (public.zorvique_current_admin_role() = 'owner')
  with check (public.zorvique_current_admin_role() = 'owner');

drop policy if exists "Owner read all admin_sessions" on public.admin_sessions;
create policy "Owner read all admin_sessions"
  on public.admin_sessions
  for all
  using (public.zorvique_current_admin_role() = 'owner')
  with check (public.zorvique_current_admin_role() = 'owner');

drop policy if exists "Owner read admin_activity_logs" on public.admin_activity_logs;
create policy "Owner read admin_activity_logs"
  on public.admin_activity_logs
  for select
  using (public.zorvique_current_admin_role() = 'owner');

-- Settings & Storefront Collections: Public read, ONLY Owner write
drop policy if exists "Owner update store_settings" on public.store_settings;
create policy "Owner update store_settings"
  on public.store_settings
  for all
  using (public.zorvique_current_admin_role() = 'owner')
  with check (public.zorvique_current_admin_role() = 'owner');

drop policy if exists "Owner update store_collections" on public.store_collections;
create policy "Owner update store_collections"
  on public.store_collections
  for all
  using (public.zorvique_current_admin_role() = 'owner')
  with check (public.zorvique_current_admin_role() = 'owner');

-- Products: Public read, Owner OR active Manager can insert/update/delete
drop policy if exists "Admin or active manager manage store_products" on public.store_products;
create policy "Admin or active manager manage store_products"
  on public.store_products
  for all
  using (public.zorvique_current_admin_role() in ('owner', 'manager'))
  with check (public.zorvique_current_admin_role() in ('owner', 'manager'));

-- Orders: ZERO public read. Owner full access. Active Manager SELECT ONLY (no update/delete).
drop policy if exists "Owner full access store_orders" on public.store_orders;
create policy "Owner full access store_orders"
  on public.store_orders
  for all
  using (public.zorvique_current_admin_role() = 'owner')
  with check (public.zorvique_current_admin_role() = 'owner');

drop policy if exists "Active manager read store_orders" on public.store_orders;
create policy "Active manager read store_orders"
  on public.store_orders
  for select
  using (public.zorvique_current_admin_role() = 'manager');

-- Note: Backend Express routes continue using SUPABASE_SERVICE_ROLE_KEY strictly on the server
-- and enforce identical RBAC checks on every API endpoint.

commit;
