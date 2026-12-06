-- PREPARED, NOT EXECUTED. Requires reviewed 20261206000100 on an authorized local DB.
-- SQL-only synthetic fixtures, no login accounts, provider jobs or execution.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
set local "request.jwt.claims"='{}';
set local "request.jwt.claim.sub"='';
set local row_security=on;
select no_plan();
-- Existing lifecycle/security fixtures use stored numeric values. This invoker
-- adapter only serializes those trusted fixtures into the new wire contract.
-- Untrusted shared-vector tests below bypass the adapter completely.
create function pg_temp.cms_wire(doc jsonb) returns jsonb language plpgsql set search_path='' as $$
declare result jsonb:='{}'; key text; value jsonb;
begin
 if jsonb_typeof(doc)='array' then
  select coalesce(jsonb_agg(pg_temp.cms_wire(v) order by n),'[]') into result from jsonb_array_elements(doc) with ordinality as a(v,n); return result;
 elsif jsonb_typeof(doc)<>'object' then return doc; end if;
 for key,value in select * from jsonb_each(doc) loop
  if jsonb_typeof(value)='number' and key='cpu_time_limit' then value:=to_jsonb(pg_catalog.encode(pg_catalog.float8send((value::text)::double precision),'hex'));
  elsif jsonb_typeof(value)='number' and key in ('position','memory_limit','max_points') then value:=to_jsonb(pg_catalog.trim_scale((value::text)::numeric)::text);
  else value:=pg_temp.cms_wire(value); end if;
  result:=result||jsonb_build_object(key,value);
 end loop;
 return result;
end; $$;
create function pg_temp.cms_save(kind text,id uuid,revision integer,doc jsonb,copy_from uuid default null) returns uuid language sql set search_path='' as $$
 select public.admin_cms_save(kind,id,revision,pg_temp.cms_wire(doc),copy_from);
$$;
create temporary table cms_fixture(admin_id uuid default gen_random_uuid(),student_id uuid default gen_random_uuid(),revoked_id uuid default gen_random_uuid(),subject_id uuid,lesson_id uuid,exercise_id uuid,assessment_id uuid,copy_id uuid,exercise_copy uuid,hidden_subject uuid,hidden_lesson uuid,token text default 'cms-'||gen_random_uuid()::text,subject_position integer,exercise_doc jsonb,assessment_doc jsonb);
insert into cms_fixture default values;
insert into auth.users(id) select admin_id from cms_fixture union all select student_id from cms_fixture union all select revoked_id from cms_fixture;
insert into private.admin_memberships(user_id,grant_reason) select admin_id,'TEST ONLY CMS' from cms_fixture union all select revoked_id,'TEST ONLY revoked CMS' from cms_fixture;
update private.admin_memberships set status='revoked',revocation_reason='TEST ONLY' where user_id=(select revoked_id from cms_fixture);
update cms_fixture set subject_position=(select max(position)+1 from public.subjects);
create temporary table cms_before as select (select count(*) from private.execution_jobs) jobs,(select count(*) from private.assessment_grade_evidence) evidence;
grant select,update on cms_fixture to authenticated;

select ok(not has_function_privilege(r.name,f.signature,'EXECUTE'),r.name||' denied CMS '||f.signature)
 from (values('anon'),('service_role')) r(name) cross join (values('public.admin_cms_list(text,text,text,integer)'),('public.admin_cms_detail(text,uuid)'),('public.admin_cms_options(text,text,integer)'),('public.admin_cms_save(text,uuid,integer,jsonb,uuid)'),('public.admin_cms_lifecycle(text,uuid,integer,text)')) f(signature);
select ok(not exists(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=f.signature::regprocedure and a.grantee=0 and a.privilege_type='EXECUTE'),'PUBLIC denied '||f.signature)
 from (values('public.admin_cms_list(text,text,text,integer)'),('public.admin_cms_detail(text,uuid)'),('public.admin_cms_options(text,text,integer)'),('public.admin_cms_save(text,uuid,integer,jsonb,uuid)'),('public.admin_cms_lifecycle(text,uuid,integer,text)')) f(signature);
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid=f.signature::regprocedure),'safe definer '||f.signature)
 from (values('public.admin_cms_list(text,text,text,integer)'),('public.admin_cms_detail(text,uuid)'),('public.admin_cms_options(text,text,integer)'),('public.admin_cms_save(text,uuid,integer,jsonb,uuid)'),('public.admin_cms_lifecycle(text,uuid,integer,text)')) f(signature);
set local role authenticated;
select throws_ok($$select public.admin_cms_list('subjects')$$,'42501',null,'missing identity denied');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student_id from cms_fixture),'role','authenticated')::text,true);
select throws_ok($$select public.admin_cms_list('exercises')$$,'42501',null,'student cannot list unpublished editor content');
select throws_ok($$select public.admin_cms_detail('exercises',gen_random_uuid())$$,'42501',null,'student cannot read private test editor');
select throws_ok($$select public.admin_cms_options('subjects')$$,'42501',null,'student cannot query CMS options');
select throws_ok($$select pg_temp.cms_save('subjects',null,0,'{}')$$,'42501',null,'student cannot create or edit content');
select throws_ok($$select public.admin_cms_lifecycle('subjects',gen_random_uuid(),1,'archive')$$,'42501',null,'student cannot archive or publish');
select throws_ok($$select * from private.admin_content_audit$$,'42501',null,'audit inaccessible to student');
select throws_ok($$select * from private.lesson_content_versions$$,'42501',null,'historical lesson bodies inaccessible to student');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select revoked_id from cms_fixture),'role','authenticated')::text,true);
select throws_ok($$select public.admin_cms_list('subjects')$$,'42501',null,'revoked administrator denied');
select throws_ok($$select pg_temp.cms_save('subjects',null,0,'{}')$$,'42501',null,'revoked write denied');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select admin_id from cms_fixture),'role','authenticated')::text,true);
update cms_fixture set subject_id=pg_temp.cms_save('subjects',null,0,jsonb_build_object('title','TEST ONLY subject','slug',token,'description','test','position',subject_position));
select is((public.admin_cms_detail('subjects',(select subject_id from cms_fixture))->>'published')::boolean,false,'new subject unpublished');
select lives_ok($$select public.admin_cms_lifecycle('subjects',(select subject_id from cms_fixture),1,'publish')$$,'admin publishes subject');
select lives_ok($$select pg_temp.cms_save('subjects',(select subject_id from cms_fixture),2,jsonb_build_object('title','Edited subject','slug',(select token from cms_fixture),'description','edited','position',(select subject_position from cms_fixture)))$$,'admin edits metadata');
select throws_ok($$select pg_temp.cms_save('subjects',(select subject_id from cms_fixture),2,jsonb_build_object('title','stale','slug',(select token from cms_fixture),'description','stale','position',(select subject_position from cms_fixture)))$$,'40001',null,'stale subject save rejected');
update cms_fixture set hidden_subject=pg_temp.cms_save('subjects',null,0,jsonb_build_object('title','Hidden subject','slug',token||'-hidden','description','test','position',subject_position+1));
update cms_fixture set hidden_lesson=pg_temp.cms_save('lessons',null,0,jsonb_build_object('title','Hidden lesson','slug',token||'-hidden-lesson','subject_id',hidden_subject,'body_markdown','# Hidden','position',1));
select throws_ok($$select public.admin_cms_lifecycle('lessons',(select hidden_lesson from cms_fixture),1,'publish')$$,'22023',null,'hidden parent blocks lesson publication');
select lives_ok($$select public.admin_cms_lifecycle('lessons',(select hidden_lesson from cms_fixture),1,'archive')$$,'unused lesson can archive');
select throws_ok($$select public.admin_cms_lifecycle('lessons',(select hidden_lesson from cms_fixture),2,'publish')$$,'55000',null,'archived lesson cannot republish');
select lives_ok($$select public.admin_cms_lifecycle('subjects',(select hidden_subject from cms_fixture),1,'archive')$$,'unused subject can archive without deleting child');
update cms_fixture set lesson_id=pg_temp.cms_save('lessons',null,0,jsonb_build_object('title','TEST lesson','slug',token||'-lesson','subject_id',subject_id,'body_markdown','# First','position',1));
select lives_ok($$select pg_temp.cms_save('lessons',(select lesson_id from cms_fixture),1,jsonb_build_object('title','TEST lesson','slug',(select token||'-lesson' from cms_fixture),'subject_id',(select subject_id from cms_fixture),'body_markdown','# Second','position',1))$$,'lesson Markdown editable');
select is((public.admin_cms_detail('lessons',(select lesson_id from cms_fixture))->>'version')::integer,2,'lesson content change increments version');
select lives_ok($$select public.admin_cms_lifecycle('lessons',(select lesson_id from cms_fixture),2,'publish')$$,'lesson publishes');
select throws_ok($$select public.admin_cms_lifecycle('subjects',(select subject_id from cms_fixture),3,'unpublish')$$,'55000',null,'published child blocks subject hiding');
reset role;
insert into public.concepts(subject_id,slug,title,position) select subject_id,token||'-topic','TEST topic',1 from cms_fixture;
update cms_fixture set exercise_doc=jsonb_build_object('title','TEST exercise','slug',token||'-exercise','subject_id',subject_id,'primary_concept_id',(select id from public.concepts where slug=cms_fixture.token||'-topic'),'statement','Add public numbers','difficulty','beginner',
 'languages',jsonb_build_array(jsonb_build_object('language','c','compile_standard','C11','starter_code','','cpu_time_limit',1,'memory_limit',65536)),
 'examples',jsonb_build_array(jsonb_build_object('position',1,'input','1 2','expected_output','3','explanation','TEST')),
 'tests',jsonb_build_array(jsonb_build_object('position',1,'stdin','PRIVATE-CMS-INPUT','expected_stdout','PRIVATE-CMS-OUTPUT')));
set local role authenticated;
update cms_fixture set exercise_id=pg_temp.cms_save('exercises',null,0,exercise_doc);
select is(public.admin_cms_detail('exercises',(select exercise_id from cms_fixture))->'tests'->0->>'expected_stdout','PRIVATE-CMS-OUTPUT','admin-only editor returns private test');
select doesnt_match(public.admin_cms_list('exercises',(select token from cms_fixture))::text,'PRIVATE-CMS-OUTPUT','CMS lists do not expose private tests');
select throws_ok($$select pg_temp.cms_save('exercises',(select exercise_id from cms_fixture),1,(select exercise_doc||jsonb_build_object('title','must roll back','tests',jsonb_build_array(jsonb_build_object('position',1,'stdin','x','expected_stdout','y'),jsonb_build_object('position',1,'stdin','bad','expected_stdout','bad'))) from cms_fixture))$$,'23505',null,'duplicate child fails entire bundle');
select is(public.admin_cms_detail('exercises',(select exercise_id from cms_fixture))->>'title','TEST exercise','failed bundle preserves parent');
select is(public.admin_cms_detail('exercises',(select exercise_id from cms_fixture))->'tests'->0->>'expected_stdout','PRIVATE-CMS-OUTPUT','failed bundle preserves children');
select lives_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_fixture),1,'publish')$$,'exercise publication succeeds without execution');
select lives_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_fixture),2,'unpublish')$$,'unused exercise may unpublish');
select throws_ok($$select pg_temp.cms_save('exercises',(select exercise_id from cms_fixture),3,(select exercise_doc from cms_fixture))$$,'55000',null,'unpublishing does not unlock exercise');
update cms_fixture set copy_id=pg_temp.cms_save('exercises',null,0,exercise_doc||jsonb_build_object('slug',token||'-exercise-v2'),exercise_id);
update cms_fixture set exercise_copy=copy_id;
select is((public.admin_cms_detail('exercises',(select copy_id from cms_fixture))->>'version')::integer,2,'copy receives next family version');
select is(public.admin_cms_detail('exercises',(select copy_id from cms_fixture))->>'family_id',public.admin_cms_detail('exercises',(select exercise_id from cms_fixture))->>'family_id','exercise family retained');
select lives_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_fixture),3,'publish')$$,'frozen version can republish unchanged');
update cms_fixture set assessment_doc=jsonb_build_object('title','TEST assessment','slug',token||'-assessment','subject_id',subject_id,'description','test','is_baseline',false,'items',jsonb_build_array(jsonb_build_object('exercise_id',exercise_id,'position',1,'max_points',10)));
update cms_fixture set assessment_id=pg_temp.cms_save('assessments',null,0,assessment_doc);
select throws_ok($$select pg_temp.cms_save('assessments',(select assessment_id from cms_fixture),1,(select assessment_doc||jsonb_build_object('title','must roll back','items',(assessment_doc->'items')||(assessment_doc->'items')) from cms_fixture))$$,'23505',null,'duplicate assessment items roll back entire save');
select is(public.admin_cms_detail('assessments',(select assessment_id from cms_fixture))->>'title','TEST assessment','failed assessment save preserves title');
select is(jsonb_array_length(public.admin_cms_detail('assessments',(select assessment_id from cms_fixture))->'items'),1,'failed assessment save preserves items');
select throws_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_fixture),1,'publish')$$,'22023',null,'both language variants required for assessment publication');
select is((public.admin_cms_detail('assessments',(select assessment_id from cms_fixture))->>'cms_revision')::integer,1,'failed publication preserves revision');
-- Use an existing reviewed two-language exercise for the valid assessment fixture.
update cms_fixture set assessment_doc=assessment_doc||jsonb_build_object('subject_id','10000000-0000-4000-8000-000000000001','items',jsonb_build_array(jsonb_build_object('exercise_id','70000000-0000-4000-8000-000000000001','position',1,'max_points',25)));
-- New subject identity needs a new record, never editing an existing relationship.
update cms_fixture set assessment_id=pg_temp.cms_save('assessments',null,0,assessment_doc||jsonb_build_object('slug',token||'-valid-assessment'));
select lives_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_fixture),1,'publish')$$,'valid assessment publishes');
select lives_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_fixture),2,'unpublish')$$,'unused assessment can unpublish');
select throws_ok($$select pg_temp.cms_save('assessments',(select assessment_id from cms_fixture),3,(select assessment_doc||jsonb_build_object('slug',token||'-valid-assessment') from cms_fixture))$$,'55000',null,'unpublishing does not unlock assessment');
update cms_fixture set copy_id=pg_temp.cms_save('assessments',null,0,assessment_doc||jsonb_build_object('slug',token||'-valid-assessment'),assessment_id);
select is((public.admin_cms_detail('assessments',(select copy_id from cms_fixture))->>'version')::integer,2,'assessment slug-family receives next version');
select lives_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_fixture),3,'publish')$$,'assessment can republish unchanged');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student_id from cms_fixture),'role','authenticated')::text,true);
select is((select count(*)::integer from public.lessons where id=(select lesson_id from cms_fixture)),1,'published lesson visible to student');
select is((select count(*)::integer from public.subjects where id=(select hidden_subject from cms_fixture)),0,'archived subject hidden from student');
select is((select count(*)::integer from public.lessons where id=(select hidden_lesson from cms_fixture)),0,'archived lesson hidden from student');
select is((select count(*)::integer from public.exercises where id=(select exercise_copy from cms_fixture)),0,'draft exercise version not exposed');
select lives_ok($$select public.complete_lesson((select lesson_id from cms_fixture),2)$$,'student completes published version');
select lives_ok($$select public.practice_save_draft((select exercise_id from cms_fixture),'c','TEST student draft',0,null)$$,'student draft contract preserved');
select lives_ok($$select public.assessment_start_attempt((select assessment_id from cms_fixture),'c')$$,'student attempt contract preserved');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select admin_id from cms_fixture),'role','authenticated')::text,true);
select throws_ok($$select public.admin_cms_lifecycle('lessons',(select lesson_id from cms_fixture),3,'archive')$$,'55000',null,'lesson progress blocks archival');
select throws_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_fixture),4,'archive')$$,'55000',null,'saved draft blocks archival');
select throws_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_fixture),4,'archive')$$,'55000',null,'attempt blocks archival');
select throws_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_fixture),4,'unpublish')$$,'55000',null,'attempt history cannot be hidden');
select ok(not has_function_privilege('authenticated','public.practice_begin_submission(uuid,text,text,text,uuid)','EXECUTE'),'Practice admission remains suspended');
select ok(not has_function_privilege('service_role','public.practice_claim_jobs(uuid,uuid)','EXECUTE'),'claiming remains suspended');
reset role;
select is((select count(*) from public.lesson_progress where student_id=(select student_id from cms_fixture)),1::bigint,'progress retained');
select is((select count(*) from public.practice_drafts where student_id=(select student_id from cms_fixture)),1::bigint,'draft retained');
select is((select count(*) from public.assessment_attempts where student_id=(select student_id from cms_fixture)),1::bigint,'attempt retained');
select is((select body_markdown from private.lesson_content_versions where lesson_id=(select lesson_id from cms_fixture) and version=1),'# First','original lesson version retained privately');
select ok(exists(select 1 from private.admin_content_audit where actor_id=(select admin_id from cms_fixture)),'audit records verified caller');
select throws_ok($$delete from private.admin_content_audit$$,'55000',null,'audit cannot be erased');
select throws_ok($$delete from public.lessons where id=(select lesson_id from cms_fixture)$$,'55000',null,'hard deletion blocked');
select is((select count(*) from private.execution_jobs),(select jobs from cms_before),'CMS creates no execution jobs');
select is((select count(*) from private.assessment_grade_evidence),(select evidence from cms_before),'grading evidence unchanged');
-- F02/F05: independent draft-parent fixtures; no jobs, no real accounts.
create temporary table cms_review(subject_id uuid,concept_id uuid default gen_random_uuid(),lesson_id uuid,exercise_id uuid,assessment_id uuid,doc jsonb,large_doc jsonb);
insert into cms_review default values;
grant select,update on cms_review to authenticated;
set local role authenticated;
update cms_review set subject_id=pg_temp.cms_save('subjects',null,0,(select jsonb_build_object('title','Draft authoring parent','slug',token||'-draft-parent','description','','position',subject_position+2) from cms_fixture));
select ok(exists(select 1 from jsonb_array_elements(public.admin_cms_options('subjects','Draft authoring parent')->'rows') r where r->>'id'=(select subject_id::text from cms_review)),'F05 admin options include unpublished nonarchived subject');
reset role;
insert into public.concepts(id,subject_id,slug,title,position) select r.concept_id,r.subject_id,f.token||'-draft-topic','Draft parent topic',1 from cms_review r cross join cms_fixture f;
set local role authenticated;
select ok(exists(select 1 from jsonb_array_elements(public.admin_cms_options('concepts','Draft parent topic')->'rows') r where r->>'id'=(select concept_id::text from cms_review)),'F05 existing concepts under draft parent selectable');
update cms_review r set doc=f.exercise_doc||jsonb_build_object('slug',f.token||'-draft-exercise','subject_id',r.subject_id,'primary_concept_id',r.concept_id,'languages',(f.exercise_doc->'languages')||jsonb_build_array(jsonb_build_object('language','cpp','compile_standard','C++17','starter_code','','cpu_time_limit',1,'memory_limit',65536))) from cms_fixture f;
update cms_review set exercise_id=pg_temp.cms_save('exercises',null,0,doc);
update cms_review set lesson_id=pg_temp.cms_save('lessons',null,0,(select jsonb_build_object('title','Draft parent lesson','slug',token||'-draft-parent-lesson','subject_id',r.subject_id,'body_markdown','# Draft','position',1) from cms_fixture f cross join cms_review r));
select ok(exists(select 1 from jsonb_array_elements(public.admin_cms_options('exercises','TEST exercise')->'rows') r where r->>'id'=(select exercise_id::text from cms_review)),'F05 unpublished exercise available to admin assessment authoring');
update cms_review set assessment_id=pg_temp.cms_save('assessments',null,0,(select jsonb_build_object('title','Draft parent assessment','slug',f.token||'-draft-parent-assessment','subject_id',r.subject_id,'description','','is_baseline',false,'items',jsonb_build_array(jsonb_build_object('exercise_id',r.exercise_id,'position',1,'max_points',25))) from cms_fixture f cross join cms_review r));
select throws_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_review),1,'publish')$$,'22023',null,'F05 draft parent blocks exercise publication');
select throws_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_review),1,'publish')$$,'22023',null,'F05 draft parent blocks assessment publication');
select throws_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_review),1,'archive')$$,'55000',null,'F02 active draft assessment reference blocks retirement');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student_id from cms_fixture),'role','authenticated')::text,true);
select is((select count(*) from public.subjects where id=(select subject_id from cms_review)),0::bigint,'F05 draft subject invisible to student');
select is((select count(*) from public.lessons where id=(select lesson_id from cms_review)),0::bigint,'F05 draft lesson invisible to student');
select is((select count(*) from public.exercises where id=(select exercise_id from cms_review)),0::bigint,'F05 draft exercise invisible to student');
select is((select count(*) from public.assessments where id=(select assessment_id from cms_review)),0::bigint,'F05 draft assessment invisible to student');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select admin_id from cms_fixture),'role','authenticated')::text,true);
select lives_ok($$select public.admin_cms_lifecycle('subjects',(select subject_id from cms_review),1,'publish')$$,'F05 parent can publish');
select throws_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_review),1,'publish')$$,'22023',null,'F05 publication still requires published exercise');
select lives_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_review),1,'publish')$$,'F05 complete exercise publishes under published parent');
select lives_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_review),1,'publish')$$,'F05 complete assessment publishes only after readiness');
select throws_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_review),2,'unpublish')$$,'55000',null,'F02 published assessment prevents exercise unpublication');
select lives_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_review),2,'unpublish')$$,'F02 unused assessment can unpublish');
select throws_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_review),2,'archive')$$,'55000',null,'F02 unpublished but nonarchived assessment still blocks');
select lives_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_review),3,'archive')$$,'F02 unused assessment can permanently archive');
select lives_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_review),2,'unpublish')$$,'F02 archived unused assessment no longer blocks unpublication');
select lives_ok($$select public.admin_cms_lifecycle('exercises',(select exercise_id from cms_review),3,'archive')$$,'F02 archived unused assessment no longer blocks exercise archival');
select throws_ok($$select public.admin_cms_lifecycle('assessments',(select assessment_id from cms_review),4,'publish')$$,'55000',null,'F02 archived assessment cannot regain publication');
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student_id from cms_fixture),'role','authenticated')::text,true);
select throws_ok($$select public.assessment_start_attempt((select assessment_id from cms_review),'c')$$,'P0002',null,'F02 no new attempt on retired assessment');
select is((select count(*) from public.assessments where id=(select assessment_id from cms_review)),0::bigint,'F02 archived assessment remains student-invisible');
select is((select count(*) from public.exercises where id=(select exercise_id from cms_review)),0::bigint,'F02 archived exercise remains student-invisible');
reset role;
select is((select count(*) from public.assessment_items where assessment_id=(select assessment_id from cms_review) and exercise_id=(select exercise_id from cms_review)),1::bigint,'F02 assessment reference preserved, never deleted');
select ok((select published_once from public.exercises where id=(select exercise_id from cms_review)),'F02 exercise remains permanently frozen');
select is((select count(*) from public.assessment_attempts where assessment_id=(select assessment_id from cms_review)),0::bigint,'F02 no attempt was created on retired assessment');

-- F06: identical title, integer-position and compact JSON size rules.
select throws_ok($$select private.admin_cms_canonical_json('{"z":[1e-7,1e21,-0]}'::jsonb)$$,'22023',null,'F06 wire profile rejects JSON numeric tokens rather than rounding them');
set local role authenticated;
select lives_ok($$select pg_temp.cms_save('lessons',(select lesson_id from cms_review),1,(select jsonb_build_object('title',U&'\0009\00A0\FEFFTitle  text\3000\000A','slug',f.token||'-draft-parent-lesson','subject_id',r.subject_id,'body_markdown','# Draft','position',1.0) from cms_fixture f cross join cms_review r))$$,'F06 Unicode trimming and numeric integer representation accepted');
select is(public.admin_cms_detail('lessons',(select lesson_id from cms_review))->>'title','Title  text','F06 normalized title stored with interior spaces preserved');
select lives_ok($$select pg_temp.cms_save('lessons',(select lesson_id from cms_review),2,(select jsonb_build_object('title',repeat('😀',200),'slug',f.token||'-draft-parent-lesson','subject_id',r.subject_id,'body_markdown','# Draft','position',1000000) from cms_fixture f cross join cms_review r))$$,'F06 200 Unicode scalar title and maximum position accepted');
select throws_ok(format('select pg_temp.cms_save(''lessons'',%L,3,%L::jsonb)',r.lesson_id,jsonb_build_object('title',bad.title,'slug',f.token||'-draft-parent-lesson','subject_id',r.subject_id,'body_markdown','# Draft','position',1)),'22023',null,'F06 invalid title rejected') from cms_review r cross join cms_fixture f cross join (values(U&'\0009\00A0\FEFF'),(repeat('😀',201))) bad(title);
select throws_ok(format('select pg_temp.cms_save(''lessons'',%L,3,%L::jsonb)',r.lesson_id,jsonb_build_object('title','Valid','slug',f.token||'-draft-parent-lesson','subject_id',r.subject_id,'body_markdown','# Draft','position',bad.position)),'22023',null,'F06 invalid position rejected') from cms_review r cross join cms_fixture f cross join (values(0::numeric),(-1),(1.1),(1000001)) bad(position);
-- Construct a schema-valid exercise exactly 524288 canonical UTF-8 bytes.
update cms_review r set large_doc=f.exercise_doc||jsonb_build_object('slug',f.token||'-size-boundary','statement',repeat(chr(1),65536),'examples',jsonb_build_array(jsonb_build_object('position',1,'input',repeat(chr(1),8000),'expected_output',repeat(chr(1),8000),'explanation','')),'tests',jsonb_build_array(jsonb_build_object('position',1,'stdin',repeat(chr(1),5000),'expected_stdout',''))) from cms_fixture f;
reset role;
update cms_review set large_doc=pg_temp.cms_wire(large_doc);
update cms_review set large_doc=jsonb_set(large_doc,'{tests,0,expected_stdout}',to_jsonb(repeat('x',524288-octet_length(private.admin_cms_canonical_json(large_doc)))));
select is(octet_length(private.admin_cms_canonical_json((select large_doc from cms_review))),524288,'F06 boundary fixture exactly 512 KiB');
set local role authenticated;
select lives_ok($$select pg_temp.cms_save('exercises',null,0,(select large_doc from cms_review))$$,'F06 schema-valid boundary bundle accepted');
select throws_ok($$select pg_temp.cms_save('exercises',null,0,(select jsonb_set(large_doc||jsonb_build_object('slug',large_doc->>'slug'||'x'),'{tests,0,expected_stdout}',large_doc#>'{tests,0,expected_stdout}') from cms_review))$$,'22023',null,'F06 one extra canonical byte rejected');
reset role;
select is((select count(*) from public.exercises where slug=(select large_doc->>'slug'||'x' from cms_review)),0::bigint,'F06 oversize save rolls back parent and children');
select is((select count(*) from private.execution_jobs),(select jobs from cms_before),'review regressions create no execution jobs');
\ir fixtures/admin-cms-numeric-vectors.inc
-- Same JSON literal vectors as tests/admin-cms.test.ts. No numeric coercion.
create function pg_temp.cms_vector_results() returns setof text language plpgsql set search_path=public,extensions,pg_catalog as $$
declare v jsonb; input jsonb; actual text; doc jsonb; accepted boolean;
begin
 for v in select vector from pg_temp.cms_numeric_vectors order by vector->>'name' loop
  if v->>'category'='bundle' then
   doc:=v->'base';
   doc:=jsonb_set(doc,'{statement}',to_jsonb(repeat(chr(1),65536)));
   doc:=jsonb_set(doc,'{examples,0,input}',to_jsonb(repeat(chr(1),8000)));
   doc:=jsonb_set(doc,'{examples,0,expected_output}',to_jsonb(repeat(chr(1),8000)));
   doc:=jsonb_set(doc,'{tests,0,stdin}',to_jsonb(repeat(chr(1),5000)));
   return next is(octet_length(private.admin_cms_canonical_json(doc)),(v->>'baseBytes')::integer,'shared base bytes '||(v->>'name'));
   doc:=jsonb_set(doc,'{tests,0,expected_stdout}',to_jsonb(repeat('x',(v->>'target')::integer-(v->>'baseBytes')::integer)));
   perform private.admin_cms_validate_numbers('exercises',doc);
   actual:=private.admin_cms_canonical_json(doc);
   return next is(octet_length(actual),(v->>'target')::integer,'shared boundary bytes '||(v->>'name'));
   return next is(octet_length(actual)<=524288,(v->>'valid')::boolean,'shared boundary admission '||(v->>'name'));
   continue;
  end if;
  input:=(v->>'json')::jsonb; accepted:=true;
  begin
   if v->>'category'='cpu' then perform private.admin_cms_cpu(input);
   elsif v->>'category'='integer' then perform private.admin_cms_integer(input,(v->>'min')::integer,(v->>'max')::integer); end if;
   actual:=private.admin_cms_canonical_json(input);
  exception when sqlstate '22023' then accepted:=false; end;
  return next is(accepted,(v->>'valid')::boolean,'shared admission '||(v->>'name'));
  if accepted then
   return next is(actual,v->>'canonical','shared canonical '||(v->>'name'));
   return next is(octet_length(actual),(v->>'bytes')::integer,'shared bytes '||(v->>'name'));
   if v->>'category'='cpu' then return next is(encode(float8send(private.admin_cms_cpu(input)),'hex'),input#>>'{}','shared CPU bit round trip '||(v->>'name')); end if;
  end if;
 end loop;
end; $$;
select * from pg_temp.cms_vector_results();
select * from finish();
rollback;
