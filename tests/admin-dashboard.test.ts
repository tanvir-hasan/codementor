import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Script } from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { createClient } from "@supabase/supabase-js";
import ts from "typescript";
import * as contracts from "../src/features/admin/contracts.ts";
import type { Database } from "../src/types/database.ts";

// All authentication/storage below are offline dependency doubles. No accounts,
// sessions, database queries, provider requests or browser acceptance are created.
const require = createRequire(import.meta.url);
const id = (n: number) => `99000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const stamp = "2026-12-05T09:00:00.123456+00:00";
const profile = { id: id(1), display_name: null, preferred_language: "c", created_at: stamp };
const directory = { total_count: 1, profiles: [profile], next_cursor: null };
const rows = {
  subjects: [{ id: id(2), title: "Foundations", slug: "foundations", position: 1 }],
  lessons: [{ id: id(3), subject_id: id(2), title: "Values", slug: "values", position: 1, version: 1 }],
  exercises: [{ id: id(4), subject_id: id(2), title: "Sum", slug: "sum", difficulty: "beginner", version: 1 }],
  assessments: [{ id: id(5), subject_id: id(2), title: "Baseline", slug: "baseline", version: 1 }],
};
function load(file: string, mocks: Record<string, unknown>): Record<string, unknown> {
  const code = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const loaded = { exports: {} };
  new Script(`(function(require,module,exports){${code}\n})`, { filename: file }).runInThisContext()((name: string) => {
    if (name === "react/jsx-runtime") return require(name);
    if (Object.hasOwn(mocks, name)) return mocks[name];
    throw new Error(`Unexpected admin dependency: ${name}`);
  }, loaded, loaded.exports);
  return loaded.exports as Record<string, unknown>;
}
function fixture(options: { role?: "active" | "student" | "revoked" | "anonymous" | "malformed"; directory?: unknown; directoryError?: string; count?: number | null; failure?: boolean; content?: unknown[]; contentCount?: number } = {}) {
  let role = options.role ?? "active";
  const calls: { table: string; url: URL; body?: Record<string, unknown>; method?: string }[] = [];
  const sdk = createClient<Database>("https://admin-dashboard.invalid", "offline-public-placeholder", {
    auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      const table = url.pathname.split("/").at(-1)!;
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ table, url, body, method: init?.method });
      if (table === "current_user_is_admin") return Response.json(role === "active" ? true : role === "malformed" ? "true" : false);
      if (table === "admin_profile_directory") return options.directoryError ? Response.json({ code: options.directoryError, message: "PRIVATE DATABASE DETAILS" }, { status: 403 }) : Response.json(options.directory ?? directory);
      if (!(table in rows)) throw new Error(`Unexpected table ${table}`);
      if (options.failure) return Response.json({ message: "PRIVATE DATABASE DETAILS" }, { status: 500 });
      const head = init?.method === "HEAD";
      const data = options.content ?? rows[table as keyof typeof rows];
      const total = head ? options.count === undefined ? 42 : options.count : options.contentCount ?? data.length;
      const headers: Record<string, string> = total === null ? {} : { "content-range": `0-0/${total}` };
      return new Response(head ? null : JSON.stringify(data), { headers: { "content-type": "application/json", ...headers } });
    } },
  });
  const server = { createClient: async () => sdk };
  const authorization = load("src/features/admin/authorization.ts", {
    "server-only": {}, "@/lib/supabase/server": server,
    "@/features/auth/require-user": { requireUser: async () => { if (role === "anonymous") throw new Error("NEXT_REDIRECT"); return { id: id(1) }; } },
  });
  const data = load("src/features/admin/data.ts", { "server-only": {}, "./authorization": authorization, "./contracts": contracts, "@/lib/supabase/server": server }) as {
    getAdminOverview: () => Promise<contracts.Overview>;
    getAdminStudentDirectory: (input?: unknown) => Promise<{ page: contracts.DirectoryPage; input: ReturnType<typeof contracts.parseDirectoryInput> }>;
    getAdminContentOverview: (input?: unknown) => Promise<{ catalogs: contracts.ContentOverview; offsets: Record<contracts.CatalogKey, number> }>;
  };
  return { data, authorization, calls, setRole: (next: typeof role) => { role = next; }, storage: () => calls.filter((c) => c.table !== "current_user_is_admin") };
}
const links = { "next/link": { __esModule: true, default: ({ prefetch, ...props }: { prefetch?: boolean; [key: string]: unknown }) => { void prefetch; return createElement("a", props); } }, "./contracts": contracts };
const component = (file: string, name: string) => load(file, links)[name] as (props: never) => Parameters<typeof renderToStaticMarkup>[0];
const render = (file: string, name: string, props: unknown) => renderToStaticMarkup(component(file, name)(props as never));

for (const role of ["anonymous", "student", "revoked", "malformed"] as const) test(`mocked ${role} caller cannot invoke any admin loader for data`, async () => {
  const f = fixture({ role });
  for (const fn of [f.data.getAdminOverview, f.data.getAdminStudentDirectory, f.data.getAdminContentOverview]) await assert.rejects(fn(), role === "anonymous" ? /NEXT_REDIRECT/ : /Administrator access could not be verified/);
  assert.equal(f.storage().length, 0);
});
test("mocked overview uses exact HEAD counts and the authorized directory total", async () => {
  const f = fixture({ directory: { ...directory, total_count: 73 } });
  assert.deepEqual(await f.data.getAdminOverview(), { subjects: 42, lessons: 42, exercises: 42, assessments: 42, registeredProfiles: 73 });
  for (const call of f.calls.filter((c) => c.method === "HEAD")) {
    assert.equal(call.url.searchParams.get("select"), "id"); assert.equal(call.url.searchParams.get("published"), "eq.true");
  }
  assert.equal(f.calls[0].table, "current_user_is_admin");
});
test("overview query failure or missing exact count is an error, never zero", async () => {
  for (const options of [{ failure: true }, { count: null }]) await assert.rejects(fixture(options).data.getAdminOverview(), { name: "AdminDataError" });
});
test("directory permission revocation between helper and RPC returns generic denial", async () => {
  await assert.rejects(fixture({ directoryError: "42501" }).data.getAdminStudentDirectory(), { name: "AdminAuthorizationError" });
});
test("directory cursor preserves microseconds and uses only accepted RPC parameters", async () => {
  const f = fixture();
  await f.data.getAdminStudentDirectory({ limit: "50", afterCreatedAt: stamp, afterId: id(1) });
  assert.deepEqual(f.storage()[0].body, { p_limit: 50, p_after_created_at: stamp, p_after_id: id(1) });
  const href = contracts.directoryHref(50, { created_at: stamp, id: id(1) });
  assert.equal(new URL(href, "http://localhost").searchParams.get("afterCreatedAt"), stamp);
});
test("invalid cursor/size/identity parameters are rejected before data access", async () => {
  for (const input of [{ limit: "0" }, { limit: "51" }, { limit: ["25", "50"] }, { afterId: id(1) }, { afterCreatedAt: stamp }, { afterCreatedAt: "2026-02-31T00:00:00Z", afterId: id(1) }, { afterCreatedAt: "2026-12-05T00:00:00+05:00", afterId: id(1) }, { afterCreatedAt: "2026-12-05T00:00:00.1234567Z", afterId: id(1) }, { afterCreatedAt: stamp, afterId: "SQL fragment" }, { studentId: id(1) }]) {
    const f = fixture(); await assert.rejects(f.data.getAdminStudentDirectory(input), { name: "AdminInputError" }); assert.equal(f.storage().length, 0);
  }
});
test("directory rejects unexpected private fields, oversized pages and bad continuations", async () => {
  for (const payload of [{ ...directory, profiles: [{ ...profile, email: "PRIVATE@example.invalid" }] }, { ...directory, profiles: Array(26).fill(profile) }, { ...directory, next_cursor: { created_at: stamp, id: id(2) } }, { ...directory, total_count: -1 }]) await assert.rejects(fixture({ directory: payload }).data.getAdminStudentDirectory(), { name: "AdminDataError" });
});
test("stale database cursor errors give a restartable input state", async () => {
  await assert.rejects(fixture({ directoryError: "22023" }).data.getAdminStudentDirectory(), { name: "AdminInputError" });
});
test("all directory profiles are retained without a student/admin filter", async () => {
  const payload = { total_count: 2, profiles: [profile, { ...profile, id: id(2), display_name: "Administrator profile" }], next_cursor: null };
  assert.equal((await fixture({ directory: payload }).data.getAdminStudentDirectory()).page.profiles.length, 2);
});
test("content reads only approved published metadata with stable, bounded queries", async () => {
  const f = fixture(); const result = await f.data.getAdminContentOverview();
  const expected = { subjects: "id,title,slug,position", lessons: "id,subject_id,title,slug,position,version", exercises: "id,subject_id,title,slug,difficulty,version", assessments: "id,subject_id,title,slug,version" };
  for (const c of f.storage()) {
    assert.equal(c.url.searchParams.get("published"), "eq.true"); assert.equal(c.url.searchParams.get("select"), expected[c.table as keyof typeof expected]);
    assert.equal(c.url.searchParams.get("limit"), "25"); assert.match(c.url.searchParams.get("order")!, /id\.asc$/);
  }
  assert.equal(result.catalogs.lessons.rows[0].title, "Values");
});
test("content pagination advances by actual rows when server cap is lower", async () => {
  const result = await fixture({ contentCount: 30 }).data.getAdminContentOverview({ subjects: "2" });
  assert.equal(result.catalogs.subjects.next, 3);
  const url = new URL(contracts.contentHref(result.offsets, "subjects", 3), "http://localhost");
  assert.equal(url.searchParams.get("subjects"), "3");
});
test("content failures, missing pages and private projections are errors", async () => {
  for (const options of [{ failure: true }, { content: [], contentCount: 1 }, { content: [{ ...rows.subjects[0], body_markdown: "PRIVATE" }] }]) await assert.rejects(fixture(options).data.getAdminContentOverview(), { name: "AdminDataError" });
});
test("content rejects arbitrary filters and malformed offsets before storage", async () => {
  for (const input of [{ subjects: "-1" }, { lessons: "1000001" }, { exercises: ["0", "1"] }, { sort: "private" }]) {
    const f = fixture(); await assert.rejects(f.data.getAdminContentOverview(input), { name: "AdminInputError" }); assert.equal(f.storage().length, 0);
  }
});
test("direct loader checks observe subsequent membership revocation", async () => {
  const f = fixture(); await f.data.getAdminOverview(); f.setRole("revoked"); const before = f.storage().length;
  await assert.rejects(f.data.getAdminStudentDirectory(), { name: "AdminAuthorizationError" }); assert.equal(f.storage().length, before);
});
test("overview and directory render real counts and approved fields only", () => {
  const overview = render("src/features/admin/overview.tsx", "AdminOverview", { data: { subjects: 2, lessons: 8, exercises: 8, assessments: 2, registeredProfiles: 73 } });
  assert.match(overview, />73</); assert.match(overview, /Published subjects/); assert.match(overview, /href="\/admin\/students"/);
  const html = render("src/features/admin/student-directory.tsx", "StudentDirectory", { page: { ...directory, profiles: [{ ...profile, display_name: "<script>unsafe</script>" }] }, input: { limit: 25, cursor: null } });
  assert.match(html, /Registered Users/); assert.match(html, /&lt;script&gt;/); assert.match(html, /Registered \(UTC\)/);
  assert.doesNotMatch(html, /<script>|PRIVATE@example|comparison_receipt|source_code/);
});
test("empty directory and error/denial states remain distinct and generic", () => {
  const html = render("src/features/admin/student-directory.tsx", "StudentDirectory", { page: { total_count: 0, profiles: [], next_cursor: null }, input: { limit: 25, cursor: null } });
  assert.match(html, /No registered profiles/);
  const f = fixture(); const feedback = load("src/features/admin/feedback.tsx", { ...links, "./authorization": f.authorization });
  const fail = feedback.adminFailure as (e: unknown) => Parameters<typeof renderToStaticMarkup>[0];
  const error = renderToStaticMarkup(fail(new contracts.AdminDataError())); assert.match(error, /Administration data unavailable/); assert.doesNotMatch(error, /No registered profiles/);
  const AuthError = f.authorization.AdminAuthorizationError as new () => Error;
  assert.match(renderToStaticMarkup(fail(new AuthError())), /Administrator access unavailable/);
  assert.throws(() => fail(new Error("NEXT_REDIRECT")), /NEXT_REDIRECT/);
});
test("content empty states and bounded navigation render without invented records", async () => {
  const result = await fixture({ content: [], contentCount: 0 }).data.getAdminContentOverview();
  const html = render("src/features/admin/content-overview.tsx", "ContentOverview", result);
  assert.match(html, /No published subjects/); assert.match(html, /No published assessments/); assert.doesNotMatch(html, /PRIVATE/);
});
test("actual admin pages call protected loaders, deny direct access and preserve redirects", async () => {
  for (const [path, name] of [["page.tsx", "getAdminOverview"], ["students/page.tsx", "getAdminStudentDirectory"], ["content/page.tsx", "getAdminContentOverview"]]) {
    const f = fixture({ role: "student" });
    const feedback = load("src/features/admin/feedback.tsx", { ...links, "./authorization": f.authorization });
    const mocks = { "@/features/admin/data": f.data, "@/features/admin/feedback": feedback, "@/features/admin/overview": { AdminOverview: () => null }, "@/features/admin/student-directory": { StudentDirectory: () => null }, "@/features/admin/content-overview": { ContentOverview: () => null } };
    const page = load(`src/app/(admin)/admin/${path}`, mocks).default as (p: unknown) => Promise<Parameters<typeof renderToStaticMarkup>[0]>;
    assert.match(renderToStaticMarkup(await page({ searchParams: Promise.resolve({}) })), /Administrator access unavailable/);
    assert.equal(f.storage().length, 0); assert.ok(name in f.data);
    f.setRole("anonymous"); await assert.rejects(page({ searchParams: Promise.resolve({}) }), /NEXT_REDIRECT/);
    f.setRole("active"); await page({ searchParams: Promise.resolve({}) }); assert.ok(f.storage().length > 0);
  }
});
test("admin layout has its own guard and does not render protected children on denial", async () => {
  const f = fixture({ role: "student" });
  const feedback = load("src/features/admin/feedback.tsx", { ...links, "./authorization": f.authorization });
  const layout = load("src/app/(admin)/admin/layout.tsx", { "@/features/admin/authorization": f.authorization, "@/features/admin/feedback": feedback, "@/components/admin/admin-navigation": { AdminNavigation: () => null }, "@/components/admin/admin-header": { AdminHeader: () => null } }).default as (p: unknown) => Promise<Parameters<typeof renderToStaticMarkup>[0]>;
  const html = renderToStaticMarkup(await layout({ children: "PRIVATE CHILD" }));
  assert.match(html, /Administrator access unavailable/); assert.doesNotMatch(html, /PRIVATE CHILD/);
  f.setRole("active"); assert.match(renderToStaticMarkup(await layout({ children: "Authorized content" })), /Skip to administration content/);
});
test("admin navigation marks each implemented route active and has no management links", () => {
  for (const path of ["/admin", "/admin/students", "/admin/content"]) {
    const nav = load("src/components/admin/admin-navigation.tsx", { ...links, "next/navigation": { usePathname: () => path }, "@/components/icon": { Icon: () => null } }).AdminNavigation as () => Parameters<typeof renderToStaticMarkup>[0];
    const html = renderToStaticMarkup(nav()); assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1); assert.match(html, /Administration navigation/); assert.doesNotMatch(html, /\/admin\/settings|\/admin\/memberships/);
  }
});
test("admin routing is added without coupling student navigation or loaders to admin reads", () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.match(read("src/proxy.ts"), /"\/admin\/:path\*"/); assert.match(read("src/lib/supabase/proxy.ts"), /"\/admin"/);
  assert.doesNotMatch(read("src/components/platform-navigation.tsx"), /\/admin/);
  assert.doesNotMatch(read("src/features/admin/data.ts"), /features\/analytics|createWorkerClient|\.insert\(|\.update\(|\.delete\(|practice_claim_jobs|practice_begin_submission/);
});
