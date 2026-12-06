-- Authorization foundation only: no accounts are promoted and no admin UI is enabled.
begin;

create table private.admin_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'active' check (status in ('active','revoked')),
  granted_at timestamptz not null default clock_timestamp(),
  granted_by uuid references auth.users(id) on delete restrict,
  grant_reason text not null check (length(grant_reason) between 1 and 1000 and grant_reason ~ '[^[:space:]]'),
  granted_by_db_role name not null default session_user,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete restrict,
  revocation_reason text check (length(revocation_reason) between 1 and 1000 and revocation_reason ~ '[^[:space:]]'),
  revoked_by_db_role name,
  check ((status='active' and revoked_at is null and revoked_by is null and revocation_reason is null and revoked_by_db_role is null)
    or (status='revoked' and revoked_at is not null and revoked_at>=granted_at and revocation_reason is not null and revoked_by_db_role is not null))
);
create unique index admin_memberships_one_active on private.admin_memberships(user_id) where status='active';
alter table private.admin_memberships enable row level security;
revoke all on private.admin_memberships from public,anon,authenticated,service_role;
-- No policies: ordinary API roles cannot inspect or manage membership records.

-- Preserve each grant/revocation as history. A regrant requires a fresh row.
-- Invoker privileges suffice: there is deliberately no application writer.
create function private.admin_membership_guard() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='DELETE' then
    raise exception 'Administrator membership history cannot be deleted' using errcode='55000';
  elsif tg_op='INSERT' then
    if new.status<>'active' then
      raise exception 'New membership must be active' using errcode='55000';
    end if;
    new.granted_at:=clock_timestamp();
    new.granted_by_db_role:=session_user;
  else
    if old.status<>'active' or new.status<>'revoked' or
      (to_jsonb(new)-array['status','revoked_at','revoked_by','revocation_reason','revoked_by_db_role']) is distinct from
      (to_jsonb(old)-array['status','revoked_at','revoked_by','revocation_reason','revoked_by_db_role']) then
      raise exception 'Only active membership revocation is allowed' using errcode='55000';
    end if;
    new.revoked_at:=greatest(old.granted_at,clock_timestamp());
    new.revoked_by_db_role:=session_user;
  end if;
  return new;
end; $$;
revoke all on function private.admin_membership_guard() from public,anon,authenticated,service_role;
create trigger admin_membership_history before insert or update or delete on private.admin_memberships
  for each row execute function private.admin_membership_guard();

-- SECURITY DEFINER is necessary to read the otherwise inaccessible private
-- table. The caller can ask only about auth.uid(), never another supplied UUID.
create function public.current_user_is_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select (select auth.uid()) is not null and exists (
    select 1 from private.admin_memberships m
    where m.user_id=(select auth.uid()) and m.status='active'
  );
$$;
revoke all on function public.current_user_is_admin() from public,anon,authenticated,service_role;
grant execute on function public.current_user_is_admin() to authenticated;

commit;
