import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, LessonProgress, LessonSummary, Subject } from "../../types/database.ts";

const failure = "Analytics could not be loaded completely. Please try again.";
const pageSize = 500;
type Page = { data: unknown[] | null; error: unknown; count: number | null };
// Exact counts prevent a lower server row cap from masquerading as the last page.
// Stable ordering, duplicate detection and count checks fail rather than show a
// known partial/inconsistent total when records change during pagination.
async function allRows(query: (from: number, to: number) => PromiseLike<Page>) {
  const rows: unknown[] = [];
  const ids = new Set<string>();
  let expected: number | undefined;
  for (;;) {
    const result = await query(rows.length, rows.length + pageSize - 1);
    if (result.error || !result.data || result.count === null || !Number.isSafeInteger(result.count) || result.count < 0) throw new Error(failure);
    expected ??= result.count;
    if (result.count !== expected || rows.length + result.data.length > expected) throw new Error(failure);
    for (const raw of result.data) {
      const { id } = z.object({ id: z.uuid() }).parse(raw);
      if (ids.has(id)) throw new Error(failure);
      ids.add(id); rows.push(raw);
    }
    if (rows.length === expected) return rows;
    if (!result.data.length) throw new Error(failure);
  }
}

export const practiceMetadata = z.object({
  id: z.uuid(), student_id: z.uuid(), exercise_id: z.uuid(),
  assessment_attempt_id: z.uuid().nullable(), mode: z.enum(["sample", "evaluate"]),
  status: z.enum(["created", "queued", "running", "completed", "evaluation_error"]),
  created_at: z.string().nullable(),
});
export const attemptMetadata = z.object({
  id: z.uuid(), student_id: z.uuid(), attempt_number: z.number().int().positive(),
  status: z.enum(["in_progress", "submitted", "completed"]),
  grading_status: z.enum(["not_requested", "unavailable", "completed"]),
  started_at: z.string().nullable(), submitted_at: z.string().nullable(), completed_at: z.string().nullable(),
});
export type PracticeMetadata = z.infer<typeof practiceMetadata>;
export type AttemptMetadata = z.infer<typeof attemptMetadata>;
export type DraftSummary = { count: number; latestUpdate: string | null } | null;
export type ActivityData = { practice: PracticeMetadata[]; attempts: AttemptMetadata[]; drafts: DraftSummary };
export type Curriculum = { subjects: Subject[]; lessons: LessonSummary[]; progress: LessonProgress[] };

function owned<T extends { student_id: string }>(rows: T[], studentId: string): T[] {
  if (rows.some((row) => row.student_id !== studentId)) throw new Error(failure);
  return rows;
}

async function optionalDrafts(client: SupabaseClient<Database>, studentId: string): Promise<DraftSummary> {
  try {
    const result = await client.from("practice_drafts").select("student_id,updated_at", { count: "exact" })
      .eq("student_id", studentId).order("updated_at", { ascending: false }).limit(1);
    if (result.error || result.count === null || !Number.isSafeInteger(result.count) || result.count < 0 || !result.data) return null;
    const rows = owned(z.array(z.object({ student_id: z.uuid(), updated_at: z.string() })).max(1).parse(result.data), studentId);
    if ((result.count > 0) !== (rows.length === 1)) return null;
    return { count: result.count, latestUpdate: rows[0]?.updated_at ?? null };
  } catch { return null; }
}

export async function retrieveActivity(client: SupabaseClient<Database>, studentId: string): Promise<ActivityData> {
  z.uuid().parse(studentId);
  const [practice, attempts, drafts] = await Promise.all([
    allRows((from, to) => client.from("submissions")
      .select("id,student_id,exercise_id,assessment_attempt_id,mode,status,created_at", { count: "exact" })
      .eq("student_id", studentId).is("assessment_attempt_id", null).order("id").range(from, to)),
    allRows((from, to) => client.from("assessment_attempts")
      .select("id,student_id,attempt_number,status,grading_status,started_at,submitted_at,completed_at", { count: "exact" })
      .eq("student_id", studentId).order("id").range(from, to)),
    optionalDrafts(client, studentId),
  ]);
  return {
    practice: owned(z.array(practiceMetadata).parse(practice), studentId).filter((row) => row.assessment_attempt_id === null),
    attempts: owned(z.array(attemptMetadata).parse(attempts), studentId), drafts,
  };
}

// Reuse getCurriculum's normal result, but check completeness for Analytics.
// If the existing helper met a server cap, fetch complete metadata here without
// changing the behavior of Learn/Dashboard or interpreting truncation as zero.
export async function completeCurriculum(client: SupabaseClient<Database>, studentId: string, initial: Curriculum): Promise<Curriculum> {
  z.uuid().parse(studentId);
  owned(initial.progress, studentId);
  const counts = await Promise.all([
    client.from("subjects").select("id", { count: "exact", head: true }).eq("published", true),
    client.from("lessons").select("id", { count: "exact", head: true }).eq("published", true),
    client.from("lesson_progress").select("id", { count: "exact", head: true }).eq("student_id", studentId),
  ]);
  if (counts.some((result) => result.error || result.count === null || !Number.isSafeInteger(result.count) || result.count < 0)) throw new Error(failure);
  if (counts[0].count === initial.subjects.length && counts[1].count === initial.lessons.length && counts[2].count === initial.progress.length) return initial;
  const [subjects, lessons, progress] = await Promise.all([
    allRows((from, to) => client.from("subjects").select("id,slug,title,description,position,published", { count: "exact" }).eq("published", true).order("id").range(from, to)),
    allRows((from, to) => client.from("lessons").select("id,subject_id,slug,title,position,version", { count: "exact" }).eq("published", true).order("id").range(from, to)),
    allRows((from, to) => client.from("lesson_progress").select("id,student_id,lesson_id,lesson_version,opened_at,completed_at,updated_at", { count: "exact" }).eq("student_id", studentId).order("id").range(from, to)),
  ]);
  const subjectRows = z.array(z.object({ id: z.uuid(), slug: z.string(), title: z.string(), description: z.string(), position: z.number().int(), published: z.literal(true) })).parse(subjects);
  const lessonRows = z.array(z.object({ id: z.uuid(), subject_id: z.uuid(), slug: z.string(), title: z.string(), position: z.number().int(), version: z.number().int().positive() })).parse(lessons);
  const progressRows = owned(z.array(z.object({ id: z.uuid(), student_id: z.uuid(), lesson_id: z.uuid(), lesson_version: z.number().int().positive(), opened_at: z.string().nullable(), completed_at: z.string().nullable(), updated_at: z.string() })).parse(progress), studentId);
  const order = (a: { position: number; id: string }, b: { position: number; id: string }) => a.position - b.position || a.id.localeCompare(b.id);
  return { subjects: subjectRows.sort(order), lessons: lessonRows.sort(order), progress: progressRows };
}
