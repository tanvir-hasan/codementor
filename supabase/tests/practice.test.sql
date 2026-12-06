-- CURRENT SUSPENDED SCHEMA: after all six migrations, including 20261204000100.
-- PREPARED, NOT EXECUTED HERE. Authorized isolated development database only.
-- Complete former enabled-policy suite is archived in docs/DATABASE_DESIGN.md.
-- Fixtures below are synthetic job-free history rows, never execution requests.
-- No suspended privileges are restored. All fixture writes roll back.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
set local row_security=on;
set local "request.jwt.claim.sub"='';
set local "request.jwt.claim.role"='';
set local "request.jwt.claims"='{}';
do $$ begin
  if exists(select 1 from auth.users where id in ('93000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002'))
    or exists(select 1 from public.profiles where id in ('93000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002')) then
    raise exception 'Reserved practice test users exist; use an isolated database';
  end if;
end $$;
select no_plan();
create temporary table fixture_submissions(label text primary key,id uuid not null default gen_random_uuid());
create temporary table fixture_counts(jobs bigint,results bigint);
insert into fixture_counts select (select count(*) from private.execution_jobs),(select count(*) from private.test_case_results);
insert into auth.users(id) values ('93000000-0000-4000-8000-000000000001'),('93000000-0000-4000-8000-000000000002');
insert into fixture_submissions(label) values ('graded'),('sample'),('student-b');
-- Only the test owner inserts these inert rows. No creation/claim RPC is called.
insert into public.submissions(id,student_id,exercise_id,language,source_code,mode,idempotency_key,status,verdict,passed_tests,total_tests,finalized_at)
 select f.id,case when f.label='student-b' then '93000000-0000-4000-8000-000000000002'::uuid else '93000000-0000-4000-8000-000000000001'::uuid end,
   '70000000-0000-4000-8000-000000000001','c','TEST-ONLY historical source',case when f.label='sample' then 'sample' else 'evaluate' end,
   gen_random_uuid(),case when f.label='graded' then 'completed' else 'evaluation_error' end,
   case when f.label='graded' then 'accepted' end,case when f.label='graded' then 4 end,case when f.label='graded' then 4 end,now()
 from fixture_submissions f;
grant select on fixture_submissions to authenticated,service_role;

select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.exercises'::regclass,'public.exercise_languages'::regclass,'public.exercise_examples'::regclass,'public.submissions'::regclass,'private.exercise_test_cases'::regclass,'private.execution_jobs'::regclass,'private.test_case_results'::regclass)), 'RLS enabled on practice tables');
set local role anon;
select throws_ok('select * from public.exercises','42501',null,'Anonymous exercise access denied');
select ok(not has_function_privilege(current_user,'public.practice_begin_submission(uuid,text,text,text,uuid)','EXECUTE'),'Anonymous submission creation denied');
select ok(not has_function_privilege(current_user,'public.practice_claim_jobs(uuid,uuid)','EXECUTE'),'Anonymous worker claiming denied');

set local role authenticated;
set local "request.jwt.claims"='{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(current_user::text,'authenticated','Assertions use the real student role');
select ok((select not rolsuper and not rolbypassrls from pg_roles where rolname=current_user),'Student role cannot bypass RLS');
select is((select count(*)::integer from public.exercises),8,'Eight published exercises readable');
select is((select count(*)::integer from public.exercise_languages),16,'Both C and C++ available');
select is((select count(*)::integer from public.exercise_examples),16,'Public samples readable');
select throws_ok('select * from private.exercise_test_cases','42501',null,'Hidden inputs and expected outputs inaccessible');
select throws_ok('select * from private.execution_jobs','42501',null,'Provider tokens and jobs inaccessible');
select throws_ok('select * from private.test_case_results','42501',null,'Private results inaccessible');
select throws_ok($$update public.exercises set statement='tampered'$$,'42501',null,'Students cannot modify exercise content');
select throws_ok($$insert into public.submissions(student_id,exercise_id,language,source_code,mode,idempotency_key) values ('93000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000001','c','source','evaluate',gen_random_uuid())$$,'42501',null,'Direct/forged-owner submission insertion denied');
select ok(not has_function_privilege(current_user,'public.practice_begin_submission(uuid,text,text,text,uuid)','EXECUTE'),'Authenticated creation denied before validation, quotas or idempotency');
select ok(not has_function_privilege(current_user,'public.practice_claim_jobs(uuid,uuid)','EXECUTE'),'Student cannot claim jobs');
select ok(not has_function_privilege(current_user,'public.practice_record_job(uuid,uuid,uuid,text,jsonb,boolean)','EXECUTE'),'Student cannot forge recorded results');
select throws_ok($$update public.submissions set verdict='accepted',passed_tests=4,total_tests=4$$,'42501',null,'Student cannot edit authoritative outcomes');
select throws_ok('delete from public.submissions','42501',null,'Student cannot delete submission history');
select is((select count(*)::integer from public.submissions),2,'Student A sees only two owned historical rows');
select is((public.practice_submission_details((select id from fixture_submissions where label='graded'))->'submission'->>'verdict'),'accepted','Owned completed history remains readable (synthetic fixture, not grading proof)');
select is((public.practice_submission_details((select id from fixture_submissions where label='graded'))->'submission'->>'passed_tests'),'4','Recorded passed count remains readable');
select is((public.practice_submission_details((select id from fixture_submissions where label='graded'))->'samples'),'[]'::jsonb,'Graded history exposes no case diagnostics');
select doesnt_match(public.practice_submission_details((select id from fixture_submissions where label='graded'))::text,'"provider_token"[[:space:]]*:','History projection excludes provider tokens');
select is((public.practice_submission_details((select id from fixture_submissions where label='sample'))->'submission'->>'status'),'evaluation_error','Owned unavailable history remains readable');
select ok((select verdict is null and passed_tests is null and total_tests is null from public.submissions where id=(select id from fixture_submissions where label='sample')),'Unavailable fixture has no academic score');
select is(public.practice_submission_details((select id from fixture_submissions where label='student-b')),null::jsonb,'Student A cannot retrieve student B detail');

set local "request.jwt.claims"='{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(auth.uid(),'93000000-0000-4000-8000-000000000002'::uuid,'Second student identity active');
select is((select count(*)::integer from public.submissions),1,'Student B sees exactly their own historical row');
select ok(not exists(select 1 from public.submissions where student_id='93000000-0000-4000-8000-000000000001'),'Student B cannot SELECT student A history');
select is(public.practice_submission_details((select id from fixture_submissions where label='graded')),null::jsonb,'Foreign submission detail returns no information');
select is(public.practice_submission_details(gen_random_uuid()),null::jsonb,'Missing detail returns no information');

reset role;
set local role service_role;
select ok(not has_function_privilege(current_user,'public.practice_begin_submission(uuid,text,text,text,uuid)','EXECUTE'),'Service role cannot create practice submissions');
select ok(not has_function_privilege(current_user,'public.practice_claim_jobs(uuid,uuid)','EXECUTE'),'Service role cannot claim practice jobs');
select ok(has_function_privilege(current_user,'public.practice_record_job(uuid,uuid,uuid,text,jsonb,boolean)','EXECUTE'),'Service-role recording access retained');
select ok(has_function_privilege(current_user,'public.practice_submission_details(uuid)','EXECUTE'),'Existing service-role detail permission retained');
select throws_ok($$select public.practice_record_job('93000000-0000-4000-8000-000000000002',(select id from fixture_submissions where label='graded'),gen_random_uuid(),null,null,true)$$,'P0002','Submission not found','Recorder still rejects the wrong owner');
-- Completed submission returns before job lookup or any write. No job is needed.
select lives_ok($$select public.practice_record_job('93000000-0000-4000-8000-000000000001',(select id from fixture_submissions where label='graded'),gen_random_uuid(),null,null,true)$$,'Recorder retains its completed-submission no-op behavior');
reset role;
select is((select count(*) from private.execution_jobs),(select jobs from fixture_counts),'Current Practice tests created no execution jobs');
select is((select count(*) from private.test_case_results),(select results from fixture_counts),'Current Practice tests created no private test results');
select is((select status from public.submissions where id=(select id from fixture_submissions where label='graded')),'completed','Recorder no-op preserves historical completion');
select * from finish();
rollback;
