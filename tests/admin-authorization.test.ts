import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Script } from "node:vm";
import ts from "typescript";

function fixture(options: { user?: boolean; authError?: boolean; authThrows?: boolean; result?: unknown; rpcError?: boolean; rpcThrows?: boolean; clientThrows?: boolean } = {}) {
  const user = { id: "98000000-0000-4000-8000-000000000001", user_metadata: { role: "admin", is_admin: true } };
  const calls = { auth: 0, rpc: 0, clients: 0 };
  let result = options.result;
  const client = {
    auth: { getUser: async () => {
      calls.auth++;
      if (options.authThrows) throw new Error("private auth details");
      return { data: { user: options.user === false ? null : user }, error: options.authError ? {} : null };
    } },
    rpc: async (...args: unknown[]) => {
      calls.rpc++;
      assert.deepEqual(args, ["current_user_is_admin"]);
      if (options.rpcThrows) throw new Error("private database details");
      return { data: result, error: options.rpcError ? { message: "private database details" } : null };
    },
  };
  const mocks: Record<string, unknown> = {
    "server-only": {},
    react: { cache: (fn: unknown) => fn },
    "next/navigation": { redirect: () => { throw new Error("Sign-in required"); } },
    "@/lib/supabase/config": { getSupabaseConfig: () => ({ url: "https://admin.invalid", key: "offline-public-placeholder" }) },
    "@/lib/supabase/server": { createClient: async () => {
      calls.clients++;
      if (options.clientThrows && calls.clients > 1) throw new Error("private configuration details");
      return client;
    } },
  };
  function load(file: string): Record<string, unknown> {
    const filename = fileURLToPath(new URL(`../${file}`, import.meta.url));
    const code = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const loaded = { exports: {} as Record<string, unknown> };
    const localRequire = (name: string) => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name === "@/features/auth/require-user") return load("src/features/auth/require-user.ts");
      throw new Error(`Unmocked import: ${name}`);
    };
    new Script(`(function(require,module,exports){${code}\n})`, { filename }).runInThisContext()(localRequire, loaded, loaded.exports);
    return loaded.exports;
  }
  const { requireAdmin } = load("src/features/admin/authorization.ts") as { requireAdmin: () => Promise<typeof user> };
  return { requireAdmin, calls, user, setResult: (value: unknown) => { result = value; } };
}

test("active administrator uses verified Auth and a no-argument membership RPC", async () => {
  const f = fixture({ result: true });
  assert.equal(await f.requireAdmin(), f.user);
  assert.equal(f.calls.auth, 1); assert.equal(f.calls.rpc, 1);
});
test("student metadata cannot grant administrator access", async () => {
  const f = fixture({ result: false });
  await assert.rejects(f.requireAdmin(), { name: "AdminAuthorizationError" });
});
test("revoked membership is denied", async () => {
  await assert.rejects(fixture({ result: false }).requireAdmin(), /Administrator access could not be verified/);
});
test("unauthenticated users are rejected before membership lookup", async () => {
  const f = fixture({ user: false, result: true });
  await assert.rejects(f.requireAdmin(), /Sign-in required/); assert.equal(f.calls.rpc, 0);
});
test("invalid Auth results are rejected before membership lookup", async () => {
  const f = fixture({ authError: true, result: true });
  await assert.rejects(f.requireAdmin(), /Sign-in required/); assert.equal(f.calls.rpc, 0);
});
test("Auth network failure cannot authorize an administrator", async () => {
  const f = fixture({ authThrows: true, result: true });
  await assert.rejects(f.requireAdmin(), /Sign-in required/); assert.equal(f.calls.rpc, 0);
});
test("membership query error fails closed even with true data", async () => {
  await assert.rejects(fixture({ result: true, rpcError: true }).requireAdmin(), { message: "Administrator access could not be verified." });
});
test("membership transport failure returns only a generic error", async () => {
  await assert.rejects(fixture({ rpcThrows: true }).requireAdmin(), { message: "Administrator access could not be verified." });
});
test("membership client construction failure fails closed", async () => {
  await assert.rejects(fixture({ clientThrows: true }).requireAdmin(), { message: "Administrator access could not be verified." });
});
test("missing and non-boolean membership results never authorize", async () => {
  for (const result of [undefined, null, "true", 1, {}, [true]]) {
    await assert.rejects(fixture({ result }).requireAdmin(), { name: "AdminAuthorizationError" });
  }
});
test("membership is checked again after revocation, without a persistent cache", async () => {
  const f = fixture({ result: true });
  await f.requireAdmin(); f.setResult(false);
  await assert.rejects(f.requireAdmin(), { name: "AdminAuthorizationError" });
  assert.equal(f.calls.rpc, 2);
});
