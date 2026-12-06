-- Additive Practice Lab schema; existing curriculum and policies are untouched.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.concepts (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  slug text not null unique,
  title text not null,
  position integer not null check (position > 0),
  unique(id, subject_id)
);
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  version integer not null default 1 check(version > 0),
  slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  subject_id uuid not null references public.subjects(id),
  primary_concept_id uuid not null,
  title text not null,
  statement text not null,
  difficulty text not null check(difficulty in ('beginner','intermediate')),
  published boolean not null default false,
  foreign key(primary_concept_id, subject_id) references public.concepts(id, subject_id),
  unique(family_id, version)
);
create table public.exercise_languages (
  exercise_id uuid not null references public.exercises(id),
  language text not null check(language in ('c','cpp')),
  starter_code text not null,
  compile_standard text not null check(compile_standard in ('C11','C++17')),
  cpu_time_limit double precision not null default 1 check(cpu_time_limit > 0 and cpu_time_limit <= 2),
  memory_limit integer not null default 65536 check(memory_limit between 16384 and 131072),
  primary key(exercise_id, language),
  check((language='c' and compile_standard='C11') or (language='cpp' and compile_standard='C++17'))
);
create table public.exercise_examples (
  id uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references public.exercises(id),
  position integer not null check(position > 0),
  input text not null,
  expected_output text not null,
  explanation text not null default '',
  unique(exercise_id, position)
);
create table private.exercise_test_cases (
  id uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references public.exercises(id),
  position integer not null check(position > 0),
  stdin text not null,
  expected_stdout text not null,
  unique(exercise_id, position)
);
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  language text not null,
  source_code text not null check(octet_length(source_code) between 1 and 32768),
  mode text not null check(mode in ('sample','evaluate')),
  idempotency_key uuid not null,
  status text not null default 'created' check(status in ('created','queued','running','completed','evaluation_error')),
  verdict text check(verdict in ('accepted','wrong_answer','compile_error','runtime_error','time_limit')),
  passed_tests integer,
  total_tests integer,
  created_at timestamptz not null default now(),
  finalized_at timestamptz,
  last_reconciled_at timestamptz,
  foreign key(exercise_id,language) references public.exercise_languages(exercise_id,language),
  unique(student_id,idempotency_key),
  check((status='completed' and verdict is not null and passed_tests is not null and total_tests is not null and passed_tests >= 0 and total_tests > 0 and passed_tests <= total_tests and finalized_at is not null)
    or (status <> 'completed' and verdict is null and passed_tests is null and total_tests is null))
);
create index submissions_student_history on public.submissions(student_id,created_at desc);
create index submissions_exercise_idx on public.submissions(exercise_id);
create table private.execution_jobs (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  test_case_id uuid references private.exercise_test_cases(id),
  example_id uuid references public.exercise_examples(id),
  state text not null default 'pending' check(state in ('pending','dispatching','queued','running','completed','evaluation_error')),
  provider_token text unique,
  lease_until timestamptz,
  verdict text check(verdict in ('accepted','wrong_answer','compile_error','runtime_error','time_limit')),
  stdout text,
  compile_output text,
  runtime double precision,
  memory integer,
  check((test_case_id is null) <> (example_id is null)),
  unique(submission_id,test_case_id),
  unique(submission_id,example_id)
);
create table private.test_case_results (
  submission_id uuid not null references public.submissions(id) on delete cascade,
  test_case_id uuid not null references private.exercise_test_cases(id),
  outcome text not null,
  runtime double precision,
  memory integer,
  primary key(submission_id,test_case_id)
);
alter table public.concepts enable row level security;
alter table public.exercises enable row level security;
alter table public.exercise_languages enable row level security;
alter table public.exercise_examples enable row level security;
alter table public.submissions enable row level security;
alter table private.exercise_test_cases enable row level security;
alter table private.execution_jobs enable row level security;
alter table private.test_case_results enable row level security;
revoke all on public.concepts,public.exercises,public.exercise_languages,public.exercise_examples,public.submissions from public,anon,authenticated;
revoke all on private.exercise_test_cases,private.execution_jobs,private.test_case_results from public,anon,authenticated;
grant select on public.concepts,public.exercises,public.exercise_languages,public.exercise_examples,public.submissions to authenticated;
create policy concepts_published_subject on public.concepts for select to authenticated using(exists(select 1 from public.subjects s where s.id=subject_id and s.published));
create policy exercises_published on public.exercises for select to authenticated using(published and exists(select 1 from public.subjects s where s.id=subject_id and s.published));
create policy languages_published on public.exercise_languages for select to authenticated using(exists(select 1 from public.exercises e where e.id=exercise_id and e.published));
create policy examples_published on public.exercise_examples for select to authenticated using(exists(select 1 from public.exercises e where e.id=exercise_id and e.published));
create policy submissions_read_self on public.submissions for select to authenticated using((select auth.uid())=student_id);

create function public.practice_begin_submission(p_exercise_id uuid,p_language text,p_source_code text,p_mode text,p_key uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare student uuid:=auth.uid(); previous public.submissions; submission uuid; cases integer;
begin
  if student is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform 1 from public.profiles where id=student for update;
  if not found then raise exception 'Student profile unavailable' using errcode='42501'; end if;
  select * into previous from public.submissions where student_id=student and idempotency_key=p_key;
  if found then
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
  -- Expire abandoned work before enforcing the two-active-submission limit.
  update public.submissions set status='evaluation_error',finalized_at=now()
    where student_id=student and status in ('created','queued','running') and created_at<now()-interval '10 minutes';
  if (select count(*) from public.submissions where student_id=student and created_at>now()-interval '10 minutes')>=10
    or (select count(*) from public.submissions where student_id=student and status in ('created','queued','running'))>=2 then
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
end;
$$;
revoke all on function public.practice_begin_submission(uuid,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.practice_begin_submission(uuid,text,text,text,uuid) to authenticated;

-- This is the ONLY student-readable projection of private job data: public
-- sample output/compile diagnostics only. Hidden cases contribute totals only.
create function public.practice_submission_details(p_submission_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.submissions; samples jsonb;
begin
  select * into s from public.submissions where id=p_submission_id and student_id=auth.uid();
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('example_id',j.example_id,'verdict',j.verdict,'stdout',j.stdout,'compile_output',j.compile_output) order by e.position),'[]'::jsonb)
    into samples from private.execution_jobs j join public.exercise_examples e on e.id=j.example_id
    where j.submission_id=s.id and s.mode='sample';
  return jsonb_build_object('submission',to_jsonb(s),'samples',samples);
end;
$$;
revoke all on function public.practice_submission_details(uuid) from public,anon,authenticated;
grant execute on function public.practice_submission_details(uuid) to authenticated;

-- Restricted server worker API. The API authenticates and supplies student ID;
-- no browser-facing generic privileged database access exists.
create function public.practice_claim_jobs(p_student_id uuid,p_submission_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.submissions; j private.execution_jobs; jobs jsonb:='[]'; payload jsonb; limits public.exercise_languages;
begin
  select * into s from public.submissions where id=p_submission_id and student_id=p_student_id for update;
  if not found then raise exception 'Submission not found' using errcode='P0002'; end if;
  if s.status in ('completed','evaluation_error') then return jobs; end if;
  if s.created_at<now()-interval '10 minutes' or exists(select 1 from private.execution_jobs where submission_id=s.id and state='dispatching' and lease_until<now()) then
    -- Unknown create acceptance is NOT retried: it might create duplicate jobs.
    update public.submissions set status='evaluation_error',finalized_at=now() where id=s.id;
    update private.execution_jobs set state='evaluation_error' where submission_id=s.id and state<>'completed';
    return jobs;
  end if;
  if s.last_reconciled_at>now()-interval '2 seconds' then return jobs; end if;
  update public.submissions set last_reconciled_at=now() where id=s.id;
  select * into limits from public.exercise_languages where exercise_id=s.exercise_id and language=s.language;
  for j in select * from private.execution_jobs where submission_id=s.id and state in ('pending','queued','running') and (lease_until is null or lease_until<now()) order by id loop
    if j.state='pending' then
      payload:=jsonb_build_object('kind','create','id',j.id,'language',s.language,'source_code',s.source_code,'cpu_time_limit',limits.cpu_time_limit,'memory_limit',limits.memory_limit);
      if j.test_case_id is not null then
        select payload||jsonb_build_object('stdin',t.stdin,'expected_stdout',t.expected_stdout) into payload from private.exercise_test_cases t where t.id=j.test_case_id;
      else
        select payload||jsonb_build_object('stdin',e.input,'expected_stdout',e.expected_output) into payload from public.exercise_examples e where e.id=j.example_id;
      end if;
    else payload:=jsonb_build_object('kind','poll','id',j.id,'token',j.provider_token); end if;
    update private.execution_jobs set state=case when state='pending' then 'dispatching' else state end,lease_until=now()+interval '30 seconds' where id=j.id;
    jobs:=jobs||jsonb_build_array(payload);
  end loop;
  return jobs;
end;
$$;

create function public.practice_record_job(p_student_id uuid,p_submission_id uuid,p_job_id uuid,p_token text,p_result jsonb,p_error boolean)
returns void language plpgsql security definer set search_path='' as $$
declare s public.submissions; j private.execution_jobs; result_verdict text; total integer; passed integer; final_verdict text;
begin
  select * into s from public.submissions where id=p_submission_id and student_id=p_student_id for update;
  if not found then raise exception 'Submission not found' using errcode='P0002'; end if;
  if s.status in ('completed','evaluation_error') then return; end if;
  select * into j from private.execution_jobs where id=p_job_id and submission_id=s.id for update;
  if not found then raise exception 'Job not found' using errcode='P0002'; end if;
  if j.state in ('completed','evaluation_error') then return; end if;
  if p_error then
    update private.execution_jobs set state='evaluation_error',lease_until=null where id=j.id;
  elsif p_token is not null then
    if j.state<>'dispatching' or length(p_token) not between 1 and 128 then raise exception 'Invalid job transition' using errcode='22023'; end if;
    update private.execution_jobs set state='queued',provider_token=p_token,lease_until=null where id=j.id;
  elsif p_result->>'state'='pending' then
    if j.state not in ('queued','running') then raise exception 'Invalid job transition' using errcode='22023'; end if;
    update private.execution_jobs set state='running',lease_until=now()+interval '2 seconds' where id=j.id;
  else
    result_verdict:=p_result->>'verdict';
    if j.state not in ('queued','running') or result_verdict is null or result_verdict not in ('accepted','wrong_answer','compile_error','runtime_error','time_limit') then
      raise exception 'Invalid job result' using errcode='22023';
    end if;
    update private.execution_jobs set state='completed',verdict=result_verdict,lease_until=null,
      stdout=case when j.example_id is not null then left(p_result->>'stdout',8192) else null end,
      compile_output=case when j.example_id is not null then left(p_result->>'compile_output',8192) else null end,
      runtime=(p_result->>'time')::double precision,memory=(p_result->>'memory')::integer where id=j.id;
    if j.test_case_id is not null then
      insert into private.test_case_results(submission_id,test_case_id,outcome,runtime,memory)
        values(s.id,j.test_case_id,result_verdict,(p_result->>'time')::double precision,(p_result->>'memory')::integer)
        on conflict(submission_id,test_case_id) do nothing;
    end if;
  end if;
  if exists(select 1 from private.execution_jobs where submission_id=s.id and state='evaluation_error') then
    update public.submissions set status='evaluation_error',finalized_at=now() where id=s.id;
  elsif not exists(select 1 from private.execution_jobs where submission_id=s.id and state<>'completed') then
    select count(*),count(*) filter(where verdict='accepted') into total,passed from private.execution_jobs where submission_id=s.id;
    select verdict into final_verdict from private.execution_jobs where submission_id=s.id and verdict<>'accepted'
      order by case verdict when 'compile_error' then 1 when 'runtime_error' then 2 when 'time_limit' then 3 else 4 end,id limit 1;
    update public.submissions set status='completed',verdict=coalesce(final_verdict,'accepted'),passed_tests=passed,total_tests=total,finalized_at=now() where id=s.id;
  else update public.submissions set status='running' where id=s.id; end if;
end;
$$;
revoke all on function public.practice_claim_jobs(uuid,uuid) from public,anon,authenticated;
revoke all on function public.practice_record_job(uuid,uuid,uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.practice_claim_jobs(uuid,uuid) to service_role;
grant execute on function public.practice_record_job(uuid,uuid,uuid,text,jsonb,boolean) to service_role;
commit;
