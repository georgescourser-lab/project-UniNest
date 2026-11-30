-- marketplace_items table with CORRECT RLS (no revoke-all pattern)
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

alter table public.marketplace_items enable row level security;

-- Drop old policies that may be conflicting
drop policy if exists "Anyone can view marketplace items" on public.marketplace_items;
drop policy if exists "Service role full access" on public.marketplace_items;

-- Allow anon + authenticated to SELECT all columns
grant usage on schema public to anon, authenticated;
grant select on public.marketplace_items to anon, authenticated;
grant all on public.marketplace_items to service_role;

-- RLS: anyone can read
create policy "Anyone can view marketplace items"
  on public.marketplace_items
  for select
  to anon, authenticated
  using (true);

-- RLS: service_role can do everything
create policy "Service role full access"
  on public.marketplace_items
  for all
  to service_role
  using (true)
  with check (true);
