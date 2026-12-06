-- Milestone 2. Apply once through the project's migration workflow.
-- Deliberately fails on conflicting existing tables instead of hiding drift.
begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  preferred_language text not null default 'c' check (preferred_language in ('c', 'cpp')),
  timezone text not null default 'Asia/Dhaka',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  description text not null default '',
  position integer not null unique check (position > 0),
  published boolean not null default false
);
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  body_markdown text not null check (length(body_markdown) > 0),
  position integer not null check (position > 0),
  version integer not null default 1 check (version > 0),
  published boolean not null default false,
  unique (subject_id, position)
);
create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete restrict,
  lesson_version integer not null check (lesson_version > 0),
  opened_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (student_id, lesson_id),
  check (opened_at is null or completed_at is null or completed_at >= opened_at)
);
create index lesson_progress_lesson_idx on public.lesson_progress(lesson_id);

-- Backfill existing Auth accounts without copying email/password metadata.
insert into public.profiles(id) select id from auth.users;
create function public.initialize_student_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.initialize_student_profile() from public, anon, authenticated;
create trigger codementor_initialize_student_profile
after insert on auth.users for each row execute function public.initialize_student_profile();

alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_progress enable row level security;

revoke all on public.profiles, public.subjects, public.lessons, public.lesson_progress from public, anon, authenticated;
grant select on public.profiles, public.subjects, public.lessons, public.lesson_progress to authenticated;

create policy profiles_read_self on public.profiles for select to authenticated
using ((select auth.uid()) = id);
create policy subjects_read_published on public.subjects for select to authenticated
using (published);
create policy lessons_read_published on public.lessons for select to authenticated
using (published and exists (select 1 from public.subjects s where s.id = subject_id and s.published));
create policy progress_read_self on public.lesson_progress for select to authenticated
using ((select auth.uid()) = student_id);

-- No direct student writes to curriculum or progress. A narrow RPC sets all
-- identity, version and timestamp fields after checking the published lesson.
create function public.complete_lesson(p_lesson_id uuid, p_lesson_version integer)
returns public.lesson_progress
language plpgsql security definer set search_path = '' as $$
declare
  student uuid := auth.uid();
  current_version integer;
  result public.lesson_progress;
begin
  if student is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select l.version into current_version
  from public.lessons l join public.subjects s on s.id = l.subject_id
  where l.id = p_lesson_id and l.published and s.published
  for share of l, s;
  if current_version is null then
    raise exception 'Published lesson not found' using errcode = 'P0002';
  end if;
  if p_lesson_version is null or p_lesson_version <> current_version then
    raise exception 'Lesson changed; reload before completing' using errcode = '22023';
  end if;
  insert into public.lesson_progress as existing
    (student_id, lesson_id, lesson_version, completed_at)
  values (student, p_lesson_id, current_version, now())
  on conflict (student_id, lesson_id) do update set
    lesson_version = excluded.lesson_version,
    opened_at = case when existing.lesson_version = excluded.lesson_version then existing.opened_at else null end,
    completed_at = case when existing.lesson_version = excluded.lesson_version then coalesce(existing.completed_at, excluded.completed_at) else excluded.completed_at end,
    updated_at = case when existing.lesson_version = excluded.lesson_version and existing.completed_at is not null then existing.updated_at else now() end
  returning * into result;
  return result;
end;
$$;
revoke all on function public.complete_lesson(uuid, integer) from public, anon, authenticated;
grant execute on function public.complete_lesson(uuid, integer) to authenticated;

commit;
