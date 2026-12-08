-- =============================================================================
-- UniNest · 2026-12-08 · Database Hardening, Agent Seeding & Performance
-- =============================================================================
begin;

-- 1. Seed public.agents so properties_agent_id_fkey always resolves -----------
insert into public.agents (id, name, email, whatsapp, image, rating, reviews, listings_count, campus)
values
  (1, 'George Scourser', 'georgescourser@gmail.com', '+254700000001', '/images/agent-george.jpg', 5.0, 24, 0, 'KU, UoN, USIU, Moi'),
  (2, 'Odero Carilus', 'oderocarilus@gmail.com', '+254700000002', '/images/odero.jpg', 5.0, 19, 0, 'JKUAT, Strathmore, Daystar, MKU, Egerton')
on conflict (id) do update set
  name = excluded.name,
  email = excluded.email,
  whatsapp = excluded.whatsapp,
  image = excluded.image,
  campus = excluded.campus;

-- Keep public.users.role in sync for seeded agent emails
update public.users u
set role = 'agent'
where lower(u.email) in (select lower(a.email) from public.agents a where a.email is not null)
  and u.role <> 'agent';

-- 2. Security advisors fixes --------------------------------------------------
-- Revoke public/anon/authenticated execution of SECURITY DEFINER trigger function
revoke execute on function public.handle_auth_user_sync() from public, anon, authenticated;

-- Lock mutable search_path on cleanup_sold_items()
alter function public.cleanup_sold_items() set search_path = public;

-- Public comments/reviews are disabled in app logic; block direct REST inserts
drop policy if exists "Allow authenticated inserts on reviews" on public.reviews;

-- Add explicit RLS policies on public.inquiries
drop policy if exists "Service role full access on inquiries" on public.inquiries;
create policy "Service role full access on inquiries"
  on public.inquiries for all to service_role
  using (true) with check (true);

drop policy if exists "Own inquiries" on public.inquiries;
create policy "Own inquiries"
  on public.inquiries for select to authenticated
  using (user_id = (select auth.uid())::text);

-- 3. Performance advisors fixes & hot-path indexes ----------------------------
-- Wrap auth.uid() in (select auth.uid()) to avoid per-row initplan re-evaluation
drop policy if exists "Own favorites" on public.favorites;
create policy "Own favorites"
  on public.favorites for all to authenticated
  using (user_id = (select auth.uid())::text)
  with check (user_id = (select auth.uid())::text);

drop policy if exists "Own applications" on public.applications;
create policy "Own applications"
  on public.applications for select to authenticated
  using (user_id = (select auth.uid())::text);

-- Remove duplicate permissive SELECT policies on agents and properties
drop policy if exists "Public Read Access" on public.agents;
drop policy if exists "Public Read Access" on public.properties;

-- Cover foreign keys on applications and favorites
create index if not exists applications_property_id_idx on public.applications (property_id);
create index if not exists favorites_property_id_idx    on public.favorites (property_id);

-- Drop redundant duplicate indexes
drop index if exists public.users_email_idx;
drop index if exists public.properties_is_sold_idx;
drop index if exists public.marketplace_items_status_idx;

-- Targeted indexes for hot queries
create index if not exists properties_sold_at_idx  on public.properties (sold_at desc nulls last) where is_sold = true;
create index if not exists inquiries_user_id_idx   on public.inquiries (user_id) where user_id is not null;
create unique index if not exists agents_email_lower_idx on public.agents (lower(email));

commit;
