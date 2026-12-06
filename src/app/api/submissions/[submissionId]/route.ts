import { z } from "zod";
import { retrieveSubmission } from "@/features/practice/data";
import { isPending } from "@/features/practice/contracts";
import { executionAvailable, executionUnavailableMessage, reconcileSubmission } from "@/features/practice/service";
import { authenticatedClient, json, sameOrigin } from "@/features/practice/http";

export const runtime = "nodejs";
type Context = { params: Promise<{ submissionId: string }> };
async function handle(request: Request, context: Context, reconcile: boolean) {
  if (reconcile && !sameOrigin(request)) return json({ error: "Request origin not allowed." }, 403);
  const auth = await authenticatedClient();
  if (!auth) return json({ error: "Sign in to view submissions." }, 401);
  const { submissionId } = await context.params;
  if (!z.uuid().safeParse(submissionId).success) return json({ error: "Submission not found." }, 404);
  try {
    // Ownership is enforced by auth.uid() in this narrow read RPC BEFORE any
    // service-role operation. Foreign and missing IDs have the same response.
    const detail = await retrieveSubmission(auth.client, submissionId);
    if (!detail) return json({ error: "Submission not found." }, 404);
    if (reconcile && !executionAvailable()) return json({ ...detail, error: executionUnavailableMessage }, 503);
    if (reconcile && isPending(detail.submission.status)) {
      await reconcileSubmission(auth.user.id, submissionId);
      return json(await retrieveSubmission(auth.client, submissionId));
    }
    return json(detail);
  } catch { return json({ error: "Submission status could not be confirmed. Please reopen it shortly." }, 503); }
}
export const GET = (request: Request, context: Context) => handle(request, context, false);
// Reconciliation can create billable jobs: use same-origin POST, not GET.
export const POST = (request: Request, context: Context) => handle(request, context, true);
