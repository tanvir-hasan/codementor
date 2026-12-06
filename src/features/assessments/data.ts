import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "../../types/database.ts";
import { assessmentView, attemptView, detailView, answerInput, attemptInput, startInput } from "./contracts.ts";

export async function retrieveAssessments(client: SupabaseClient<Database>, studentId: string) {
  const [assessments, items, attempts, subjects] = await Promise.all([
    client.from("assessments").select("*").eq("published", true).order("slug").order("version", { ascending: false }).order("id"),
    client.from("assessment_items").select("id,assessment_id,exercise_id,position,max_points").order("position").order("id"),
    client.from("assessment_attempts").select("*").eq("student_id", studentId).order("attempt_number", { ascending: false }),
    client.from("subjects").select("id,title").eq("published", true),
  ]);
  if (assessments.error || items.error || attempts.error || subjects.error) throw new Error("Assessments could not be loaded. The assessment migration may still need review and application.");
  return {
    assessments: z.array(assessmentView).parse(assessments.data),
    items: items.data, attempts: z.array(attemptView).parse(attempts.data), subjects: subjects.data,
  };
}
export async function retrieveAttempt(client: SupabaseClient<Database>, id: string) {
  const { data, error } = await client.rpc("assessment_attempt_details", { p_attempt_id: z.uuid().parse(id) });
  if (error) throw new Error("Your assessment attempt could not be loaded.");
  return data ? detailView.parse(data) : null;
}
export async function startAttempt(client: SupabaseClient<Database>, raw: unknown) {
  const input = startInput.parse(raw);
  return client.rpc("assessment_start_attempt", { p_assessment_id: input.assessmentId, p_language: input.language });
}
export async function saveAnswer(client: SupabaseClient<Database>, raw: unknown) {
  const input = answerInput.parse(raw);
  return client.rpc("assessment_save_response", { p_attempt_id: input.attemptId, p_item_id: input.itemId, p_source: input.source, p_answered: input.answered, p_revision: input.revision });
}
export async function submitAttempt(client: SupabaseClient<Database>, raw: unknown) {
  const input = attemptInput.parse(raw);
  return client.rpc("assessment_submit_attempt", { p_attempt_id: input.attemptId, p_revision: input.revision });
}
