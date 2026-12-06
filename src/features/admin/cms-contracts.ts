import { z } from "zod";
import { cmsInteger, cmsCpu, detailNumbersToWire } from "./cms-numeric.ts";
export const contentKinds = ["subjects", "lessons", "exercises", "assessments"] as const;
export const contentKind = z.enum(contentKinds);
export type ContentKind = z.infer<typeof contentKind>;
// PostgreSQL text accepts Unicode scalar values, excluding NUL. No NFC/case folding.
const pgText = (v: string) => !v.includes("\0") && !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(v);
export function normalizeCmsTitle(value: string) { return value.trim(); }
export const cmsTitle = z.string().refine(pgText, "Use valid Unicode text without NUL.").transform(normalizeCmsTitle)
  .refine(v => Array.from(v).length >= 1 && Array.from(v).length <= 200, "Title must contain 1–200 Unicode characters after trimming.");
const uuid = z.uuid(), title = cmsTitle, slug = z.string().max(100).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const bytes = (max: number, min = 0) => z.string().refine(v => pgText(v) && new TextEncoder().encode(v).length >= min && new TextEncoder().encode(v).length <= max, `Text must fit within ${max} UTF-8 bytes and contain valid PostgreSQL text.`);
const position = cmsInteger(1, 1000000);
export const languageSchema = z.strictObject({ language: z.enum(["c", "cpp"]), starter_code: bytes(32768), compile_standard: z.enum(["C11", "C++17"]), cpu_time_limit: cmsCpu, memory_limit: cmsInteger(16384, 131072) }).refine(v => v.compile_standard === (v.language === "c" ? "C11" : "C++17"), "Language and compiler standard must match.");
export const exampleSchema = z.strictObject({ position: cmsInteger(1, 8), input: bytes(8000), expected_output: bytes(8000), explanation: bytes(4000) });
export const testSchema = z.strictObject({ position: cmsInteger(1, 8), stdin: bytes(8000), expected_stdout: bytes(8000) });
export const itemSchema = z.strictObject({ exercise_id: uuid, position: cmsInteger(1, 8), max_points: cmsInteger(1, 1000) });
const distinct = <T,>(rows: T[], key: (v: T) => unknown) => new Set(rows.map(key)).size === rows.length;
export const documents = {
  subjects: z.strictObject({ title, slug, description: bytes(16000), position }),
  lessons: z.strictObject({ title, slug, subject_id: uuid, position, body_markdown: bytes(131072, 1) }),
  exercises: z.strictObject({ title, slug, subject_id: uuid, primary_concept_id: uuid, statement: bytes(65536, 1), difficulty: z.enum(["beginner", "intermediate"]), languages: z.array(languageSchema).min(1).max(2), examples: z.array(exampleSchema).min(1).max(8), tests: z.array(testSchema).min(1).max(8) })
    .refine(v => distinct(v.languages, x => x.language) && distinct(v.examples, x => x.position) && distinct(v.tests, x => x.position), "Language and case positions must be distinct."),
  assessments: z.strictObject({ title, slug, subject_id: uuid, description: bytes(16000), is_baseline: z.boolean(), items: z.array(itemSchema).min(1).max(8) })
    .refine(v => distinct(v.items, x => x.position) && distinct(v.items, x => x.exercise_id), "Question order and exercise must be distinct."),
};
export type ContentDocument = z.infer<typeof documents[ContentKind]>;
export const cmsBundleLimit = 524288;
// Compact JSON, ASCII schema keys sorted lexically, arrays in supplied order,
// JSON string escaping. Numeric fields are validated cm.cms.numeric.v1 strings.
// Mirrors private.admin_cms_canonical_json(jsonb); JSONB input whitespace/key order
// cannot affect this restricted-schema size representation.
export function canonicalCmsJson(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string") { if (!pgText(value)) throw new Error("Invalid Unicode text."); return JSON.stringify(value); }
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number") throw new Error("CMS wire documents forbid JSON numbers.");
  if (Array.isArray(value)) return `[${value.map(canonicalCmsJson).join(",")}]`;
  if (typeof value === "object") return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, item]) => `${JSON.stringify(key)}:${canonicalCmsJson(item)}`).join(",")}}`;
  throw new Error("Invalid JSON value.");
}
export function assertCmsBundleSize(document: unknown) {
  if (new TextEncoder().encode(canonicalCmsJson(document)).length > cmsBundleLimit) throw new Error("Content bundle is too large.");
}
export const saveEnvelope = z.strictObject({ kind: contentKind, id: uuid.nullable(), revision: z.number().int().nonnegative().max(2147483646), copyFrom: uuid.nullable(), document: z.unknown() })
  .refine(v => !(v.id && v.copyFrom) && (v.id !== null || v.revision === 0), "Invalid editing identity.");
export function parseSave(raw: unknown) {
  const input = saveEnvelope.parse(raw), document = documents[input.kind].parse(input.document);
  assertCmsBundleSize(document);
  return { ...input, document };
}
export const lifecycleInput = z.strictObject({ kind: contentKind, id: uuid, revision: z.number().int().positive().max(2147483646), operation: z.enum(["publish", "unpublish", "archive"]) });
export const listInput = z.strictObject({ search: z.string().max(100).optional(), state: z.enum(["all", "draft", "published", "archived"]).optional(), offset: z.string().regex(/^(0|[1-9]\d{0,5})$/).transform(Number).refine(v => v <= 100000).optional() });
export const listRow = z.strictObject({ kind: contentKind, id: uuid, title: z.string(), slug: z.string(), published: z.boolean(), archived_at: z.string().nullable(), cms_revision: z.number().int().positive(), version: z.number().int().nullable(), subject_id: uuid.nullable() });
export const listResult = z.strictObject({ total: z.number().int().nonnegative(), rows: z.array(listRow).max(25) });
export const optionInput = z.strictObject({ kind: z.enum(["subjects", "concepts", "exercises"]), search: z.string().max(100), offset: z.number().int().min(0).max(100000) });
export const optionResult = z.strictObject({ total: z.number().int().nonnegative(), rows: z.array(z.strictObject({ id: uuid, title: z.string(), subject_id: uuid.nullable() })).max(25) });
export type OptionsPage = z.infer<typeof optionResult>;
export type EditorRecord = { id: string; cms_revision: number; published: boolean; archived_at: string | null; published_once?: boolean; version?: number };
export function parseDetail(kind: ContentKind, raw: unknown) {
  const record = z.object({ id: uuid, cms_revision: z.number().int().positive(), published: z.boolean(), archived_at: z.string().nullable(), published_once: z.boolean().optional(), version: z.number().int().positive().optional() }).parse(raw);
  const source = raw as Record<string, unknown>;
  if (kind === "exercises" || kind === "assessments") {
    record.published_once = z.boolean().parse(source.published_once);
    record.version = z.number().int().positive().parse(source.version);
    if (record.published && !record.published_once) throw new Error("Inconsistent publication history.");
  }
  const keys = { subjects: ["title", "slug", "description", "position"], lessons: ["title", "slug", "subject_id", "position", "body_markdown"], exercises: ["title", "slug", "subject_id", "primary_concept_id", "statement", "difficulty", "languages", "examples", "tests"], assessments: ["title", "slug", "subject_id", "description", "is_baseline", "items"] }[kind];
  return { record, document: documents[kind].parse(detailNumbersToWire(kind, Object.fromEntries(keys.map(key => [key, source[key]])))) };
}
export function cmsMessage(code?: string) {
  if (code === "40001") return "This content changed. Reload before saving; your editor text has not been replaced.";
  if (code === "55000") return "This version is frozen, archived or has dependent records. Create a new version where supported; existing student work will not be removed.";
  if (code === "23505") return "That slug, version or display position is already in use. Choose an unused value.";
  if (["22023", "22P02", "23503", "23514", "23502", "22003"].includes(code ?? "")) return "Check required fields, distinct ordering, subject/topic relationships and publication readiness.";
  if (code === "42501") return "Administrator access could not be verified. Sign in again before retrying.";
  return "The change could not be confirmed. The CMS migration may be unavailable. Reload to check the saved state before retrying.";
}
