-- =============================================================================
-- UniNest · 2026-12-07 · Move app data onto real tables + lock down direct API access
--
-- Before this, properties / sold properties / inquiries lived in one JSON blob row
-- (marketplace_items.listing_ref = '__UNINEST_CLOUD_STATE__') because inserts into
-- public.properties failed: listing ids are Date.now() millisecond timestamps, which
-- overflow a 32-bit integer.
--
-- Safe to run on the live database: every change is additive or widening, and the
-- legacy blob row is left in place so older deployments keep working.
-- =============================================================================
begin;

-- 1. Listing ids are millisecond timestamps → bigint everywhere they appear --------
alter table public.properties   alter column id          type bigint;
alter table public.favorites    alter column property_id type bigint;
alter table public.applications alter column property_id type bigint;
alter table public.reviews      alter column property_id type bigint;

alter table public.properties add column if not exists created_at timestamptz not null default now();
alter table public.properties add column if not exists sold_at    timestamptz;
create index if not exists properties_active_idx on public.properties (is_sold, id desc);

-- 2. Viewing / purchase inquiries (house viewings and marketplace deals) ----------
create table if not exists public.inquiries (
  ref_code        text primary key,
  kind            text        not null default 'property',   -- 'property' | 'marketplace'
  item_id         bigint,
  item_title      text        not null default '',
  item_price      text        not null default '',
  campus          text        not null default '',
  client_name     text        not null default '',
  client_phone    text        not null default '',
  client_email    text        not null default '',
  preferred_date  text        not null default '',
  preferred_time  text        not null default '',
  preferred_hub   text        not null default '',
  notes           text,
  status          text        not null default 'Pending Agent Confirmation',
  agent_name      text        not null default '',
  agent_notes     text,
  deal_update     text,
  user_id         text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists inquiries_client_email_idx on public.inquiries (lower(client_email));
create index if not exists inquiries_created_idx      on public.inquiries (created_at desc);
alter table public.inquiries enable row level security;
-- No anon/authenticated policies on purpose: only the server (service role) touches inquiries.

create index if not exists marketplace_items_status_idx on public.marketplace_items (status);

-- 3. Lock down direct (anon-key) API access --------------------------------------
-- Favorites / applications had RLS switched off: anyone with the public anon key could
-- read or write every user's rows. The app server uses the service role, so users only
-- need access to their own rows.
alter table public.favorites    enable row level security;
alter table public.applications enable row level security;
drop policy if exists "Allow authenticated selects on favorites"    on public.favorites;
drop policy if exists "Allow authenticated inserts on favorites"    on public.favorites;
drop policy if exists "Allow authenticated deletes on favorites"    on public.favorites;
drop policy if exists "Allow authenticated selects on applications" on public.applications;
drop policy if exists "Allow authenticated inserts on applications" on public.applications;
drop policy if exists "Own favorites"    on public.favorites;
drop policy if exists "Own applications" on public.applications;
create policy "Own favorites" on public.favorites for all to authenticated
  using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);
create policy "Own applications" on public.applications for select to authenticated
  using (user_id = auth.uid()::text);

-- Any signed-in Supabase user could insert/update/delete listings directly. Listing
-- writes go through the server (verified agents only), so drop those policies.
drop policy if exists "Allow authenticated inserts on properties" on public.properties;
drop policy if exists "Allow authenticated updates on properties" on public.properties;
drop policy if exists "Allow authenticated deletes on properties" on public.properties;

-- Seller private details (legal name, phone, email, hostel/room) were readable by anyone
-- through the public marketplace_items SELECT policy. Hide that column from the public API.
revoke select on public.marketplace_items from anon, authenticated;
grant  select (id, listing_ref, status, data, created_at, updated_at)
  on public.marketplace_items to anon, authenticated;

-- 4. Accounts ----------------------------------------------------------------------
-- The old user-sync code created Auth users with passwords derived from their email and
-- a key published in the repo, so anyone could compute a user's password. UniNest signs
-- people in with Google or an emailed 6-digit code only, so password hashes are cleared:
-- password sign-in becomes impossible, Google / email-code sign-in is unaffected.
update auth.users set encrypted_password = '' where encrypted_password <> '';

-- Public (anon-key) callers could create auth users and edit any profile row.
revoke execute on function public.register_uninest_user(text, text) from public, anon, authenticated;
revoke execute on function public.cleanup_sold_items()              from public, anon, authenticated;
revoke insert, update, delete on public.users from anon, authenticated;

commit;
