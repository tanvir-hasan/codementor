-- CURRENT SUSPENDED SCHEMA: after 20261204000100, isolated development DB only.
-- PREPARED ONLY. No RPC invocations, application fixtures, jobs or privilege changes.
-- Named-role checks include inherited/PUBLIC privileges. PUBLIC itself is grantee=0.
-- Assessment service_role defaults are reported, not guessed as a verified baseline.
-- Exact before/after preservation additionally requires authorized catalog evidence.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
select plan(28);

-- Six effective denials, one for every named role/target pair.
select ok(not has_function_privilege(r.name,f.signature,'EXECUTE'),r.name||' denied EXECUTE on '||f.signature)
from (values ('anon'),('authenticated'),('service_role')) r(name)
cross join (values
 ('public.practice_begin_submission(uuid,text,text,text,uuid)'),
 ('public.practice_claim_jobs(uuid,uuid)')
) f(signature) order by f.signature,r.name;

-- NULL proacl means default privileges, not an empty ACL. Resolve OIDs at runtime;
-- never compare saved numeric OIDs or depend on ACL/catalog ordering.
select ok(not exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
 where a.grantee=0 and a.privilege_type='EXECUTE'),'PUBLIC has no EXECUTE on '||f.signature)
from (values
 ('public.practice_begin_submission(uuid,text,text,text,uuid)'),
 ('public.practice_claim_jobs(uuid,uuid)')
) f(signature) join pg_proc p on p.oid=f.signature::regprocedure order by f.signature;

-- Six preserved effective permissions from the owner-confirmed baseline.
select is(has_function_privilege(r.name,f.signature,'EXECUTE'),
 case when f.kind='record' then r.name='service_role' else r.name in ('authenticated','service_role') end,
 'Preserved '||f.kind||' access for '||r.name)
from (values ('anon'),('authenticated'),('service_role')) r(name)
cross join (values
 ('record','public.practice_record_job(uuid,uuid,uuid,text,jsonb,boolean)'),
 ('detail','public.practice_submission_details(uuid)')
) f(kind,signature) order by f.signature,r.name;

select ok(not exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
 where a.grantee=0 and a.privilege_type='EXECUTE'),'Preserved PUBLIC denial on '||f.signature)
from (values
 ('public.practice_record_job(uuid,uuid,uuid,text,jsonb,boolean)'),
 ('public.practice_submission_details(uuid)')
) f(signature) join pg_proc p on p.oid=f.signature::regprocedure order by f.signature;

-- Eight source-defined assessment grants: four authenticated allows/anon denies.
select is(has_function_privilege(r.name,f.signature,'EXECUTE'),r.name='authenticated',
 'Assessment access retained for '||r.name||': '||f.signature)
from (values ('anon'),('authenticated')) r(name)
cross join (values
 ('public.assessment_start_attempt(uuid,text)'),
 ('public.assessment_save_response(uuid,uuid,text,boolean,integer)'),
 ('public.assessment_submit_attempt(uuid,integer)'),
 ('public.assessment_attempt_details(uuid)')
) f(signature) order by f.signature,r.name;

-- Four PUBLIC assessment denials; default service-role privileges are not assumed.
select ok(not exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
 where a.grantee=0 and a.privilege_type='EXECUTE'),'Assessment PUBLIC denial retained: '||f.signature)
from (values
 ('public.assessment_start_attempt(uuid,text)'),
 ('public.assessment_save_response(uuid,uuid,text,boolean,integer)'),
 ('public.assessment_submit_attempt(uuid,integer)'),
 ('public.assessment_attempt_details(uuid)')
) f(signature) join pg_proc p on p.oid=f.signature::regprocedure order by f.signature;

select diag('OBSERVATION ONLY, not a preservation assertion: service_role EXECUTE on '||f.signature||' = '||has_function_privilege('service_role',f.signature,'EXECUTE')::text)
from (values
 ('public.assessment_start_attempt(uuid,text)'),
 ('public.assessment_save_response(uuid,uuid,text,boolean,integer)'),
 ('public.assessment_submit_attempt(uuid,integer)'),
 ('public.assessment_attempt_details(uuid)')
) f(signature) order by f.signature;
select * from finish();
rollback;
