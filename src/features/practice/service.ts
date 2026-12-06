import "server-only";
import { z } from "zod";
import { createWorkerClient, hasWorkerCredential } from "@/lib/supabase/privileged";
import { getJudgeConfig } from "@/lib/judge0/config";
import { createJudgeClient } from "@/lib/judge0/client";

// Application-level demonstration suspension, independent of credentials.
// Re-enabling execution requires a separately reviewed source change.
const executionPolicy = { enabled: false } as const;
export const executionUnavailableMessage = "Practice Lab execution is temporarily suspended for the demonstration. Browsing, editing and recorded history remain available.";
export function executionAvailable(): boolean { return executionPolicy.enabled; }
const createJob = z.object({ kind: z.literal("create"), id: z.uuid(), language: z.enum(["c", "cpp"]), source_code: z.string(), stdin: z.string(), expected_stdout: z.string(), cpu_time_limit: z.number().positive().max(2), memory_limit: z.number().int().min(16384).max(131072) });
const jobsSchema = z.array(z.discriminatedUnion("kind", [createJob, z.object({ kind: z.literal("poll"), id: z.uuid(), token: z.string().min(1).max(128) })])).max(8);

export async function reconcileSubmission(studentId: string, submissionId: string) {
  // Guard direct server callers before configuration, clients, claims or writes.
  if (!executionAvailable()) return { status: "unavailable" as const, error: executionUnavailableMessage };
  const config = getJudgeConfig();
  if (!config || !hasWorkerCredential()) throw new Error("Execution is not configured.");
  const worker = createWorkerClient();
  const { data, error } = await worker.rpc("practice_claim_jobs", { p_student_id: studentId, p_submission_id: submissionId });
  if (error) throw new Error("Execution storage could not be reached.");
  const jobs = jobsSchema.parse(data);
  const judge = createJudgeClient(config);
  // Each claim has a persisted lease; bounded concurrent calls finish within
  // that lease. A create timeout is marked unavailable and is never auto-retried.
  const outcomes = await Promise.allSettled(jobs.map(async (job) => {
    let token: string | null = null;
    let result = null;
    let failed = false;
    try {
      if (job.kind === "create") token = await judge.create(job);
      else result = await judge.poll(job.token);
    } catch { failed = true; }
    const recorded = await worker.rpc("practice_record_job", { p_student_id: studentId, p_submission_id: submissionId, p_job_id: job.id, p_token: token, p_result: result, p_error: failed });
    if (recorded.error) throw new Error("Execution result persistence failed.");
  }));
  if (outcomes.some((outcome) => outcome.status === "rejected")) throw new Error("Execution reconciliation could not be confirmed. Reopen the saved submission shortly.");
}
