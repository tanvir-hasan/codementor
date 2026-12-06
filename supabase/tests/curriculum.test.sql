-- ISOLATED DEVELOPMENT DATABASE ONLY, after both curriculum migrations.
-- Use a privileged SQL connection that can insert Auth fixtures and SET ROLE.
-- pg_prove/psql script: stop on setup errors rather than continuing aborted SQL.
-- No test statement commits. Disconnect also rolls back an interrupted test.
-- CLI pgTAP installation/cleanup can occur OUTSIDE this transaction; rollback
-- here is not a promise that a remote CLI invocation has no database effects.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_catalog;
set local row_security = on;
-- Avoid an inherited legacy claim overriding the JSON identity below.
set local "request.jwt.claim.sub" = '';
set local "request.jwt.claim.role" = '';
set local "request.jwt.claims" = '{}';

-- Reserved fixtures must never reuse, update or delete existing records.
-- Fixed UUIDs, slugs AND unique curriculum positions can otherwise collide.
do $fixture_guard$
begin
  if exists (select 1 from auth.users where id in ('90000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002'))
    or exists (select 1 from public.profiles where id in ('90000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002'))
    or exists (select 1 from public.subjects where id = '91000000-0000-4000-8000-000000000001' or slug = 'rls-hidden-course' or position = 999)
    or exists (select 1 from public.lessons where id in ('92000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000002')
      or slug in ('rls-hidden-parent','rls-draft-lesson')
      or (subject_id = '10000000-0000-4000-8000-000000000001' and position = 999)) then
    raise exception 'Reserved curriculum test fixtures already exist; use an isolated database';
  end if;
end;
$fixture_guard$;
select no_plan();

-- ID-only inserts are SQL/RLS fixtures, not usable Auth API/login accounts.
-- Auth-managed columns use the installed schema's defaults/nullability; no
-- password or auth.identities row is needed to exercise auth.uid() and FKs.
-- The migration's Auth insert trigger must create both profiles.
insert into auth.users(id) values
  ('90000000-0000-4000-8000-000000000001'),
  ('90000000-0000-4000-8000-000000000002');
insert into public.subjects(id,slug,title,position,published) values
  ('91000000-0000-4000-8000-000000000001','rls-hidden-course','Test hidden course',999,false);
insert into public.lessons(id,subject_id,slug,title,body_markdown,position,published) values
  ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','rls-hidden-parent','Test','Test',1,true),
  ('92000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','rls-draft-lesson','Test','Test',999,false);

select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.profiles'::regclass,'public.subjects'::regclass,'public.lessons'::regclass,'public.lesson_progress'::regclass)), 'RLS enabled on every milestone table');
select is((select count(*)::integer from public.profiles where id in ('90000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002')),2,'Auth insert trigger initialized both fixture profiles');

set local role anon;
-- Core permission messages can be localized; SQLSTATE is the stable contract.
select throws_ok('select * from public.subjects','42501',null,'Anonymous curriculum reads denied');
select throws_ok($$select public.complete_lesson('20000000-0000-4000-8000-000000000001',1)$$,'42501',null,'Anonymous completion denied');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"90000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(current_user::text,'authenticated','Student assertions run as authenticated, not the setup owner');
select ok((select not rolsuper and not rolbypassrls from pg_roles where rolname = current_user),'Student role cannot bypass RLS');
select is(auth.uid(),'90000000-0000-4000-8000-000000000001'::uuid,'Student A identity is active');
select is((select count(*)::integer from public.subjects where slug in ('programming-fundamentals','data-structures')),2,'Published courses are readable');
select is((select count(*)::integer from public.lessons where id in (
  '20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000004',
  '20000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000006',
  '20000000-0000-4000-8000-000000000007','20000000-0000-4000-8000-000000000008')),8,'Eight seeded lessons are readable');
select is((select count(*)::integer from public.lessons where id in ('92000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000002')),0,'Draft lessons and lessons of hidden courses are invisible');
select throws_ok($$update public.subjects set title = 'Tampered' where id = '91000000-0000-4000-8000-000000000001'$$,'42501',null,'Student cannot edit curriculum');
select throws_ok($$update public.lessons set body_markdown = 'Tampered' where id = '92000000-0000-4000-8000-000000000001'$$,'42501',null,'Student cannot edit lesson content');
select throws_ok($$insert into public.lesson_progress(student_id,lesson_id,lesson_version) values ('90000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001',1)$$,'42501',null,'Direct progress writes, including forged ownership, denied');
select lives_ok($$select public.complete_lesson('20000000-0000-4000-8000-000000000001',1)$$,'Student A can complete a published lesson');
select lives_ok($$select public.complete_lesson('20000000-0000-4000-8000-000000000001',1)$$,'Duplicate completion succeeds idempotently');
select is((select count(*)::integer from public.lesson_progress),1,'Duplicate completion produces exactly one owned progress row');
select is((select student_id from public.lesson_progress),'90000000-0000-4000-8000-000000000001'::uuid,'Ownership derives from Auth, not caller data');
select throws_ok($$select public.complete_lesson('20000000-0000-4000-8000-000000000001',99)$$,'22023','Lesson changed; reload before completing','Stale or invented version rejected');
select throws_ok($$select public.complete_lesson('92000000-0000-4000-8000-000000000001',1)$$,'P0002','Published lesson not found','Cannot complete a hidden-parent lesson');
select throws_ok($$select public.complete_lesson('92000000-0000-4000-8000-000000000002',1)$$,'P0002','Published lesson not found','Cannot complete a draft lesson');

-- Give A an older saved timestamp to prove retries do not rewrite it.
reset role;
update public.lesson_progress set completed_at='2026-01-01 00:00:00+00'::timestamptz, updated_at='2026-01-01 00:00:00+00'::timestamptz where student_id='90000000-0000-4000-8000-000000000001';
set local role authenticated;
select is((public.complete_lesson('20000000-0000-4000-8000-000000000001',1)).completed_at,'2026-01-01 00:00:00+00'::timestamptz,'Retry preserves original completion time');

set local "request.jwt.claims" = '{"sub":"90000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(auth.uid(),'90000000-0000-4000-8000-000000000002'::uuid,'Student B identity is active');
select is((select count(*)::integer from public.lesson_progress),0,'Student B cannot read A progress');
select is((select count(*)::integer from public.profiles where id='90000000-0000-4000-8000-000000000001'),0,'Student B cannot read A profile');
select lives_ok($$select public.complete_lesson('20000000-0000-4000-8000-000000000001',1)$$,'Student B can complete independently');
select is((select count(*)::integer from public.lesson_progress),1,'Student B sees only their own completion');
select is((select count(*)::integer from public.lesson_progress where student_id='90000000-0000-4000-8000-000000000002'),1,'Student B completion belongs to B');
select throws_ok($$update public.lesson_progress set student_id='90000000-0000-4000-8000-000000000001' where student_id='90000000-0000-4000-8000-000000000002'$$,'42501',null,'Student cannot reassign ownership');
set local "request.jwt.claims" = '{"sub":"90000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is((select count(*)::integer from public.lesson_progress where student_id='90000000-0000-4000-8000-000000000002'),0,'Student A cannot read B progress');
select is((select count(*)::integer from public.lesson_progress where student_id='90000000-0000-4000-8000-000000000001'),1,'Student A still sees their own completion');
set local "request.jwt.claims" = '{}';
select throws_ok($$select public.complete_lesson('20000000-0000-4000-8000-000000000001',1)$$,'42501','Authentication required','Authenticated role without a user identity is rejected');

reset role;
select * from finish();
rollback;
