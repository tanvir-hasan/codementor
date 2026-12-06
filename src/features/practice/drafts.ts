import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../types/database.ts";

export const draftView = z.object({
  id: z.uuid(), exercise_id: z.uuid(), language: z.enum(["c", "cpp"]), source_code: z.string(),
  revision: z.number().int().positive(), created_at: z.string(), updated_at: z.string(),
});
export type PracticeDraft = z.infer<typeof draftView>;
export const draftInput = z.strictObject({
  language: z.enum(["c", "cpp"]), source: z.string().refine((s) => new TextEncoder().encode(s).length <= 32768),
  revision: z.number().int().min(0).max(2147483646),
  draftId: z.uuid().nullable(),
});
// Deletion never increments revision, so the terminal PostgreSQL integer is valid.
export const deleteDraftInput = z.strictObject({ language: z.enum(["c", "cpp"]), revision: z.number().int().positive().max(2147483647), draftId: z.uuid() });
export const draftStorageUnavailable = "Saved drafts could not be loaded. Draft storage may need its migration applied. Editing and submission history remain available; reload before saving.";

// Caller supplies a verified session identity; RLS independently scopes reads.
export async function retrieveDrafts(client: SupabaseClient<Database>, exerciseId: string, studentId: string) {
  const { data, error } = await client.from("practice_drafts")
    .select("id,exercise_id,language,source_code,revision,created_at,updated_at")
    .eq("student_id", z.uuid().parse(studentId)).eq("exercise_id", z.uuid().parse(exerciseId))
    .order("updated_at", { ascending: false });
  if (error) throw new Error(draftStorageUnavailable);
  return z.array(draftView).max(2).parse(data);
}
export async function saveDraft(client: SupabaseClient<Database>, exerciseId: string, raw: unknown) {
  const input = draftInput.parse(raw);
  return client.rpc("practice_save_draft", { p_exercise_id: z.uuid().parse(exerciseId), p_language: input.language, p_source_code: input.source, p_revision: input.revision, p_draft_id: input.draftId });
}
export async function deleteDraft(client: SupabaseClient<Database>, exerciseId: string, raw: unknown) {
  const input = deleteDraftInput.parse(raw);
  return client.rpc("practice_delete_draft", { p_exercise_id: z.uuid().parse(exerciseId), p_language: input.language, p_revision: input.revision, p_draft_id: input.draftId });
}
