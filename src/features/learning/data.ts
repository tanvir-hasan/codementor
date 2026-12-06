import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../types/database.ts";

// Concrete Supabase queries shared by server pages and query-contract tests.
export async function retrieveCurriculum(client: SupabaseClient<Database>, studentId: string) {
  const [subjects, lessons, progress] = await Promise.all([
    client.from("subjects").select("*").eq("published", true).order("position").order("id"),
    client.from("lessons").select("id,subject_id,slug,title,position,version").eq("published", true).order("position").order("id"),
    client.from("lesson_progress").select("*").eq("student_id", studentId),
  ]);
  if (subjects.error || lessons.error || progress.error) throw new Error("Curriculum could not be loaded. Check the database migrations and connection.");
  return { subjects: subjects.data, lessons: lessons.data, progress: progress.data };
}

export async function retrieveLesson(client: SupabaseClient<Database>, subjectId: string, lessonSlug: string) {
  const { data, error } = await client.from("lessons").select("*").eq("subject_id", subjectId).eq("slug", lessonSlug).eq("published", true).maybeSingle();
  if (error) throw new Error("The lesson could not be loaded.");
  return data;
}

export async function persistCompletion(client: SupabaseClient<Database>, lessonId: string, version: number) {
  return client.rpc("complete_lesson", { p_lesson_id: lessonId, p_lesson_version: version });
}
