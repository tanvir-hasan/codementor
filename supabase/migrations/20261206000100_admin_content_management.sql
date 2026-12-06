-- PREPARED ONLY. Review and validate locally before application. No execution/grading grants.
begin;

alter table public.subjects add column archived_at timestamptz, add column cms_revision integer not null default 1 check(cms_revision>0), add column cms_updated_at timestamptz not null default clock_timestamp(), add check(archived_at is null or not published);
alter table public.lessons add column archived_at timestamptz, add column cms_revision integer not null default 1 check(cms_revision>0), add column cms_updated_at timestamptz not null default clock_timestamp(), add check(archived_at is null or not published);
alter table public.exercises add column archived_at timestamptz, add column cms_revision integer not null default 1 check(cms_revision>0), add column cms_updated_at timestamptz not null default clock_timestamp(), add column published_once boolean not null default false, add check(archived_at is null or not published);
alter table public.assessments add column archived_at timestamptz, add column cms_revision integer not null default 1 check(cms_revision>0), add column cms_updated_at timestamptz not null default clock_timestamp(), add column published_once boolean not null default false, add check(archived_at is null or not published);
-- Assessment family identity is the existing slug; (slug,version) is already unique.
create table private.admin_content_audit (
 id uuid primary key default gen_random_uuid(), actor_id uuid not null references auth.users(id) on delete restrict,
 content_kind text not null check(content_kind in ('subjects','lessons','exercises','assessments')), content_id uuid not null,
 operation text not null check(operation in ('create','edit','copy','publish','unpublish','archive')),
 revision integer not null check(revision>0), recorded_at timestamptz not null default clock_timestamp()
);
alter table private.admin_content_audit enable row level security;
revoke all on private.admin_content_audit from public,anon,authenticated,service_role;
create table private.lesson_content_versions (
 lesson_id uuid not null references public.lessons(id) on delete restrict, version integer not null check(version>0),
 title text not null, body_markdown text not null, recorded_at timestamptz not null default clock_timestamp(), primary key(lesson_id,version)
);
alter table private.lesson_content_versions enable row level security;
revoke all on private.lesson_content_versions from public,anon,authenticated,service_role;
insert into private.lesson_content_versions(lesson_id,version,title,body_markdown) select id,version,title,body_markdown from public.lessons;
create function private.admin_content_audit_guard() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Content audit is append-only' using errcode='55000'; end; $$;
revoke all on function private.admin_content_audit_guard() from public,anon,authenticated,service_role;
create trigger admin_content_audit_history before update or delete on private.admin_content_audit for each row execute function private.admin_content_audit_guard();
create trigger lesson_content_versions_history before update or delete on private.lesson_content_versions for each row execute function private.admin_content_audit_guard();

-- Compatible replacement of the guard, not the historical migration. Frozen
-- semantics remain frozen after unpublishing; lifecycle-only changes are allowed.
create or replace function private.assessment_content_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; frozen boolean;
begin
 if tg_table_name='assessments' then
  if tg_op<>'INSERT' and (old.published or old.published_once) then
   if tg_op='DELETE' or (to_jsonb(new)-array['published','archived_at','cms_revision','cms_updated_at','published_once']) is distinct from
    (to_jsonb(old)-array['published','archived_at','cms_revision','cms_updated_at','published_once']) then
    raise exception 'Published assessment version is immutable' using errcode='55000';
   end if;
  end if;
  if tg_op<>'DELETE' and new.published then
   perform 1 from public.exercises e join public.assessment_items i on i.exercise_id=e.id where i.assessment_id=new.id order by e.id for update of e;
   if not exists(select 1 from public.subjects s where s.id=new.subject_id and s.published and s.archived_at is null)
    or not exists(select 1 from public.assessment_items where assessment_id=new.id)
    or exists(select 1 from public.assessment_items i join public.exercises e on e.id=i.exercise_id where i.assessment_id=new.id
      and (not e.published or e.archived_at is not null or e.subject_id<>new.subject_id
        or (select count(*) from public.exercise_languages l where l.exercise_id=e.id and l.language in ('c','cpp'))<>2)) then
    raise exception 'Assessment content is not ready for publication' using errcode='22023';
   end if;
  end if;
 elsif tg_table_name='assessment_items' then
  for target in select distinct x from unnest(array[case when tg_op<>'INSERT' then old.assessment_id end,case when tg_op<>'DELETE' then new.assessment_id end]) x where x is not null order by x loop
   select published or published_once into frozen from public.assessments where id=target for update;
   if frozen then raise exception 'Published assessment items are immutable' using errcode='55000'; end if;
  end loop;
 else
  if tg_table_name='exercises' and tg_op='UPDATE' and
   (to_jsonb(old)-array['published','archived_at','cms_revision','cms_updated_at','published_once']) is not distinct from
   (to_jsonb(new)-array['published','archived_at','cms_revision','cms_updated_at','published_once']) then return new; end if;
  for target in select distinct x from unnest(array[case when tg_op<>'INSERT' then coalesce(to_jsonb(old)->>'exercise_id',to_jsonb(old)->>'id')::uuid end,
    case when tg_op<>'DELETE' then coalesce(to_jsonb(new)->>'exercise_id',to_jsonb(new)->>'id')::uuid end]) x where x is not null order by x loop
   perform 1 from public.exercises where id=target for update;
   if exists(select 1 from public.assessment_items i join public.assessments a on a.id=i.assessment_id where i.exercise_id=target and (a.published or a.published_once)) then
    raise exception 'Assessment exercise version is immutable' using errcode='55000';
   end if;
   if tg_table_name<>'exercises' and exists(select 1 from public.exercises where id=target and (published or published_once)) then
    raise exception 'Published exercise version is immutable' using errcode='55000';
   end if;
  end loop;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end; $$;
-- Conservative backfill: provenance marks that content is frozen, not when it was first published.
update public.assessments a set published_once=true where a.published or exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id);
update public.exercises e set published_once=true where e.published or exists(select 1 from public.submissions s where s.exercise_id=e.id)
 or exists(select 1 from public.practice_drafts d where d.exercise_id=e.id)
 or exists(select 1 from public.assessment_items i join public.assessments a on a.id=i.assessment_id where i.exercise_id=e.id and a.published_once);

create function private.admin_content_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare before_row jsonb; after_row jsonb; retiring boolean; target uuid;
begin
 if tg_op='DELETE' then raise exception 'Archive content instead of deleting it' using errcode='55000'; end if;
 after_row:=to_jsonb(new); target:=new.id;
 if tg_op='UPDATE' then
  before_row:=to_jsonb(old);
  if old.id<>new.id or old.slug<>new.slug or (before_row ? 'subject_id' and before_row->'subject_id' is distinct from after_row->'subject_id') then
   raise exception 'Content identity cannot change' using errcode='55000'; end if;
  if old.archived_at is not null then raise exception 'Archived content cannot change' using errcode='55000'; end if;
  if tg_table_name in ('exercises','assessments') then
   if before_row->'version' is distinct from after_row->'version' or before_row->'family_id' is distinct from after_row->'family_id' then raise exception 'Version identity cannot change' using errcode='55000'; end if;
   if (old.published or (before_row->>'published_once')::boolean) and
    (before_row-array['published','archived_at','published_once','cms_revision','cms_updated_at']) is distinct from
    (after_row-array['published','archived_at','published_once','cms_revision','cms_updated_at']) then
    raise exception 'Published content is permanently frozen; create a new version' using errcode='55000'; end if;
   new.published_once:=old.published_once or old.published or new.published;
  elsif tg_table_name='lessons' then
   new.version:=case when (old.title,old.body_markdown) is distinct from (new.title,new.body_markdown) then old.version+1 else old.version end;
   insert into private.lesson_content_versions(lesson_id,version,title,body_markdown) values(old.id,old.version,old.title,old.body_markdown) on conflict do nothing;
  end if;
  new.cms_revision:=old.cms_revision+1;
 else
  if tg_table_name in ('exercises','assessments') then new.published_once:=new.published; end if;
 end if;
 new.cms_updated_at:=clock_timestamp();
 if new.archived_at is not null and new.published then raise exception 'Archived content cannot be published' using errcode='22023'; end if;
 retiring:=tg_op='UPDATE' and ((old.published and not new.published) or new.archived_at is not null);
 if tg_table_name<>'subjects' and new.published then
  perform 1 from public.subjects where id=new.subject_id and published and archived_at is null for share;
  if not found then raise exception 'Publish the subject first' using errcode='22023'; end if;
 end if;
 if retiring then
  if tg_table_name='subjects' and (
    exists(select 1 from public.lessons where subject_id=target and published)
    or exists(select 1 from public.exercises where subject_id=target and published)
    or exists(select 1 from public.assessments where subject_id=target and published)
    or exists(select 1 from public.lesson_progress p join public.lessons l on l.id=p.lesson_id where l.subject_id=target)
    or exists(select 1 from public.submissions s join public.exercises e on e.id=s.exercise_id where e.subject_id=target)
    or exists(select 1 from public.practice_drafts d join public.exercises e on e.id=d.exercise_id where e.subject_id=target)
    or exists(select 1 from public.assessment_attempts t join public.assessments a on a.id=t.assessment_id where a.subject_id=target))
   or tg_table_name='lessons' and exists(select 1 from public.lesson_progress where lesson_id=target)
   or tg_table_name='exercises' and (exists(select 1 from public.submissions where exercise_id=target) or exists(select 1 from public.practice_drafts where exercise_id=target)
      -- Archived, unused assessments retain their references but cannot start
      -- attempts or be republished. CMS lifecycle writes share the advisory
      -- lock; attempt creation takes the assessment row lock in the activity
      -- guard. Every non-archived reference and every attempt still blocks.
      or exists(select 1 from public.assessment_items i join public.assessments a on a.id=i.assessment_id
        where i.exercise_id=target and (a.archived_at is null or a.published
          or exists(select 1 from public.assessment_attempts t where t.assessment_id=a.id))))
   or tg_table_name='assessments' and exists(select 1 from public.assessment_attempts where assessment_id=target) then
   raise exception 'Dependent content or student records prevent retirement' using errcode='55000';
  end if;
 end if;
 return new;
end; $$;
revoke all on function private.admin_content_guard() from public,anon,authenticated,service_role;
create trigger cms_subject_guard before insert or update or delete on public.subjects for each row execute function private.admin_content_guard();
create trigger cms_lesson_guard before insert or update or delete on public.lessons for each row execute function private.admin_content_guard();
create trigger cms_exercise_guard before insert or update or delete on public.exercises for each row execute function private.admin_content_guard();
create trigger cms_assessment_guard before insert or update or delete on public.assessments for each row execute function private.admin_content_guard();

-- Parent row locks close the check/insert race with retirement. No student
-- ownership/grants change. Existing RPCs and RLS still decide who may write.
create function private.admin_content_activity_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare subject uuid; target uuid;
begin
 if tg_table_name='assessment_attempts' and tg_op='UPDATE' then return new; end if;
 if tg_table_name='lesson_progress' then
  select l.subject_id into subject from public.lessons l where l.id=new.lesson_id and l.published and l.archived_at is null for share;
 elsif tg_table_name='assessment_attempts' then
  select a.subject_id into subject from public.assessments a where a.id=new.assessment_id and a.published and a.archived_at is null for share;
 else
  select e.subject_id into subject from public.exercises e where e.id=new.exercise_id and e.published and e.archived_at is null for share;
 end if;
 if subject is null then raise exception 'Published content unavailable' using errcode='P0002'; end if;
 select s.id into target from public.subjects s where s.id=subject and s.published and s.archived_at is null for share;
 if target is null then raise exception 'Published subject unavailable' using errcode='P0002'; end if;
 return new;
end; $$;
revoke all on function private.admin_content_activity_guard() from public,anon,authenticated,service_role;
create trigger cms_progress_parent before insert or update on public.lesson_progress for each row execute function private.admin_content_activity_guard();
create trigger cms_draft_parent before insert or update on public.practice_drafts for each row execute function private.admin_content_activity_guard();
create trigger cms_submission_parent before insert on public.submissions for each row execute function private.admin_content_activity_guard();
create trigger cms_attempt_parent before insert on public.assessment_attempts for each row execute function private.admin_content_activity_guard();

create function public.admin_cms_list(p_kind text,p_search text default '',p_state text default 'all',p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if public.current_user_is_admin() is not true then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('subjects','lessons','exercises','assessments') or p_search is null or length(p_search)>100
  or p_state is null or p_state not in ('all','draft','published','archived') or p_offset is null or p_offset not between 0 and 100000 then raise exception 'Invalid list request' using errcode='22023'; end if;
 with catalog as (
  select 'subjects' kind,id,title,slug,published,archived_at,cms_revision,null::uuid subject_id,null::integer version from public.subjects where p_kind='subjects'
  union all select 'lessons',id,title,slug,published,archived_at,cms_revision,subject_id,version from public.lessons where p_kind='lessons'
  union all select 'exercises',id,title,slug,published,archived_at,cms_revision,subject_id,version from public.exercises where p_kind='exercises'
  union all select 'assessments',id,title,slug,published,archived_at,cms_revision,subject_id,version from public.assessments where p_kind='assessments'
 ), matched as (select * from catalog where (p_search='' or position(lower(p_search) in lower(title||' '||slug))>0)
  and (p_state='all' or p_state='published' and published or p_state='archived' and archived_at is not null or p_state='draft' and not published and archived_at is null)),
 page as (select * from matched order by slug,version nulls first,id limit 25 offset p_offset)
 select jsonb_build_object('total',(select count(*) from matched),'rows',coalesce((select jsonb_agg(to_jsonb(p) order by p.slug,p.version nulls first,p.id) from page p),'[]'::jsonb)) into result;
 return result;
end; $$;

-- Dedicated privileged editor contract. Hidden tests are returned ONLY here,
-- never by the existing published metadata or student loaders.
create function public.admin_cms_detail(p_kind text,p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare document jsonb;
begin
 if public.current_user_is_admin() is not true then raise exception 'Administrator required' using errcode='42501'; end if;
 case p_kind
 when 'subjects' then select to_jsonb(s) into document from public.subjects s where id=p_id;
 when 'lessons' then select to_jsonb(l) into document from public.lessons l where id=p_id;
 when 'exercises' then
  select to_jsonb(e)||jsonb_build_object('languages',coalesce((select jsonb_agg(to_jsonb(l)-'exercise_id' order by language) from public.exercise_languages l where exercise_id=e.id),'[]'::jsonb),
   'examples',coalesce((select jsonb_agg(to_jsonb(x)-array['id','exercise_id'] order by position) from public.exercise_examples x where exercise_id=e.id),'[]'::jsonb),
   'tests',coalesce((select jsonb_agg(jsonb_build_object('position',t.position,'stdin',t.stdin,'expected_stdout',t.expected_stdout) order by position) from private.exercise_test_cases t where exercise_id=e.id),'[]'::jsonb)) into document from public.exercises e where id=p_id;
 when 'assessments' then select to_jsonb(a)||jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('exercise_id',i.exercise_id,'position',i.position,'max_points',i.max_points) order by i.position) from public.assessment_items i where assessment_id=a.id),'[]'::jsonb)) into document from public.assessments a where id=p_id;
 else raise exception 'Invalid content type' using errcode='22023'; end case;
 if document is null then raise exception 'Content unavailable' using errcode='P0002'; end if;
 return document;
end; $$;

create function public.admin_cms_options(p_kind text,p_search text default '',p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if public.current_user_is_admin() is not true then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('subjects','concepts','exercises') or p_search is null or length(p_search)>100 or p_offset is null or p_offset not between 0 and 100000 then raise exception 'Invalid options' using errcode='22023'; end if;
 with options as (
  select id,title,null::uuid subject_id from public.subjects where p_kind='subjects' and archived_at is null
  union all select c.id,c.title,c.subject_id from public.concepts c join public.subjects s on s.id=c.subject_id where p_kind='concepts' and s.archived_at is null
  union all select e.id,e.title,e.subject_id from public.exercises e join public.subjects s on s.id=e.subject_id where p_kind='exercises' and e.archived_at is null and s.archived_at is null
 ), matches as (select * from options where p_search='' or position(lower(p_search) in lower(title))>0),
 page as (select * from matches order by title,id limit 25 offset p_offset)
 select jsonb_build_object('total',(select count(*) from matches),'rows',coalesce((select jsonb_agg(to_jsonb(p) order by p.title,p.id) from page p),'[]'::jsonb)) into result;
 return result;
end; $$;

-- cm.cms.numeric.v1 wire domain: decimal integer strings and binary64 CPU hex.
-- No JSON number can be rounded differently by the two JSON parsers.
create function private.admin_cms_integer(p_value jsonb,p_min integer,p_max integer) returns integer
language plpgsql immutable set search_path='' as $$
declare value text:=p_value#>>'{}';
begin
 if jsonb_typeof(p_value) is distinct from 'string' or value!~'^[1-9][0-9]*$' or value~'[^0-9]' or length(value)>length(p_max::text) then raise exception 'Invalid CMS integer' using errcode='22023'; end if;
 if value::numeric not between p_min and p_max then raise exception 'CMS integer out of range' using errcode='22023'; end if;
 return value::integer;
end; $$;
create function private.admin_cms_cpu(p_value jsonb) returns double precision
language plpgsql immutable set search_path='' as $$
declare value text:=p_value#>>'{}'; bits bigint; exponent integer; fraction bigint; result double precision;
begin
 if jsonb_typeof(p_value) is distinct from 'string' or length(value)<>16 or value!~'^[0-9a-f]{16}$' then raise exception 'Invalid CPU encoding' using errcode='22023'; end if;
 -- Positive finite binary64 values in (0,2], including every subnormal.
 if value collate "C"<='0000000000000000' or value collate "C">'4000000000000000' then raise exception 'CPU limit out of range' using errcode='22023'; end if;
 bits:=('x'||value)::bit(64)::bigint;
 exponent:=((bits>>52)&2047)::integer; fraction:=bits&4503599627370495;
 if exponent=0 then result:=fraction::double precision * '4.9406564584124654e-324'::double precision;
 else result:=(1::double precision+fraction::double precision/4503599627370496::double precision)*pg_catalog.power(2::double precision,exponent-1023); end if;
 if pg_catalog.encode(pg_catalog.float8send(result),'hex')<>value then raise exception 'CPU encoding did not round trip' using errcode='22023'; end if;
 return result;
end; $$;
create function private.admin_cms_validate_numbers(p_kind text,p_document jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare child jsonb; key text;
begin
 if p_kind in ('subjects','lessons') then perform private.admin_cms_integer(p_document->'position',1,1000000); end if;
 if p_kind='exercises' then
  if jsonb_typeof(p_document->'languages') is distinct from 'array' then raise exception 'Invalid languages' using errcode='22023'; end if;
  if jsonb_array_length(p_document->'languages') not between 1 and 2 then raise exception 'Invalid language count' using errcode='22023'; end if;
  for child in select value from jsonb_array_elements(p_document->'languages') loop
   perform private.admin_cms_cpu(child->'cpu_time_limit'); perform private.admin_cms_integer(child->'memory_limit',16384,131072);
  end loop;
  foreach key in array array['examples','tests'] loop
   if jsonb_typeof(p_document->key) is distinct from 'array' then raise exception 'Invalid cases' using errcode='22023'; end if;
   if jsonb_array_length(p_document->key) not between 1 and 8 then raise exception 'Invalid case count' using errcode='22023'; end if;
   for child in select value from jsonb_array_elements(p_document->key) loop perform private.admin_cms_integer(child->'position',1,8); end loop;
  end loop;
 elsif p_kind='assessments' then
  if jsonb_typeof(p_document->'items') is distinct from 'array' then raise exception 'Invalid items' using errcode='22023'; end if;
  if jsonb_array_length(p_document->'items') not between 1 and 8 then raise exception 'Invalid item count' using errcode='22023'; end if;
  for child in select value from jsonb_array_elements(p_document->'items') loop
   perform private.admin_cms_integer(child->'position',1,8); perform private.admin_cms_integer(child->'max_points',1,1000);
  end loop;
 end if;
end; $$;
revoke all on function private.admin_cms_integer(jsonb,integer,integer),private.admin_cms_cpu(jsonb),private.admin_cms_validate_numbers(text,jsonb) from public,anon,authenticated,service_role;

-- Restricted CMS size profile, ASCII schema keys; compact UTF-8 JSON with
-- array order retained. Numeric fields are the validated wire strings above.
-- This is a size budget, not a signature or a general-purpose receipt format.
create function private.admin_cms_canonical_json(p_value jsonb) returns text
language plpgsql immutable set search_path='' as $$
declare result text;
begin
 case jsonb_typeof(p_value)
 when 'object' then
  select '{'||coalesce(string_agg(to_jsonb(k)::text||':'||private.admin_cms_canonical_json(v),',' order by k collate "C"),'')||'}'
   into result from jsonb_each(p_value) as pairs(k,v);
 when 'array' then
  select '['||coalesce(string_agg(private.admin_cms_canonical_json(v),',' order by n),'')||']'
   into result from jsonb_array_elements(p_value) with ordinality as entries(v,n);
 when 'number' then raise exception 'CMS documents forbid JSON numbers' using errcode='22023';
 else result:=p_value::text;
 end case;
 return result;
end; $$;
revoke all on function private.admin_cms_canonical_json(jsonb) from public,anon,authenticated,service_role;

create function public.admin_cms_save(p_kind text,p_id uuid,p_revision integer,p_document jsonb,p_copy_from uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare target uuid:=p_id; current_row jsonb; source jsonb; allowed text[]; child jsonb; sequence integer; family uuid; parent uuid; new_version integer:=1; actual integer;
begin
 if public.current_user_is_admin() is not true then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('subjects','lessons','exercises','assessments') or p_document is null or jsonb_typeof(p_document)<>'object'
  or p_revision is null or p_revision<0 or (p_id is not null and p_copy_from is not null) then raise exception 'Invalid content' using errcode='22023'; end if;
 allowed:=case p_kind when 'subjects' then array['slug','title','description','position'] when 'lessons' then array['slug','title','subject_id','body_markdown','position']
  when 'exercises' then array['slug','title','subject_id','primary_concept_id','statement','difficulty','languages','examples','tests'] else array['slug','title','subject_id','description','is_baseline','items'] end;
 if exists(select 1 from jsonb_object_keys(p_document) k where not k=any(allowed)) or exists(select 1 from unnest(allowed) k where not p_document ? k)
  or jsonb_typeof(p_document->'title')<>'string'
  or jsonb_typeof(p_document->'slug')<>'string' or length(p_document->>'slug')>100 or (p_document->>'slug')!~'^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Invalid fields' using errcode='22023'; end if;
 -- Exact ECMAScript trim set. PostgreSQL length counts Unicode scalar values;
 -- no interior whitespace normalization, NFC or case folding is performed.
 p_document:=jsonb_set(p_document,'{title}',to_jsonb(btrim(p_document->>'title',U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')));
 if length(p_document->>'title') not between 1 and 200 then raise exception 'Invalid title' using errcode='22023'; end if;
 perform private.admin_cms_validate_numbers(p_kind,p_document);
 -- Serialize CMS edits/copies; student retirement races use parent row locks.
 perform pg_catalog.pg_advisory_xact_lock(612060001::bigint);
 if p_id is not null then
  case p_kind when 'subjects' then select to_jsonb(s) into current_row from public.subjects s where id=p_id for update;
   when 'lessons' then select to_jsonb(l) into current_row from public.lessons l where id=p_id for update;
   when 'exercises' then select to_jsonb(e) into current_row from public.exercises e where id=p_id for update;
   when 'assessments' then select to_jsonb(a) into current_row from public.assessments a where id=p_id for update; end case;
  if current_row is null then raise exception 'Content unavailable' using errcode='P0002'; end if;
  if (current_row->>'cms_revision')::integer<>p_revision then raise exception 'Content changed; reload' using errcode='40001'; end if;
  if current_row->>'archived_at' is not null or coalesce((current_row->>'published_once')::boolean,false) then raise exception 'Create a new version of frozen content' using errcode='55000'; end if;
  if current_row->>'slug'<>p_document->>'slug' or (p_kind<>'subjects' and current_row->>'subject_id'<>p_document->>'subject_id') then raise exception 'Identity cannot change' using errcode='55000'; end if;
 elsif p_revision<>0 then raise exception 'New content starts at revision zero' using errcode='40001'; end if;
 if p_copy_from is not null then
  if p_kind not in ('exercises','assessments') then raise exception 'Only versioned content can be copied' using errcode='22023'; end if;
  source:=public.admin_cms_detail(p_kind,p_copy_from);
  if source->>'subject_id'<>p_document->>'subject_id' then raise exception 'Version subject cannot change' using errcode='22023'; end if;
  if p_kind='exercises' then
   family:=(source->>'family_id')::uuid;
   select max(version)+1 into new_version from public.exercises where family_id=family;
  else
   if source->>'slug'<>p_document->>'slug' then raise exception 'Assessment family slug cannot change' using errcode='22023'; end if;
   select max(version)+1 into new_version from public.assessments where slug=source->>'slug';
  end if;
 end if;
 if p_kind<>'subjects' then
  parent:=(p_document->>'subject_id')::uuid;
  perform 1 from public.subjects where id=parent and archived_at is null for share;
  if not found then raise exception 'Subject unavailable' using errcode='22023'; end if;
 end if;
 if p_kind in ('subjects','assessments') and (jsonb_typeof(p_document->'description')<>'string' or octet_length(p_document->>'description')>16000) then raise exception 'Invalid description' using errcode='22023'; end if;
 target:=coalesce(target,gen_random_uuid());
 case p_kind
 when 'subjects' then
  if p_id is null then insert into public.subjects(id,slug,title,description,position) values(target,p_document->>'slug',p_document->>'title',p_document->>'description',(p_document->>'position')::numeric::integer);
  else update public.subjects set title=p_document->>'title',description=p_document->>'description',position=(p_document->>'position')::numeric::integer where id=target; end if;
 when 'lessons' then
  if jsonb_typeof(p_document->'body_markdown')<>'string' or octet_length(p_document->>'body_markdown') not between 1 and 131072 then raise exception 'Invalid lesson' using errcode='22023'; end if;
  if p_id is null then insert into public.lessons(id,subject_id,slug,title,body_markdown,position) values(target,parent,p_document->>'slug',p_document->>'title',p_document->>'body_markdown',(p_document->>'position')::numeric::integer);
  else update public.lessons set title=p_document->>'title',body_markdown=p_document->>'body_markdown',position=(p_document->>'position')::numeric::integer where id=target; end if;
 when 'exercises' then
  if jsonb_typeof(p_document->'statement')<>'string' or octet_length(p_document->>'statement') not between 1 and 65536
   or jsonb_typeof(p_document->'difficulty')<>'string' or p_document->>'difficulty' not in ('beginner','intermediate')
   or jsonb_typeof(p_document->'languages')<>'array' or jsonb_array_length(p_document->'languages') not between 1 and 2
   or jsonb_typeof(p_document->'examples')<>'array' or jsonb_array_length(p_document->'examples') not between 1 and 8
   or jsonb_typeof(p_document->'tests')<>'array' or jsonb_array_length(p_document->'tests') not between 1 and 8 then raise exception 'Invalid exercise bundle' using errcode='22023'; end if;
  perform 1 from public.concepts where id=(p_document->>'primary_concept_id')::uuid and subject_id=parent;
  if not found then raise exception 'Concept must belong to subject' using errcode='22023'; end if;
  if p_id is null then insert into public.exercises(id,family_id,version,slug,subject_id,primary_concept_id,title,statement,difficulty)
   values(target,coalesce(family,gen_random_uuid()),new_version,p_document->>'slug',parent,(p_document->>'primary_concept_id')::uuid,p_document->>'title',p_document->>'statement',p_document->>'difficulty');
  else
   if exists(select 1 from public.submissions where exercise_id=target) or exists(select 1 from public.practice_drafts where exercise_id=target) or exists(select 1 from public.assessment_items where exercise_id=target) then raise exception 'Referenced exercise must be versioned' using errcode='55000'; end if;
   update public.exercises set primary_concept_id=(p_document->>'primary_concept_id')::uuid,title=p_document->>'title',statement=p_document->>'statement',difficulty=p_document->>'difficulty' where id=target;
   delete from public.exercise_languages where exercise_id=target; delete from public.exercise_examples where exercise_id=target; delete from private.exercise_test_cases where exercise_id=target;
  end if;
  for child in select value from jsonb_array_elements(p_document->'languages') loop
   if jsonb_typeof(child)<>'object' or not (child ?& array['language','starter_code','compile_standard','cpu_time_limit','memory_limit']) or child-array['language','starter_code','compile_standard','cpu_time_limit','memory_limit']<>'{}'::jsonb
    or jsonb_typeof(child->'cpu_time_limit')<>'string' or jsonb_typeof(child->'memory_limit')<>'string' or (child->>'memory_limit')::numeric<>trunc((child->>'memory_limit')::numeric)
    or jsonb_typeof(child->'starter_code')<>'string' or octet_length(child->>'starter_code')>32768 then raise exception 'Invalid language configuration' using errcode='22023'; end if;
   insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit)
    values(target,child->>'language',child->>'starter_code',child->>'compile_standard',private.admin_cms_cpu(child->'cpu_time_limit'),(child->>'memory_limit')::numeric::integer);
  end loop;
  for child in select value from jsonb_array_elements(p_document->'examples') loop
   if jsonb_typeof(child)<>'object' or not (child ?& array['position','input','expected_output','explanation']) or child-array['position','input','expected_output','explanation']<>'{}'::jsonb or jsonb_typeof(child->'input')<>'string' or jsonb_typeof(child->'expected_output')<>'string'
    or jsonb_typeof(child->'position')<>'string' or (child->>'position')::numeric<>trunc((child->>'position')::numeric) or (child->>'position')::numeric not between 1 and 8 or jsonb_typeof(child->'explanation')<>'string'
    or octet_length(child->>'input')>8000 or octet_length(child->>'expected_output')>8000 or octet_length(child->>'explanation')>4000 then raise exception 'Invalid public example' using errcode='22023'; end if;
   insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values(target,(child->>'position')::numeric::integer,child->>'input',child->>'expected_output',child->>'explanation');
  end loop;
  for child in select value from jsonb_array_elements(p_document->'tests') loop
   if jsonb_typeof(child)<>'object' or not (child ?& array['position','stdin','expected_stdout']) or child-array['position','stdin','expected_stdout']<>'{}'::jsonb or jsonb_typeof(child->'stdin')<>'string' or jsonb_typeof(child->'expected_stdout')<>'string'
    or jsonb_typeof(child->'position')<>'string' or (child->>'position')::numeric<>trunc((child->>'position')::numeric) or (child->>'position')::numeric not between 1 and 8 or octet_length(child->>'stdin')>8000 or octet_length(child->>'expected_stdout')>8000 then raise exception 'Invalid private test' using errcode='22023'; end if;
   insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values(target,(child->>'position')::numeric::integer,child->>'stdin',child->>'expected_stdout');
  end loop;
 when 'assessments' then
  if jsonb_typeof(p_document->'items')<>'array' or jsonb_array_length(p_document->'items') not between 1 and 8 or jsonb_typeof(p_document->'is_baseline')<>'boolean' then raise exception 'Invalid assessment' using errcode='22023'; end if;
  if p_id is null then insert into public.assessments(id,subject_id,slug,version,title,description,is_baseline) values(target,parent,p_document->>'slug',new_version,p_document->>'title',p_document->>'description',(p_document->>'is_baseline')::boolean);
  else update public.assessments set title=p_document->>'title',description=p_document->>'description',is_baseline=(p_document->>'is_baseline')::boolean where id=target; delete from public.assessment_items where assessment_id=target; end if;
  for child in select value from jsonb_array_elements(p_document->'items') loop
   if jsonb_typeof(child)<>'object' or not (child ?& array['exercise_id','position','max_points']) or child-array['exercise_id','position','max_points']<>'{}'::jsonb
    or jsonb_typeof(child->'position')<>'string' or (child->>'position')::numeric<>trunc((child->>'position')::numeric) or (child->>'position')::numeric not between 1 and 8 or jsonb_typeof(child->'max_points')<>'string' or (child->>'max_points')::numeric<>trunc((child->>'max_points')::numeric) or (child->>'max_points')::numeric not between 1 and 1000 then raise exception 'Invalid assessment item' using errcode='22023'; end if;
   perform 1 from public.exercises e where e.id=(child->>'exercise_id')::uuid and e.subject_id=parent and e.archived_at is null for share;
   if not found then raise exception 'Use an available exercise in the same subject' using errcode='22023'; end if;
   insert into public.assessment_items(assessment_id,subject_id,exercise_id,position,max_points) values(target,parent,(child->>'exercise_id')::uuid,(child->>'position')::numeric::integer,(child->>'max_points')::numeric::integer);
  end loop;
 end case;
 -- Child structure has been validated; oversize failures roll back the entire
 -- bundle before any audit/success response. Limit includes escaped JSON bytes.
 if octet_length(private.admin_cms_canonical_json(p_document))>524288 then raise exception 'Content bundle is too large' using errcode='22023'; end if;
 current_row:=public.admin_cms_detail(p_kind,target);
 actual:=(current_row->>'cms_revision')::integer;
 insert into private.admin_content_audit(actor_id,content_kind,content_id,operation,revision) values(auth.uid(),p_kind,target,case when p_copy_from is not null then 'copy' when p_id is null then 'create' else 'edit' end,actual);
 return target;
end; $$;

create function public.admin_cms_lifecycle(p_kind text,p_id uuid,p_revision integer,p_operation text) returns void
language plpgsql security definer set search_path='' as $$
declare current_row jsonb; actual integer;
begin
 if public.current_user_is_admin() is not true then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('subjects','lessons','exercises','assessments') or p_operation is null or p_operation not in ('publish','unpublish','archive') then raise exception 'Invalid lifecycle operation' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(612060001::bigint);
 case p_kind when 'subjects' then perform 1 from public.subjects where id=p_id for update;
  when 'lessons' then perform 1 from public.lessons where id=p_id for update;
  when 'exercises' then perform 1 from public.exercises where id=p_id for update;
  when 'assessments' then perform 1 from public.assessments where id=p_id for update; end case;
 current_row:=public.admin_cms_detail(p_kind,p_id);
 if p_revision is null or (current_row->>'cms_revision')::integer<>p_revision then raise exception 'Content changed; reload' using errcode='40001'; end if;
 if p_kind='exercises' and p_operation='publish' and (not exists(select 1 from public.exercise_languages where exercise_id=p_id)
  or not exists(select 1 from public.exercise_examples where exercise_id=p_id) or not exists(select 1 from private.exercise_test_cases where exercise_id=p_id)) then raise exception 'Exercise bundle is incomplete' using errcode='22023'; end if;
 case p_kind
  when 'subjects' then update public.subjects set published=p_operation='publish',archived_at=case when p_operation='archive' then clock_timestamp() else null end where id=p_id returning cms_revision into actual;
  when 'lessons' then update public.lessons set published=p_operation='publish',archived_at=case when p_operation='archive' then clock_timestamp() else null end where id=p_id returning cms_revision into actual;
  when 'exercises' then update public.exercises set published=p_operation='publish',archived_at=case when p_operation='archive' then clock_timestamp() else null end where id=p_id returning cms_revision into actual;
  when 'assessments' then update public.assessments set published=p_operation='publish',archived_at=case when p_operation='archive' then clock_timestamp() else null end where id=p_id returning cms_revision into actual;
 end case;
 insert into private.admin_content_audit(actor_id,content_kind,content_id,operation,revision) values(auth.uid(),p_kind,p_id,p_operation,actual);
end; $$;

revoke all on function public.admin_cms_list(text,text,text,integer),public.admin_cms_detail(text,uuid),public.admin_cms_options(text,text,integer),public.admin_cms_save(text,uuid,integer,jsonb,uuid),public.admin_cms_lifecycle(text,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_cms_list(text,text,text,integer),public.admin_cms_detail(text,uuid),public.admin_cms_options(text,text,integer),public.admin_cms_save(text,uuid,integer,jsonb,uuid),public.admin_cms_lifecycle(text,uuid,integer,text) to authenticated;
-- Existing student policies/grants, execution suspension and grading functions are untouched.
commit;
