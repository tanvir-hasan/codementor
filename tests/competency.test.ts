import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { createRequire } from "node:module";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.ts";
import type { Curriculum } from "../src/features/analytics/data.ts";
import { retrieveTopicCatalog, type TopicCatalog } from "../src/features/competency/data.ts";
import { buildCompetencyProfile, evidenceStatus, evidenceExplanation } from "../src/features/competency/profile.ts";

const uuid = (n: number) => `70000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const student = uuid(1), other = uuid(2);
const subject = { id: uuid(3), slug: "foundations", title: "Foundations", description: "Published lessons", position: 2, published: true };
const lesson = { id: uuid(4), subject_id: subject.id, slug: "values", title: "Values", position: 1, version: 2 };
const progress = { id: uuid(5), student_id: student, lesson_id: lesson.id, lesson_version: 2, opened_at: null, completed_at: "2026-12-05T00:00:00Z", updated_at: "2026-12-05T00:00:00Z" };
const curriculum: Curriculum = { subjects: [subject], lessons: [lesson], progress: [progress] };
const topic = { id: uuid(6), subject_id: subject.id, slug: "curated-topic", title: "Actual database topic", position: 1 };
const exercise = { id: uuid(7), subject_id: subject.id, primary_concept_id: topic.id, family_id: uuid(8), version: 1, slug: "curated-exercise", title: "Actual exercise", published: true as const };
const catalog: TopicCatalog = { topics: [topic], exercises: [exercise] };
type Tables = Record<string, Record<string, unknown>[]>;
function fixture(tables: Tables = { concepts: [topic], exercises: [exercise] }, options: { cap?: number; failure?: string; noCount?: boolean; repeat?: boolean; changedCount?: boolean } = {}) {
  const requests: URL[] = [];
  const client = createClient<Database>("https://competency.invalid", "offline-only", { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async (input, init) => {
    const url = new URL(String(input)); requests.push(url);
    assert.equal(init?.method, "GET");
    assert.match(new Headers(init?.headers).get("prefer")!, /count=exact/);
    const table = url.pathname.split("/").at(-1)!;
    assert.ok(["concepts", "exercises"].includes(table), "No drafts, submissions, grades or provider operations may be read");
    if (options.failure === table) return Response.json({ code: "PGRST205", message: "Synthetic unavailable" }, { status: 404 });
    let rows = (tables[table] ?? []).toSorted((a, b) => String(a.id).localeCompare(String(b.id)));
    if (url.searchParams.get("published")) rows = rows.filter((row) => row.published === true);
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const count = rows.length + (options.changedCount && offset > 0 ? 1 : 0);
    const limit = Math.min(Number(url.searchParams.get("limit")), options.cap ?? Infinity);
    const start = options.repeat ? 0 : offset;
    const fields = url.searchParams.get("select")!.split(",");
    const data = rows.slice(start, start + limit).map((row) => Object.fromEntries(fields.map((key) => [key, row[key]])));
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (!options.noCount) headers["content-range"] = `*/${count}`;
    return Response.json(data, { headers });
  } } });
  return { client, requests };
}

test("catalog reads only topic and published exercise metadata through the session client", async () => {
  const f = fixture(); const result = await retrieveTopicCatalog(f.client);
  assert.deepEqual(result, catalog);
  assert.equal(f.requests.find((u) => u.pathname.endsWith("exercises"))!.searchParams.get("published"), "eq.true");
  assert.equal(f.requests.find((u) => u.pathname.endsWith("concepts"))!.searchParams.has("published"), false, "concepts use parent-subject RLS, not an invented publication column");
  assert.ok(f.requests.every((u) => !/source|body_markdown|receipt|verdict|expected|token/.test(u.searchParams.get("select")!)));
});
test("published subject/topic grouping follows actual IDs and ordering rather than topic-name assumptions", () => {
  const another = { ...subject, id: uuid(9), slug: "second", title: "Another subject", position: 1 };
  const result = buildCompetencyProfile({ ...curriculum, subjects: [subject, another] }, { topics: [topic, { ...topic, id: uuid(10), subject_id: another.id, title: "Database-defined topic" }], exercises: [] }, student);
  assert.equal(result[0].id, another.id);
  assert.equal(result[0].topics[0].title, "Database-defined topic");
  assert.equal(result[1].topics[0].id, topic.id);
});
test("hidden subjects, foreign topic parents and cross-subject exercise mappings are never displayed", () => {
  const hidden = { ...subject, id: uuid(9), published: false };
  const result = buildCompetencyProfile({ ...curriculum, subjects: [subject, hidden] }, {
    topics: [topic, { ...topic, id: uuid(10), subject_id: hidden.id }],
    exercises: [exercise, { ...exercise, id: uuid(11), subject_id: hidden.id }, { ...exercise, id: uuid(12), primary_concept_id: uuid(10) }],
  }, student);
  assert.equal(result.length, 1); assert.equal(result[0].topics.length, 1);
  assert.deepEqual(result[0].topics[0].families[0].versions.map((e) => e.id), [exercise.id]);
});
test("exercise mapping groups real family IDs and retains published versions newest first", () => {
  const result = buildCompetencyProfile(curriculum, { topics: [topic], exercises: [exercise, { ...exercise, id: uuid(10), slug: "version-two", version: 2 }, { ...exercise, id: uuid(11), family_id: uuid(12), slug: "another-family" }] }, student);
  const families = result[0].topics[0].families;
  assert.equal(families.length, 2);
  assert.equal(families[0].familyId, exercise.family_id);
  assert.deepEqual(families[0].versions.map((e) => e.version), [2, 1]);
});
test("learning participation counts only current lesson versions, without inventing topic participation", () => {
  const result = buildCompetencyProfile(curriculum, catalog, student);
  assert.deepEqual(result[0].participation, { completed: 1, total: 1 });
  const old = buildCompetencyProfile({ ...curriculum, progress: [{ ...progress, lesson_version: 1 }] }, catalog, student);
  assert.deepEqual(old[0].participation, { completed: 0, total: 1 });
  assert.equal(Object.hasOwn(result[0].topics[0], "participation"), false);
});
test("foreign student progress is rejected before constructing the profile", () => {
  assert.throws(() => buildCompetencyProfile({ ...curriculum, progress: [{ ...progress, student_id: other }] }, catalog, student), /this account/);
});
test("completed lessons do not become competency scores or sufficient evidence", () => {
  for (const data of [curriculum, { ...curriculum, progress: [] }]) {
    const result = buildCompetencyProfile(data, catalog, student)[0].topics[0];
    assert.equal(result.evidenceStatus, "Insufficient verified evidence");
    for (const field of ["score", "mastery", "percentage", "ranking", "recommendation"]) assert.equal(Object.hasOwn(result, field), false);
  }
});
test("drafts, sample runs, legacy verdicts and pending or completed assessment records cannot become evidence inputs", () => {
  const contaminated = { ...catalog, drafts: [{ source_code: "saved" }], submissions: [{ mode: "sample", verdict: "accepted" }], assessments: [{ status: "submitted" }, { status: "completed", earned_points: 100 }] };
  assert.deepEqual(buildCompetencyProfile(curriculum, contaminated, student), buildCompetencyProfile(curriculum, catalog, student));
  assert.match(evidenceExplanation, /validated assessment evidence/);
});
test("empty subjects, topics and exercise lists retain explicit empty states", async () => {
  assert.deepEqual(await retrieveTopicCatalog(fixture({}).client), { topics: [], exercises: [] });
  assert.deepEqual(buildCompetencyProfile({ subjects: [], lessons: [], progress: [] }, catalog, student), []);
  const result = buildCompetencyProfile({ subjects: [subject], lessons: [], progress: [] }, { topics: [], exercises: [] }, student);
  assert.deepEqual(result[0].participation, { completed: 0, total: 0 }); assert.deepEqual(result[0].topics, []);
  assert.deepEqual(buildCompetencyProfile(curriculum, { topics: [topic], exercises: [] }, student)[0].topics[0].families, []);
});
test("unavailable catalog and missing counts are errors, not fabricated empty topic coverage", async () => {
  await assert.rejects(retrieveTopicCatalog(fixture(undefined, { failure: "concepts" }).client), /could not be loaded/);
  await assert.rejects(retrieveTopicCatalog(fixture(undefined, { failure: "exercises" }).client), /could not be loaded/);
  await assert.rejects(retrieveTopicCatalog(fixture(undefined, { noCount: true }).client), /could not be loaded/);
});
test("catalog pagination handles more than 1000 topics and a lower server limit without truncation", async () => {
  const f = fixture({ concepts: Array.from({ length: 1001 }, (_, i) => ({ ...topic, id: uuid(i + 100) })), exercises: [exercise] }, { cap: 200 });
  const result = await retrieveTopicCatalog(f.client);
  assert.equal(result.topics.length, 1001);
  assert.deepEqual(f.requests.filter((u) => u.pathname.endsWith("concepts")).map((u) => Number(u.searchParams.get("offset"))), [0, 200, 400, 600, 800, 1000]);
});
test("changed counts and duplicate pages fail rather than report partial coverage", async () => {
  const tables = { concepts: [topic, { ...topic, id: uuid(10) }], exercises: [] };
  await assert.rejects(retrieveTopicCatalog(fixture(tables, { cap: 1, changedCount: true }).client), /could not be loaded/);
  await assert.rejects(retrieveTopicCatalog(fixture(tables, { cap: 1, repeat: true }).client), /could not be loaded/);
});

const require = createRequire(import.meta.url);
function load(file: string, mocks: Record<string, unknown>) {
  const code = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), { fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const loaded = { exports: {} };
  new Script(`(function(require,module,exports){${code}\n})`).runInNewContext({})(
    (name: string) => { if (name === "react/jsx-runtime") return require(name); if (Object.hasOwn(mocks, name)) return mocks[name]; throw new Error(`Unexpected Competency dependency: ${name}`); }, loaded, loaded.exports);
  return loaded.exports as Record<string, unknown>;
}
function pageFixture(authenticated = true, data = curriculum, topics = catalog, failure = false) {
  let reads = 0;
  const page = load("src/app/(student)/competency/page.tsx", {
    "next/link": { __esModule: true, default: "a" },
    "@/components/icon": load("src/components/icon.tsx", {}),
    "@/features/auth/require-user": { requireUser: async () => { if (!authenticated) throw new Error("Sign-in required"); return { id: student }; } },
    "@/lib/supabase/server": { createClient: async () => { reads++; return {}; } },
    "@/features/learning/queries": { getCurriculum: async () => data },
    "@/features/analytics/data": { completeCurriculum: async (_client: unknown, owner: string, initial: Curriculum) => { assert.equal(owner, student); return initial; } },
    "@/features/competency/data": { retrieveTopicCatalog: async () => { if (failure) throw new Error("Catalog unavailable"); return topics; } },
    "@/features/competency/profile": { buildCompetencyProfile, evidenceExplanation },
  }).default as () => Promise<Parameters<typeof renderToStaticMarkup>[0]>;
  return { page, reads: () => reads };
}
test("Competency page authenticates before reading storage and propagates required data failures", async () => {
  const unauth = pageFixture(false); await assert.rejects(unauth.page(), /Sign-in required/); assert.equal(unauth.reads(), 0);
  await assert.rejects(pageFixture(true, curriculum, catalog, true).page(), /Catalog unavailable/);
});
test("Competency renders actual topic/exercise relationships and participation without scores", async () => {
  const html = renderToStaticMarkup(await pageFixture().page());
  assert.match(html, /Actual database topic/); assert.match(html, /Actual exercise/);
  assert.match(html, /href="\/practice\/curated-exercise"/); assert.match(html, /href="\/learn\/foundations"/);
  assert.match(html, /Insufficient verified evidence/); assert.match(html, /Subject learning participation/);
  assert.match(html, /validated assessment evidence/); assert.match(html, /Legacy provider verdicts and pending assessment results are not verified evidence/);
  assert.match(html, /No lesson-to-topic mapping/); assert.doesNotMatch(html, /\d+%|source_code|comparison_receipt|provider_token|radar/i);
});
test("rendered empty and no-exercise states do not invent topics or recommendations", async () => {
  const empty = renderToStaticMarkup(await pageFixture(true, { subjects: [], lessons: [], progress: [] }, { topics: [], exercises: [] }).page());
  assert.match(empty, /No published subjects yet/);
  const noTopics = renderToStaticMarkup(await pageFixture(true, curriculum, { topics: [], exercises: [] }).page());
  assert.match(noTopics, /No programming topics are configured/);
  const noExercises = renderToStaticMarkup(await pageFixture(true, { ...curriculum, lessons: [], progress: [] }, { topics: [topic], exercises: [] }).page());
  assert.match(noExercises, /No published exercises are linked/); assert.match(noExercises, /No published lessons/);
});
test("Competency navigation and proxy matchers enable this route without any scoring/execution dependency", () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  assert.match(read("src/components/platform-navigation.tsx"), /label: "Competency", icon: "target", href: "\/competency"/);
  assert.match(read("src/proxy.ts"), /"\/competency\/:path\*"/);
  assert.match(read("src/lib/supabase/proxy.ts"), /"\/competency"/);
  for (const path of ["src/features/competency/data.ts", "src/features/competency/profile.ts", "src/app/(student)/competency/page.tsx"]) assert.doesNotMatch(read(path), /reconcileSubmission|practice_begin_submission|practice_claim_jobs|createWorkerClient|createJudgeClient|\.rpc\(/);
  assert.equal(evidenceStatus, "Insufficient verified evidence");
});
