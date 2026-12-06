import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { createRequire } from "node:module";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.ts";
import { completeCurriculum, retrieveActivity, type ActivityData, type Curriculum } from "../src/features/analytics/data.ts";
import { summarizeAnalytics, timestamp } from "../src/features/analytics/summary.ts";

const uuid = (n: number) => `70000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const student = uuid(1), other = uuid(2), subjectId = uuid(3), lessonId = uuid(4);
const subject = { id: subjectId, slug: "fundamentals", title: "Fundamentals", description: "Lessons", position: 1, published: true };
const lesson = { id: lessonId, subject_id: subjectId, slug: "values", title: "Values", position: 1, version: 2 };
const progress = { id: uuid(5), student_id: student, lesson_id: lessonId, lesson_version: 2, opened_at: null, completed_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z" };
const curriculum: Curriculum = { subjects: [subject], lessons: [lesson], progress: [progress] };
const practice = (n: number, extra: Record<string, unknown> = {}) => ({ id: uuid(n), student_id: student, exercise_id: uuid(8), assessment_attempt_id: null, mode: "sample", status: "completed", created_at: "2026-12-02T10:00:00Z", ...extra });
const attempt = (n: number, extra: Record<string, unknown> = {}) => ({ id: uuid(n), student_id: student, attempt_number: 1, status: "submitted", grading_status: "unavailable", started_at: "2026-12-02T11:00:00Z", submitted_at: "2026-12-03T10:00:00Z", completed_at: null, ...extra });
type Tables = Record<string, Record<string, unknown>[]>;
function fixture(tables: Tables = {}, options: { cap?: number; draftFailure?: boolean; failure?: string; bypassOwner?: boolean; bypassContext?: boolean; missingCount?: boolean; changingCount?: boolean; repeatedPage?: boolean; emptyPage?: boolean } = {}) {
  const requests: { url: URL; method: string; prefer: string }[] = [];
  const client = createClient<Database>("https://analytics.invalid", "offline-only", {
    auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async (input, init) => {
      const url = new URL(String(input)); const method = init?.method ?? "GET";
      const table = url.pathname.split("/").at(-1)!;
      const prefer = new Headers(init?.headers).get("prefer") ?? "";
      requests.push({ url, method, prefer });
      assert.ok(["GET", "HEAD"].includes(method), "Analytics must never mutate storage");
      assert.ok(!url.pathname.includes("/rpc/"), "Analytics must never call dispatch/reconciliation RPCs");
      if (options.failure === table || (options.draftFailure && table === "practice_drafts")) return Response.json({ code: "PGRST205", message: "Synthetic unavailable table" }, { status: 404 });
      let rows = [...(tables[table] ?? [])];
      if (url.searchParams.get("student_id") && !options.bypassOwner) rows = rows.filter((row) => `eq.${row.student_id}` === url.searchParams.get("student_id"));
      if (url.searchParams.get("published")) rows = rows.filter((row) => row.published === true);
      if (url.searchParams.get("assessment_attempt_id") && !options.bypassContext) rows = rows.filter((row) => row.assessment_attempt_id === null);
      const order = url.searchParams.get("order");
      if (order === "updated_at.desc") rows.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
      else rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const count = rows.length + (options.changingCount && offset > 0 ? 1 : 0);
      const limit = Math.min(Number(url.searchParams.get("limit") ?? rows.length), options.cap ?? Infinity);
      const page = options.emptyPage ? [] : rows.slice(options.repeatedPage ? 0 : offset, (options.repeatedPage ? 0 : offset) + limit);
      const fields = url.searchParams.get("select")!.split(",");
      const data = page.map((row) => Object.fromEntries(fields.map((field) => [field, row[field]])));
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (!options.missingCount) headers["content-range"] = `*/${count}`;
      return new Response(method === "HEAD" ? null : JSON.stringify(data), { status: 200, headers });
    } },
  });
  return { client, requests };
}

test("analytics explicitly scopes every private read to the verified student and selects no source/evidence", async () => {
  const f = fixture({ submissions: [practice(10), practice(11, { student_id: other })], assessment_attempts: [attempt(12), attempt(13, { student_id: other })] });
  const result = await retrieveActivity(f.client, student);
  assert.equal(result.practice.length, 1); assert.equal(result.attempts.length, 1);
  for (const req of f.requests) {
    assert.equal(req.url.searchParams.get("student_id"), `eq.${student}`);
    assert.match(req.prefer, /count=exact/);
    assert.doesNotMatch(req.url.searchParams.get("select")!, /source|token|receipt|expected|stdout|stderr|marks|earned_points/);
  }
  assert.equal(f.requests.find((r) => r.url.pathname.endsWith("submissions"))!.url.searchParams.get("assessment_attempt_id"), "is.null");
});
test("unexpected foreign student rows fail closed rather than entering analytics", async () => {
  const f = fixture({ submissions: [practice(10, { student_id: other })] }, { bypassOwner: true });
  await assert.rejects(retrieveActivity(f.client, student), /could not be loaded/);
  const empty = fixture();
  await assert.rejects(retrieveActivity(empty.client, "not-a-student"));
  assert.equal(empty.requests.length, 0);
});
test("assessment snapshots and drafts never become Practice submissions", async () => {
  const f = fixture({ submissions: [practice(10), practice(11, { assessment_attempt_id: uuid(50) })], practice_drafts: [{ id: uuid(12), student_id: student, updated_at: "2026-12-04T00:00:00Z" }] });
  const activity = await retrieveActivity(f.client, student);
  assert.equal(activity.practice.length, 1); assert.equal(activity.drafts?.count, 1);
  const defensive = await retrieveActivity(fixture({ submissions: [practice(11, { assessment_attempt_id: uuid(50) })] }, { bypassContext: true }).client, student);
  assert.equal(defensive.practice.length, 0);
});
test("Practice counts distinguish modes/statuses without turning infrastructure errors into academic failures", async () => {
  const activity = await retrieveActivity(fixture({ submissions: [practice(10), practice(11, { status: "queued" }), practice(12, { mode: "evaluate", status: "evaluation_error" }), practice(13, { mode: "evaluate", status: "created" })] }).client, student);
  const result = summarizeAnalytics(curriculum, activity);
  assert.deepEqual(result.practice.map((g) => g.total), [2, 2]);
  assert.equal(result.practice[1].statuses.find((s) => s.status === "evaluation_error")?.count, 1);
  assert.equal(result.practice[1].statuses.find((s) => s.status === "evaluation_error")?.label, "Evaluation unavailable");
  assert.equal(Object.hasOwn(result, "score"), false);
});
test("assessment lifecycle counts use attempts and preserve grading-unavailable as an overlapping status", async () => {
  const activity = await retrieveActivity(fixture({ assessment_attempts: [
    attempt(10, { status: "in_progress", grading_status: "not_requested", submitted_at: null }),
    attempt(11), attempt(12, { status: "completed", grading_status: "completed", completed_at: "2026-12-04T00:00:00Z" }),
  ] }).client, student);
  assert.deepEqual(summarizeAnalytics(curriculum, activity).attempts, { total: 3, inProgress: 1, submitted: 1, completed: 1, unavailable: 1 });
});
test("learning totals and subject progress count distinct current-version published lessons", () => {
  const data: Curriculum = { subjects: [subject, { ...subject, id: uuid(7), slug: "empty" }], lessons: [lesson, lesson, { ...lesson, id: uuid(6), position: 2 }], progress: [progress, { ...progress, id: uuid(8), lesson_id: uuid(6), lesson_version: 1 }] };
  const result = summarizeAnalytics(data, { practice: [], attempts: [], drafts: null });
  assert.deepEqual(result.overview, { completed: 1, total: 2, percent: 50, remaining: 1 });
  assert.equal(result.subjects[0].progress.completed, 1);
  assert.equal(result.subjects[1].progress.percent, null);
});
test("empty records mean zero activity but an empty curriculum has no invented completion percentage", async () => {
  const activity = await retrieveActivity(fixture().client, student);
  const result = summarizeAnalytics({ subjects: [], lessons: [], progress: [] }, activity);
  assert.deepEqual(result.overview, { completed: 0, total: 0, percent: null, remaining: 0 });
  assert.equal(result.attempts.total, 0); assert.deepEqual(result.recent, []);
  assert.deepEqual(result.drafts, { count: 0, latestUpdate: null });
});
test("recent activity is chronologically ordered, stable on ties and omits missing/invalid dates", async () => {
  const activity = await retrieveActivity(fixture({ submissions: [practice(10), practice(11, { created_at: null }), practice(12, { created_at: "invalid" })], assessment_attempts: [attempt(13)] }).client, student);
  const recent = summarizeAnalytics(curriculum, activity).recent;
  assert.equal(recent[0].label, "Assessment attempt 1 submitted");
  assert.equal(recent.at(-1)?.label, "Lesson completion recorded: Values (version 2)");
  assert.equal(recent.length, 4);
  assert.ok(recent.every((event, i) => i === 0 || Date.parse(recent[i - 1].timestamp) >= Date.parse(event.timestamp)));
  const tied = summarizeAnalytics(curriculum, { ...activity, practice: [activity.practice[0], { ...activity.practice[0], id: uuid(9) }], attempts: [] }).recent;
  assert.equal(tied[0].id, `practice:${uuid(9)}`);
});
test("recent activity retains only 15 real events; old-version completion is labelled rather than counted as current", async () => {
  const activity = await retrieveActivity(fixture({ submissions: Array.from({ length: 25 }, (_, i) => practice(i + 20)) }).client, student);
  const result = summarizeAnalytics({ ...curriculum, progress: [{ ...progress, lesson_version: 1 }] }, activity);
  assert.equal(result.overview.completed, 0); assert.equal(result.recent.length, 15);
  const old = summarizeAnalytics({ ...curriculum, progress: [{ ...progress, lesson_version: 1 }] }, { practice: [], attempts: [], drafts: null });
  assert.match(old.recent[0].label, /version 1/);
});
test("optional draft failure does not hide core analytics; draft summary means current copies, not save events", async () => {
  const result = await retrieveActivity(fixture({ submissions: [practice(10)] }, { draftFailure: true }).client, student);
  assert.equal(result.practice.length, 1); assert.equal(result.drafts, null);
  const drafts = await retrieveActivity(fixture({ practice_drafts: [
    { id: uuid(10), student_id: student, updated_at: "2026-12-01T00:00:00Z" },
    { id: uuid(11), student_id: student, updated_at: "2026-12-05T00:00:00Z" },
    { id: uuid(12), student_id: other, updated_at: "2026-12-06T00:00:00Z" },
  ] }).client, student);
  assert.deepEqual(drafts.drafts, { count: 2, latestUpdate: "2026-12-05T00:00:00Z" });
});
test("all-time metadata pagination exceeds 1000 records and handles a server cap lower than the requested page", async () => {
  const f = fixture({ submissions: Array.from({ length: 1201 }, (_, i) => practice(i + 100)) }, { cap: 200 });
  const data = await retrieveActivity(f.client, student);
  assert.equal(data.practice.length, 1201);
  const pages = f.requests.filter((r) => r.url.pathname.endsWith("submissions"));
  assert.deepEqual(pages.map((r) => Number(r.url.searchParams.get("offset"))), [0, 200, 400, 600, 800, 1000, 1200]);
  assert.ok(pages.every((r) => r.url.searchParams.get("order") === "id.asc"));
});
test("missing counts, changed counts, duplicate pages and early empty pages never become partial analytics", async () => {
  const tables = { submissions: [practice(10), practice(11)] };
  for (const options of [{ missingCount: true }, { cap: 1, changingCount: true }, { cap: 1, repeatedPage: true }, { emptyPage: true }, { failure: "assessment_attempts" }]) {
    await assert.rejects(retrieveActivity(fixture(tables, options).client, student), /could not be loaded/);
  }
});
test("complete curriculum reuses existing results when count checks match", async () => {
  const f = fixture({ subjects: [subject], lessons: [{ ...lesson, published: true }], lesson_progress: [progress] });
  assert.equal(await completeCurriculum(f.client, student, curriculum), curriculum);
  assert.ok(f.requests.every((r) => r.method === "HEAD"));
  assert.equal(f.requests.find((r) => r.url.pathname.endsWith("lesson_progress"))?.url.searchParams.get("student_id"), `eq.${student}`);
});
test("complete curriculum repairs truncation without modifying Learn queries and keeps ownership/publication filters", async () => {
  const f = fixture({ subjects: [subject], lessons: [{ ...lesson, published: true }, { ...lesson, id: uuid(6), published: true, position: 2 }, { ...lesson, id: uuid(7), published: false }], lesson_progress: [progress, { ...progress, id: uuid(8), student_id: other }] }, { cap: 1 });
  const data = await completeCurriculum(f.client, student, { subjects: [subject], lessons: [lesson], progress: [] });
  assert.equal(data.lessons.length, 2); assert.equal(data.progress.length, 1);
  assert.ok(f.requests.filter((r) => ["subjects", "lessons"].some((table) => r.url.pathname.endsWith(table))).every((r) => r.url.searchParams.get("published") === "eq.true"));
  await assert.rejects(completeCurriculum(f.client, student, { ...curriculum, progress: [{ ...progress, student_id: other }] }), /could not be loaded/);
});

const require = createRequire(import.meta.url);
function load(file: string, mocks: Record<string, unknown>) {
  const code = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), { fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const loaded = { exports: {} };
  new Script(`(function(require,module,exports){${code}\n})`).runInNewContext({ Date })(
    (name: string) => { if (name === "react/jsx-runtime") return require(name); if (Object.hasOwn(mocks, name)) return mocks[name]; throw new Error(`Unexpected Analytics dependency: ${name}`); }, loaded, loaded.exports);
  return loaded.exports as Record<string, unknown>;
}
function pageFixture(authenticated = true) {
  let storage = 0;
  const progressComponent = load("src/features/learning/course-progress.tsx", {});
  const mocks = {
    "next/link": { __esModule: true, default: "a" },
    "@/features/auth/require-user": { requireUser: async () => { if (!authenticated) throw new Error("Sign-in required"); return { id: student }; } },
    "@/lib/supabase/server": { createClient: async () => { storage++; return {}; } },
    "@/features/learning/queries": { getCurriculum: async () => curriculum },
    "@/features/learning/course-progress": progressComponent,
    "@/features/analytics/data": { completeCurriculum: async (_client: unknown, owner: string, initial: Curriculum) => { assert.equal(owner, student); return initial; }, retrieveActivity: async (_client: unknown, owner: string): Promise<ActivityData> => { assert.equal(owner, student); return { practice: [], attempts: [], drafts: null }; } },
    "@/features/analytics/summary": { summarizeAnalytics, timestamp },
  };
  const page = load("src/app/(student)/analytics/page.tsx", mocks).default as () => Promise<Parameters<typeof renderToStaticMarkup>[0]>;
  return { page, storage: () => storage };
}
test("Analytics page authenticates before any data read", async () => {
  const f = pageFixture(false);
  await assert.rejects(f.page(), /Sign-in required/); assert.equal(f.storage(), 0);
});
test("Analytics page renders real progress, honest empty/optional states and no grading or competency claim", async () => {
  const f = pageFixture(); const html = renderToStaticMarkup(await f.page());
  assert.match(html, /Learning analytics/); assert.match(html, /100%/);
  assert.match(html, /No recorded requests/); assert.match(html, /Draft statistics are unavailable/);
  assert.match(html, /not demonstrated programming competency/);
  assert.match(html, /Only completion of the current published lesson version counts/);
  assert.match(html, /Lesson completion recorded/);
  assert.doesNotMatch(html, /source_code|comparison_receipt|provider_token/);
});
test("Analytics navigation/session refresh remain enabled alongside Competency (static wiring)", () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  assert.match(read("src/components/platform-navigation.tsx"), /label: "Analytics", icon: "chart", href: "\/analytics"/);
  assert.match(read("src/components/platform-navigation.tsx"), /label: "Competency", icon: "target", href: "\/competency"/);
  assert.match(read("src/proxy.ts"), /"\/analytics\/:path\*"/);
  assert.match(read("src/lib/supabase/proxy.ts"), /"\/analytics"/);
});
