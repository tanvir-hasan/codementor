import { z } from "zod";

export const startInput = z.strictObject({ assessmentId: z.uuid(), language: z.enum(["c", "cpp"]) });
export const attemptInput = z.strictObject({ attemptId: z.uuid(), revision: z.number().int().nonnegative().max(2147483646) });
export const answerInput = attemptInput.extend({
  itemId: z.uuid(),
  source: z.string().refine((value) => new TextEncoder().encode(value).length <= 32768, "Source exceeds 32 KiB."),
  answered: z.boolean(),
}).refine((value) => !value.answered || value.source.trim().length > 0, "An answer needs source code.");
export const attemptView = z.object({
  id: z.uuid(), assessment_id: z.uuid(), language: z.enum(["c", "cpp"]), attempt_number: z.number().int().positive(), revision: z.number().int().nonnegative(),
  status: z.enum(["in_progress", "submitted", "completed"]), grading_status: z.enum(["not_requested", "unavailable", "completed"]),
  started_at: z.string(), submitted_at: z.string().nullable(), completed_at: z.string().nullable(),
  earned_points: z.number().nonnegative().nullable(), possible_points: z.number().positive(),
});
export const assessmentView = z.object({ id: z.uuid(), subject_id: z.uuid(), slug: z.string(), version: z.number().int().positive(), title: z.string(), description: z.string(), is_baseline: z.boolean() });
export const itemView = z.object({
  id: z.uuid(), exercise_id: z.uuid(), position: z.number().int().positive(), title: z.string(), statement: z.string(),
  draft_source: z.string(), answered: z.boolean(), earned_points: z.number().nullable(), possible_points: z.number().positive(),
  examples: z.array(z.object({ input: z.string(), expected_output: z.string(), explanation: z.string() })),
});
export const detailView = z.object({
  assessment: z.object({ id: z.uuid(), title: z.string(), version: z.number().int().positive(), description: z.string() }),
  attempt: attemptView, items: z.array(itemView).min(1).max(8),
});
export type Attempt = z.infer<typeof attemptView>;
export type AssessmentDetail = z.infer<typeof detailView>;

// Only completed records contribute a score. Infrastructure-unavailable work
// stays null; no optimistic score or provider-derived grade is synthesized.
export function percentage(attempt: Attempt): number | null {
  return attempt.status === "completed" && attempt.earned_points !== null
    ? Math.round(10000 * attempt.earned_points / attempt.possible_points) / 100 : null;
}
export function bestScore(attempts: Attempt[]): number | null {
  const scores = attempts.map(percentage).filter((score): score is number => score !== null);
  return scores.length ? Math.max(...scores) : null;
}
