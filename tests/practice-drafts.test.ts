import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Script } from "node:vm";
import ts from "typescript";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.ts";
import { deleteDraftInput, draftInput, draftView, retrieveDrafts, saveDraft, deleteDraft } from "../src/features/practice/drafts.ts";
import { draftBodyLimit, readDraftJson } from "../src/features/practice/draft-http.ts";
import * as practiceContracts from "../src/features/practice/contracts.ts";

const exercise = "70000000-0000-4000-8000-000000000001";
const student = "93000000-0000-4000-8000-000000000001";
const foreign = "93000000-0000-4000-8000-000000000002";
const id = "94000000-0000-4000-8000-000000000001";
const saved = { id, exercise_id: exercise, language: "c", source_code: "draft only", revision: 1, created_at: "2026-12-05T00:00:00Z", updated_at: "2026-12-05T00:00:00Z" };
const require = createRequire(import.meta.url);
type Modules = Record<string, unknown>;
function loader(mocks: Modules, globals: Modules = {}) {
  return (file: string): Modules => {
    const filename = new URL(`../${file}`, import.meta.url);
    const code = ts.transpileModule(readFileSync(filename, "utf8"), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
    const loadedModule = { exports: {} };
    new Script(`(function(require,module,exports){${code}\n})`).runInNewContext({
      Request, Response, URL, Buffer, TextEncoder,
      fetch: () => { throw new Error("Unexpected network request"); },
      ...globals,
    })((name: string) => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name === "zod" || name === "react/jsx-runtime") return require(name);
      throw new Error(`Unmocked dependency: ${name}`);
    }, loadedModule, loadedModule.exports);
    return loadedModule.exports;
  };
}
function mockClient(handler: (url: URL, body: Record<string, unknown> | undefined) => unknown, status = 200) {
  return createClient<Database>("https://drafts.invalid", "test-only", { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async (input, init) => Response.json(handler(new URL(String(input)), init?.body ? JSON.parse(String(init.body)) : undefined), { status }) } });
}

test("draft save/update/delete use only draft RPCs, exact identity and revision, never submissions or jobs", async () => {
  const calls: { path: string; body: Record<string, unknown> | undefined }[] = [];
  const client = mockClient((url, body) => { calls.push({ path: url.pathname, body }); return url.pathname.endsWith("practice_delete_draft") ? true : saved; });
  await saveDraft(client, exercise, { language: "c", source: saved.source_code, revision: 0, draftId: null });
  await saveDraft(client, exercise, { language: "c", source: "updated", revision: 1, draftId: id });
  await deleteDraft(client, exercise, { language: "c", revision: 2, draftId: id });
  assert.deepEqual(calls.map((call) => call.path), ["/rest/v1/rpc/practice_save_draft", "/rest/v1/rpc/practice_save_draft", "/rest/v1/rpc/practice_delete_draft"]);
  assert.deepEqual(calls[0].body, { p_exercise_id: exercise, p_language: "c", p_source_code: "draft only", p_revision: 0, p_draft_id: null });
  assert.equal(calls[1].body?.p_draft_id, id);
  assert.equal(calls[2].body?.p_revision, 2);
  assert.ok(calls.every((call) => !Object.hasOwn(call.body!, "student_id")));
});
test("reopening retrieves only this student's exercise drafts, preserving source bytes and language", async () => {
  const client = mockClient((url) => {
    assert.equal(url.pathname, "/rest/v1/practice_drafts");
    assert.equal(url.searchParams.get("student_id"), `eq.${student}`);
    assert.equal(url.searchParams.get("exercise_id"), `eq.${exercise}`);
    assert.equal(url.searchParams.get("order"), "updated_at.desc");
    return [{ ...saved, source_code: "\tcode\r\n", student_id: foreign }];
  });
  const result = await retrieveDrafts(client, exercise, student);
  assert.equal(result[0].source_code, "\tcode\r\n");
  assert.equal(result[0].language, "c");
  assert.equal(Object.hasOwn(result[0], "student_id"), false);
});
test("draft inputs reject forged owners/IDs, unsupported language and UTF-8 overflow; empty drafts are valid", async () => {
  const input = { language: "c", source: "", revision: 0, draftId: null };
  assert.ok(draftInput.safeParse(input).success);
  for (const extra of [{ studentId: foreign }, { student_id: foreign }, { exerciseId: exercise }, { marks: 100 }]) assert.equal(draftInput.safeParse({ ...input, ...extra }).success, false);
  assert.equal(draftInput.safeParse({ ...input, language: "python" }).success, false);
  assert.equal(draftInput.safeParse({ ...input, source: "😀".repeat(8193) }).success, false);
  const client = mockClient(() => assert.fail("Invalid input must not reach storage"));
  await assert.rejects(saveDraft(client, exercise, { ...input, studentId: foreign }));
});
test("draft read failures are not treated as an empty saved state", async () => {
  await assert.rejects(retrieveDrafts(mockClient(() => ({ code: "42P01" }), 404), exercise, student), /could not be loaded/);
});

type Route = (r: Request, c: { params: Promise<{ exerciseId: string }> }) => Promise<Response>;
function routes(authenticated = true, code?: string) {
  const calls: string[] = [];
  const saves: unknown[] = [];
  const deletions: unknown[] = [];
  const load = loader({
    "@/features/practice/http": {
      authenticatedClient: async () => authenticated ? { client: {}, user: { id: student } } : null,
      sameOrigin: (r: Request) => r.headers.get("origin") === new URL(r.url).origin,
      json: (body: unknown, status = 200) => Response.json(body, { status }),
    },
    "@/features/practice/draft-http": { readDraftJson },
    "@/features/practice/drafts": {
      draftInput, draftView,
      deleteDraftInput,
      retrieveDrafts: async (_client: unknown, e: string, owner: string) => { assert.equal(owner, student); assert.equal(e, exercise); calls.push("read"); return [saved]; },
      saveDraft: async (_client: unknown, _exercise: string, input: unknown) => { calls.push("save"); saves.push(input); return { data: saved, error: code ? { code } : null }; },
      deleteDraft: async (_client: unknown, _exercise: string, input: unknown) => { calls.push("delete"); deletions.push(input); return { data: true, error: null }; },
    },
  });
  return { handlers: load("src/app/api/practice-drafts/[exerciseId]/route.ts") as Record<string, Route>, calls, saves, deletions };
}
const context = { params: Promise.resolve({ exerciseId: exercise }) };
function request(method: string, body?: unknown, origin = "https://app.invalid") {
  return new Request(`https://app.invalid/api/practice-drafts/${exercise}`, { method, headers: { Origin: origin, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
function rawRequest(body: string) {
  return new Request(`https://app.invalid/api/practice-drafts/${exercise}`, { method: "PUT", headers: { Origin: "https://app.invalid", "Content-Type": "application/json" }, body });
}
test("draft parser and handler accept a full 32-KiB source with worst-case JSON escapes", async () => {
  const body = '{"language":"c","source":"' + "\\u0061".repeat(32768) + '","revision":0,"draftId":null}';
  assert.ok(Buffer.byteLength(body) > 65536);
  assert.ok(Buffer.byteLength(body) < draftBodyLimit);
  const { handlers, saves } = routes();
  assert.equal((await handlers.PUT(rawRequest(body), context)).status, 200);
  assert.equal((saves[0] as { source: string }).source, "a".repeat(32768));
  // Submission admission retains its original parser and 64-KiB ceiling.
  const shared = loader({ "server-only": {}, "@/lib/supabase/server": {} })("src/features/practice/http.ts") as { readSubmissionJson: (r: Request) => Promise<unknown> };
  await assert.rejects(shared.readSubmissionJson(rawRequest(body)), /Request too large/);
});
test("draft body cap accepts its exact boundary and rejects one extra byte before storage", async () => {
  const json = JSON.stringify({ language: "cpp", source: "", revision: 0, draftId: null });
  const boundary = json + " ".repeat(draftBodyLimit - Buffer.byteLength(json));
  const accepted = routes();
  assert.equal((await accepted.handlers.PUT(rawRequest(boundary), context)).status, 200);
  assert.deepEqual(accepted.calls, ["save"]);
  const rejected = routes();
  assert.equal((await rejected.handlers.PUT(rawRequest(boundary + " "), context)).status, 400);
  assert.deepEqual(rejected.calls, []);
});
test("larger draft transport allowance does not relax decoded source validation", async () => {
  const { handlers, calls } = routes();
  assert.equal((await handlers.PUT(request("PUT", { language: "c", source: "a".repeat(32769), revision: 0, draftId: null }), context)).status, 400);
  assert.deepEqual(calls, []);
});
test("draft parser counts streamed bytes rather than trusting Content-Length", async () => {
  const body = new ReadableStream<Uint8Array>({ start(controller) {
    controller.enqueue(new TextEncoder().encode(" ".repeat(draftBodyLimit)));
    controller.enqueue(new Uint8Array([32]));
    controller.close();
  } });
  const streamed = new Request("https://app.invalid", { method: "PUT", headers: { "Content-Type": "application/json", "Content-Length": "1" }, body, duplex: "half" } as RequestInit);
  await assert.rejects(readDraftJson(streamed), /Draft request too large/);
});
test("terminal PostgreSQL integer revision can be deleted but cannot overflow through saving", async () => {
  const input = { language: "c", revision: 2147483647, draftId: id };
  assert.ok(deleteDraftInput.safeParse(input).success);
  for (const revision of [0, -1, 2147483648, 1.5]) assert.equal(deleteDraftInput.safeParse({ ...input, revision }).success, false);
  assert.equal(draftInput.safeParse({ ...input, source: "code" }).success, false);
  const { handlers, deletions } = routes();
  assert.equal((await handlers.DELETE(request("DELETE", input), context)).status, 200);
  assert.deepEqual(deletions, [input]);
  const client = mockClient((url, body) => { assert.equal(url.pathname, "/rest/v1/rpc/practice_delete_draft"); assert.equal(body?.p_revision, 2147483647); assert.equal(body?.p_draft_id, id); return true; });
  assert.equal((await deleteDraft(client, exercise, input)).data, true);
});
test("draft handlers authenticate before storage, reject forged ownership and require same-origin mutations", async () => {
  const unauth = routes(false);
  assert.equal((await unauth.handlers.GET(request("GET"), context)).status, 401);
  assert.equal((await unauth.handlers.PUT(request("PUT", {}), context)).status, 401);
  assert.equal((await unauth.handlers.DELETE(request("DELETE", {}), context)).status, 401);
  assert.deepEqual(unauth.calls, []);
  const auth = routes();
  assert.equal((await auth.handlers.PUT(request("PUT", {}, "https://foreign.invalid"), context)).status, 403);
  assert.equal((await auth.handlers.PUT(request("PUT", { language: "c", source: "code", revision: 0, draftId: null, studentId: foreign }), context)).status, 400);
  assert.deepEqual(auth.calls, []);
});
test("authenticated draft handlers save, reopen and delete without submission or execution dispatch", async () => {
  const { handlers, calls } = routes();
  assert.equal((await handlers.PUT(request("PUT", { language: "c", source: "draft only", revision: 0, draftId: null }), context)).status, 200);
  const read = await handlers.GET(request("GET"), context);
  assert.deepEqual((await read.json()).drafts, [saved]);
  assert.equal((await handlers.DELETE(request("DELETE", { language: "c", revision: 1, draftId: id }), context)).status, 200);
  assert.deepEqual(calls, ["save", "read", "delete"]);
});
test("stale draft revision returns conflict rather than silently overwriting another tab", async () => {
  const { handlers } = routes(true, "40001");
  assert.equal((await handlers.PUT(request("PUT", { language: "c", source: "old", revision: 1, draftId: id }), context)).status, 409);
});

test("draft migration scopes RLS, denies direct writes and leaves suspension/assessment definitions alone (static only)", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261205000100_practice_drafts.sql", import.meta.url), "utf8");
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /using \(student_id=\(select auth.uid\(\)\)\)/);
  assert.match(sql, /revoke all on public.practice_drafts from public,anon,authenticated,service_role/);
  assert.match(sql, /set search_path=''/);
  assert.match(sql, /saved.id is distinct from p_draft_id/);
  assert.doesNotMatch(sql, /practice_begin_submission|practice_claim_jobs|execution_jobs|assessment_/);
  assert.doesNotMatch(sql, /grant (insert|update|delete|all)/i);
});

type ElementNode = { type: unknown; props: { children?: unknown; [key: string]: unknown } };
function elements(node: unknown): ElementNode[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as ElementNode;
  return [element, ...elements(element.props.children)];
}
function text(node: unknown): string {
  if (Array.isArray(node)) return node.map(text).join("");
  if (node && typeof node === "object" && "props" in node) return text((node as ElementNode).props.children);
  return typeof node === "string" ? node : "";
}
function workspaceFixture(initialDrafts: unknown[] = [], fail = false, draftLoadError?: string) {
  const state: unknown[] = []; let cursor = 0;
  const requests: { url: string; method: string; body: Record<string, unknown> }[] = [];
  const handlers: Record<string, (event: unknown) => void> = {};
  const editor = () => null;
  const load = loader({
    "next/dynamic": { __esModule: true, default: () => editor },
    "./contracts": practiceContracts, "./drafts": { draftView },
    react: {
      useState: (initial: unknown) => { const i = cursor++; if (!(i in state)) state[i] = initial; return [state[i], (v: unknown) => { state[i] = typeof v === "function" ? v(state[i]) : v; }]; },
      useRef: (initial: unknown) => { const i = cursor++; if (!(i in state)) state[i] = { current: initial }; return state[i]; },
      useCallback: (fn: unknown) => fn, useEffect: (fn: () => unknown) => fn(),
    },
  }, {
    window: { confirm: () => true, addEventListener: (name: string, fn: (e: unknown) => void) => { handlers[name] = fn; }, removeEventListener() {} },
    document: { addEventListener() {}, removeEventListener() {} },
    fetch: async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)); requests.push({ url, method: init.method!, body });
      if (fail) return Response.json({ error: "Storage unavailable" }, { status: 503 });
      return Response.json(init.method === "DELETE" ? { deleted: true } : { draft: { ...saved, source_code: body.source, revision: Number(body.revision) + 1 } });
    },
  });
  const { PracticeWorkspace } = load("src/features/practice/workspace.tsx") as { PracticeWorkspace: (props: Modules) => unknown };
  const render = () => { cursor = 0; return elements(PracticeWorkspace({ exerciseId: exercise, languages: [{ language: "c", starter_code: "starter", compile_standard: "C11" }, { language: "cpp", starter_code: "cpp starter", compile_standard: "C++17" }], examples: [], initialHistory: [], initialDrafts, draftLoadError, available: false })); };
  return { render, requests, editor, handlers };
}
async function click(tree: ElementNode[], label: string) {
  const node = tree.find((item) => item.type === "button" && text(item) === label)!;
  assert.ok(node, `Missing ${label}`); assert.equal(Boolean(node.props.disabled), false);
  await (node.props.onClick as () => Promise<void>)();
}
test("workspace saves and restores a draft, updates/deletes it, keeps editor code and never runs execution", async () => {
  const ui = workspaceFixture(); let tree = ui.render();
  (tree.find((item) => item.type === ui.editor)!.props.onChange as (s: string) => void)("my answer");
  tree = ui.render();
  let warned = false; ui.handlers.beforeunload({ preventDefault: () => { warned = true; } }); assert.ok(warned);
  await click(tree, "Save Draft"); tree = ui.render();
  assert.match(tree.map(text).join(""), /Draft saved/);
  assert.deepEqual(ui.requests[0], { url: `/api/practice-drafts/${exercise}`, method: "PUT", body: { language: "c", revision: 0, draftId: null, source: "my answer" } });
  warned = false; ui.handlers.beforeunload({ preventDefault: () => { warned = true; } }); assert.equal(warned, false);
  const reopened = workspaceFixture([{ ...saved, source_code: "my answer" }]);
  let reopenedTree = reopened.render();
  assert.equal(reopenedTree.find((item) => item.type === reopened.editor)!.props.value, "my answer");
  (reopenedTree.find((item) => item.type === reopened.editor)!.props.onChange as (s: string) => void)("revised answer");
  reopenedTree = reopened.render(); await click(reopenedTree, "Save Draft"); reopenedTree = reopened.render();
  assert.equal(reopened.requests[0].body.draftId, id); assert.equal(reopened.requests[0].body.revision, 1);
  await click(reopenedTree, "Delete saved draft"); reopenedTree = reopened.render();
  assert.equal(reopenedTree.find((item) => item.type === reopened.editor)!.props.value, "revised answer");
  assert.match(reopenedTree.map(text).join(""), /Saved draft deleted/);
  assert.ok(reopened.requests.every((r) => r.url === `/api/practice-drafts/${exercise}`));
  assert.ok(reopenedTree.filter((item) => item.type === "button" && ["Run samples", "Submit for evaluation"].includes(text(item))).every((item) => item.props.disabled));
});
test("failed draft saving preserves edited code and unsaved warning", async () => {
  const ui = workspaceFixture([], true); let tree = ui.render();
  (tree.find((item) => item.type === ui.editor)!.props.onChange as (s: string) => void)("keep this");
  tree = ui.render(); await click(tree, "Save Draft"); tree = ui.render();
  assert.equal(tree.find((item) => item.type === ui.editor)!.props.value, "keep this");
  assert.match(tree.map(text).join(""), /Storage unavailable/);
  let warned = false; ui.handlers.beforeunload({ preventDefault: () => { warned = true; } }); assert.ok(warned);
});
test("missing draft storage disables persistence without hiding the editor/history or enabling execution", () => {
  const ui = workspaceFixture([], false, "Saved drafts could not be loaded");
  const tree = ui.render();
  assert.ok(tree.some((node) => node.type === ui.editor));
  assert.match(tree.map(text).join(""), /Your recent submissions/);
  assert.match(tree.map(text).join(""), /Saved drafts could not be loaded/);
  for (const label of ["Save Draft", "Delete saved draft", "Run samples", "Submit for evaluation"]) assert.equal(tree.find((node) => node.type === "button" && text(node) === label)!.props.disabled, true);
  assert.equal(ui.requests.length, 0);
});
test("switching languages restores each saved draft and keeps unsaved edits separate", () => {
  const ui = workspaceFixture([saved, { ...saved, language: "cpp", source_code: "saved cpp" }]);
  let tree = ui.render();
  (tree.find((node) => node.type === ui.editor)!.props.onChange as (s: string) => void)("unsaved c");
  (tree.find((node) => node.type === "select")!.props.onChange as (e: unknown) => void)({ target: { value: "cpp" } });
  tree = ui.render();
  assert.equal(tree.find((node) => node.type === ui.editor)!.props.value, "saved cpp");
  assert.match(tree.map(text).join(""), /Another language has unsaved edits/);
  (tree.find((node) => node.type === "select")!.props.onChange as (e: unknown) => void)({ target: { value: "c" } });
  tree = ui.render();
  assert.equal(tree.find((node) => node.type === ui.editor)!.props.value, "unsaved c");
  assert.equal(ui.requests.length, 0);
});
