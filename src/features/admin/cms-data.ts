import "server-only";
import { z } from "zod";
import { requireAdmin } from "./authorization";
import { createClient } from "@/lib/supabase/server";
import { contentKind, listInput, listResult, parseDetail, optionInput, optionResult } from "./cms-contracts";
import { AdminDataError, AdminInputError } from "./contracts";
export async function getCmsList(kind: unknown, raw: unknown) {
  await requireAdmin();
  const k = contentKind.safeParse(kind), input = listInput.safeParse(raw);
  if (!k.success || !input.success) throw new AdminInputError();
  const { data, error } = await (await createClient()).rpc("admin_cms_list", { p_kind: k.data, p_search: input.data.search ?? "", p_state: input.data.state ?? "all", p_offset: input.data.offset ?? 0 });
  if (error) throw new AdminDataError();
  const page = listResult.safeParse(data);
  const offset = input.data.offset ?? 0;
  if (!page.success || page.data.rows.some(row => row.kind !== k.data) || new Set(page.data.rows.map(row => row.id)).size !== page.data.rows.length || page.data.total < page.data.rows.length || (!page.data.rows.length && offset < page.data.total) || (page.data.rows.length > 0 && offset + page.data.rows.length > page.data.total)) throw new AdminDataError();
  return { ...page.data, input: input.data, kind: k.data };
}
export async function getCmsEditor(kind: unknown, id?: string) {
  await requireAdmin();
  const k = contentKind.safeParse(kind);
  if (!k.success || (id && !z.uuid().safeParse(id).success)) throw new AdminInputError();
  if (!id) return { kind: k.data, detail: null };
  const { data, error } = await (await createClient()).rpc("admin_cms_detail", { p_kind: k.data, p_id: id });
  if (error) throw new AdminDataError();
  try { return { kind: k.data, detail: parseDetail(k.data, data) }; }
  catch { throw new AdminDataError(); }
}
export async function getCmsOptions(raw: unknown) {
  await requireAdmin();
  const input = optionInput.safeParse(raw);
  if (!input.success) throw new AdminInputError();
  const { data, error } = await (await createClient()).rpc("admin_cms_options", { p_kind: input.data.kind, p_search: input.data.search, p_offset: input.data.offset });
  if (error) throw new AdminDataError();
  const page = optionResult.safeParse(data);
  if (!page.success || new Set(page.data.rows.map(row => row.id)).size !== page.data.rows.length || (!page.data.rows.length && input.data.offset < page.data.total) || (page.data.rows.length > 0 && input.data.offset + page.data.rows.length > page.data.total)) throw new AdminDataError();
  return page.data;
}
