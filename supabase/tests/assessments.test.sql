-- ISOLATED DEVELOPMENT DB ONLY, AFTER reviewed assessment migration.
-- Not executed by npm test. SQL fixtures are not usable login accounts.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
set local row_security=on;
set local "request.jwt.claim.sub"='';
set local "request.jwt.claim.role"='';
set local "request.jwt.claims"='{}';
select no_plan();
create temporary table assessment_fixture (student uuid,other_student uuid,assessment uuid,attempt uuid,other_attempt uuid,item uuid,exercise uuid,submission uuid,draft uuid default gen_random_uuid(),draft_v2 uuid default gen_random_uuid());
insert into assessment_fixture(student,other_student,assessment) values(gen_random_uuid(),gen_random_uuid(),(select id from public.assessments where slug='fundamentals-baseline' and version=1));
do $$ begin if (select assessment from assessment_fixture) is null then raise exception 'Apply reviewed assessment migration in an isolated database first'; end if; end $$;
insert into auth.users(id) select student from assessment_fixture union all select other_student from assessment_fixture;
grant select,update on assessment_fixture to authenticated;
insert into public.assessments(id,subject_id,slug,version,title,description)
 select draft,a.subject_id,'test-'||draft,1,'Test version 1','SQL fixture' from assessment_fixture f join public.assessments a on a.id=f.assessment
 union all select draft_v2,a.subject_id,'test-'||draft,2,'Test version 2','SQL fixture' from assessment_fixture f join public.assessments a on a.id=f.assessment;
insert into public.assessment_items(assessment_id,subject_id,exercise_id,position,max_points)
 select f.draft,i.subject_id,i.exercise_id,1,25 from assessment_fixture f join public.assessment_items i on i.assessment_id=f.assessment and i.position=1;
update public.assessments set published=true where id=(select draft from assessment_fixture);

select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.assessments'::regclass,'public.assessment_items'::regclass,'public.assessment_attempts'::regclass,'public.assessment_responses'::regclass,'private.assessment_grade_evidence'::regclass)), 'RLS enabled');
select is((select count(*)::int from public.assessment_items where assessment_id=(select assessment from assessment_fixture)),4,'baseline contains four curated items');
select is((select string_agg(e.slug,',' order by i.position) from public.assessment_items i join public.exercises e on e.id=i.exercise_id where assessment_id=(select assessment from assessment_fixture)), 'sum-two-integers,even-or-odd,sum-even-range,array-maximum', 'baseline ordering and exercise relationships');
select throws_ok($$update public.assessments set title='Changed' where slug='fundamentals-baseline'$$,'55000',null,'published assessment version immutable');
select throws_ok($$update public.assessment_items set max_points=99 where assessment_id=(select assessment from assessment_fixture)$$,'55000',null,'published item marks immutable');
select throws_ok($$update public.exercises set statement='Changed' where slug='sum-two-integers'$$,'55000',null,'referenced exercise version immutable');
select throws_ok($$update private.exercise_test_cases set expected_stdout='Changed' where exercise_id=(select id from public.exercises where slug='sum-two-integers')$$,'55000',null,'hidden suite version immutable');

set local role anon;
select throws_ok($$select * from public.assessments$$,'42501',null,'anonymous reads denied');
select throws_ok($$select public.assessment_start_attempt(gen_random_uuid(),'c')$$,'42501',null,'anonymous start denied');
set local role authenticated;
select throws_ok($$select public.assessment_start_attempt(gen_random_uuid(),'c')$$,'42501',null,'authenticated role without identity denied');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student from assessment_fixture),'role','authenticated')::text,true);
select is((select count(*)::int from public.assessments where id=(select draft_v2 from assessment_fixture)),0,'draft assessment version hidden by RLS');
select is((select version from public.assessments where id=(select draft from assessment_fixture)),1,'published version retains explicit identity');
update assessment_fixture set attempt=public.assessment_start_attempt(assessment,'c');
select is(public.assessment_start_attempt((select assessment from assessment_fixture),'c'),(select attempt from assessment_fixture),'repeated start continues same active attempt');
select throws_ok($$select public.assessment_start_attempt((select assessment from assessment_fixture),'cpp')$$,'22023',null,'active language cannot change');
select is((select count(*)::int from public.assessment_attempts),1,'student sees own attempt');
select throws_ok($$update public.assessment_attempts set earned_points=100$$,'42501',null,'student cannot write marks or ownership');
select throws_ok($$update public.assessment_responses set final_submission_id=gen_random_uuid()$$,'42501',null,'student cannot attach unchecked submission');
select throws_ok($$select * from private.assessment_grade_evidence$$,'42501',null,'private evidence inaccessible');
select throws_ok($$select * from private.exercise_test_cases$$,'42501',null,'hidden tests inaccessible');
select throws_ok($$select private.assessment_finalize((select attempt from assessment_fixture))$$,'42501',null,'student cannot finalize trusted grading');
update assessment_fixture set item=(select id from public.assessment_items where assessment_id=assessment_fixture.assessment and position=1), exercise=(select exercise_id from public.assessment_items where assessment_id=assessment_fixture.assessment and position=1);
select throws_ok($$select public.assessment_save_response((select attempt from assessment_fixture),gen_random_uuid(),'code',true,0)$$,'P0002',null,'unassigned item rejected');
select is(public.assessment_save_response((select attempt from assessment_fixture),(select item from assessment_fixture),'int main(void){return 0;}',true,0),1,'included answer saved through owned RPC');
select is(public.assessment_save_response((select attempt from assessment_fixture),(select item from assessment_fixture),'int main(void){return 0;}',true,1),1,'unchanged save does not create another source snapshot');
select throws_ok($$select public.assessment_save_response((select attempt from assessment_fixture),(select item from assessment_fixture),'stale',true,0)$$,'40001',null,'stale revision rejected');
update assessment_fixture set submission=(select final_submission_id from public.assessment_responses where attempt_id=assessment_fixture.attempt and item_id=assessment_fixture.item);
select is((select count(*)::int from public.assessment_responses where attempt_id=(select attempt from assessment_fixture)),4,'four response slots initialized');

select set_config('request.jwt.claims',jsonb_build_object('sub',(select other_student from assessment_fixture),'role','authenticated')::text,true);
select is((select count(*)::int from public.assessment_attempts),0,'second student cannot read first attempt');
select is((select count(*)::int from public.assessment_responses),0,'second student cannot read first responses');
select is(public.assessment_attempt_details((select attempt from assessment_fixture)),null::jsonb,'foreign detail RPC returns no data');
select throws_ok($$select public.assessment_save_response((select attempt from assessment_fixture),(select item from assessment_fixture),'foreign',true,1)$$,'P0002',null,'foreign answer write rejected');
select throws_ok($$select public.assessment_submit_attempt((select attempt from assessment_fixture),1)$$,'P0002',null,'foreign submit rejected');
update assessment_fixture set other_attempt=public.assessment_start_attempt(assessment,'c');

reset role;
select throws_ok($$insert into public.assessment_attempts(student_id,assessment_id,language,attempt_number,possible_points) select student,assessment,'c',2,100 from assessment_fixture$$,'23505',null,'partial unique index prevents a second active attempt');
select throws_ok($$update public.assessment_responses set final_submission_id=(select submission from assessment_fixture) where attempt_id=(select other_attempt from assessment_fixture) and item_id=(select item from assessment_fixture)$$,'23503',null,'composite FK rejects foreign owner and attempt submission');
select throws_ok($$insert into public.submissions(student_id,exercise_id,language,source_code,mode,idempotency_key,assessment_attempt_id,assessment_item_id,assessment_id) select student,exercise,'cpp','code','evaluate',gen_random_uuid(),attempt,item,assessment from assessment_fixture$$,'23503',null,'wrong selected language rejected');
select throws_ok($$insert into public.submissions(student_id,exercise_id,language,source_code,mode,idempotency_key,assessment_attempt_id,assessment_item_id,assessment_id) select student,exercise,'c','code','sample',gen_random_uuid(),attempt,item,assessment from assessment_fixture$$,'23514',null,'sample cannot count as assessment answer');
select throws_ok($$insert into public.submissions(student_id,exercise_id,language,source_code,mode,idempotency_key,assessment_attempt_id,assessment_item_id,assessment_id) select student,(select id from public.exercises where slug='count-vowels'),'c','code','evaluate',gen_random_uuid(),attempt,item,assessment from assessment_fixture$$,'23503',null,'unrelated exercise rejected');
select throws_ok($$insert into private.execution_jobs(submission_id,test_case_id) select submission,(select id from private.exercise_test_cases where exercise_id=assessment_fixture.exercise limit 1) from assessment_fixture$$,'55000',null,'assessment snapshot cannot enter legacy execution');
select is((select count(*)::int from private.execution_jobs where submission_id=(select submission from assessment_fixture)),0,'no execution jobs created');

set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student from assessment_fixture),'role','authenticated')::text,true);
select is(public.assessment_submit_attempt((select attempt from assessment_fixture),1),'submitted','answered attempt stays submitted without trusted evidence');
select is(public.assessment_submit_attempt((select attempt from assessment_fixture),0),'submitted','final submission is idempotent even with old revision');
select is((select earned_points from public.assessment_attempts where id=(select attempt from assessment_fixture)),null::numeric,'infrastructure unavailable does not become zero');
select is((select count(*)::int from public.assessment_responses where attempt_id=(select attempt from assessment_fixture) and earned_points is not null),0,'unanswered marks also remain null while grading blocked');
select throws_ok($$select public.assessment_save_response((select attempt from assessment_fixture),(select item from assessment_fixture),'changed',true,2)$$,'55000',null,'submitted answers locked');

reset role;
-- Synthetic trusted evidence only, not execution or receipt-validation proof.
insert into private.assessment_grade_evidence(submission_id,passed_tests,total_tests,comparison_receipt,closure_receipt)
 select submission,2,(select count(*)::int from private.exercise_test_cases where exercise_id=assessment_fixture.exercise),'TEST-ONLY-comparison','TEST-ONLY-closure' from assessment_fixture;
select ok(private.assessment_finalize((select attempt from assessment_fixture)),'privileged finalization derives marks from evidence');
select is((select earned_points from public.assessment_attempts where id=(select attempt from assessment_fixture)),12.5000::numeric,'marks derived from passed/total and frozen item weight');
select is((select count(*)::int from public.assessment_responses where attempt_id=(select attempt from assessment_fixture) and earned_points=0),3,'unanswered items become zero only on valid completion');
select ok(private.assessment_finalize((select attempt from assessment_fixture)),'trusted finalization idempotent');
select throws_ok($$update public.assessment_attempts set earned_points=100 where id=(select attempt from assessment_fixture)$$,'55000',null,'historical grade immutable');
select throws_ok($$update public.submissions set source_code='changed' where id=(select submission from assessment_fixture)$$,'55000',null,'designated source immutable');
select throws_ok($$update private.assessment_grade_evidence set passed_tests=4$$,'55000',null,'trusted evidence immutable');
-- A later practice result is a separate row, never a historical grade input.
insert into public.submissions(student_id,exercise_id,language,source_code,mode,idempotency_key,status,verdict,passed_tests,total_tests,finalized_at)
 select student,exercise,'c','TEST-ONLY later practice snapshot','evaluate',gen_random_uuid(),'completed','accepted',4,4,now() from assessment_fixture;
select is((select earned_points from public.assessment_attempts where id=(select attempt from assessment_fixture)),12.5000::numeric,'later practice result does not alter assessment grade');
set local role authenticated;
select is((public.assessment_attempt_details((select attempt from assessment_fixture))->'items'->0->>'earned_points')::numeric,12.5000::numeric,'public result projection returns final marks');
select doesnt_match(public.assessment_attempt_details((select attempt from assessment_fixture))::text,'"(comparison_receipt|closure_receipt)"[[:space:]]*:', 'private receipt keys not exposed');
-- Negative control uses the same detection predicate, not a deliberately
-- failing TAP assertion. Synthetic JSON only; no private records are changed.
select ok((public.assessment_attempt_details((select attempt from assessment_fixture))||jsonb_build_object('comparison_receipt','TEST-ONLY-injected'))::text ~ '"(comparison_receipt|closure_receipt)"[[:space:]]*:', 'receipt detector recognizes an injected private key');
select isnt(public.assessment_start_attempt((select assessment from assessment_fixture),'cpp'),(select attempt from assessment_fixture),'retake creates separate attempt');
select is((select max(attempt_number) from public.assessment_attempts),2,'retake number increments');
select is((select earned_points from public.assessment_attempts where id=(select attempt from assessment_fixture)),12.5000::numeric,'retake cannot change historical score');

select set_config('request.jwt.claims',jsonb_build_object('sub',(select other_student from assessment_fixture),'role','authenticated')::text,true);
select is(public.assessment_submit_attempt((select other_attempt from assessment_fixture),0),'completed','explicit all-unanswered submission completes without execution');
select is((select earned_points from public.assessment_attempts where id=(select other_attempt from assessment_fixture)),0::numeric,'all-unanswered completion is deterministic zero');
select * from finish();
rollback;
