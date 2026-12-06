-- REVIEW BEFORE APPLICATION. No execution provider is enabled by this migration.
begin;

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  slug text not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  version integer not null check(version > 0),
  title text not null,
  description text not null,
  is_baseline boolean not null default false,
  published boolean not null default false,
  unique(slug,version), unique(id,subject_id)
);
alter table public.exercises add constraint exercises_id_subject_key unique(id,subject_id);
create table public.assessment_items (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null,
  subject_id uuid not null,
  exercise_id uuid not null,
  position integer not null check(position between 1 and 8),
  max_points integer not null check(max_points between 1 and 1000),
  foreign key(assessment_id,subject_id) references public.assessments(id,subject_id),
  foreign key(exercise_id,subject_id) references public.exercises(id,subject_id),
  unique(assessment_id,position), unique(assessment_id,exercise_id),
  unique(id,assessment_id,exercise_id)
);
create table public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id),
  assessment_id uuid not null references public.assessments(id),
  language text not null check(language in ('c','cpp')),
  attempt_number integer not null check(attempt_number > 0),
  revision integer not null default 0 check(revision >= 0),
  status text not null default 'in_progress' check(status in ('in_progress','submitted','completed')),
  grading_status text not null default 'not_requested' check(grading_status in ('not_requested','unavailable','completed')),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  completed_at timestamptz,
  earned_points numeric(12,4),
  possible_points integer not null check(possible_points > 0),
  unique(student_id,assessment_id,attempt_number),
  unique(id,student_id,assessment_id,language),
  check(submitted_at is null or submitted_at >= started_at),
  check(completed_at is null or (submitted_at is not null and completed_at >= submitted_at)),
  check((status='in_progress' and grading_status='not_requested' and submitted_at is null and completed_at is null and earned_points is null)
    or (status='submitted' and grading_status='unavailable' and submitted_at is not null and completed_at is null and earned_points is null)
    or (status='completed' and grading_status='completed' and submitted_at is not null and completed_at is not null and earned_points is not null and earned_points between 0 and possible_points))
);
create unique index assessment_one_active on public.assessment_attempts(student_id,assessment_id) where status in ('in_progress','submitted');
create index assessment_attempt_history on public.assessment_attempts(student_id,started_at desc);
create index assessment_attempt_start_budget on public.assessment_attempts(student_id,assessment_id,started_at desc);

alter table public.submissions
  add column assessment_attempt_id uuid,
  add column assessment_item_id uuid,
  add column assessment_id uuid,
  add constraint submission_assessment_context check(
    (assessment_attempt_id is null and assessment_item_id is null and assessment_id is null)
    or (assessment_attempt_id is not null and assessment_item_id is not null and assessment_id is not null and mode='evaluate')),
  add constraint submission_assessment_owner foreign key(assessment_attempt_id,student_id,assessment_id,language)
    references public.assessment_attempts(id,student_id,assessment_id,language),
  add constraint submission_assessment_item foreign key(assessment_item_id,assessment_id,exercise_id)
    references public.assessment_items(id,assessment_id,exercise_id),
  add constraint submission_assessment_identity unique(id,student_id,assessment_attempt_id,assessment_item_id,assessment_id,exercise_id,language);
create index submission_assessment_attempt on public.submissions(assessment_attempt_id) where assessment_attempt_id is not null;
create table public.assessment_responses (
  attempt_id uuid not null,
  item_id uuid not null,
  student_id uuid not null,
  assessment_id uuid not null,
  exercise_id uuid not null,
  language text not null,
  draft_source text not null default '' check(octet_length(draft_source)<=32768),
  final_submission_id uuid,
  earned_points numeric(12,4),
  possible_points integer not null check(possible_points > 0),
  primary key(attempt_id,item_id),
  foreign key(attempt_id,student_id,assessment_id,language) references public.assessment_attempts(id,student_id,assessment_id,language),
  foreign key(item_id,assessment_id,exercise_id) references public.assessment_items(id,assessment_id,exercise_id),
  foreign key(final_submission_id,student_id,attempt_id,item_id,assessment_id,exercise_id,language)
    references public.submissions(id,student_id,assessment_attempt_id,assessment_item_id,assessment_id,exercise_id,language),
  check(earned_points is null or earned_points between 0 and possible_points)
);
create index assessment_response_owner on public.assessment_responses(student_id);

-- Future trusted-grading seam ONLY. No application writer/ingestion route is
-- supplied. A future service must validate authenticated M2 comparison and
-- independent closure receipts BEFORE insertion. Receipt references alone do
-- not authenticate evidence. Legacy Judge0 results are never read here.
create table private.assessment_grade_evidence (
  submission_id uuid primary key references public.submissions(id),
  passed_tests integer not null check(passed_tests >= 0),
  total_tests integer not null check(total_tests > 0 and passed_tests <= total_tests),
  comparison_receipt text not null check(length(comparison_receipt) between 1 and 1024),
  closure_receipt text not null check(length(closure_receipt) between 1 and 1024),
  recorded_at timestamptz not null default now()
);
alter table private.assessment_grade_evidence enable row level security;
revoke all on private.assessment_grade_evidence from public,anon,authenticated,service_role;
-- Intentionally no runtime writer grant: future trusted grading needs review.

alter table public.assessments enable row level security;
alter table public.assessment_items enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.assessment_responses enable row level security;
revoke all on public.assessments,public.assessment_items,public.assessment_attempts,public.assessment_responses from public,anon,authenticated;
grant select on public.assessments,public.assessment_items,public.assessment_attempts,public.assessment_responses to authenticated;
create policy assessments_published on public.assessments for select to authenticated using(published and exists(select 1 from public.subjects s where s.id=subject_id and s.published));
create policy assessment_items_published on public.assessment_items for select to authenticated using(exists(select 1 from public.assessments a where a.id=assessment_id));
create policy assessment_attempts_self on public.assessment_attempts for select to authenticated using(student_id=(select auth.uid()));
create policy assessment_responses_self on public.assessment_responses for select to authenticated using(student_id=(select auth.uid()));

-- Published versions and their referenced content are frozen. New content
-- requires new exercise/assessment versions; no historical row is rewritten.
create function private.assessment_content_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; frozen boolean;
begin
  if tg_table_name='assessments' then
    if tg_op<>'INSERT' and old.published then raise exception 'Published assessment version is immutable' using errcode='55000'; end if;
    if tg_op<>'DELETE' and new.published then
      perform 1 from public.exercises e join public.assessment_items i on i.exercise_id=e.id where i.assessment_id=new.id order by e.id for update of e;
      if not exists(select 1 from public.assessment_items where assessment_id=new.id)
        or exists(select 1 from public.assessment_items i join public.exercises e on e.id=i.exercise_id
          where i.assessment_id=new.id and (not e.published or (select count(*) from public.exercise_languages l where l.exercise_id=e.id and l.language in ('c','cpp'))<>2)) then
        raise exception 'Assessment content is not ready for publication' using errcode='22023';
      end if;
    end if;
  elsif tg_table_name='assessment_items' then
    for target in select distinct x from unnest(array[case when tg_op<>'INSERT' then old.assessment_id end,case when tg_op<>'DELETE' then new.assessment_id end]) x where x is not null order by x loop
      select published into frozen from public.assessments where id=target for update;
      if frozen then raise exception 'Published assessment items are immutable' using errcode='55000'; end if;
    end loop;
  else
    -- Also lock the exercise row so publication and content mutation serialize.
    for target in select distinct x from unnest(array[case when tg_op<>'INSERT' then coalesce(to_jsonb(old)->>'exercise_id',to_jsonb(old)->>'id')::uuid end,
      case when tg_op<>'DELETE' then coalesce(to_jsonb(new)->>'exercise_id',to_jsonb(new)->>'id')::uuid end]) x where x is not null order by x loop
      perform 1 from public.exercises where id=target for update;
      if exists(select 1 from public.assessment_items i join public.assessments a on a.id=i.assessment_id where i.exercise_id=target and a.published) then
        raise exception 'Assessment exercise version is immutable' using errcode='55000';
      end if;
    end loop;
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end; $$;
create trigger assessment_version_guard before insert or update or delete on public.assessments for each row execute function private.assessment_content_guard();
create trigger assessment_item_guard before insert or update or delete on public.assessment_items for each row execute function private.assessment_content_guard();
create trigger assessment_exercise_guard before update or delete on public.exercises for each row execute function private.assessment_content_guard();
create trigger assessment_language_guard before insert or update or delete on public.exercise_languages for each row execute function private.assessment_content_guard();
create trigger assessment_example_guard before insert or update or delete on public.exercise_examples for each row execute function private.assessment_content_guard();
create trigger assessment_tests_guard before insert or update or delete on private.exercise_test_cases for each row execute function private.assessment_content_guard();

-- Defense in depth: contextual answers cannot enter the legacy worker queue.
create function private.assessment_no_legacy_job() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.submissions where id=new.submission_id and assessment_attempt_id is not null) then
    raise exception 'Assessment execution is unavailable' using errcode='55000';
  end if;
  return new;
end; $$;
create trigger assessment_no_legacy_job before insert or update on private.execution_jobs for each row execute function private.assessment_no_legacy_job();

create function private.assessment_history_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='submissions' and tg_op='UPDATE' and
    jsonb_build_array(to_jsonb(new)->'assessment_attempt_id',to_jsonb(new)->'assessment_item_id',to_jsonb(new)->'assessment_id')
    is distinct from jsonb_build_array(to_jsonb(old)->'assessment_attempt_id',to_jsonb(old)->'assessment_item_id',to_jsonb(old)->'assessment_id') then
    raise exception 'Submission context is immutable' using errcode='55000';
  end if;
  if tg_table_name='assessment_attempts' and tg_op='UPDATE' then
    if (to_jsonb(new)-array['revision','status','grading_status','submitted_at','completed_at','earned_points'])
      is distinct from (to_jsonb(old)-array['revision','status','grading_status','submitted_at','completed_at','earned_points']) then
      raise exception 'Attempt identity and maximum marks are immutable' using errcode='55000';
    end if;
    if to_jsonb(old)->>'status'='submitted' and to_jsonb(new)->>'status' not in ('submitted','completed') then
      raise exception 'Submitted attempt cannot be reopened' using errcode='55000';
    end if;
  end if;
  if tg_table_name='assessment_responses' then
    if tg_op='UPDATE' and (to_jsonb(new)-array['draft_source','final_submission_id','earned_points'])
      is distinct from (to_jsonb(old)-array['draft_source','final_submission_id','earned_points']) then
      raise exception 'Response identity and maximum marks are immutable' using errcode='55000';
    end if;
    if exists(select 1 from public.assessment_attempts where id=(to_jsonb(old)->>'attempt_id')::uuid and status='submitted')
      and (tg_op='DELETE' or (to_jsonb(new)-'earned_points') is distinct from (to_jsonb(old)-'earned_points')) then
      raise exception 'Submitted answer is immutable' using errcode='55000';
    end if;
  end if;
  if tg_table_name='assessment_attempts' and to_jsonb(old)->>'status'='completed' then
    raise exception 'Completed attempt is immutable' using errcode='55000';
  elsif tg_table_name='assessment_responses' and exists(select 1 from public.assessment_attempts where id=(to_jsonb(old)->>'attempt_id')::uuid and status='completed') then
    raise exception 'Completed response is immutable' using errcode='55000';
  elsif tg_table_name='submissions' and to_jsonb(old)->>'assessment_attempt_id' is not null then
    raise exception 'Assessment source snapshot is immutable' using errcode='55000';
  elsif tg_table_name='assessment_grade_evidence' then
    raise exception 'Grading evidence is immutable' using errcode='55000';
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end; $$;
create trigger assessment_attempt_history before update or delete on public.assessment_attempts for each row execute function private.assessment_history_guard();
create trigger assessment_response_history before update or delete on public.assessment_responses for each row execute function private.assessment_history_guard();
create trigger assessment_source_history before update or delete on public.submissions for each row execute function private.assessment_history_guard();
create trigger assessment_evidence_history before update or delete on private.assessment_grade_evidence for each row execute function private.assessment_history_guard();

create function public.assessment_start_attempt(p_assessment_id uuid,p_language text) returns uuid
language plpgsql security definer set search_path='' as $$
declare student uuid:=auth.uid(); a public.assessments; active public.assessment_attempts; attempt uuid; sequence_number integer; maximum integer;
begin
  if student is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform 1 from public.profiles where id=student for update;
  if not found then raise exception 'Student profile unavailable' using errcode='42501'; end if;
  if p_language is null or p_language not in ('c','cpp') then raise exception 'Invalid language' using errcode='22023'; end if;
  select * into a from public.assessments where id=p_assessment_id and published for update;
  if not found or not exists(select 1 from public.subjects where id=a.subject_id and published) then raise exception 'Assessment unavailable' using errcode='P0002'; end if;
  select * into active from public.assessment_attempts where student_id=student and assessment_id=a.id and status in ('in_progress','submitted');
  if found then
    if active.language<>p_language then raise exception 'Continue your active attempt in its selected language' using errcode='22023'; end if;
    return active.id;
  end if;
  -- Profile lock above serializes competing starts before counting. Continuing
  -- existing work is always allowed; this rolling budget is not a lifetime cap.
  if (select count(*) from public.assessment_attempts where student_id=student and assessment_id=a.id and started_at>now()-interval '24 hours')>=5 then
    raise exception 'Assessment attempt limit reached; wait before starting another retake' using errcode='P0001';
  end if;
  select sum(max_points) into maximum from public.assessment_items where assessment_id=a.id;
  if maximum is null or exists(select 1 from public.assessment_items i where i.assessment_id=a.id and not exists(select 1 from public.exercise_languages where exercise_id=i.exercise_id and language=p_language)) then
    raise exception 'Assessment content unavailable' using errcode='P0002';
  end if;
  select coalesce(max(attempt_number),0)+1 into sequence_number from public.assessment_attempts where student_id=student and assessment_id=a.id;
  insert into public.assessment_attempts(student_id,assessment_id,language,attempt_number,possible_points) values(student,a.id,p_language,sequence_number,maximum) returning id into attempt;
  insert into public.assessment_responses(attempt_id,item_id,student_id,assessment_id,exercise_id,language,draft_source,possible_points)
    select attempt,i.id,student,a.id,i.exercise_id,p_language,l.starter_code,i.max_points from public.assessment_items i
      join public.exercise_languages l on l.exercise_id=i.exercise_id and l.language=p_language where i.assessment_id=a.id;
  return attempt;
end; $$;

create function public.assessment_save_response(p_attempt_id uuid,p_item_id uuid,p_source text,p_answered boolean,p_revision integer) returns integer
language plpgsql security definer set search_path='' as $$
declare a public.assessment_attempts; r public.assessment_responses; snapshot uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into a from public.assessment_attempts where id=p_attempt_id and student_id=auth.uid() for update;
  if not found then raise exception 'Attempt not found' using errcode='P0002'; end if;
  if a.status<>'in_progress' then raise exception 'Attempt is already submitted' using errcode='55000'; end if;
  if p_revision is distinct from a.revision then raise exception 'Attempt changed; reload before saving' using errcode='40001'; end if;
  -- Exact ECMAScript trim whitespace/line-terminator set, independent of locale.
  if p_source is null or octet_length(p_source)>32768 or p_answered is null or
    (p_answered and length(btrim(p_source,U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'))=0) then raise exception 'Invalid answer' using errcode='22023'; end if;
  select * into r from public.assessment_responses where attempt_id=a.id and item_id=p_item_id;
  if not found then raise exception 'Assigned item not found' using errcode='P0002'; end if;
  if r.draft_source=p_source and (r.final_submission_id is not null)=p_answered then return a.revision; end if;
  if p_answered then
    -- Re-selecting an already captured source needs no additional snapshot.
    select id into snapshot from public.submissions where assessment_attempt_id=a.id and assessment_item_id=r.item_id and source_code=p_source order by created_at,id limit 1;
    -- Attempt lock above serializes the count and insertion, including calls
    -- for different items. Superseded snapshots still count and are retained.
    if snapshot is null and (select count(*) from public.submissions where assessment_attempt_id=a.id and assessment_item_id=r.item_id)>=50 then
      raise exception 'Included-answer snapshot limit reached; saved answer unchanged' using errcode='P0001';
    end if;
    -- No execution job is created. evaluation_error here means infrastructure
    -- unavailable, NEVER an academic failure. Assessment grades remain NULL.
    if snapshot is null then
      insert into public.submissions(student_id,exercise_id,language,source_code,mode,idempotency_key,status,finalized_at,assessment_attempt_id,assessment_item_id,assessment_id)
        values(a.student_id,r.exercise_id,a.language,p_source,'evaluate',gen_random_uuid(),'evaluation_error',now(),a.id,r.item_id,a.assessment_id) returning id into snapshot;
    end if;
  end if;
  update public.assessment_responses set draft_source=p_source,final_submission_id=snapshot where attempt_id=a.id and item_id=r.item_id;
  update public.assessment_attempts set revision=revision+1 where id=a.id;
  return a.revision+1;
end; $$;

-- This is a disabled-by-missing-evidence finalization seam, not a trusted
-- grader implementation. No student or application service can insert evidence.
create function private.assessment_finalize(p_attempt_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare a public.assessment_attempts;
begin
  select * into a from public.assessment_attempts where id=p_attempt_id for update;
  if not found then raise exception 'Attempt not found' using errcode='P0002'; end if;
  if a.status='completed' then return true; end if;
  if a.status<>'submitted' then raise exception 'Attempt must be submitted' using errcode='55000'; end if;
  if (select count(*) from public.assessment_responses where attempt_id=a.id)<>(select count(*) from public.assessment_items where assessment_id=a.assessment_id)
    or (select sum(possible_points) from public.assessment_responses where attempt_id=a.id) is distinct from a.possible_points
    or exists(select 1 from public.assessment_responses r join public.assessment_items i on i.id=r.item_id where r.attempt_id=a.id and r.possible_points<>i.max_points) then
    raise exception 'Attempt response integrity check failed' using errcode='55000';
  end if;
  if exists(select 1 from public.assessment_responses r left join private.assessment_grade_evidence g on g.submission_id=r.final_submission_id
    where r.attempt_id=a.id and r.final_submission_id is not null and (g.submission_id is null or g.total_tests<>(select count(*) from private.exercise_test_cases t where t.exercise_id=r.exercise_id))) then return false; end if;
  update public.assessment_responses r set earned_points=case when r.final_submission_id is null then 0 else round(r.possible_points::numeric*g.passed_tests/g.total_tests,4) end
    from (select r2.item_id,g2.passed_tests,g2.total_tests from public.assessment_responses r2 left join private.assessment_grade_evidence g2 on g2.submission_id=r2.final_submission_id where r2.attempt_id=a.id) g
    where r.attempt_id=a.id and r.item_id=g.item_id;
  update public.assessment_attempts set status='completed',grading_status='completed',completed_at=clock_timestamp(),
    earned_points=(select sum(earned_points) from public.assessment_responses where attempt_id=a.id) where id=a.id;
  return true;
end; $$;
create function public.assessment_submit_attempt(p_attempt_id uuid,p_revision integer) returns text
language plpgsql security definer set search_path='' as $$
declare a public.assessment_attempts;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into a from public.assessment_attempts where id=p_attempt_id and student_id=auth.uid() for update;
  if not found then raise exception 'Attempt not found' using errcode='P0002'; end if;
  if a.status<>'in_progress' then return a.status; end if;
  if p_revision is distinct from a.revision then raise exception 'Attempt changed; reload before submitting' using errcode='40001'; end if;
  update public.assessment_attempts set status='submitted',grading_status='unavailable',submitted_at=clock_timestamp(),revision=revision+1 where id=a.id;
  -- All-unanswered attempts can complete at zero without executing any code.
  -- Answered attempts cannot complete until reviewed trusted evidence exists.
  perform private.assessment_finalize(a.id);
  return (select status from public.assessment_attempts where id=a.id);
end; $$;

create function public.assessment_attempt_details(p_attempt_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a public.assessment_attempts; document jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into a from public.assessment_attempts where id=p_attempt_id and student_id=auth.uid();
  if not found then return null; end if;
  select jsonb_build_object('attempt',to_jsonb(a)-'student_id','assessment',jsonb_build_object('id',s.id,'title',s.title,'version',s.version,'description',s.description),
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'exercise_id',e.id,'position',i.position,'title',e.title,'statement',e.statement,
      'draft_source',r.draft_source,'answered',r.final_submission_id is not null,'earned_points',r.earned_points,'possible_points',r.possible_points,
      'examples',coalesce((select jsonb_agg(jsonb_build_object('input',x.input,'expected_output',x.expected_output,'explanation',x.explanation) order by x.position) from public.exercise_examples x where x.exercise_id=e.id),'[]'::jsonb)) order by i.position,i.id)
      from public.assessment_items i join public.exercises e on e.id=i.exercise_id join public.assessment_responses r on r.item_id=i.id and r.attempt_id=a.id where i.assessment_id=a.assessment_id),'[]'::jsonb))
    into document from public.assessments s where s.id=a.assessment_id;
  return document;
end; $$;

-- Compatible replacement: do not edit the already-applied practice migration.
-- Keep the same signature, quotas, job creation and idempotency for practice.
create or replace function public.practice_begin_submission(p_exercise_id uuid,p_language text,p_source_code text,p_mode text,p_key uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare student uuid:=auth.uid(); previous public.submissions; submission uuid; cases integer;
begin
  if student is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform 1 from public.profiles where id=student for update;
  if not found then raise exception 'Student profile unavailable' using errcode='42501'; end if;
  select * into previous from public.submissions where student_id=student and idempotency_key=p_key;
  if found then
    if previous.assessment_attempt_id is not null then
      raise exception 'Idempotency key belongs to assessment context' using errcode='22023';
    end if;
    if previous.exercise_id is distinct from p_exercise_id or previous.language is distinct from p_language or previous.source_code is distinct from p_source_code or previous.mode is distinct from p_mode then
      raise exception 'Idempotency key belongs to different input' using errcode='22023';
    end if;
    return previous.id;
  end if;
  if p_key is null or p_exercise_id is null or p_language is null or p_language not in ('c','cpp') or p_mode is null or p_mode not in ('sample','evaluate') or p_source_code is null or octet_length(p_source_code) not between 1 and 32768 then
    raise exception 'Invalid submission' using errcode='22023';
  end if;
  if not exists(select 1 from public.exercises e join public.subjects s on s.id=e.subject_id join public.exercise_languages l on l.exercise_id=e.id
      where e.id=p_exercise_id and e.published and s.published and l.language=p_language) then
    raise exception 'Published exercise not found' using errcode='P0002';
  end if;
  update public.submissions set status='evaluation_error',finalized_at=now()
    where student_id=student and assessment_attempt_id is null and status in ('created','queued','running') and created_at<now()-interval '10 minutes';
  if (select count(*) from public.submissions where student_id=student and assessment_attempt_id is null and created_at>now()-interval '10 minutes')>=10
    or (select count(*) from public.submissions where student_id=student and assessment_attempt_id is null and status in ('created','queued','running'))>=2 then
    raise exception 'Submission limit reached; wait before retrying' using errcode='P0001';
  end if;
  if p_mode='sample' then select count(*) into cases from public.exercise_examples where exercise_id=p_exercise_id;
  else select count(*) into cases from private.exercise_test_cases where exercise_id=p_exercise_id; end if;
  if cases not between 1 and 8 then raise exception 'Exercise test suite unavailable' using errcode='P0002'; end if;
  insert into public.submissions(student_id,exercise_id,language,source_code,mode,idempotency_key)
    values(student,p_exercise_id,p_language,p_source_code,p_mode,p_key) returning id into submission;
  if p_mode='sample' then
    insert into private.execution_jobs(submission_id,example_id) select submission,id from public.exercise_examples where exercise_id=p_exercise_id;
  else
    insert into private.execution_jobs(submission_id,test_case_id) select submission,id from private.exercise_test_cases where exercise_id=p_exercise_id;
  end if;
  return submission;
end; $$;
revoke all on function public.practice_begin_submission(uuid,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.practice_begin_submission(uuid,text,text,text,uuid) to authenticated;

revoke all on function private.assessment_content_guard(),private.assessment_history_guard(),private.assessment_no_legacy_job(),private.assessment_finalize(uuid) from public,anon,authenticated,service_role;
revoke all on function public.assessment_start_attempt(uuid,text),public.assessment_save_response(uuid,uuid,text,boolean,integer),public.assessment_submit_attempt(uuid,integer),public.assessment_attempt_details(uuid) from public,anon,authenticated;
grant execute on function public.assessment_start_attempt(uuid,text),public.assessment_save_response(uuid,uuid,text,boolean,integer),public.assessment_submit_attempt(uuid,integer),public.assessment_attempt_details(uuid) to authenticated;

-- One exact seed manifest; missing/drifted content aborts the whole migration.
-- Temporary migration data only, not another runtime question system.
create temporary table assessment_seed_manifest (
  assessment_id uuid not null, subject_id uuid not null, exercise_id uuid not null,
  exercise_slug text not null, exercise_version integer not null,
  position integer not null, max_points integer not null,
  primary key(assessment_id,position), unique(assessment_id,exercise_id)
) on commit drop;
insert into pg_temp.assessment_seed_manifest values
 ('a1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','sum-two-integers',1,1,25),
 ('a1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002','even-or-odd',1,2,25),
 ('a1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000003','sum-even-range',1,3,25),
 ('a1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000004','array-maximum',1,4,25),
 ('a1000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000006','linear-search',1,1,10),
 ('a1000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000007','stack-operations',1,2,10),
 ('a1000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000008','queue-operations',1,3,10);
do $seed_check$ begin
  if exists(select 1 from pg_temp.assessment_seed_manifest m left join public.exercises e on e.id=m.exercise_id
    left join public.subjects s on s.id=m.subject_id
    where e.id is null or e.slug<>m.exercise_slug or e.version<>m.exercise_version or e.subject_id<>m.subject_id or not e.published or s.id is null or not s.published) then
    raise exception 'Assessment seed requires the exact published version-1 exercises and subjects' using errcode='22023';
  end if;
end; $seed_check$;

-- Two curated coding assessments, no separate baseline subsystem.
insert into public.assessments(id,subject_id,slug,version,title,description,is_baseline) values
 ('a1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','fundamentals-baseline',1,'Programming Fundamentals Baseline','Four introductory tasks covering arithmetic, decisions, loops and arrays. A learning checkpoint, not a scientifically validated diagnostic.',true),
 ('a1000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','data-structures-checkpoint',1,'Data Structures Checkpoint','Practice applying linear search, stacks and queues using the existing curated exercise collection.',false);
insert into public.assessment_items(assessment_id,subject_id,exercise_id,position,max_points)
 select assessment_id,subject_id,exercise_id,position,max_points from pg_temp.assessment_seed_manifest;
do $seed_check$ begin
  if (select count(*) from public.assessment_items where assessment_id='a1000000-0000-4000-8000-000000000001')<>4
    or (select count(*) from public.assessment_items where assessment_id='a1000000-0000-4000-8000-000000000002')<>3
    or exists(select 1 from pg_temp.assessment_seed_manifest m left join public.assessment_items i on i.assessment_id=m.assessment_id and i.position=m.position
      where i.id is null or i.exercise_id<>m.exercise_id or i.subject_id<>m.subject_id or i.max_points<>m.max_points) then
    raise exception 'Assessment seed item mapping is incomplete' using errcode='22023';
  end if;
end; $seed_check$;
update public.assessments set published=true where id in ('a1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000002');
commit;
