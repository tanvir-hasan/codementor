-- Local acceptance only. Random SQL-only users and memberships roll back.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
set local row_security=on;
set local "request.jwt.claim.sub"='';
set local "request.jwt.claim.role"='';
set local "request.jwt.claims"='{}';
select no_plan();
create temporary table admin_fixture (
  student uuid default gen_random_uuid(), administrator uuid default gen_random_uuid(),
  revoked uuid default gen_random_uuid(), membership uuid default gen_random_uuid()
);
insert into admin_fixture default values;
insert into auth.users(id) select student from admin_fixture union all select administrator from admin_fixture union all select revoked from admin_fixture;
grant select on admin_fixture to authenticated;

select ok((select relrowsecurity from pg_class where oid='private.admin_memberships'::regclass),'membership RLS enabled');
select is((select count(*)::integer from private.admin_memberships where user_id in (select student from admin_fixture union all select administrator from admin_fixture union all select revoked from admin_fixture)),0,'ordinary registration never grants membership');
select ok(not has_table_privilege(r.name,'private.admin_memberships',p.name),r.name||' denied membership '||p.name)
 from (values('anon'),('authenticated'),('service_role')) r(name)
 cross join (values('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE')) p(name);
select ok(not has_function_privilege(r.name,'public.current_user_is_admin()','EXECUTE'),r.name||' cannot invoke membership check')
 from (values('anon'),('service_role')) r(name);
select ok(has_function_privilege('authenticated','public.current_user_is_admin()','EXECUTE'),'authenticated may check own membership');
select ok(not exists(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
 where p.oid='public.current_user_is_admin()'::regprocedure and a.grantee=0 and a.privilege_type='EXECUTE'),'PUBLIC cannot execute membership check');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='public.current_user_is_admin()'::regprocedure),'membership checker is SECURITY DEFINER with empty search path');
select is((select pronargs::integer from pg_proc where oid='public.current_user_is_admin()'::regprocedure),0,'no caller-supplied identity argument');

-- Test owner only: promote random transaction-local fixtures, never real users.
insert into private.admin_memberships(id,user_id,grant_reason)
 select membership,administrator,'TEST-ONLY active grant' from admin_fixture;
insert into private.admin_memberships(user_id,grant_reason)
 select revoked,'TEST-ONLY revoked grant' from admin_fixture;
update private.admin_memberships set status='revoked',revocation_reason='TEST-ONLY revocation'
 where user_id=(select revoked from admin_fixture);
select throws_ok($$insert into private.admin_memberships(user_id,grant_reason) select administrator,'TEST-ONLY duplicate' from admin_fixture$$,'23505',null,'only one active membership per user');
select throws_ok($$insert into private.admin_memberships(user_id,grant_reason) values(gen_random_uuid(),'TEST-ONLY missing user')$$,'23503',null,'membership requires an existing Auth user');
select throws_ok($$update private.admin_memberships set status='active' where user_id=(select revoked from admin_fixture)$$,'55000',null,'revoked history cannot be reactivated');
select throws_ok($$update private.admin_memberships set grant_reason='rewritten' where id=(select membership from admin_fixture)$$,'55000',null,'grant audit fields immutable');
select throws_ok($$delete from private.admin_memberships where id=(select membership from admin_fixture)$$,'55000',null,'membership history cannot be deleted');

set local role anon;
select throws_ok($$select public.current_user_is_admin()$$,'42501',null,'anonymous invocation denied');
set local role authenticated;
select is(public.current_user_is_admin(),false,'authenticated role without identity fails closed');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student from admin_fixture),'role','authenticated','user_metadata',jsonb_build_object('role','admin'))::text,true);
select is(public.current_user_is_admin(),false,'student without membership cannot authorize through metadata');
select throws_ok($$select * from private.admin_memberships$$,'42501',null,'membership records not readable by students');
select throws_ok($$insert into private.admin_memberships(user_id,grant_reason) values(auth.uid(),'self grant')$$,'42501',null,'student cannot grant themselves membership');
select throws_ok($$update private.admin_memberships set status='revoked',revocation_reason='forged'$$,'42501',null,'student cannot modify or revoke memberships');
select throws_ok($$delete from private.admin_memberships$$,'42501',null,'student cannot delete membership history');
select is((select count(*)::integer from public.profiles),1,'student profile RLS remains own-only');
select throws_ok($$update public.profiles set display_name='forged'$$,'42501',null,'student profile mutation permissions unchanged');
select ok(not has_function_privilege('authenticated','public.practice_begin_submission(uuid,text,text,text,uuid)','EXECUTE'),'Practice admission stays suspended');
select ok(not has_function_privilege('service_role','public.practice_claim_jobs(uuid,uuid)','EXECUTE'),'worker claiming stays suspended');

select set_config('request.jwt.claims',jsonb_build_object('sub',(select administrator from admin_fixture),'role','authenticated')::text,true);
select is(public.current_user_is_admin(),true,'active administrator recognized');
select is((select count(*)::integer from public.profiles),1,'application admin does not gain cross-student table access');
select throws_ok($$insert into private.admin_memberships(user_id,grant_reason) values(auth.uid(),'self regrant')$$,'42501',null,'application admin is not a membership manager');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select revoked from admin_fixture),'role','authenticated')::text,true);
select is(public.current_user_is_admin(),false,'revoked administrator denied');

reset role;
update private.admin_memberships set status='revoked',revocation_reason='TEST-ONLY active revocation'
 where id=(select membership from admin_fixture);
select ok((select revoked_at>=granted_at and granted_by_db_role=session_user and revoked_by_db_role=session_user from private.admin_memberships where id=(select membership from admin_fixture)),'grant and revocation timestamps/database actors recorded');
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',(select administrator from admin_fixture),'role','authenticated')::text,true);
select is(public.current_user_is_admin(),false,'next check observes revocation');
reset role;
insert into private.admin_memberships(user_id,grant_reason) select administrator,'TEST-ONLY new grant period' from admin_fixture;
select is((select count(*)::integer from private.admin_memberships where user_id=(select administrator from admin_fixture)),2,'regrant retains revoked grant history');
set local role authenticated;
select is(public.current_user_is_admin(),true,'new grant period restores authorization');
reset role;
select * from finish();
rollback;
