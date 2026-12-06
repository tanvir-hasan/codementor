import { z } from "zod";
import { authenticatedClient, json, sameOrigin } from "@/features/practice/http";
import { readDraftJson } from "@/features/practice/draft-http";
import { deleteDraft, deleteDraftInput, draftInput, draftView, retrieveDrafts, saveDraft } from "@/features/practice/drafts";

export const runtime = "nodejs";
type Context = { params: Promise<{ exerciseId: string }> };
async function handle(request: Request, context: Context, operation: "read" | "save" | "delete") {
  if (operation !== "read" && !sameOrigin(request)) return json({ error: "Request origin not allowed." }, 403);
  const auth = await authenticatedClient();
  if (!auth) return json({ error: "Sign in to access your drafts." }, 401);
  const { exerciseId } = await context.params;
  if (!z.uuid().safeParse(exerciseId).success) return json({ error: "Exercise not found." }, 404);
  try {
    if (operation === "read") return json({ drafts: await retrieveDrafts(auth.client, exerciseId, auth.user.id) });
    let raw: unknown;
    try { raw = await readDraftJson(request); } catch { return json({ error: "Send valid JSON no larger than 193 KiB." }, 400); }
    const input = (operation === "save" ? draftInput : deleteDraftInput).safeParse(raw);
    if (!input.success) return json({ error: "Check the language, revision and source size (32 KiB maximum)." }, 400);
    const result = operation === "save" ? await saveDraft(auth.client, exerciseId, input.data) : await deleteDraft(auth.client, exerciseId, input.data);
    if (result.error) {
      if (result.error.code === "40001") return json({ error: "This draft changed in another tab. Copy your edits elsewhere, then reload before saving or deleting." }, 409);
      if (result.error.code === "P0002") return json({ error: "Exercise unavailable." }, 404);
      return json({ error: "Draft change could not be confirmed. Your editor text is unchanged. Reload to check the saved copy before retrying." }, 503);
    }
    return operation === "save" ? json({ draft: draftView.parse(result.data) }) : json({ deleted: z.boolean().parse(result.data) });
  } catch {
    return json({ error: "Draft storage is unavailable. Your editor text is unchanged. Reload to check the saved copy before retrying." }, 503);
  }
}
export const GET = (request: Request, context: Context) => handle(request, context, "read");
export const PUT = (request: Request, context: Context) => handle(request, context, "save");
export const DELETE = (request: Request, context: Context) => handle(request, context, "delete");
