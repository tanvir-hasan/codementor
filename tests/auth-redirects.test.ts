import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Script } from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
type Options = { member?: unknown; rpcError?: boolean; rpcThrows?: boolean; signError?: boolean; signThrows?: boolean; configured?: boolean; claims?: boolean; claimsError?: boolean };
function fixture(options: Options = {}) {
  const calls = { signIn: 0, rpc: 0, signOut: 0, revalidate: 0 };
  const client = {
    auth: {
      signInWithPassword: async () => {
        calls.signIn++;
        if (options.signThrows) throw new Error("private provider details");
        return { error: options.signError ? { status: 400 } : null };
      },
      signUp: async () => ({ data: { session: {} }, error: null }),
      signOut: async (input: unknown) => { calls.signOut++; assert.equal(JSON.stringify(input), '{"scope":"local"}'); return { error: null }; },
      getClaims: async () => ({ data: { claims: options.claims === false ? null : { sub: "verified-user" } }, error: options.claimsError ? {} : null }),
    },
    rpc: async (...args: unknown[]) => {
      calls.rpc++; assert.deepEqual(args, ["current_user_is_admin"]);
      assert.equal(calls.signIn, 1, "membership lookup follows successful password authentication");
      if (options.rpcThrows) throw new Error("private database details");
      return { data: options.member, error: options.rpcError ? {} : null };
    },
  };
  const response = (url?: URL) => ({ headers: new Headers(url ? { location: url.href } : {}), cookies: { getAll: () => [], set: () => {} }, status: url ? 307 : 200 });
  const mocks: Record<string, unknown> = {
    "server-only": {},
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/supabase/config": { getSupabaseConfig: () => options.configured === false ? null : { url: "http://127.0.0.1:54421", key: "offline-public-placeholder" } },
    "./config": { getSupabaseConfig: () => options.configured === false ? null : { url: "http://127.0.0.1:54421", key: "offline-public-placeholder" } },
    "@supabase/ssr": { createServerClient: () => client },
    "next/cache": { revalidatePath: () => { calls.revalidate++; } },
    "next/navigation": { redirect: (path: string) => { throw new Error(`NEXT_REDIRECT:${path}`); } },
    "next/server": { NextResponse: { next: () => response(), redirect: (url: URL) => response(url) } },
  };
  function load(file: string): Record<string, unknown> {
    const code = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const loaded = { exports: {} as Record<string, unknown> };
    new Script(`(function(require,module,exports){${code}\n})`, { filename: file }).runInThisContext()((name: string) => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name === "zod") return require(name);
      if (name === "./validation") return load("src/features/auth/validation.ts");
      if (name === "./login-destination") return load("src/features/auth/login-destination.ts");
      throw new Error(`Unmocked import: ${name}`);
    }, loaded, loaded.exports);
    return loaded.exports;
  }
  const actions = load("src/features/auth/actions.ts") as {
    signIn: (state: object, form: FormData) => Promise<{ error?: string }>;
    signUp: (state: object, form: FormData) => Promise<unknown>;
    signOut: () => Promise<unknown>;
  };
  const updateSession = load("src/lib/supabase/proxy.ts").updateSession as (request: unknown) => Promise<ReturnType<typeof response>>;
  const visit = (path: string) => { const url = new URL(path, "http://localhost:3000"); return updateSession({ url: url.href, nextUrl: url, cookies: { getAll: () => [], set: () => {} } }); };
  return { actions, calls, visit };
}
function form(extra: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ email: "existing@example.com", password: "valid password", ...extra })) data.set(key, value);
  return data;
}

test("mocked authenticated administrator sign-in selects admin via current-caller RPC", async () => {
  const f = fixture({ member: true });
  await assert.rejects(f.actions.signIn({}, form()), { message: "NEXT_REDIRECT:/admin" });
  assert.equal(f.calls.rpc, 1); assert.equal(f.calls.revalidate, 1);
});
test("mocked ordinary or revoked student sign-in retains dashboard destination", async () => {
  await assert.rejects(fixture({ member: false }).actions.signIn({}, form()), { message: "NEXT_REDIRECT:/dashboard" });
});
test("malformed membership responses cannot select administrator destination", async () => {
  for (const member of [undefined, null, "true", 1, {}, [true]]) {
    await assert.rejects(fixture({ member }).actions.signIn({}, form()), { message: "NEXT_REDIRECT:/dashboard" });
  }
});
test("membership errors and transport failures preserve student login without elevation", async () => {
  for (const options of [{ member: true, rpcError: true }, { rpcThrows: true }]) {
    await assert.rejects(fixture(options).actions.signIn({}, form()), { message: "NEXT_REDIRECT:/dashboard" });
  }
});
test("failed authentication never performs administrator lookup or redirects", async () => {
  for (const options of [{ signError: true }, { signThrows: true }, { configured: false }]) {
    const f = fixture(options); assert.ok((await f.actions.signIn({}, form())).error); assert.equal(f.calls.rpc, 0);
  }
  const f = fixture(); assert.ok((await f.actions.signIn({}, form({ email: "invalid" }))).error); assert.equal(f.calls.signIn, 0);
});
test("return URL and forged role fields never override fixed server-selected destinations", async () => {
  for (const member of [true, false]) for (const next of ["https://evil.invalid", "//evil.invalid", "/\\evil.invalid", "/admin/content", "/sign-in", "/auth/confirm?token_hash=inert"]) {
    await assert.rejects(fixture({ member }).actions.signIn({}, form({ next, redirectTo: next, role: "admin", is_admin: "true" })), { message: `NEXT_REDIRECT:${member ? "/admin" : "/dashboard"}` });
  }
});
test("successful signup still targets dashboard without administrator lookup", async () => {
  const f = fixture({ member: true });
  await assert.rejects(f.actions.signUp({}, form({ confirmPassword: "valid password" })), { message: "NEXT_REDIRECT:/dashboard" });
  assert.equal(f.calls.rpc, 0);
});
test("normal sign-out retains local scope and fixed sign-in destination", async () => {
  const f = fixture(); await assert.rejects(f.actions.signOut(), { message: "NEXT_REDIRECT:/sign-in?notice=signed-out" });
  assert.equal(f.calls.signOut, 1); assert.equal(f.calls.rpc, 0);
});
test("anonymous protected admin URLs redirect only to same-origin sign-in", async () => {
  for (const path of ["/admin", "/admin/students", "/admin/content?next=https://evil.invalid"]) {
    const f = fixture({ claims: false }); const result = await f.visit(path);
    assert.equal(result.status, 307); assert.equal(result.headers.get("location"), "http://localhost:3000/sign-in"); assert.equal(f.calls.rpc, 0);
  }
});
test("proxy retains session-only handling, leaving student denial and admin authorization to guards", async () => {
  for (const member of [true, false]) for (const path of ["/admin", "/admin/students", "/admin/content", "/dashboard"]) {
    const f = fixture({ member }); const result = await f.visit(path);
    assert.equal(result.status, 200); assert.equal(result.headers.get("location"), null); assert.equal(result.headers.get("cache-control"), "private, no-store");
  }
});
