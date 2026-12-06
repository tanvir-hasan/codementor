-- Gate A only: a read-only registered-profile directory, not account management.
begin;

create function public.admin_profile_directory(
  p_limit integer default 25,
  p_after_created_at timestamptz default null,
  p_after_id uuid default null
) returns jsonb
language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare result jsonb;
begin
  -- Check inside the database, independently of any application/layout guard.
  if public.current_user_is_admin() is not true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_limit is null or p_limit<1 or p_limit>50 then
    raise exception 'Page size must be between 1 and 50' using errcode='22023';
  end if;
  if (p_after_created_at is null)<>(p_after_id is null) then
    raise exception 'Both cursor fields are required' using errcode='22023';
  end if;
  -- Typed arguments reject SQL fragments/malformed UUIDs or timestamps. Require
  -- the pair to identify an actual boundary, not an arbitrary filter expression.
  if p_after_id is not null and not exists (
    select 1 from public.profiles p where p.id=p_after_id and p.created_at=p_after_created_at
  ) then
    raise exception 'Cursor is no longer valid; restart pagination' using errcode='22023';
  end if;

  -- Count, page and continuation are computed in one statement/snapshot.
  with candidates as (
    select p.id,p.display_name,p.preferred_language,p.created_at
    from public.profiles p
    where p_after_id is null or (p.created_at,p.id)>(p_after_created_at,p_after_id)
    order by p.created_at,p.id limit (p_limit+1)
  ), page as (
    select c.id,c.display_name,c.preferred_language,c.created_at
    from candidates c order by c.created_at,c.id limit p_limit
  )
  select pg_catalog.jsonb_build_object(
    'total_count',(select pg_catalog.count(*) from public.profiles),
    'profiles',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id',p.id,'display_name',p.display_name,'preferred_language',p.preferred_language,'created_at',p.created_at
    ) order by p.created_at,p.id) from page p),'[]'::jsonb),
    'next_cursor',case when (select pg_catalog.count(*) from candidates)>p_limit then
      (select pg_catalog.jsonb_build_object('created_at',p.created_at,'id',p.id)
       from page p order by p.created_at desc,p.id desc limit 1)
      else null end
  ) into result;
  return result;
end; $$;

-- SECURITY DEFINER is necessary for cross-profile reads; never grant broad
-- table access. The existing current-caller checker is the sole role authority.
revoke all on function public.admin_profile_directory(integer,timestamptz,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.admin_profile_directory(integer,timestamptz,uuid) to authenticated;

commit;
