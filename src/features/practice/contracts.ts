import { z } from "zod";

export const submissionInput = z.object({
  exerciseId: z.uuid(), language: z.enum(["c", "cpp"]), mode: z.enum(["sample", "evaluate"]),
  source: z.string().min(1).max(32768).refine((value) => new TextEncoder().encode(value).length <= 32768, "Source exceeds 32 KiB."),
  idempotencyKey: z.uuid(),
}).strict();
export const verdict = z.enum(["accepted", "wrong_answer", "compile_error", "runtime_error", "time_limit"]);
export const submissionView = z.object({
  id: z.uuid(), exercise_id: z.uuid(), language: z.enum(["c", "cpp"]), mode: z.enum(["sample", "evaluate"]),
  source_code: z.string(), status: z.enum(["created", "queued", "running", "completed", "evaluation_error"]),
  verdict: verdict.nullable(), passed_tests: z.number().int().nullable(), total_tests: z.number().int().nullable(),
  created_at: z.string(), finalized_at: z.string().nullable(),
});
export const detailView = z.object({
  submission: submissionView,
  samples: z.array(z.object({ example_id: z.uuid(), verdict: verdict.nullable(), stdout: z.string().nullable(), compile_output: z.string().nullable() })),
}).refine((detail) => detail.submission.mode === "sample" || detail.samples.length === 0, "Graded submissions cannot include case diagnostics.");
export type SubmissionView = z.infer<typeof submissionView>;
export type SubmissionDetail = z.infer<typeof detailView>;
export type SubmissionInput = z.infer<typeof submissionInput>;
export const isPending = (status: SubmissionView["status"]) => ["created", "queued", "running"].includes(status);
export const verdictLabels: Record<z.infer<typeof verdict>, string> = {
  accepted: "Accepted", wrong_answer: "Wrong answer", compile_error: "Compilation error", runtime_error: "Runtime or resource error", time_limit: "Time limit exceeded",
};
