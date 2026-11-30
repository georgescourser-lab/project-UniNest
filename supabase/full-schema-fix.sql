-- =============================================================================
-- UniNest Full Schema Fix & Migration
-- Run this ONCE in Supabase Dashboard → SQL Editor
-- Fixes: RLS, public.users, trigger, RPC, properties table, sold items
-- =============================================================================

-- -------------------------
-- 0. Extensions
-- -------------------------
create extension if not exists pgcrypto;

-- ============================================================
-- 1. FIX marketplace_items RLS (the #1 cause of items disappearing)
-- ============================================================

create table if not exists public.marketplace_items (
  id bigint primary key,
  listing_ref text not null unique,
  status text not null default 'Pending Agent Verification',
  data jsonb not null default '{}'::jsonb,
  private_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists marketplace_items_status_updated_idx
  on public.marketplace_items (status, updated_at desc);

-- Enable RLS
alter table public.marketplace_items enable row level security;

-- DROP all old policies that may be conflicting
drop policy if exists "Anyone can view marketplace items" on public.marketplace_items;
drop policy if exists "Agents can manage marketplace items" on public.marketplace_items;
drop policy if exists "Service role has full access" on public.marketplace_items;

-- Grant proper column-level permissions (DO NOT revoke first — that blocks everything)
-- Allow anon + authenticated to SELECT all needed columns including data
grant usage on schema public to anon, authenticated;
grant select on public.marketplace_items to anon, authenticated;
grant all on public.marketplace_items to service_role;

-- RLS policy: anyone (including anon) can read all rows
create policy "Anyone can view marketplace items"
  on public.marketplace_items
  for select
  to anon, authenticated
  using (true);

-- RLS policy: service_role can do everything (bypasses RLS by default but explicit is safer)
create policy "Service role full access"
  on public.marketplace_items
  for all
  to service_role
  using (true)
  with check (true);

-- ============================================================
-- 2. public.properties table (for persistent house listings)
-- ============================================================

create table if not exists public.properties (
  id bigint primary key,
  title text not null,
  type text,
  rent text,
  location text,
  distance text,
  image text,
  images jsonb default '[]'::jsonb,
  videos jsonb default '[]'::jsonb,
  amenities jsonb default '[]'::jsonb,
  description text,
  agent_id integer,
  is_sold boolean not null default false,
  campus text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add missing columns to existing table (safe — no-op if already present)
alter table public.properties add column if not exists images   jsonb    default '[]'::jsonb;
alter table public.properties add column if not exists videos   jsonb    default '[]'::jsonb;
alter table public.properties add column if not exists amenities jsonb   default '[]'::jsonb;
alter table public.properties add column if not exists is_sold  boolean  not null default false;
alter table public.properties add column if not exists campus   text;
alter table public.properties add column if not exists description text;
alter table public.properties add column if not exists distance text;
alter table public.properties add column if not exists updated_at timestamptz not null default now();

create index if not exists properties_campus_idx  on public.properties (campus);
create index if not exists properties_is_sold_idx on public.properties (is_sold);

alter table public.properties enable row level security;

drop policy if exists "Anyone can view active properties" on public.properties;
drop policy if exists "Service role full access on properties" on public.properties;

grant select on public.properties to anon, authenticated;
grant all on public.properties to service_role;

-- Public can see non-sold properties
create policy "Anyone can view active properties"
  on public.properties
  for select
  to anon, authenticated
  using (is_sold = false);

create policy "Service role full access on properties"
  on public.properties
  for all
  to service_role
  using (true)
  with check (true);

-- ============================================================
-- 3. public.users table (see ALL signed-up users in Table Editor)
-- ============================================================

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  full_name text,
  role text not null default 'student',
  created_at timestamptz not null default now(),
  last_sign_in_at timestamptz not null default now()
);

create index if not exists users_email_idx on public.users (email);

alter table public.users enable row level security;

drop policy if exists "Users can view their own profile" on public.users;
drop policy if exists "Service role full access on users" on public.users;

grant select, insert, update on public.users to anon, authenticated, service_role;

create policy "Users can view their own profile"
  on public.users
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Service role full access on users"
  on public.users
  for all
  to service_role
  using (true)
  with check (true);

-- ============================================================
-- 4. Trigger: auto-sync auth.users → public.users on signup
-- ============================================================

create or replace function public.handle_auth_user_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, full_name, role, created_at, last_sign_in_at)
  values (
    new.id,
    lower(trim(new.email)),
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      new.raw_user_meta_data->>'display_name',
      split_part(new.email, '@', 1)
    ),
    case
      when lower(trim(new.email)) in ('georgescourser@gmail.com', 'oderocarilus@gmail.com') then 'agent'
      else 'student'
    end,
    coalesce(new.created_at, now()),
    coalesce(new.last_sign_in_at, now())
  )
  on conflict (email) do update set
    full_name = coalesce(excluded.full_name, public.users.full_name),
    last_sign_in_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update on auth.users
  for each row
  when (new.email is not null)
  execute function public.handle_auth_user_sync();

-- Backfill existing auth.users
insert into public.users (id, email, full_name, role, created_at, last_sign_in_at)
select
  u.id,
  lower(trim(u.email)),
  coalesce(
    u.raw_user_meta_data->>'full_name',
    u.raw_user_meta_data->>'name',
    split_part(u.email, '@', 1)
  ),
  case
    when lower(trim(u.email)) in ('georgescourser@gmail.com', 'oderocarilus@gmail.com') then 'agent'
    else 'student'
  end,
  coalesce(u.created_at, now()),
  coalesce(u.last_sign_in_at, now())
from auth.users u
where u.email is not null
on conflict (email) do update set
  last_sign_in_at = now();

-- ============================================================
-- 5. RPC: register_uninest_user (called by backend on signup)
-- ============================================================

create or replace function public.register_uninest_user(
  p_email text,
  p_full_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_clean_email text;
  v_name text;
  v_role text;
  v_user_id uuid;
begin
  v_clean_email := lower(trim(coalesce(p_email, '')));
  if v_clean_email = '' or position('@' in v_clean_email) = 0 then
    raise exception 'Invalid email address';
  end if;

  v_name := coalesce(nullif(trim(p_full_name), ''), split_part(v_clean_email, '@', 1));
  v_role := case
    when v_clean_email in ('georgescourser@gmail.com', 'oderocarilus@gmail.com') then 'agent'
    else 'student'
  end;

  -- Check if user already exists in auth.users
  select id into v_user_id
  from auth.users
  where lower(email) = v_clean_email
  limit 1;

  if v_user_id is null then
    v_user_id := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, last_sign_in_at,
      raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token,
      is_sso_user, is_anonymous
    ) values (
      '00000000-0000-0000-0000-000000000000'::uuid,
      v_user_id, 'authenticated', 'authenticated', v_clean_email,
      crypt('UniNestVerifiedUser2026!', gen_salt('bf')),
      now(), now(),
      '{"provider":"google","providers":["google","email"]}'::jsonb,
      jsonb_build_object(
        'sub', v_user_id::text,
        'email', v_clean_email,
        'full_name', v_name,
        'display_name', v_name,
        'email_verified', true
      ),
      now(), now(), '', '', '', '', false, false
    );

    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v_user_id, v_user_id::text,
      jsonb_build_object(
        'sub', v_user_id::text,
        'email', v_clean_email,
        'full_name', v_name,
        'email_verified', true,
        'phone_verified', false
      ),
      'email', now(), now(), now()
    )
    on conflict do nothing;
  else
    update auth.users
       set last_sign_in_at = now(), updated_at = now()
     where id = v_user_id;
  end if;

  -- Ensure in public.users
  insert into public.users (id, email, full_name, role, created_at, last_sign_in_at)
  values (v_user_id, v_clean_email, v_name, v_role, now(), now())
  on conflict (email) do update set
    full_name = coalesce(excluded.full_name, public.users.full_name),
    role = excluded.role,
    last_sign_in_at = now();

  return v_user_id;
end;
$$;

grant execute on function public.register_uninest_user(text, text) to anon, authenticated, service_role;

-- ============================================================
-- 6. public.agents table (ensure it has correct grants)
-- ============================================================

create table if not exists public.agents (
  id serial primary key,
  name text not null,
  email text unique,
  whatsapp text,
  image text,
  rating numeric(3,1) default 4.9,
  reviews integer default 0,
  listings_count integer default 0,
  campus text,
  created_at timestamptz not null default now()
);

-- Add missing columns to existing agents table
alter table public.agents add column if not exists email          text unique;
alter table public.agents add column if not exists whatsapp       text;
alter table public.agents add column if not exists rating         numeric(3,1) default 4.9;
alter table public.agents add column if not exists reviews        integer default 0;
alter table public.agents add column if not exists listings_count integer default 0;
alter table public.agents add column if not exists campus         text;
alter table public.agents add column if not exists created_at     timestamptz not null default now();

alter table public.agents enable row level security;

drop policy if exists "Anyone can view agents" on public.agents;
grant select on public.agents to anon, authenticated;
grant all on public.agents to service_role;

create policy "Anyone can view agents"
  on public.agents
  for select
  to anon, authenticated
  using (true);

-- Seed agents if not present
insert into public.agents (id, name, email, whatsapp, image, rating, reviews, listings_count)
values
  (1, 'George Scourser', 'georgescourser@gmail.com', '+254700000001', '/images/agent-1.svg', 4.9, 24, 5),
  (2, 'Odero Carilus', 'oderocarilus@gmail.com', '+254700000002', '/images/agent-2.svg', 4.8, 19, 4)
on conflict (id) do nothing;

-- ============================================================
-- 7. Remove sold items from marketplace & properties
--    (cleanup function for manual use or cron)
-- ============================================================

-- Auto-delete sold/rejected marketplace items older than 30 days (optional cron)
-- You can call this manually or set up pg_cron
create or replace function public.cleanup_sold_items()
returns void
language plpgsql
security definer
as $$
begin
  -- Remove sold marketplace items (they already have status = 'Sold')
  -- The API filters them out from public view, but we can hard-delete old ones
  delete from public.marketplace_items
  where status in ('Sold', 'Rejected')
    and updated_at < now() - interval '7 days';

  -- Remove sold properties
  delete from public.properties
  where is_sold = true
    and updated_at < now() - interval '7 days';
end;
$$;

grant execute on function public.cleanup_sold_items() to service_role;

-- ============================================================
-- 8. Verify everything is in place
-- ============================================================

select
  schemaname,
  tablename,
  rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('marketplace_items','properties','users','agents')
order by tablename;
