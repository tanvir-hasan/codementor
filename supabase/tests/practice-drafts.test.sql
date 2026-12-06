-- PREPARED ONLY: after all seven migrations, separately authorized isolated DB.
-- Transaction-local fixtures; never create submissions or execution jobs.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
set local row_security=on;
set local "request.jwt.claim.sub"='';
set local "request.jwt.claim.role"='';
set local "request.jwt.claims"='{}';
select no_plan();
create temporary table draft_fixture (
  student uuid default gen_random_uuid(), other_student uuid default gen_random_uuid(),
  exercise uuid, draft uuid, replacement uuid, created timestamptz,
  submissions bigint, jobs bigint
);
insert into draft_fixture(exercise,submissions,jobs)
  select id,(select count(*) from public.submissions),(select count(*) from private.execution_jobs)
  from public.exercises where slug='sum-two-integers' and published;
do $$ begin if (select count(*) from draft_fixture)<>1 then raise exception 'Expected seeded published exercise'; end if; end $$;
insert into auth.users(id) select student from draft_fixture union all select other_student from draft_fixture;
grant select,update on draft_fixture to authenticated;

select ok((select relrowsecurity from pg_class where oid='public.practice_drafts'::regclass),'draft RLS enabled');
select ok(not has_table_privilege('authenticated','public.practice_drafts','INSERT'),'no direct insert');
select ok(not has_table_privilege('authenticated','public.practice_drafts','UPDATE'),'no direct update');
select ok(not has_table_privilege('authenticated','public.practice_drafts','DELETE'),'no direct delete');
select ok(has_function_privilege('authenticated','public.practice_save_draft(uuid,text,text,integer,uuid)','EXECUTE'),'authenticated save available');
select ok(has_function_privilege('authenticated','public.practice_delete_draft(uuid,text,integer,uuid)','EXECUTE'),'authenticated delete available');
select ok(not has_function_privilege(r.name,f.signature,'EXECUTE'),r.name||' cannot invoke '||f.signature)
 from (values('anon'),('service_role')) r(name)
 cross join (values('public.practice_save_draft(uuid,text,text,integer,uuid)'),('public.practice_delete_draft(uuid,text,integer,uuid)')) f(signature);

set local role anon;
select throws_ok($$select * from public.practice_drafts$$,'42501',null,'anonymous read denied');
select throws_ok($$select public.practice_save_draft(gen_random_uuid(),'c','',0,null)$$,'42501',null,'anonymous save denied');
set local role authenticated;
select throws_ok($$select public.practice_save_draft(gen_random_uuid(),'c','',0,null)$$,'42501',null,'missing authenticated identity denied');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student from draft_fixture),'role','authenticated')::text,true);
select lives_ok($$select public.practice_save_draft((select exercise from draft_fixture),'c',E'code\t\r\n',0,null)$$,'save without execution');
update draft_fixture set draft=(select id from public.practice_drafts),created=(select created_at from public.practice_drafts);
select is((select source_code from public.practice_drafts),E'code\t\r\n','reopened draft preserves exact source');
select is((select language from public.practice_drafts),'c','draft language stored');
select is((select revision from public.practice_drafts),1,'new draft starts at revision one');
select ok((select updated_at>=created_at from public.practice_drafts),'timestamps consistent');
select lives_ok($$select public.practice_save_draft((select exercise from draft_fixture),'c','updated',1,(select draft from draft_fixture))$$,'update existing draft');
select is((select count(*)::int from public.practice_drafts),1,'update does not add records');
select is((select revision from public.practice_drafts),2,'changed source advances revision');
select is((select created_at from public.practice_drafts),(select created from draft_fixture),'creation time retained');
select lives_ok($$select public.practice_save_draft((select exercise from draft_fixture),'c','updated',2,(select draft from draft_fixture))$$,'unchanged save succeeds');
select is((select revision from public.practice_drafts),2,'unchanged save does not advance revision');
select throws_ok($$select public.practice_save_draft((select exercise from draft_fixture),'c','stale',1,(select draft from draft_fixture))$$,'40001',null,'stale update rejected');
select throws_ok($$select public.practice_save_draft((select exercise from draft_fixture),'c',repeat('é',16385),2,(select draft from draft_fixture))$$,'22023',null,'UTF-8 byte limit enforced');
select throws_ok($$select public.practice_save_draft((select exercise from draft_fixture),'python','',0,null)$$,'22023',null,'unsupported language rejected');
select throws_ok($$select public.practice_save_draft(gen_random_uuid(),'c','',0,null)$$,'P0002',null,'unavailable exercise rejected');
select throws_ok($$update public.practice_drafts set student_id=(select other_student from draft_fixture)$$,'42501',null,'ownership cannot be changed directly');

select set_config('request.jwt.claims',jsonb_build_object('sub',(select other_student from draft_fixture),'role','authenticated')::text,true);
select is((select count(*)::int from public.practice_drafts),0,'student B cannot read student A draft');
select lives_ok($$select public.practice_save_draft((select exercise from draft_fixture),'c','B source',0,null)$$,'B has an independent draft');
select throws_ok($$select public.practice_save_draft((select exercise from draft_fixture),'c','forged',1,(select draft from draft_fixture))$$,'40001',null,'B cannot update using A draft identity');
select throws_ok($$select public.practice_delete_draft((select exercise from draft_fixture),'c',1,(select draft from draft_fixture))$$,'40001',null,'B cannot delete A draft');
select is((select source_code from public.practice_drafts),'B source','B only sees own source');

select set_config('request.jwt.claims',jsonb_build_object('sub',(select student from draft_fixture),'role','authenticated')::text,true);
select is((select source_code from public.practice_drafts),'updated','A source unaffected by B');
select lives_ok($$select public.practice_save_draft((select exercise from draft_fixture),'cpp','',0,null)$$,'empty C++ draft permitted independently');
select is((select count(*)::int from public.practice_drafts),2,'at most one draft per language');
select throws_ok($$select public.practice_delete_draft((select exercise from draft_fixture),'c',1,(select draft from draft_fixture))$$,'40001',null,'stale deletion rejected');
select ok(public.practice_delete_draft((select exercise from draft_fixture),'c',2,(select draft from draft_fixture)),'owner deletes saved draft');
select is((select count(*)::int from public.practice_drafts where language='c'),0,'deleted draft absent');
select ok(not public.practice_delete_draft((select exercise from draft_fixture),'c',2,(select draft from draft_fixture)),'repeated delete is harmless');
select lives_ok($$select public.practice_save_draft((select exercise from draft_fixture),'c','new generation',0,null)$$,'recreate deleted draft');
update draft_fixture set replacement=(select id from public.practice_drafts where language='c');
select isnt((select replacement from draft_fixture),(select draft from draft_fixture),'recreated draft has fresh identity');
select throws_ok($$select public.practice_save_draft((select exercise from draft_fixture),'c','old tab',1,(select draft from draft_fixture))$$,'40001',null,'old tab cannot overwrite recreated revision one');
select throws_ok($$select public.practice_delete_draft((select exercise from draft_fixture),'c',1,(select draft from draft_fixture))$$,'40001',null,'old tab cannot delete recreated revision one');
reset role;
-- Privileged, transaction-local fixture setup only; never executed by app tests.
update public.practice_drafts set revision=2147483647 where id=(select replacement from draft_fixture);
set local role authenticated;
select throws_ok($$select public.practice_delete_draft((select exercise from draft_fixture),'c',2147483646,(select replacement from draft_fixture))$$,'40001',null,'terminal revision still rejects stale deletion');
select throws_ok($$select public.practice_delete_draft((select exercise from draft_fixture),'c',2147483647,(select draft from draft_fixture))$$,'40001',null,'terminal revision still rejects obsolete draft identity');
select ok(public.practice_delete_draft((select exercise from draft_fixture),'c',2147483647,(select replacement from draft_fixture)),'owner can delete maximum PostgreSQL integer revision');
reset role;
select is((select count(*) from public.submissions),(select submissions from draft_fixture),'draft operations create no submission');
select is((select count(*) from private.execution_jobs),(select jobs from draft_fixture),'draft operations create no execution job');
select ok(not has_function_privilege('authenticated','public.practice_begin_submission(uuid,text,text,text,uuid)','EXECUTE'),'execution suspension remains in force');
select * from finish();
rollback;
