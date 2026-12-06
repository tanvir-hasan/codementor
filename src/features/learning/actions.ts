"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { persistCompletion } from "./data";

export type CompletionState = { error?: string; message?: string };
const inputSchema = z.object({ lessonId: z.uuid(), version: z.coerce.number().int().positive() });

export async function completeLesson(_previous: CompletionState, form: FormData): Promise<CompletionState> {
  // Authenticate independently of page guards; never accept a student ID.
  await requireUser();
  const input = inputSchema.safeParse({ lessonId: form.get("lessonId"), version: form.get("version") });
  if (!input.success) return { error: "Invalid lesson. Reload this page before trying again." };
  try {
    const { error } = await persistCompletion(await createClient({ writable: true }), input.data.lessonId, input.data.version);
    if (error) {
      if (error.code === "22023") return { error: "This lesson has changed. Reload it before marking the new version complete." };
      if (error.code === "P0002") return { error: "This lesson is no longer available." };
      return { error: "Completion could not be confirmed. Reload or try again; repeated requests will not duplicate progress." };
    }
  } catch {
    return { error: "We could not reach your learning records. Please try again." };
  }
  revalidatePath("/learn", "layout");
  return { message: "Lesson completed. You can return to review it at any time." };
}
