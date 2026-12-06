import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../types/database.ts";
import { detailView, submissionView, type SubmissionInput } from "./contracts.ts";

export async function listExercises(client: SupabaseClient<Database>) {
  const { data, error } = await client.from("exercises").select("id,slug,title,difficulty,subject_id,version").eq("published", true).order("title");
  if (error) throw new Error("Practice exercises could not be loaded.");
  return data;
}
export async function retrieveExercise(client: SupabaseClient<Database>, slug: string, studentId: string) {
  const exercise = await client.from("exercises").select("*").eq("slug", slug).eq("published", true).maybeSingle();
  if (exercise.error) throw new Error("Practice exercise could not be loaded.");
  if (!exercise.data) return null;
  const [languages, examples, history] = await Promise.all([
    client.from("exercise_languages").select("*").eq("exercise_id", exercise.data.id).order("language"),
    client.from("exercise_examples").select("*").eq("exercise_id", exercise.data.id).order("position"),
    practiceHistory(client, exercise.data.id, studentId),
  ]);
  if (languages.error || examples.error || history.error) throw new Error("Exercise details could not be loaded.");
  // Database filtering precedes ordering/limit; retain a defensive projection.
  return { exercise: exercise.data, languages: languages.data, examples: examples.data, history: history.data.filter((row) => !row.assessment_attempt_id).map((row) => submissionView.parse(row)) };
}
async function practiceHistory(client: SupabaseClient<Database>, exerciseId: string, studentId: string) {
  const query = () => client.from("submissions").select("*").eq("student_id", studentId).eq("exercise_id", exerciseId);
  const result = await query().is("assessment_attempt_id", null).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(20);
  // Before the pending migration, this column genuinely does not exist, so
  // assessment-context rows cannot exist either. Never fall back on cache,
  // permission, network or arbitrary SQL errors in a post-migration database.
  if (result.error?.code === "42703" && /^column (?:submissions\.)?assessment_attempt_id does not exist$/.test(result.error.message)) {
    return query().order("created_at", { ascending: false }).order("id", { ascending: false }).limit(20);
  }
  return result;
}
export async function beginSubmission(client: SupabaseClient<Database>, input: SubmissionInput) {
  return client.rpc("practice_begin_submission", { p_exercise_id: input.exerciseId, p_language: input.language, p_source_code: input.source, p_mode: input.mode, p_key: input.idempotencyKey });
}
export async function retrieveSubmission(client: SupabaseClient<Database>, id: string) {
  const { data, error } = await client.rpc("practice_submission_details", { p_submission_id: id });
  if (error) throw new Error("Submission could not be loaded.");
  return data ? detailView.parse(data) : null;
}
