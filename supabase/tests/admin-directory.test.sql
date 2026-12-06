-- Gate A: local transaction-only profiles/memberships; no real admin promotion.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
set local row_security=on;
set local timezone='UTC';
set local "request.jwt.claim.sub"='';
set local "request.jwt.claim.role"='';
set local "request.jwt.claims"='{}';
select no_plan();

create temporary table directory_fixture (
  student uuid default gen_random_uuid(), administrator uuid default gen_random_uuid(),
  revoked uuid default gen_random_uuid(), other_a uuid default gen_random_uuid(), other_b uuid default gen_random_uuid(),
  expected_total bigint
);
insert into directory_fixture default values;
insert into auth.users(id)
 select student from directory_fixture union all select administrator from directory_fixture
 union all select revoked from directory_fixture union all select other_a from directory_fixture union all select other_b from directory_fixture;
-- Exceed both default and maximum page sizes, using SQL-only rollback fixtures.
create temporary table directory_extra_users(id uuid primary key);
insert into directory_extra_users select gen_random_uuid() from generate_series(1,51);
insert into auth.users(id) select id from directory_extra_users;
update public.profiles set display_name=case when id=(select student from directory_fixture) then null else 'TEST-ONLY directory profile' end,
  preferred_language=case when id=(select administrator from directory_fixture) then 'cpp' else 'c' end,
  created_at='2000-01-01T00:00:00.123456+00'::timestamptz
 where id in (select student from directory_fixture union all select administrator from directory_fixture
 union all select revoked from directory_fixture union all select other_a from directory_fixture union all select other_b from directory_fixture);
insert into private.admin_memberships(user_id,grant_reason) select administrator,'TEST-ONLY directory active' from directory_fixture;
insert into private.admin_memberships(user_id,grant_reason) select revoked,'TEST-ONLY directory revoked' from directory_fixture;
update private.admin_memberships set status='revoked',revocation_reason='TEST-ONLY directory revocation' where user_id=(select revoked from directory_fixture);
update directory_fixture set expected_total=(select count(*) from public.profiles);
create temporary table directory_expected as
 select row_number() over(order by p.created_at,p.id) ordinal,p.id,p.display_name,p.preferred_language,p.created_at from public.profiles p;
create temporary table directory_pages(page_number integer primary key,payload jsonb not null);
grant select on directory_fixture,directory_expected to authenticated;
grant select,insert on directory_pages to authenticated;

select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='public.admin_profile_directory(integer,timestamptz,uuid)'::regprocedure),'directory uses SECURITY DEFINER and empty search path');
select ok(has_function_privilege('authenticated','public.admin_profile_directory(integer,timestamptz,uuid)','EXECUTE'),'authenticated may invoke guarded directory');
select ok(not has_function_privilege(r.name,'public.admin_profile_directory(integer,timestamptz,uuid)','EXECUTE'),r.name||' has no directory EXECUTE') from (values('anon'),('service_role')) r(name);
select ok(not exists(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
 where p.oid='public.admin_profile_directory(integer,timestamptz,uuid)'::regprocedure and a.grantee=0 and a.privilege_type='EXECUTE'),'PUBLIC has no directory EXECUTE');

set local role anon;
select throws_ok($$select public.admin_profile_directory()$$,'42501',null,'anonymous directory request denied');
set local role service_role;
select throws_ok($$select public.admin_profile_directory()$$,'42501',null,'service_role directory request denied');
set local role authenticated;
select throws_ok($$select public.admin_profile_directory()$$,'42501',null,'missing authenticated identity denied');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student from directory_fixture),'role','authenticated','user_metadata',jsonb_build_object('role','admin'))::text,true);
select throws_ok($$select public.admin_profile_directory()$$,'42501',null,'ordinary student cannot directly invoke directory for data or totals');
select throws_ok($$select public.admin_profile_directory(0)$$,'42501',null,'membership check precedes pagination validation');
select is((select count(*) from public.profiles),1::bigint,'student sees only own profile');
select is((select count(*) from public.profiles where id=(select administrator from directory_fixture)),0::bigint,'student cannot directly read administrator profile');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select revoked from directory_fixture),'role','authenticated')::text,true);
select throws_ok($$select public.admin_profile_directory()$$,'42501',null,'revoked administrator denied');

select set_config('request.jwt.claims',jsonb_build_object('sub',(select administrator from directory_fixture),'role','authenticated')::text,true);
select is((select count(*) from public.profiles),1::bigint,'administrator still has only own-profile direct SELECT');
select is((select count(*) from public.profiles where id=(select student from directory_fixture)),0::bigint,'directory does not grant direct cross-student SELECT');
select ok(not has_table_privilege('authenticated','public.profiles',p.name),'profile '||p.name||' remains denied') from (values('INSERT'),('UPDATE'),('DELETE')) p(name);
select throws_ok($$update public.profiles set display_name='forged'$$,'42501',null,'administrator cannot directly modify profiles');
select throws_ok($$select * from private.admin_memberships$$,'42501',null,'directory does not expose memberships');
select throws_ok($$select public.admin_profile_directory(p_user_id := gen_random_uuid())$$,'42883',null,'no caller-supplied identity parameter exists');
select throws_ok('select public.admin_profile_directory('||v.value||')','22023',null,'invalid page size rejected: '||v.value) from (values('0'),('-1'),('51'),('NULL')) v(value);
select throws_ok($$select public.admin_profile_directory(1,now(),null)$$,'22023',null,'timestamp-only cursor rejected');
select throws_ok($$select public.admin_profile_directory(1,null,gen_random_uuid())$$,'22023',null,'UUID-only cursor rejected');
select throws_ok($$select public.admin_profile_directory(1,'not-a-date'::timestamptz,gen_random_uuid())$$,'22007',null,'malformed timestamp rejected by typed contract');
select throws_ok($$select public.admin_profile_directory(1,now(),'not-a-uuid'::uuid)$$,'22P02',null,'malformed UUID rejected by typed contract');
select throws_ok($$select public.admin_profile_directory(1,now(),gen_random_uuid())$$,'22023',null,'nonexistent boundary rejected');
select throws_ok($$select public.admin_profile_directory(1,'2000-01-01T00:00:00.123457+00'::timestamptz,(select student from directory_fixture))$$,'22023',null,'manipulated timestamp/UUID pair rejected');

-- Traverse the actual global directory without assuming existing local counts.
do $$ declare boundary_time timestamptz; boundary_id uuid; response jsonb; n integer:=1; begin
 loop
  response:=public.admin_profile_directory(2,boundary_time,boundary_id);
  insert into directory_pages values(n,response);
  exit when response->'next_cursor'='null'::jsonb;
  boundary_time:=(response->'next_cursor'->>'created_at')::timestamptz;
  boundary_id:=(response->'next_cursor'->>'id')::uuid;
  n:=n+1;
  if n>(select expected_total+1 from directory_fixture) then raise exception 'Pagination failed to terminate'; end if;
 end loop;
end $$;
select is((select array_agg(k order by k) from jsonb_object_keys((select payload from directory_pages where page_number=1)) k),array['next_cursor','profiles','total_count'],'envelope exposes only page metadata');
select ok((select bool_and(jsonb_array_length(payload->'profiles') between 1 and 2) from directory_pages),'every populated page respects requested size');
select ok((select bool_and((payload->>'total_count')::bigint=(select expected_total from directory_fixture)) from directory_pages),'total counts all profiles, not remaining/page rows');
select is((select count(*) from directory_pages d cross join lateral jsonb_array_elements(d.payload->'profiles') item),(select expected_total from directory_fixture),'all registered profiles are returned across pages');
select is((select count(distinct item->>'id') from directory_pages d cross join lateral jsonb_array_elements(d.payload->'profiles') item),(select expected_total from directory_fixture),'pagination has no duplicates');
select is((select jsonb_agg(item order by d.page_number,item_order) from directory_pages d cross join lateral jsonb_array_elements(d.payload->'profiles') with ordinality a(item,item_order)),
 (select jsonb_agg(to_jsonb(e)-'ordinal' order by e.ordinal) from directory_expected e),'projection, values and timestamp/UUID ordering exactly match approved metadata');
select ok(not exists(select 1 from directory_pages d cross join lateral jsonb_array_elements(d.payload->'profiles') a(item)
 where (select array_agg(k order by k) from jsonb_object_keys(item) k)<>array['created_at','display_name','id','preferred_language']),'every profile has exactly four approved keys');
select ok(exists(select 1 from directory_pages d cross join lateral jsonb_array_elements(d.payload->'profiles') a(item) where item->>'id'=(select administrator::text from directory_fixture)),'administrator profiles are included');
select ok(exists(select 1 from directory_pages d cross join lateral jsonb_array_elements(d.payload->'profiles') a(item) where item->>'id'=(select student::text from directory_fixture) and item->'display_name'='null'::jsonb),'nullable display names are retained');
select is(public.admin_profile_directory(2),(select payload from directory_pages where page_number=1),'repeating first page is deterministic for unchanged data');
select is(jsonb_array_length(public.admin_profile_directory(1)->'profiles'),1,'minimum page size supported');
select is(jsonb_array_length(public.admin_profile_directory(50)->'profiles'),least(50,(select expected_total::integer from directory_fixture)),'maximum page size supported');
select is(jsonb_array_length(public.admin_profile_directory()->'profiles'),least(25,(select expected_total::integer from directory_fixture)),'default page size is bounded');
select is(public.admin_profile_directory(2,(select created_at from directory_expected order by ordinal desc limit 1),(select id from directory_expected order by ordinal desc limit 1))->'profiles','[]'::jsonb,'cursor at final record returns an empty page');
select is((public.admin_profile_directory(2,(select created_at from directory_expected order by ordinal desc limit 1),(select id from directory_expected order by ordinal desc limit 1))->>'total_count')::bigint,(select expected_total from directory_fixture),'empty terminal page retains authorized total');
select is((select payload->'next_cursor' from directory_pages order by page_number desc limit 1),'null'::jsonb,'last populated page has no continuation');
select ok(not has_function_privilege('authenticated','public.practice_begin_submission(uuid,text,text,text,uuid)','EXECUTE'),'Practice admission remains suspended');
select ok(not has_function_privilege('service_role','public.practice_claim_jobs(uuid,uuid)','EXECUTE'),'worker claiming remains suspended');

reset role;
update private.admin_memberships set status='revoked',revocation_reason='TEST-ONLY post-page revocation' where user_id=(select administrator from directory_fixture) and status='active';
set local role authenticated;
select throws_ok($$select public.admin_profile_directory()$$,'42501',null,'revocation denies a subsequent directory call');
reset role;
select * from finish();
rollback;
