import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Script } from "node:vm";
import ts from "typescript";

// Execute the actual service, route handlers and workspace with offline boundary
// doubles. Transpilation is in memory; no Next server, database or provider runs.
const require = createRequire(import.meta.url);
const id = "70000000-0000-4000-8000-000000000001";
const student = "93000000-0000-4000-8000-000000000001";
const source = "TEST-ONLY inert source text";
const pending = { submission: { id, exercise_id: id, language: "c", mode: "evaluate", source_code: source, status: "queued", verdict: null, passed_tests: null, total_tests: null, created_at: "2026-12-04T00:00:00Z", finalized_at: null }, samples: [] };
const completed = { submission: { ...pending.submission, status: "completed", verdict: "accepted", passed_tests: 4, total_tests: 4, finalized_at: "2026-12-04T00:01:00Z" }, samples: [] };
type Modules = Record<string, unknown>;
type Service = { executionAvailable(): boolean; reconcileSubmission(student: string, id: string): Promise<{ status: string; error: string } | undefined> };
type Route = { POST(request: Request, context: { params: Promise<{ submissionId: string }> }): Promise<Response>; GET: Route["POST"] };

function sourceLoader(mocks: Modules, globals: Modules = {}) {
  const cache = new Map<string, Modules>();
  function load(file: string): Modules {
    if (cache.has(file)) return cache.get(file)!;
    const loadedModule = { exports: {} as Modules };
    cache.set(file, loadedModule.exports);
    const filename = fileURLToPath(new URL(`../${file}`, import.meta.url));
    const compiled = ts.transpileModule(readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
    const localRequire = (name: string) => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name === "server-only") return {};
      if (name === "zod" || name === "react/jsx-runtime") return require(name);
      if (name === "./contracts" || name === "./contracts.ts") return load("src/features/practice/contracts.ts");
      if (name === "./drafts" || name === "@/features/practice/drafts") return load("src/features/practice/drafts.ts");
      throw new Error(`Unmocked dependency blocked: ${name}`);
    };
    const execute = new Script(`(function(require, module, exports) {\n${compiled}\n})`, { filename }).runInNewContext({
      Request, Response, URL, Buffer, TextEncoder,
      window: { addEventListener() {}, removeEventListener() {} },
      document: { addEventListener() {}, removeEventListener() {} },
      fetch: () => { throw new Error("Real network access blocked by offline test"); },
      ...globals,
    });
    execute(localRequire, loadedModule, loadedModule.exports);
    return loadedModule.exports;
  }
  return load;
}

function fixture(options: { authenticated?: boolean; detail?: unknown } = {}) {
  const calls = { begin: 0, read: 0, claim: 0, record: 0, worker: 0, configuration: 0, credentials: 0, provider: 0, providerRequests: 0, reconcile: 0 };
  const config = { url: "https://judge.invalid", headers: { "X-Auth-Token": "synthetic-only" }, languageIds: { c: 50, cpp: 54 } };
  const client = {
    auth: { getUser: async () => ({ data: { user: options.authenticated === false ? null : { id: student } }, error: null }) },
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === "practice_submission_details") {
        calls.read++;
        assert.equal(args.p_submission_id, id);
        return { data: options.detail === undefined ? pending : options.detail, error: null };
      }
      if (name === "practice_begin_submission") { calls.begin++; throw new Error("Creation must not occur"); }
      throw new Error(`Unexpected user RPC: ${name}`);
    },
  };
  const mocks: Modules = {
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/supabase/privileged": {
      hasWorkerCredential: () => { calls.credentials++; return true; },
      createWorkerClient: () => { calls.worker++; return { rpc: async (name: string) => {
        if (name === "practice_claim_jobs") calls.claim++;
        if (name === "practice_record_job") calls.record++;
        throw new Error("Worker RPC must not occur");
      } }; },
    },
    "@/lib/judge0/config": { getJudgeConfig: () => { calls.configuration++; return config; } },
    "@/lib/judge0/client": { createJudgeClient: () => {
      calls.provider++;
      return { create: async () => { calls.providerRequests++; throw new Error("Provider request blocked"); }, poll: async () => { calls.providerRequests++; throw new Error("Provider request blocked"); } };
    } },
  };
  const load = sourceLoader(mocks);
  const service = load("src/features/practice/service.ts") as unknown as Service;
  mocks["@/features/practice/service"] = { ...service, reconcileSubmission: async (...args: [string, string]) => { calls.reconcile++; return service.reconcileSubmission(...args); } };
  mocks["@/features/practice/contracts"] = load("src/features/practice/contracts.ts");
  mocks["@/features/practice/data"] = load("src/features/practice/data.ts");
  mocks["@/features/practice/http"] = load("src/features/practice/http.ts");
  return { service, calls, load, config };
}
function noExecution(calls: ReturnType<typeof fixture>["calls"]) {
  for (const key of ["begin", "claim", "record", "worker", "provider", "providerRequests"] as const) assert.equal(calls[key], 0, key);
}
function request(path: string, mode: "sample" | "evaluate" = "evaluate") {
  return new Request(`https://codementor.invalid${path}`, { method: "POST", headers: { Origin: "https://codementor.invalid", "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId: id, language: "c", source, mode, idempotencyKey: "94000000-0000-4000-8000-000000000001" }) });
}
const context = () => ({ params: Promise.resolve({ submissionId: id }) });

test("suspension: valid synthetic configuration cannot enable execution; direct dispatcher performs no side effects", async () => {
  const { service, calls, config } = fixture();
  assert.ok(config.url && config.headers["X-Auth-Token"] && config.languageIds.c !== config.languageIds.cpp);
  assert.equal(service.executionAvailable(), false);
  const result = await service.reconcileSubmission(student, id);
  assert.equal(result?.status, "unavailable");
  assert.match(result!.error, /temporarily suspended/);
  assert.equal(calls.configuration, 0);
  assert.equal(calls.credentials, 0);
  noExecution(calls);
});

test("suspension: actual creation handler rejects authenticated sample/evaluate requests without creation or dispatch", async () => {
  for (const mode of ["sample", "evaluate"] as const) {
    const { load, calls } = fixture();
    const route = load("src/app/api/submissions/route.ts") as unknown as Route;
    const result = await route.POST(request("/api/submissions", mode), context());
    assert.equal(result.status, 503);
    assert.match((await result.json()).error, /temporarily suspended/);
    assert.equal(calls.reconcile, 0);
    noExecution(calls);
  }
});

test("suspension: actual reconciliation handler rejects owned pending and completed work without dispatch", async () => {
  for (const detail of [pending, completed]) {
    const { load, calls } = fixture({ detail });
    const route = load("src/app/api/submissions/[submissionId]/route.ts") as unknown as Route;
    const result = await route.POST(request(`/api/submissions/${id}`), context());
    assert.equal(result.status, 503);
    assert.equal((await result.json()).submission.status, detail.submission.status);
    assert.equal(calls.read, 1);
    assert.equal(calls.reconcile, 0);
    noExecution(calls);
  }
});

test("suspension: actual handlers preserve authentication and origin rejection", async () => {
  for (const file of ["src/app/api/submissions/route.ts", "src/app/api/submissions/[submissionId]/route.ts"]) {
    const { load, calls } = fixture({ authenticated: false });
    const route = load(file) as unknown as Route;
    assert.equal((await route.POST(request(`/api/submissions/${id}`), context())).status, 401);
    const foreignOrigin = request(`/api/submissions/${id}`);
    foreignOrigin.headers.set("Origin", "https://foreign.invalid");
    assert.equal((await route.POST(foreignOrigin, context())).status, 403);
    assert.equal(calls.read, 0);
    noExecution(calls);
  }
});

test("suspension: owned history GET stays readable and foreign/missing history stays 404 (mock ownership RPC)", async () => {
  for (const detail of [pending, completed, null]) {
    const { load, calls } = fixture({ detail });
    const route = load("src/app/api/submissions/[submissionId]/route.ts") as unknown as Route;
    const result = await route.GET(new Request(`https://codementor.invalid/api/submissions/${id}`), context());
    assert.equal(result.status, detail ? 200 : 404);
    if (detail) assert.equal((await result.json()).submission.source_code, source);
    else assert.equal((await route.POST(request(`/api/submissions/${id}`), context())).status, 404);
    assert.equal(calls.reconcile, 0);
    noExecution(calls);
  }
});

test("suspension: actual exercise page preserves authenticated browsing and passes disabled availability to its workspace", async () => {
  const { load, calls } = fixture();
  // A separate offline loader tests page wiring; query filtering itself is
  // exercised by the existing mocked Supabase query-contract tests.
  let reads = 0;
  const workspace = () => null;
  const pageLoad = sourceLoader({
    "next/link": { __esModule: true, default: "a" },
    "next/navigation": { notFound: () => { throw new Error("Unexpected missing exercise"); } },
    "@/features/auth/require-user": { requireUser: async () => ({ id: student }) },
    "@/lib/supabase/server": { createClient: async () => ({ offline: true }) },
    "@/features/practice/data": { retrieveExercise: async (_client: unknown, slug: string, owner: string) => {
      reads++;
      assert.equal(slug, "sum-two-integers"); assert.equal(owner, student);
      return { exercise: { id, title: "Sum two integers", statement: "Public instructions", version: 1, difficulty: "easy" }, languages: [{ language: "c", compile_standard: "C11", cpu_time_limit: 1, memory_limit: 65536 }], examples: [{ input: "public" }], history: [completed.submission] };
    } },
    "@/features/practice/service": load("src/features/practice/service.ts"),
    "@/features/practice/drafts": { retrieveDrafts: async (_client: unknown, exercise: string, owner: string) => {
      assert.equal(exercise, id); assert.equal(owner, student);
      return [{ id, exercise_id: id, language: "c", source_code: "Saved private draft", revision: 1, created_at: "2026-12-05T00:00:00Z", updated_at: "2026-12-05T00:00:00Z" }];
    } },
    "@/features/practice/workspace": { PracticeWorkspace: workspace },
    "@/features/learning/lesson-content": { LessonContent: () => null },
  });
  const { default: page } = pageLoad("src/app/(student)/practice/[exerciseSlug]/page.tsx") as { default: (props: { params: Promise<{ exerciseSlug: string }> }) => Promise<unknown> };
  const tree = elements(await page({ params: Promise.resolve({ exerciseSlug: "sum-two-integers" }) }));
  const practice = tree.find((node) => node.type === workspace)!;
  assert.equal(reads, 1);
  assert.equal(practice.props.available, false);
  assert.deepEqual(practice.props.initialHistory, [completed.submission]);
  assert.equal((practice.props.examples as unknown[]).length, 1);
  assert.equal((practice.props.initialDrafts as { source_code: string }[])[0].source_code, "Saved private draft");
  assert.equal(practice.props.draftLoadError, undefined);
  noExecution(calls);
});

type Element = { type: unknown; props: { children?: unknown; disabled?: boolean; onClick?: () => Promise<void> | void; [key: string]: unknown } };
function elements(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as Element;
  return [element, ...elements(element.props.children)];
}
function text(node: unknown): string {
  if (Array.isArray(node)) return node.map(text).join("");
  if (node && typeof node === "object" && "props" in node) return text((node as Element).props.children);
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}

test("suspension: actual workspace keeps editing/examples/history, disables actions and history selection sends GET only", async () => {
  const state: unknown[] = [];
  let cursor = 0;
  let effects: (() => unknown)[] = [];
  const requests: { url: string; method: string }[] = [];
  const editor = () => null;
  const load = sourceLoader({
    "next/dynamic": { __esModule: true, default: () => editor },
    react: {
      useState: (initial: unknown) => {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], (value: unknown) => { state[index] = typeof value === "function" ? (value as (old: unknown) => unknown)(state[index]) : value; }];
      },
      useRef: (initial: unknown) => { const index = cursor++; if (!(index in state)) state[index] = { current: initial }; return state[index]; },
      useCallback: (callback: unknown) => callback,
      useEffect: (effect: () => unknown) => { effects.push(effect); },
    },
  }, {
    fetch: async (url: string, init?: RequestInit) => { requests.push({ url, method: init?.method ?? "GET" }); return Response.json(pending); },
    setTimeout: () => { throw new Error("Disabled history must not schedule polling"); },
    clearTimeout: () => {},
  });
  const { PracticeWorkspace } = load("src/features/practice/workspace.tsx") as { PracticeWorkspace: (props: Modules) => unknown };
  const render = () => {
    cursor = 0; effects = [];
    const tree = PracticeWorkspace({ exerciseId: id, languages: [{ language: "c", starter_code: source, compile_standard: "C11" }, { language: "cpp", starter_code: source, compile_standard: "C++17" }], examples: [{ id, input: "public sample", expected_output: "public expected", explanation: "Example" }], initialHistory: [pending.submission], available: false });
    for (const effect of effects) effect();
    return elements(tree);
  };
  let tree = render();
  const button = (label: string) => tree.find((node) => node.type === "button" && text(node) === label)!;
  assert.match(tree.map(text).join(""), /temporarily suspended/);
  for (const label of ["Run samples", "Submit for evaluation"]) {
    assert.equal(button(label).props.disabled, true);
    await button(label).props.onClick!(); // Even a programmatic callback sends nothing.
  }
  assert.equal(requests.length, 0);
  assert.ok(tree.some((node) => node.type === editor));
  assert.ok(tree.some((node) => node.type === "select" && !node.props.disabled));
  assert.match(tree.map(text).join(""), /public sample/);
  const history = tree.find((node) => node.type === "button" && text(node).includes("UTC") && text(node).includes("Open"))!;
  assert.equal(history.props.disabled, false);
  await history.props.onClick!();
  tree = render();
  assert.deepEqual(requests, [{ url: `/api/submissions/${id}`, method: "GET" }]);
  assert.equal(button("Check status").props.disabled, true);
  assert.ok(tree.some((node) => node.type === "code" && text(node) === source));
});
