import "server-only";
import { requireAdmin, AdminAuthorizationError } from "./authorization";
import { createClient } from "@/lib/supabase/server";
import { AdminDataError, AdminInputError, catalogKeys, catalogSchemas, countValue, directoryPage, parseContentInput, parseDirectoryInput, type ContentOverview, type Overview } from "./contracts";

const projections = { subjects: "id,title,slug,position", lessons: "id,subject_id,title,slug,position,version", exercises: "id,subject_id,title,slug,difficulty,version", assessments: "id,subject_id,title,slug,version" } as const;
async function readDirectory(client: Awaited<ReturnType<typeof createClient>>, input: ReturnType<typeof parseDirectoryInput>) {
  const { data, error } = await client.rpc("admin_profile_directory", { p_limit: input.limit, p_after_created_at: input.cursor?.created_at ?? null, p_after_id: input.cursor?.id ?? null });
  if (error?.code === "42501") throw new AdminAuthorizationError();
  if (error && ["22023", "22007", "22008", "22P02"].includes(error.code)) throw new AdminInputError();
  if (error) throw new AdminDataError();
  const page = directoryPage.parse(data);
  if (page.profiles.length > input.limit || page.total_count < page.profiles.length || new Set(page.profiles.map((p) => p.id)).size !== page.profiles.length) throw new AdminDataError();
  const last = page.profiles.at(-1);
  if (page.next_cursor && (!last || page.next_cursor.id !== last.id || page.next_cursor.created_at !== last.created_at)) throw new AdminDataError();
  return page;
}
function safeFailure(error: unknown): never {
  if (error instanceof AdminAuthorizationError || error instanceof AdminInputError) throw error;
  throw new AdminDataError();
}
// Every loader independently authorizes; no shared caching or privileged client.
export async function getAdminOverview(): Promise<Overview> {
  await requireAdmin();
  try {
    const client = await createClient();
    const [counts, directory] = await Promise.all([
      Promise.all(catalogKeys.map(async (key) => {
        const r = await client.from(key).select("id", { count: "exact", head: true }).eq("published", true);
        if (r.error) throw new AdminDataError();
        return [key, countValue.parse(r.count)] as const;
      })), readDirectory(client, { limit: 1, cursor: null }),
    ]);
    return { ...Object.fromEntries(counts), registeredProfiles: directory.total_count } as Overview;
  } catch (error) { return safeFailure(error); }
}
export async function getAdminStudentDirectory(raw: unknown = {}) {
  await requireAdmin();
  const input = parseDirectoryInput(raw);
  try { return { page: await readDirectory(await createClient(), input), input }; }
  catch (error) { return safeFailure(error); }
}
export async function getAdminContentOverview(raw: unknown = {}) {
  await requireAdmin();
  const offsets = parseContentInput(raw);
  try {
    const client = await createClient();
    const entries = await Promise.all(catalogKeys.map(async (key) => {
      let query = client.from(key).select(projections[key], { count: "exact" }).eq("published", true);
      if (key === "subjects") query = query.order("position");
      if (key === "lessons") query = query.order("subject_id").order("position");
      if (key === "exercises" || key === "assessments") query = query.order("slug").order("version");
      const r = await query.order("id").range(offsets[key], offsets[key] + 24);
      if (r.error) throw new AdminDataError();
      const total = countValue.parse(r.count), rows = catalogSchemas[key].array().max(25).parse(r.data);
      if ((!rows.length && offsets[key] < total) || new Set(rows.map((v) => v.id)).size !== rows.length || (rows.length && offsets[key] + rows.length > total)) throw new AdminDataError();
      return [key, { rows, total, offset: offsets[key], next: rows.length && offsets[key] + rows.length < total ? offsets[key] + rows.length : null }] as const;
    }));
    return { catalogs: Object.fromEntries(entries) as ContentOverview, offsets };
  } catch (error) { return safeFailure(error); }
}
