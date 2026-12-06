import { submissionInput } from "@/features/practice/contracts";
import { beginSubmission, retrieveSubmission } from "@/features/practice/data";
import { executionAvailable, executionUnavailableMessage, reconcileSubmission } from "@/features/practice/service";
import { authenticatedClient, json, readSubmissionJson, sameOrigin } from "@/features/practice/http";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Request origin not allowed." }, 403);
  const auth = await authenticatedClient();
  if (!auth) return json({ error: "Sign in before submitting code." }, 401);
  let raw: unknown;
  try { raw = await readSubmissionJson(request); } catch { return json({ error: "Send valid JSON smaller than 64 KiB." }, 400); }
  const input = submissionInput.safeParse(raw);
  if (!input.success) return json({ error: "Check the exercise, language, mode and source size (32 KiB maximum)." }, 400);
  if (!executionAvailable()) return json({ error: executionUnavailableMessage }, 503);
  try {
    const started = await beginSubmission(auth.client, input.data);
    if (started.error) return json({ error: started.error.code === "P0001" ? "Submission limit reached. Wait before trying again." : "Submission could not be created. Reload the exercise or retry with the same request." }, started.error.code === "P0001" ? 429 : 400);
    // Returning the saved ID on uncertain transport lets a client recover history
    // without blindly creating a second provider execution.
    try { await reconcileSubmission(auth.user.id, started.data); }
    catch { return json({ submissionId: started.data, error: "Submission saved, but execution reconciliation could not be confirmed. Reopen it from history shortly." }, 503); }
    return json(await retrieveSubmission(auth.client, started.data), 201);
  } catch { return json({ error: "Submission storage is unavailable. Retry using the same request, or check history before creating a new submission." }, 503); }
}
