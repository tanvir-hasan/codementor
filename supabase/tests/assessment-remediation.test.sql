-- CURRENT SUSPENDED SCHEMA: after all six migrations, including 20261204000100.
-- PREPARED, NOT EXECUTED HERE. No execution jobs or provider calls.
-- Former enabled-policy suite is archived in docs/DATABASE_DESIGN.md.
-- Sequential boundary tests do not establish concurrent-connection behavior.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
set local row_security=on;
set local "request.jwt.claim.sub"='';
set local "request.jwt.claim.role"='';
set local "request.jwt.claims"='{}';
select no_plan();
create temporary table remediation_fixture (
  student uuid default gen_random_uuid(), retake_student uuid default gen_random_uuid(),
  assessment uuid, attempt uuid, item uuid, exercise uuid, fifth_attempt uuid
);
insert into remediation_fixture(assessment,item,exercise)
 select a.id,i.id,i.exercise_id from public.assessments a join public.assessment_items i on i.assessment_id=a.id
 where a.slug='fundamentals-baseline' and a.version=1 and i.position=1;
do $$ begin if (select count(*) from remediation_fixture)<>1 then raise exception 'Expected reviewed assessment seed is missing'; end if; end $$;
insert into auth.users(id) select student from remediation_fixture union all select retake_student from remediation_fixture;
grant select,update on remediation_fixture to authenticated;

-- Verify the actual seeded versions, subjects, order and points, not just count.
select is((select count(*)::int from public.assessment_items where assessment_id='a1000000-0000-4000-8000-000000000001'),4,'baseline has exactly four items');
select is((select count(*)::int from public.assessment_items where assessment_id='a1000000-0000-4000-8000-000000000002'),3,'DS has exactly three items');
select is((select count(*)::int from (values
 ('fundamentals-baseline','sum-two-integers','10000000-0000-4000-8000-000000000001'::uuid,1,25),
 ('fundamentals-baseline','even-or-odd','10000000-0000-4000-8000-000000000001'::uuid,2,25),
 ('fundamentals-baseline','sum-even-range','10000000-0000-4000-8000-000000000001'::uuid,3,25),
 ('fundamentals-baseline','array-maximum','10000000-0000-4000-8000-000000000001'::uuid,4,25),
 ('data-structures-checkpoint','linear-search','10000000-0000-4000-8000-000000000002'::uuid,1,10),
 ('data-structures-checkpoint','stack-operations','10000000-0000-4000-8000-000000000002'::uuid,2,10),
 ('data-structures-checkpoint','queue-operations','10000000-0000-4000-8000-000000000002'::uuid,3,10)
 ) x(assessment_slug,exercise_slug,subject_id,position,points)
 join public.assessments a on a.slug=x.assessment_slug and a.version=1 and a.subject_id=x.subject_id and a.published
 join public.assessment_items i on i.assessment_id=a.id and i.position=x.position and i.max_points=x.points and i.subject_id=x.subject_id
 join public.exercises e on e.id=i.exercise_id and e.slug=x.exercise_slug and e.version=1 and e.subject_id=x.subject_id),7,'all seven exact seed mappings match');

set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student from remediation_fixture),'role','authenticated')::text,true);
update remediation_fixture set attempt=public.assessment_start_attempt(assessment,'c');
select throws_ok($$select public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),E'\t\n\r',true,0)$$,'22023',null,'direct RPC rejects tabs/newlines-only included source');
select throws_ok($$select public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),U&'\00A0\FEFF\2028\2029\3000',true,0)$$,'22023',null,'direct RPC rejects ECMAScript Unicode whitespace');
select throws_ok($$select public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),'   ',true,0)$$,'22023',null,'direct RPC rejects spaces-only included source');
do $$ declare f remediation_fixture; revision integer:=0; begin
  select * into f from remediation_fixture;
  for n in 1..50 loop
    revision:=public.assessment_save_response(f.attempt,f.item,'TEST-ONLY answer '||n,true,revision);
  end loop;
end $$;
select is((select count(*)::int from public.submissions where assessment_attempt_id=(select attempt from remediation_fixture)),50,'50 distinct included snapshots permitted');
select is(public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),'TEST-ONLY answer 50',true,50),50,'unchanged save consumes neither snapshot nor revision');
select throws_ok($$select public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),'TEST-ONLY answer 51',true,50)$$,'P0001',null,'51st distinct snapshot rejected');
select is((select revision from public.assessment_attempts where id=(select attempt from remediation_fixture)),50,'rejected save preserves revision');
select is((select draft_source from public.assessment_responses where attempt_id=(select attempt from remediation_fixture) and item_id=(select item from remediation_fixture)),'TEST-ONLY answer 50','rejected save preserves included source');
select is(public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),E'\t\n',false,50),51,'draft saving still allowed at snapshot limit');
select is(public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),'TEST-ONLY answer 50',true,51),52,'previous captured source can be included again at limit');
select is((select count(*)::int from public.submissions where assessment_attempt_id=(select attempt from remediation_fixture)),50,'reselection does not allocate snapshot 51');

-- Admission is now denied regardless of snapshot count or idempotency key.
-- Enabled-policy quota/idempotency tests remain in the labelled historical archive.
select ok(not has_function_privilege('authenticated','public.practice_begin_submission(uuid,text,text,text,uuid)','EXECUTE'),'Practice creation remains suspended after 50 assessment snapshots');
select ok(not has_function_privilege('service_role','public.practice_claim_jobs(uuid,uuid)','EXECUTE'),'Worker claiming remains suspended during assessment use');
reset role;
select is((select count(*)::int from private.execution_jobs j join public.submissions s on s.id=j.submission_id where s.assessment_attempt_id=(select attempt from remediation_fixture)),0,'assessment snapshots have no legacy jobs');
select is((select count(*)::int from public.submissions where student_id=(select student from remediation_fixture) and assessment_attempt_id is null),0,'assessment remediation creates no ordinary Practice submissions');
set local role authenticated;
select is(public.assessment_submit_attempt((select attempt from remediation_fixture),52),'submitted','snapshot limit does not prevent final submission');
select is((select earned_points from public.assessment_attempts where id=(select attempt from remediation_fixture)),null::numeric,'no fake grading introduced by write limits');

reset role;
select throws_ok($$insert into public.assessment_attempts(student_id,assessment_id,language,attempt_number,possible_points,status,grading_status,started_at,submitted_at) select retake_student,assessment,'c',1,100,'submitted','unavailable',now(),now()-interval '1 second' from remediation_fixture$$,'23514',null,'submitted timestamp cannot precede start');
select throws_ok($$insert into public.assessment_attempts(student_id,assessment_id,language,attempt_number,possible_points,status,grading_status,started_at,submitted_at,completed_at,earned_points) select retake_student,assessment,'c',1,100,'completed','completed',now()-interval '1 hour',now(),now()-interval '1 second',0 from remediation_fixture$$,'23514',null,'completion cannot precede submission');
-- An older immutable historical fixture must not consume today's retake budget.
insert into public.assessment_attempts(student_id,assessment_id,language,attempt_number,possible_points,status,grading_status,started_at,submitted_at,completed_at,earned_points)
 select retake_student,assessment,'c',1,100,'completed','completed',now()-interval '25 hours',now()-interval '25 hours',now()-interval '25 hours',0 from remediation_fixture;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',(select retake_student from remediation_fixture),'role','authenticated')::text,true);
do $$ declare f remediation_fixture; active uuid; begin
  select * into f from remediation_fixture;
  for n in 1..4 loop
    active:=public.assessment_start_attempt(f.assessment,'c');
    perform public.assessment_submit_attempt(active,0);
  end loop;
end $$;
update remediation_fixture set fifth_attempt=public.assessment_start_attempt(assessment,'c');
select is(public.assessment_start_attempt((select assessment from remediation_fixture),'c'),(select fifth_attempt from remediation_fixture),'continuation is allowed with five recent starts');
select is(public.assessment_submit_attempt((select fifth_attempt from remediation_fixture),0),'completed','fifth retake may complete normally');
select throws_ok($$select public.assessment_start_attempt((select assessment from remediation_fixture),'c')$$,'P0001',null,'sixth new attempt inside 24 hours rejected');
select is((select count(*)::int from public.assessment_attempts where student_id=(select retake_student from remediation_fixture)),6,'old history retained plus five recent attempts, with no partial sixth start');
select is((select count(*)::int from public.assessment_responses where student_id=(select retake_student from remediation_fixture)),20,'rejected start adds no response records');
select * from finish();
rollback;
