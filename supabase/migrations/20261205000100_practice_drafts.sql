-- Drafts are editable private notes, never submissions or execution requests.
begin;

create table public.practice_drafts (
  id uuid not null default gen_random_uuid() unique,
  student_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null,
  language text not null check (language in ('c','cpp')),
  source_code text not null check (octet_length(source_code) <= 32768),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (student_id,exercise_id,language),
  foreign key (exercise_id,language) references public.exercise_languages(exercise_id,language),
  check (updated_at >= created_at)
);
alter table public.practice_drafts enable row level security;
revoke all on public.practice_drafts from public,anon,authenticated,service_role;
grant select on public.practice_drafts to authenticated;
create policy practice_drafts_read_self on public.practice_drafts for select to authenticated
  using (student_id=(select auth.uid()));

-- No student ID argument or direct table writes. Compare-and-swap protects tabs.
create function public.practice_save_draft(p_exercise_id uuid,p_language text,p_source_code text,p_revision integer,p_draft_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare student uuid:=auth.uid(); saved public.practice_drafts;
begin
  if student is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_language is null or p_language not in ('c','cpp') or p_source_code is null
    or octet_length(p_source_code)>32768 or p_revision is null or p_revision<0 or p_revision>=2147483647 then
    raise exception 'Invalid draft' using errcode='22023';
  end if;
  if not exists(select 1 from public.exercises e join public.subjects s on s.id=e.subject_id
    join public.exercise_languages l on l.exercise_id=e.id
    where e.id=p_exercise_id and e.published and s.published and l.language=p_language) then
    raise exception 'Exercise unavailable' using errcode='P0002';
  end if;
  -- Serialize draft mutations for this owner, including creation/deletion races.
  perform 1 from public.profiles where id=student for update;
  if not found then raise exception 'Student profile unavailable' using errcode='42501'; end if;
  select * into saved from public.practice_drafts
    where student_id=student and exercise_id=p_exercise_id and language=p_language for update;
  if found then
    if saved.revision<>p_revision or saved.id is distinct from p_draft_id then raise exception 'Draft changed; reload before saving' using errcode='40001'; end if;
    if saved.source_code is distinct from p_source_code then
      update public.practice_drafts set source_code=p_source_code,revision=revision+1,
        updated_at=greatest(created_at,clock_timestamp())
        where student_id=student and exercise_id=p_exercise_id and language=p_language returning * into saved;
    end if;
  else
    if p_revision<>0 or p_draft_id is not null then raise exception 'Draft changed; reload before saving' using errcode='40001'; end if;
    insert into public.practice_drafts(student_id,exercise_id,language,source_code)
      values(student,p_exercise_id,p_language,p_source_code) returning * into saved;
  end if;
  return to_jsonb(saved)-'student_id';
end; $$;

create function public.practice_delete_draft(p_exercise_id uuid,p_language text,p_revision integer,p_draft_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare student uuid:=auth.uid(); saved public.practice_drafts;
begin
  if student is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_language is null or p_language not in ('c','cpp') or p_revision is null or p_revision<1 then
    raise exception 'Invalid draft' using errcode='22023';
  end if;
  perform 1 from public.profiles where id=student for update;
  if not found then raise exception 'Student profile unavailable' using errcode='42501'; end if;
  select * into saved from public.practice_drafts
    where student_id=student and exercise_id=p_exercise_id and language=p_language for update;
  if not found then return false; end if;
  if saved.revision<>p_revision or saved.id is distinct from p_draft_id then raise exception 'Draft changed; reload before deleting' using errcode='40001'; end if;
  delete from public.practice_drafts where student_id=student and exercise_id=p_exercise_id and language=p_language;
  return true;
end; $$;

revoke all on function public.practice_save_draft(uuid,text,text,integer,uuid),public.practice_delete_draft(uuid,text,integer,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.practice_save_draft(uuid,text,text,integer,uuid),public.practice_delete_draft(uuid,text,integer,uuid)
  to authenticated;
commit;
