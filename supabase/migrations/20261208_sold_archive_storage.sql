-- =============================================================================
-- UniNest · 2026-12-08 · Permanent Sold Records & Storage Media Purging
--
-- Keeps sold properties and sold marketplace items permanently in Postgres as
-- lightweight ledger records while tracking when heavy media in Storage has
-- been purged to save storage costs.
-- =============================================================================
begin;

alter table public.properties
  add column if not exists media_purged_at timestamptz;

alter table public.marketplace_items
  add column if not exists media_purged_at timestamptz;

create index if not exists properties_sold_media_purge_idx
  on public.properties (sold_at)
  where is_sold = true and media_purged_at is null;

create index if not exists marketplace_items_sold_media_purge_idx
  on public.marketplace_items (updated_at)
  where status = 'Sold' and media_purged_at is null;

-- Never delete sold properties or sold marketplace items; only clean up old rejected drafts.
create or replace function public.cleanup_sold_items()
  returns void
  language plpgsql
  security definer
  set search_path = public
as $function$
begin
  delete from public.marketplace_items
  where status = 'Rejected'
    and updated_at < now() - interval '14 days';
end;
$function$;

revoke execute on function public.cleanup_sold_items() from public, anon, authenticated;

commit;
