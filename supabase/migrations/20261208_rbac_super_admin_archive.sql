-- =============================================================================
-- UniNest · 2026-12-08 · 3-Tier RBAC (student / agent / super_admin) & Archiving
-- =============================================================================
begin;

-- 1. Property archive support (agents archive/edit; only super_admin deletes) --
alter table public.properties
  add column if not exists is_archived boolean not null default false;

alter table public.properties
  add column if not exists archived_at timestamptz;

create index if not exists properties_visible_idx
  on public.properties (is_sold, is_archived, id desc);

drop policy if exists "Anyone can view active properties" on public.properties;
create policy "Anyone can view active properties"
  on public.properties for select to anon, authenticated
  using (is_sold = false and is_archived = false);

-- 2. Agents sequence, active flag, and role support ----------------------------
create sequence if not exists public.agents_id_seq;

alter table public.agents
  alter column id set default nextval('public.agents_id_seq'::regclass);

select setval(
  'public.agents_id_seq',
  greatest((select coalesce(max(id), 2) from public.agents), 2),
  true
);

alter table public.agents
  add column if not exists is_active boolean not null default true;

alter table public.agents
  add column if not exists role text not null default 'agent';

-- Promote George to super_admin in both public.agents and public.users
update public.agents
set role = 'super_admin', is_active = true
where lower(email) = 'georgescourser@gmail.com';

update public.users
set role = 'super_admin'
where lower(email) = 'georgescourser@gmail.com';

-- 3. Update auth sync trigger so DB-managed roles are preserved on login -------
create or replace function public.handle_auth_user_sync()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
as $function$
declare
  v_email text := lower(trim(new.email));
  v_default_role text;
begin
  v_default_role := case
    when v_email = 'georgescourser@gmail.com' then 'super_admin'
    when exists (
      select 1 from public.agents a
      where lower(a.email) = v_email and coalesce(a.is_active, true) = true
    ) then 'agent'
    when v_email = 'oderocarilus@gmail.com' then 'agent'
    else 'student'
  end;

  insert into public.users (id, email, full_name, role, created_at, last_sign_in_at)
  values (
    new.id,
    v_email,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      new.raw_user_meta_data->>'display_name',
      split_part(new.email, '@', 1)
    ),
    v_default_role,
    coalesce(new.created_at, now()),
    coalesce(new.last_sign_in_at, now())
  )
  on conflict (email) do update set
    full_name = coalesce(excluded.full_name, public.users.full_name),
    role = case
      when v_email = 'georgescourser@gmail.com' then 'super_admin'
      else public.users.role
    end,
    last_sign_in_at = now();

  return new;
end;
$function$;

revoke execute on function public.handle_auth_user_sync() from public, anon, authenticated;

commit;
