"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "./authorization";
import { createClient } from "@/lib/supabase/server";
import { parseSave, lifecycleInput, cmsMessage, type OptionsPage } from "./cms-contracts";
import { getCmsOptions } from "./cms-data";
export async function saveCmsContent(raw: unknown): Promise<{ id?: string; error?: string }> {
  await requireAdmin();
  let input: ReturnType<typeof parseSave>;
  try { input = parseSave(raw); } catch { return { error: "Check required fields, text limits, language settings and distinct question/case positions." }; }
  try {
    const { data, error } = await (await createClient()).rpc("admin_cms_save", { p_kind: input.kind, p_id: input.id, p_revision: input.revision, p_document: input.document, p_copy_from: input.copyFrom });
    if (error || !data) return { error: cmsMessage(error?.code) };
    revalidatePath("/admin", "layout"); revalidatePath("/learn", "layout"); revalidatePath("/practice", "layout"); revalidatePath("/assessments", "layout"); revalidatePath("/dashboard"); revalidatePath("/analytics"); revalidatePath("/competency");
    return { id: data };
  } catch { return { error: cmsMessage() }; }
}
export async function changeCmsLifecycle(raw: unknown): Promise<{ success?: boolean; error?: string }> {
  await requireAdmin();
  const input = lifecycleInput.safeParse(raw);
  if (!input.success) return { error: "Invalid publication or archival request." };
  try {
    const { error } = await (await createClient()).rpc("admin_cms_lifecycle", { p_kind: input.data.kind, p_id: input.data.id, p_revision: input.data.revision, p_operation: input.data.operation });
    if (error) return { error: cmsMessage(error.code) };
    revalidatePath("/", "layout"); return { success: true };
  } catch { return { error: cmsMessage() }; }
}
export async function lookupCmsOptions(raw: unknown): Promise<{ page?: OptionsPage; error?: string }> {
  await requireAdmin();
  try { return { page: await getCmsOptions(raw) }; }
  catch { return { error: "Options could not be loaded. Check administrator access and CMS database availability." }; }
}
