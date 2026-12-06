"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { answerInput, attemptInput, startInput } from "./contracts";
import { saveAnswer, startAttempt, submitAttempt } from "./data";

function message(code?: string): string {
  if (code === "P0001") return "Assessment limit reached: at most five new attempts per assessment in 24 hours, and 50 included-answer snapshots per question/attempt. Continue an existing attempt, keep a draft, or submit the last included answer. No saved answer was replaced.";
  if (code === "40001") return "This attempt changed in another request. Reload before saving; your current editor text has not been replaced.";
  if (code === "55000") return "This attempt has already been submitted. Reload to view its saved state.";
  if (code === "22023") return "Check your language and answer. Continue an active attempt in its original language.";
  if (code === "P0002" || code === "42501") return "This assessment or attempt is not available to your account.";
  return "We could not confirm this change. Reload to check the saved state before retrying.";
}
export async function beginAssessment(raw: unknown): Promise<{ id?: string; error?: string }> {
  await requireUser();
  const input = startInput.safeParse(raw);
  if (!input.success) return { error: "Select a valid assessment and language." };
  try {
    const { data, error } = await startAttempt(await createClient({ writable: true }), input.data);
    if (error || !data) return { error: message(error?.code) };
    revalidatePath("/assessments", "layout");
    return { id: data };
  } catch { return { error: message() }; }
}
export async function persistAnswer(raw: unknown): Promise<{ revision?: number; error?: string }> {
  await requireUser();
  const input = answerInput.safeParse(raw);
  if (!input.success) return { error: "Answers must contain code and fit within 32 KiB. Drafts may be empty." };
  try {
    const { data, error } = await saveAnswer(await createClient({ writable: true }), input.data);
    if (error || data === null) return { error: message(error?.code) };
    revalidatePath("/assessments");
    return { revision: data };
  } catch { return { error: message() }; }
}
export async function finishAssessment(raw: unknown): Promise<{ status?: string; error?: string }> {
  await requireUser();
  const input = attemptInput.safeParse(raw);
  if (!input.success) return { error: "Invalid attempt. Reload and try again." };
  try {
    const { data, error } = await submitAttempt(await createClient({ writable: true }), input.data);
    if (error || !data) return { error: message(error?.code) };
    revalidatePath("/assessments", "layout");
    return { status: data };
  } catch { return { error: message() }; }
}
