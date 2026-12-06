import { z } from "zod";

export type SearchParams = Record<string, string | string[] | undefined>;
export class AdminInputError extends Error { constructor() { super("Invalid page address. Return to the first page."); this.name = "AdminInputError"; } }
export class AdminDataError extends Error { constructor() { super("Administration data could not be loaded."); this.name = "AdminDataError"; } }
export const countValue = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const utcTimestamp = z.iso.datetime({ offset: true }).max(40).refine((v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(v));
export const directoryCursor = z.strictObject({ created_at: utcTimestamp, id: z.uuid() });
export const directoryProfile = z.strictObject({ id: z.uuid(), display_name: z.string().nullable(), preferred_language: z.enum(["c", "cpp"]), created_at: utcTimestamp });
export const directoryPage = z.strictObject({ total_count: countValue, profiles: z.array(directoryProfile).max(50), next_cursor: directoryCursor.nullable() });
export type DirectoryPage = z.infer<typeof directoryPage>;
const directoryParams = z.strictObject({ limit: z.string().regex(/^[1-9]\d?$/).optional(), afterCreatedAt: utcTimestamp.optional(), afterId: z.uuid().optional() });
export function parseDirectoryInput(raw: unknown) {
  const parsed = directoryParams.safeParse(raw);
  if (!parsed.success) throw new AdminInputError();
  const { limit, afterCreatedAt, afterId } = parsed.data;
  const size = limit === undefined ? 25 : Number(limit);
  if (size > 50 || (afterCreatedAt === undefined) !== (afterId === undefined)) throw new AdminInputError();
  return { limit: size, cursor: afterCreatedAt && afterId ? { created_at: afterCreatedAt, id: afterId } : null };
}
export const catalogKeys = ["subjects", "lessons", "exercises", "assessments"] as const;
export type CatalogKey = typeof catalogKeys[number];
const offset = z.string().regex(/^(0|[1-9]\d{0,6})$/).transform(Number).refine((v) => v <= 1000000).optional();
const contentParams = z.strictObject({ subjects: offset, lessons: offset, exercises: offset, assessments: offset });
export function parseContentInput(raw: unknown): Record<CatalogKey, number> {
  const p = contentParams.safeParse(raw);
  if (!p.success) throw new AdminInputError();
  return { subjects: p.data.subjects ?? 0, lessons: p.data.lessons ?? 0, exercises: p.data.exercises ?? 0, assessments: p.data.assessments ?? 0 };
}
const basic = { id: z.uuid(), title: z.string(), slug: z.string() };
export const catalogSchemas = {
  subjects: z.strictObject({ ...basic, position: z.number().int().positive() }),
  lessons: z.strictObject({ ...basic, subject_id: z.uuid(), position: z.number().int().positive(), version: z.number().int().positive() }),
  exercises: z.strictObject({ ...basic, subject_id: z.uuid(), difficulty: z.enum(["beginner", "intermediate"]), version: z.number().int().positive() }),
  assessments: z.strictObject({ ...basic, subject_id: z.uuid(), version: z.number().int().positive() }),
};
export type CatalogRow = z.infer<typeof catalogSchemas[CatalogKey]>;
export type CatalogPage = { rows: CatalogRow[]; total: number; offset: number; next: number | null };
export type ContentOverview = Record<CatalogKey, CatalogPage>;
export type Overview = Record<CatalogKey, number> & { registeredProfiles: number };
export function directoryHref(limit: number, cursor: DirectoryPage["next_cursor"]) {
  const p = new URLSearchParams({ limit: String(limit) });
  if (cursor) { p.set("afterCreatedAt", cursor.created_at); p.set("afterId", cursor.id); }
  return `/admin/students?${p}`;
}
export function contentHref(offsets: Record<CatalogKey, number>, key: CatalogKey, value: number) {
  const p = new URLSearchParams();
  for (const name of catalogKeys) if ((name === key ? value : offsets[name]) > 0) p.set(name, String(name === key ? value : offsets[name]));
  return `/admin/content${p.size ? `?${p}` : ""}#${key}`;
}
