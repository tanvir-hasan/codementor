import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { submissionInput, detailView } from "../src/features/practice/contracts.ts";
import { createJudgeClient, normalizeJudgeResult, JudgeUnavailable } from "../src/lib/judge0/client.ts";
import { parseJudgeEndpoint } from "../src/lib/judge0/endpoint.ts";
import { listExercises, retrieveExercise, beginSubmission, retrieveSubmission } from "../src/features/practice/data.ts";
import type { Database } from "../src/types/database.ts";
import "./practice-suspension.test.ts";

const id = "70000000-0000-4000-8000-000000000001";
const student = "93000000-0000-4000-8000-000000000001";
const input = { exerciseId: id, language: "c" as const, mode: "evaluate" as const, source: "int main(void){return 0;}", idempotencyKey: "94000000-0000-4000-8000-000000000001" };
const saved = { id, exercise_id: id, language: "c", mode: "evaluate", source_code: input.source, status: "completed", verdict: "accepted", passed_tests: 4, total_tests: 4, created_at: "2026-11-10T00:00:00Z", finalized_at: "2026-11-10T00:01:00Z" };
const config = { url: "https://judge.invalid", headers: { "X-Auth-Token": "test-only" }, languageIds: { c: 50, cpp: 54 } };
const execution = { language: "c" as const, source_code: input.source, stdin: "7 8\n", expected_stdout: "15\n", cpu_time_limit: 100, memory_limit: 999999 };

test("development HTTP accepts only explicit IPv4/IPv6 loopback addresses", () => {
  for (const env of ["development", "test", undefined]) {
    assert.equal(parseJudgeEndpoint("http://127.0.0.1:2358/", env), "http://127.0.0.1:2358");
    assert.equal(parseJudgeEndpoint("http://[::1]:2358", env), "http://[::1]:2358");
  }
});

test("production rejects HTTP including both loopback addresses", () => {
  for (const host of ["127.0.0.1", "[::1]", "judge.example", "192.168.1.10"]) assert.equal(parseJudgeEndpoint(`http://${host}:2358`, "production"), null);
});

test("development rejects HTTP external/private hosts, localhost names and alternate loopback spellings", () => {
  for (const host of ["judge.example", "192.168.1.10", "10.0.0.1", "172.16.0.1", "host.docker.internal", "localhost", "127.0.0.2", "127.1", "2130706433", "0x7f000001", "[0:0:0:0:0:0:0:1]", "[::ffff:127.0.0.1]", "127.0.0.1.example"]) assert.equal(parseJudgeEndpoint(`http://${host}:2358`, "development"), null, host);
});

test("HTTPS endpoints remain accepted in development and production", () => {
  for (const env of ["development", "production"]) {
    assert.equal(parseJudgeEndpoint("https://judge.example/", env), "https://judge.example");
    assert.equal(parseJudgeEndpoint("https://judge.example/judge0/", env), "https://judge.example/judge0");
    assert.equal(parseJudgeEndpoint("https://127.0.0.1:2358", env), "https://127.0.0.1:2358");
  }
});

test("URL credentials and unexpected components are rejected before attaching provider tokens", () => {
  for (const value of ["https://user:password@judge.example", "http://user@127.0.0.1:2358", "https://@judge.example", "https://judge.example?key=value", "https://judge.example?", "https://judge.example#fragment", "https://judge.example#"]) assert.equal(parseJudgeEndpoint(value, "development"), null, value);
});

test("malformed or unsupported Judge0 endpoints are rejected", () => {
  for (const value of ["", "not a url", "/relative", "https:///judge.example", "ftp://127.0.0.1:2358", "http://[::1", "http://127.0.0.1:99999", "http://127.0.0.1:0", " http://127.0.0.1:2358", "http://127.0.0.1:2358\n", "http://127.0.0.1\\evil", "https://judge.example/%ZZ"]) assert.equal(parseJudgeEndpoint(value, "development"), null, value);
});

function mockClient(handler: (url: URL, options?: RequestInit) => unknown) {
  return createClient<Database>("https://example.supabase.co", "public-placeholder", { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async (url, options) => new Response(JSON.stringify(handler(new URL(String(url)), options)), { headers: { "Content-Type": "application/json" } }) } });
}

test("submission validation rejects forged results, ownership, unsupported languages and UTF-8 overflow", () => {
  assert.equal(submissionInput.safeParse(input).success, true);
  for (const extra of [{ studentId: student }, { verdict: "accepted" }, { cpu_time_limit: 20 }, { scores: 100 }]) assert.equal(submissionInput.safeParse({ ...input, ...extra }).success, false);
  for (const patch of [{ source: "" }, { source: "é".repeat(16385) }, { language: "python" }, { mode: "assessment" }, { idempotencyKey: "bad" }]) assert.equal(submissionInput.safeParse({ ...input, ...patch }).success, false);
});

test("Judge0 creation uses asynchronous base64 requests and fixed sandbox/resource limits", async () => {
  const client = createJudgeClient(config, async (url, init) => {
    assert.match(String(url), /base64_encoded=true&wait=false$/);
    assert.equal(init?.method, "POST"); assert.equal(init?.redirect, "error");
    const body = JSON.parse(init?.body as string);
    assert.equal(Buffer.from(body.source_code, "base64").toString(), execution.source_code);
    assert.equal(Buffer.from(body.stdin, "base64").toString(), execution.stdin);
    assert.equal(Buffer.from(body.expected_output, "base64").toString(), execution.expected_stdout);
    assert.equal(body.cpu_time_limit, 2); assert.equal(body.memory_limit, 131072);
    assert.equal(body.wall_time_limit, 5); assert.equal(body.enable_network, false);
    assert.equal(body.number_of_runs, 1); assert.equal(body.max_file_size, 64);
    assert.equal(body.language_id, 50); assert.equal(body.compiler_options, "-std=c11");
    return Response.json({ token: "job-1" });
  });
  assert.equal(await client.create(execution), "job-1");
});

test("C++ has its own configured language and compiler standard", async () => {
  const client = createJudgeClient(config, async (_url, init) => {
    const body = JSON.parse(init?.body as string);
    assert.equal(body.language_id, 54); assert.equal(body.compiler_options, "-std=c++17");
    return Response.json({ token: "job-cpp" });
  });
  await client.create({ ...execution, language: "cpp" });
});

test("Judge0 statuses distinguish pending, accepted, wrong answer, compile, timeout and runtime errors", () => {
  for (const n of [1, 2]) assert.deepEqual(normalizeJudgeResult({ status: { id: n } }), { state: "pending" });
  const expected = ["accepted", "wrong_answer", "time_limit", "compile_error", ...Array(6).fill("runtime_error")];
  for (let n = 3; n <= 12; n++) {
    const result = normalizeJudgeResult({ status: { id: n }, stdout: Buffer.from("15\n").toString("base64"), time: "0.02", memory: 1024 });
    assert.equal(result.state, "completed");
    if (result.state === "completed") { assert.equal(result.verdict, expected[n - 3]); assert.equal(result.stdout, "15\n"); assert.equal(result.time, .02); }
  }
  for (const n of [13, 14]) assert.throws(() => normalizeJudgeResult({ status: { id: n } }), JudgeUnavailable);
  assert.throws(() => normalizeJudgeResult({ status: { id: 3 }, stdout: "bad!" }));
  assert.throws(() => normalizeJudgeResult({ status: { id: 3 }, time: "9".repeat(400) }));
});

test("provider outages and malformed/oversized responses never become fabricated grades or retries", async () => {
  let calls = 0;
  const unavailable = createJudgeClient(config, async () => { calls++; throw new Error("network down"); });
  await assert.rejects(unavailable.create(execution), JudgeUnavailable); assert.equal(calls, 1);
  for (const response of [new Response("unavailable", { status: 503 }), new Response("not json"), Response.json({ token: "../secret" }), new Response("x".repeat(65537))]) {
    const client = createJudgeClient(config, async () => response);
    await assert.rejects(client.create(execution));
  }
  const client = createJudgeClient(config, async () => Response.json({ status: { id: 13 } }));
  await assert.rejects(client.poll("job-1"), JudgeUnavailable);
  await assert.rejects(client.poll("../secret"), JudgeUnavailable);
});

test("client projections discard private tokens, case inputs, expected outputs and ownership fields", () => {
  const detail = detailView.parse({ submission: { ...saved, student_id: student, provider_token: "secret", expected_stdout: "hidden" }, samples: [], jobs: [{ stdin: "hidden" }] });
  assert.deepEqual(detail, { submission: saved, samples: [] });
  assert.doesNotMatch(JSON.stringify(detail), /secret|hidden|student_id/);
  assert.equal(detailView.safeParse({ submission: saved, samples: [{ example_id: id, verdict: "accepted", stdout: "hidden", compile_output: null }] }).success, false);
});

test("exercise queries filter publication and history to the authenticated owner", async () => {
  const calls: URL[] = [];
  const client = mockClient((url) => {
    calls.push(url);
    if (url.pathname.endsWith("submissions")) return [saved];
    if (url.pathname.endsWith("exercises")) return url.searchParams.has("slug") ? { id, slug: "sum-two-integers" } : [{ id }];
    return [];
  });
  assert.equal((await listExercises(client)).length, 1);
  assert.equal((await retrieveExercise(client, "sum-two-integers", student))?.history.length, 1);
  for (const url of calls.filter((u) => u.pathname.endsWith("exercises"))) assert.equal(url.searchParams.get("published"), "eq.true");
  const history = calls.find((u) => u.pathname.endsWith("submissions"));
  assert.equal(history?.searchParams.get("student_id"), `eq.${student}`);
  assert.equal(history?.searchParams.get("exercise_id"), `eq.${id}`);
  assert.equal(history?.searchParams.get("limit"), "20");
  assert.ok(calls.every((u) => !/private|test_cases|execution_jobs/.test(u.pathname)));
});

test("submission creation sends only validated input; ownership and scores are database-derived", async () => {
  const client = mockClient((url, init) => {
    assert.ok(url.pathname.endsWith("/rpc/practice_begin_submission"));
    assert.deepEqual(JSON.parse(init?.body as string), { p_exercise_id: id, p_language: "c", p_source_code: input.source, p_mode: "evaluate", p_key: input.idempotencyKey });
    return id;
  });
  assert.equal((await beginSubmission(client, input)).data, id);
});

test("missing/foreign submission is absent and database failures surface rather than fake content", async () => {
  assert.equal(await retrieveSubmission(mockClient(() => null), id), null);
  assert.equal(await retrieveExercise(mockClient(() => null), "missing", student), null);
  const client = createClient<Database>("https://example.supabase.co", "public-placeholder", { auth: { persistSession: false }, global: { fetch: async () => Response.json({ message: "missing migration" }, { status: 404 }) } });
  await assert.rejects(listExercises(client), /could not be loaded/);
  await assert.rejects(retrieveSubmission(client, id), /could not be loaded/);
});

test("eight curated exercises have consistent sample and graded-case expected outputs", () => {
  const content = JSON.parse(readFileSync(new URL("../supabase/content/practice.json", import.meta.url), "utf8"));
  assert.equal(content.exercises.length, 8);
  assert.equal(new Set(content.exercises.map((e: { slug: string }) => e.slug)).size, 8);
  // Trusted authoring reference calculations; never compile or execute student source.
  function reference(slug: string, stdin: string) {
    const words = stdin.trim().split(/\s+/); const nums = words.map(Number); const n = nums[0];
    switch (slug) {
      case "sum-two-integers": return `${n + nums[1]}\n`;
      case "even-or-odd": return n % 2 === 0 ? "EVEN\n" : "ODD\n";
      case "sum-even-range": { const k = Math.floor(n / 2); return `${k * (k + 1)}\n`; }
      case "array-maximum": return `${Math.max(...nums.slice(1))}\n`;
      case "count-vowels": return `${(words[0].match(/[aeiou]/g) || []).length}\n`;
      case "linear-search": return `${nums.slice(1, n + 1).indexOf(nums[n + 1])}\n`;
      default: {
        const values: number[] = []; const output: string[] = [];
        for (let i = 1; i < words.length; i++) {
          if (["PUSH", "ADD"].includes(words[i])) values.push(Number(words[++i]));
          else output.push(String(values.length ? slug === "stack-operations" ? values.pop() : values.shift() : "EMPTY"));
        }
        return output.length ? output.join("\n") + "\n" : "";
      }
    }
  }
  for (const exercise of content.exercises) {
    assert.ok(exercise.task.length > 80); assert.ok(exercise.examples.length >= 2); assert.ok(exercise.tests.length >= 4 && exercise.tests.length <= 8);
    for (const [stdin, output] of [...exercise.examples, ...exercise.tests]) assert.equal(reference(exercise.slug, stdin), output, exercise.slug);
  }
});
