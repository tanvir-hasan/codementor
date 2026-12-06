import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.ts";
import { answerInput, startInput, attemptInput, attemptView, detailView, percentage, bestScore } from "../src/features/assessments/contracts.ts";
import { retrieveAssessments, retrieveAttempt, startAttempt, saveAnswer, submitAttempt } from "../src/features/assessments/data.ts";
import { retrieveExercise } from "../src/features/practice/data.ts";

const id = "a1000000-0000-4000-8000-000000000001";
const itemId = "a2000000-0000-4000-8000-000000000001";
const student = "a3000000-0000-4000-8000-000000000001";
const attempt = { id, assessment_id: id, language: "c" as const, attempt_number: 1, revision: 0, status: "submitted" as const, grading_status: "unavailable" as const, started_at: "2026-12-01T00:00:00Z", submitted_at: "2026-12-01T01:00:00Z", completed_at: null, earned_points: null, possible_points: 100 };
const assessment = { id, subject_id: id, slug: "baseline", version: 2, title: "Baseline", description: "Learning checkpoint", is_baseline: true };
function mockClient(handler: (url: URL, options?: RequestInit) => unknown, status = 200) {
  return createClient<Database>("https://offline.invalid", "public-test-placeholder", { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async (input, options) => {
    const payload = handler(new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url), options);
    return payload instanceof Response ? payload : new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
  } } });
}

test("assessment inputs reject forged ownership, marks, language and final-submission IDs", () => {
  const answer = { attemptId: id, revision: 0, itemId, source: "int main(void){}", answered: true };
  for (const key of ["studentId", "student_id", "earned_points", "possible_points", "grading_status", "final_submission_id", "exerciseId", "language"]) assert.equal(answerInput.safeParse({ ...answer, [key]: student }).success, false, key);
  assert.equal(startInput.safeParse({ assessmentId: id, language: "python" }).success, false);
  assert.equal(startInput.safeParse({ assessmentId: id, language: "cpp", studentId: student }).success, false);
  assert.equal(attemptInput.safeParse({ attemptId: id, revision: 0, score: 100 }).success, false);
});
test("source validation enforces UTF-8 bytes, allows empty drafts and forbids empty included answers", () => {
  const input = { attemptId: id, revision: 0, itemId, source: "a".repeat(32768), answered: true };
  assert.equal(answerInput.safeParse(input).success, true);
  assert.equal(answerInput.safeParse({ ...input, source: "é".repeat(16385) }).success, false);
  assert.equal(answerInput.safeParse({ ...input, source: " ", answered: true }).success, false);
  assert.equal(answerInput.safeParse({ ...input, source: "", answered: false }).success, true);
});
test("catalog retrieval filters publication, retains exact versions, orders items and scopes history", async () => {
  const calls: URL[] = [];
  const data = await retrieveAssessments(mockClient((url) => {
    calls.push(url);
    if (url.pathname.endsWith("assessments")) return [assessment, { ...assessment, id: itemId, version: 1 }];
    if (url.pathname.endsWith("assessment_attempts")) return [attempt];
    return [];
  }), student);
  assert.deepEqual(data.assessments.map((a) => a.version), [2, 1]);
  assert.equal(calls.find((u) => u.pathname.endsWith("assessments"))?.searchParams.get("published"), "eq.true");
  assert.equal(calls.find((u) => u.pathname.endsWith("assessment_items"))?.searchParams.get("order"), "position.asc,id.asc");
  assert.equal(calls.find((u) => u.pathname.endsWith("assessment_attempts"))?.searchParams.get("student_id"), `eq.${student}`);
});
test("missing migrations and database failures are errors, not empty assessment statistics", async () => {
  await assert.rejects(retrieveAssessments(mockClient(() => ({ code: "42P01" }), 404), student), /could not be loaded/);
});
test("attempt retrieval passes only the owned RPC identifier; foreign/missing attempts stay absent", async () => {
  const client = mockClient((url, options) => {
    assert.ok(url.pathname.endsWith("/rpc/assessment_attempt_details"));
    assert.deepEqual(JSON.parse(String(options?.body)), { p_attempt_id: id });
    return null;
  });
  assert.equal(await retrieveAttempt(client, id), null);
  await assert.rejects(retrieveAttempt(client, "invalid"));
});
test("start, save and submit send no client-supplied authority and preserve revision checks", async () => {
  const requests: { path: string; body: unknown }[] = [];
  const client = mockClient((url, options) => { requests.push({ path: url.pathname, body: JSON.parse(String(options?.body)) }); return url.pathname.endsWith("assessment_save_response") ? 1 : id; });
  await startAttempt(client, { assessmentId: id, language: "cpp" });
  await saveAnswer(client, { attemptId: id, itemId, revision: 7, source: "code", answered: true });
  await submitAttempt(client, { attemptId: id, revision: 8 });
  assert.deepEqual(requests.map((r) => r.body), [
    { p_assessment_id: id, p_language: "cpp" },
    { p_attempt_id: id, p_item_id: itemId, p_source: "code", p_answered: true, p_revision: 7 },
    { p_attempt_id: id, p_revision: 8 },
  ]);
});
test("invalid mutation input never reaches the database", async () => {
  const client = mockClient(() => { assert.fail("must not call fetch"); });
  await assert.rejects(startAttempt(client, { assessmentId: id, language: "c", studentId: student }));
  await assert.rejects(saveAnswer(client, { attemptId: id, itemId, revision: -1, source: "code", answered: true }));
  await assert.rejects(submitAttempt(client, { attemptId: id, revision: 1, marks: 100 }));
});
test("infrastructure-unavailable work never contributes a zero or a fabricated best score", () => {
  assert.equal(percentage(attempt), null);
  assert.equal(bestScore([attempt]), null);
  const graded = attemptView.parse({ ...attempt, status: "completed", grading_status: "completed", earned_points: 37.5, completed_at: "2026-12-01T02:00:00Z" });
  assert.equal(percentage(graded), 37.5);
  assert.equal(bestScore([attempt, graded]), 37.5);
  assert.equal(bestScore([]), null);
});
test("public detail projection strips unknown internal diagnostics and ownership", () => {
  const detail = detailView.parse({ assessment, attempt: { ...attempt, student_id: student }, provider_token: "private", items: [{ id: itemId, exercise_id: id, position: 1, title: "Task", statement: "Instructions", draft_source: "source", answered: true, earned_points: null, possible_points: 25, examples: [], hidden_tests: [{ input: "private" }] }] });
  assert.equal("provider_token" in detail, false);
  assert.equal("student_id" in detail.attempt, false);
  assert.equal("hidden_tests" in detail.items[0], false);
});
test("assessment source snapshots do not appear as failed practice grades", async () => {
  const client = mockClient((url) => url.pathname.endsWith("exercises") ? { id, slug: "sum-two-integers" } : url.pathname.endsWith("submissions") ? [{ ...attempt, assessment_attempt_id: id }] : []);
  assert.deepEqual((await retrieveExercise(client, "sum-two-integers", student))?.history, []);
});
test("more than 20 recent assessment snapshots cannot displace valid practice history (mock transport)", async () => {
  const practice = [1, 2, 3].map((n) => ({ id: `b1000000-0000-4000-8000-${String(n).padStart(12, "0")}`, exercise_id: id, language: "c", mode: "evaluate", source_code: "saved practice", status: "evaluation_error", verdict: null, passed_tests: null, total_tests: null, created_at: "2026-11-01T00:00:00Z", finalized_at: null, assessment_attempt_id: null }));
  const rows = [...Array.from({ length: 30 }, () => ({ ...practice[0], assessment_attempt_id: id, created_at: "2026-12-01T00:00:00Z" })), ...practice];
  const client = mockClient((url) => {
    if (url.pathname.endsWith("exercises")) return { id, slug: "sum-two-integers" };
    if (!url.pathname.endsWith("submissions")) return [];
    assert.equal(url.searchParams.get("assessment_attempt_id"), "is.null");
    assert.equal(url.searchParams.get("order"), "created_at.desc,id.desc");
    const selected = url.searchParams.get("assessment_attempt_id") === "is.null" ? rows.filter((r) => r.assessment_attempt_id === null) : rows;
    return selected.slice(0, Number(url.searchParams.get("limit")));
  });
  assert.deepEqual((await retrieveExercise(client, "sum-two-integers", student))?.history.map((row) => row.id), practice.map((row) => row.id));
});
test("history falls back only on the exact pre-migration missing-column error", async () => {
  let reads = 0;
  const client = mockClient((url) => {
    if (url.pathname.endsWith("exercises")) return { id };
    if (!url.pathname.endsWith("submissions")) return [];
    reads++;
    if (reads === 1) return Response.json({ code: "42703", message: "column submissions.assessment_attempt_id does not exist" }, { status: 400 });
    assert.equal(url.searchParams.has("assessment_attempt_id"), false);
    assert.equal(url.searchParams.get("student_id"), `eq.${student}`);
    assert.equal(url.searchParams.get("exercise_id"), `eq.${id}`);
    assert.equal(url.searchParams.get("limit"), "20");
    return [];
  });
  await retrieveExercise(client, "sum-two-integers", student);
  assert.equal(reads, 2);
});
test("history never drops its context filter after permission, cache, unrelated-column or transport errors", async () => {
  for (const error of [{ code: "42501", message: "permission denied" }, { code: "PGRST204", message: "schema cache unavailable" }, { code: "42703", message: "column submissions.other does not exist" }, { code: "503", message: "unavailable" }]) {
    let reads = 0;
    const client = mockClient((url) => {
      if (url.pathname.endsWith("exercises")) return { id };
      if (!url.pathname.endsWith("submissions")) return [];
      reads++;
      return Response.json(error, { status: 400 });
    });
    await assert.rejects(retrieveExercise(client, "sum-two-integers", student), /could not be loaded/);
    assert.equal(reads, 1);
  }
});
test("SQL whitespace set exactly matches JavaScript trim and included-answer validation (static contract only)", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261201000100_assessments.sql", import.meta.url), "utf8");
  const escaped = sql.match(/btrim\(p_source,U&'([^']+)'\)/)?.[1];
  assert.ok(escaped);
  const sqlCharacters = escaped.replace(/\\([0-9A-Fa-f]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  let jsCharacters = "";
  for (let code = 0; code <= 0xffff; code++) if (String.fromCharCode(code).trim() === "") jsCharacters += String.fromCharCode(code);
  assert.deepEqual([...sqlCharacters].sort(), [...jsCharacters].sort());
  for (const source of ["\t\n\r", sqlCharacters, "\u00a0\ufeff\u2028"]) assert.equal(answerInput.safeParse({ attemptId: id, itemId, revision: 0, source, answered: true }).success, false);
  for (const source of ["\u0085", "\u180e", "\u200b"]) assert.equal(answerInput.safeParse({ attemptId: id, itemId, revision: 0, source, answered: true }).success, true);
});
test("pending practice replacement preserves the original body except context isolation (static only)", () => {
  const original = readFileSync(new URL("../supabase/migrations/20261110000100_practice_lab.sql", import.meta.url), "utf8");
  const pending = readFileSync(new URL("../supabase/migrations/20261201000100_assessments.sql", import.meta.url), "utf8");
  const pattern = /create(?: or replace)? function public\.practice_begin_submission\(p_exercise_id uuid,p_language text,p_source_code text,p_mode text,p_key uuid\)[\s\S]*?as \$\$([\s\S]*?)\$\$;/;
  const oldBody = original.match(pattern)?.[1];
  const body = pending.match(pattern)?.[1];
  assert.ok(oldBody && body);
  assert.match(body, /previous\.assessment_attempt_id is not null/);
  assert.equal((body.match(/assessment_attempt_id is null/g) ?? []).length, 3);
  const restored = body.replace(/    if previous\.assessment_attempt_id is not null then\s+raise exception 'Idempotency key belongs to assessment context' using errcode='22023';\s+end if;\s*/, "").replaceAll(" and assessment_attempt_id is null", "");
  const normalize = (source: string) => source.replace(/--[^\n]*/g, "").replace(/\s+/g, " ").trim();
  assert.equal(normalize(restored), normalize(oldBody));
});
test("exact assessment seed manifest matches existing exercise IDs, versions, subjects, order and marks (static only)", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261201000100_assessments.sql", import.meta.url), "utf8");
  const oldSeed = readFileSync(new URL("../supabase/migrations/20261110000200_practice_exercises.sql", import.meta.url), "utf8");
  const exercises = new Map([...oldSeed.matchAll(/insert into public\.exercises[^\n]+values\('([^']+)','[^']+',(\d+),'([^']+)','([^']+)'/g)].map((m) => [m[3], { id: m[1], version: Number(m[2]), subject: m[4] }]));
  const manifest = sql.split("insert into pg_temp.assessment_seed_manifest values\n")[1]?.split(";")[0];
  assert.ok(manifest);
  const rows = [...manifest.matchAll(/\('([^']+)','([^']+)','([^']+)','([^']+)',(\d+),(\d+),(\d+)\)/g)];
  assert.equal(rows.length, 7);
  assert.deepEqual(rows.map((r) => r[4]), ["sum-two-integers", "even-or-odd", "sum-even-range", "array-maximum", "linear-search", "stack-operations", "queue-operations"]);
  for (const [index, row] of rows.entries()) {
    assert.deepEqual({ id: row[3], version: Number(row[5]), subject: row[2] }, exercises.get(row[4]));
    assert.equal(Number(row[5]), 1);
    assert.equal(Number(row[6]), index < 4 ? index + 1 : index - 3);
    assert.equal(Number(row[7]), index < 4 ? 25 : 10);
    assert.equal(row[1], index < 4 ? id : "a1000000-0000-4000-8000-000000000002");
  }
  assert.match(sql, /where e\.id is null or e\.slug<>m\.exercise_slug or e\.version<>m\.exercise_version or e\.subject_id<>m\.subject_id/);
  assert.match(sql, /update public\.assessments set published=true where id in \('a1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000002'\)/);
  assert.match(sql, /on commit drop/);
});
test("assessment runtime wiring has no provider, privileged client, execution dispatcher or polling dependency (static only)", () => {
  for (const file of ["actions.ts", "data.ts", "workspace.tsx"]) {
    const source = readFileSync(new URL(`../src/features/assessments/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /judge0|reconcileSubmission|createPrivilegedClient|practice_begin_submission|practice_claim_jobs|setInterval/);
  }
  const actions = readFileSync(new URL("../src/features/assessments/actions.ts", import.meta.url), "utf8");
  assert.equal((actions.match(/await requireUser\(\)/g) ?? []).length, 3);
});
