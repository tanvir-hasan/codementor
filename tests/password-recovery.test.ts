import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Script } from "node:vm";
import ts from "typescript";
import type { SupabaseClient } from "@supabase/supabase-js";
import { recoveryRedirect, recoveryUser, recoveryWindowSeconds, validateRecoveryEmail, validateRecoveryPassword, type RecoveryState } from "../src/features/auth/recovery.ts";

const require = createRequire(import.meta.url);
const student = "93000000-0000-4000-8000-000000000001";
const origin = "http://localhost:3000";
const now = Math.floor(Date.now() / 1000);
const validClaims = () => ({ sub: student, role: "authenticated", session_id: "verified-session", exp: now + 3600, amr: [{ method: "recovery", timestamp: now }] });
function form(values: Record<string, string | Blob>) {
  const result = new FormData(); for (const [key, value] of Object.entries(values)) result.set(key, value); return result;
}
const passwordForm = () => form({ password: "new valid password", confirmPassword: "new valid password" });

// Same in-memory transpilation/boundary-doubles pattern as existing suspension
// tests. No server starts, no email is sent, and any unmocked import fails.
function fixture(options: { user?: boolean; claims?: unknown; claimError?: boolean; userError?: boolean; requestOrigin?: string | null; appUrl?: string | null; requestError?: { status?: number; code?: string }; requestThrows?: boolean; updateError?: { status?: number; code?: string }; updateThrows?: boolean; verifyError?: boolean; verifyThrows?: boolean; signOutError?: boolean; configured?: boolean } = {}) {
  const calls = { request: 0, update: 0, verify: 0, signOut: 0, user: 0, claims: 0, revalidate: 0 };
  const user = options.user === false ? null : { id: student };
  const auth = {
    getUser: async () => { calls.user++; return { data: { user }, error: options.userError ? {} : null }; },
    getClaims: async () => { calls.claims++; return { data: { claims: options.claims === undefined ? validClaims() : options.claims }, error: options.claimError ? {} : null }; },
    resetPasswordForEmail: async (email: string, input: { redirectTo: string }) => {
      calls.request++; assert.equal(email, "student@example.com"); assert.equal(input.redirectTo, `${origin}/auth/confirm`);
      if (options.requestThrows) throw new Error("private provider details");
      return { data: {}, error: options.requestError ?? null };
    },
    updateUser: async (input: unknown) => {
      calls.update++; assert.deepEqual(JSON.parse(JSON.stringify(input)), { password: "new valid password" });
      if (options.updateThrows) throw new Error("private provider details");
      return { data: { user }, error: options.updateError ?? null };
    },
    verifyOtp: async (input: { type: string; token_hash: string }) => {
      calls.verify++; assert.ok(["email", "recovery"].includes(input.type)); assert.equal(input.token_hash, "inert-test-hash");
      if (options.verifyThrows) throw new Error("private provider details");
      return { data: { user, session: user ? {} : null }, error: options.verifyError ? {} : null };
    },
    signOut: async (input: unknown) => { calls.signOut++; assert.deepEqual(JSON.parse(JSON.stringify(input)), { scope: "local" }); return { error: options.signOutError ? {} : null }; },
  };
  const client = { auth } as unknown as SupabaseClient;
  const mocks: Record<string, unknown> = {
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/supabase/config": { getSupabaseConfig: () => options.configured === false ? null : { url: "https://auth.invalid", key: "offline-public-placeholder" } },
    "next/headers": { headers: async () => new Headers(options.requestOrigin === null ? {} : { origin: options.requestOrigin ?? origin }) },
    "next/cache": { revalidatePath: () => { calls.revalidate++; } },
    "next/server": { NextResponse: { redirect: (url: URL) => new Response(null, { status: 307, headers: { location: url.href } }) } },
  };
  const cache = new Map<string, Record<string, unknown>>();
  function load(file: string): Record<string, unknown> {
    if (cache.has(file)) return cache.get(file)!;
    const filename = fileURLToPath(new URL(`../${file}`, import.meta.url));
    const loaded = { exports: {} as Record<string, unknown> }; cache.set(file, loaded.exports);
    const code = ts.transpileModule(readFileSync(filename, "utf8"), { fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const localRequire = (name: string) => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name === "zod") return require(name);
      if (name === "./recovery" || name === "@/features/auth/recovery") return load("src/features/auth/recovery.ts");
      throw new Error(`Unmocked import: ${name}`);
    };
    new Script(`(function(require,module,exports){${code}\n})`, { filename }).runInNewContext({
      URL, Date, FormData, Response, Headers, process: { env: { NEXT_PUBLIC_APP_URL: options.appUrl === null ? undefined : options.appUrl ?? origin } },
    })(localRequire, loaded, loaded.exports);
    return loaded.exports;
  }
  const actions = load("src/features/auth/recovery-actions.ts") as unknown as {
    requestPasswordReset(state: RecoveryState, input: FormData): Promise<RecoveryState>;
    resetPassword(state: RecoveryState, input: FormData): Promise<RecoveryState>;
  };
  const route = load("src/app/auth/confirm/route.ts") as unknown as { GET(request: { url: string; nextUrl: URL }): Promise<Response> };
  const callback = async (query: string) => {
    const url = new URL(`/auth/confirm?${query}`, origin); return route.GET({ url: url.href, nextUrl: url });
  };
  return { calls, client, actions, callback, load };
}

test("recovery email validation normalizes email and rejects invalid/non-text/oversized input", () => {
  assert.equal(validateRecoveryEmail(form({ email: " student@example.com " })).data?.email, "student@example.com");
  for (const email of ["bad", "", "x".repeat(255), new Blob(["student@example.com"])]) assert.equal(validateRecoveryEmail(form({ email })).success, false);
});
test("recovery password policy rejects mismatch, short/oversized and non-text passwords", () => {
  for (const password of ["short", "x".repeat(129), new Blob(["password"])]) assert.equal(validateRecoveryPassword(form({ password, confirmPassword: "different" })).success, false);
  assert.equal(validateRecoveryPassword(form({ password: "valid password", confirmPassword: "different" })).success, false);
  const password = "  valid passphrase  ";
  assert.equal(validateRecoveryPassword(form({ password, confirmPassword: password })).data?.password, password);
  for (const size of [8, 128]) assert.equal(validateRecoveryPassword(form({ password: "x".repeat(size), confirmPassword: "x".repeat(size) })).success, true);
});
test("only configured same-origin callback destinations are allowed", () => {
  assert.equal(recoveryRedirect(origin, origin), `${origin}/auth/confirm`);
  assert.equal(recoveryRedirect("https://demo.example", "https://demo.example"), "https://demo.example/auth/confirm");
  for (const url of [undefined, "http://external.example", `${origin}/other`, `${origin}?next=evil`, "https://user:password@example.com", `${origin}#fragment`]) assert.equal(recoveryRedirect(origin, url), null);
  assert.equal(recoveryRedirect("https://evil.example", origin), null);
  assert.equal(recoveryRedirect(null, origin), null);
});
test("successful recovery request returns neutral confirmation without sensitive data", async () => {
  const f = fixture(); const result = await f.actions.requestPasswordReset({}, form({ email: " student@example.com " }));
  assert.match(result.message!, /^If this address/); assert.doesNotMatch(JSON.stringify(result), /student@example|token|private/);
  assert.equal(f.calls.request, 1); assert.equal(f.calls.update, 0);
});
test("account-specific recovery request rejection is indistinguishable from success", async () => {
  const accepted = await fixture().actions.requestPasswordReset({}, form({ email: "student@example.com" }));
  const rejected = await fixture({ requestError: { status: 400, code: "user_not_found" } }).actions.requestPasswordReset({}, form({ email: "student@example.com" }));
  assert.equal(accepted.message, rejected.message); assert.equal(rejected.error, undefined);
});
test("request rate limits, network failures and configuration failures are safe", async () => {
  for (const [options, message] of [[{ requestError: { status: 429 } }, /wait/], [{ requestError: { status: 503 } }, /unavailable/], [{ requestError: { status: 400, code: "captcha_failed" } }, /unavailable/], [{ requestError: { status: 401 } }, /unavailable/], [{ requestThrows: true }, /unavailable/], [{ configured: false }, /unavailable/]] as const) {
    const result = await fixture(options).actions.requestPasswordReset({}, form({ email: "student@example.com" }));
    assert.match(result.error!, message); assert.doesNotMatch(JSON.stringify(result), /private provider/);
  }
  const f = fixture(); assert.ok((await f.actions.requestPasswordReset({}, form({ email: "bad" }))).error); assert.equal(f.calls.request, 0);
});
test("request action rejects missing/mismatched origins and invalid app configuration before contacting Auth", async () => {
  for (const options of [{ requestOrigin: null }, { requestOrigin: "https://evil.invalid" }, { appUrl: null }, { appUrl: `${origin}/other` }]) {
    const f = fixture(options); assert.ok((await f.actions.requestPasswordReset({}, form({ email: "student@example.com" }))).error);
    assert.equal(f.calls.request, 0);
  }
});
test("valid recent recovery claims require server identity and verified matching claims", async () => {
  assert.equal((await recoveryUser(fixture().client))?.id, student);
  for (const options of [{ user: false }, { userError: true }, { claimError: true }, { claims: null },
    { claims: { ...validClaims(), sub: "other-student" } }, { claims: { ...validClaims(), role: "service_role" } },
    { claims: { ...validClaims(), session_id: null } }, { claims: { ...validClaims(), exp: now - 1 } }]) {
    assert.equal(await recoveryUser(fixture(options).client), null);
  }
});
test("ordinary login, forged user metadata, old/future/malformed AMR cannot authorize recovery", async () => {
  for (const amr of [undefined, [], [{ method: "password", timestamp: now }], [{ method: "recovery", timestamp: now - recoveryWindowSeconds }],
    [{ method: "recovery", timestamp: now + 60 }], [{ method: "recovery", timestamp: "now" }]]) {
    const f = fixture({ claims: { ...validClaims(), amr, user_metadata: { recovery: true } } });
    assert.ok((await f.actions.resetPassword({}, passwordForm())).error); assert.equal(f.calls.update, 0);
  }
});
test("valid recovery callback strips token/redirect parameters and uses fixed destination", async () => {
  const f = fixture(); const response = await f.callback("token_hash=inert-test-hash&type=recovery&next=https://evil.invalid");
  assert.equal(response.headers.get("location"), `${origin}/reset-password`);
  assert.equal(response.headers.get("cache-control"), "private, no-store"); assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(f.calls.verify, 1); assert.equal(f.calls.update, 0);
});
test("invalid, expired or reused recovery OTP cannot reach reset page", async () => {
  for (const options of [{ verifyError: true }, { verifyThrows: true }, { user: false }, { claimError: true }]) {
    const response = await fixture(options).callback("token_hash=inert-test-hash&type=recovery");
    assert.equal(response.headers.get("location"), `${origin}/forgot-password?notice=recovery`);
  }
});
test("missing, duplicate and unsupported callback parameters are rejected before OTP exchange", async () => {
  for (const query of ["type=recovery", "token_hash=inert-test-hash&type=invite", "token_hash=inert-test-hash&type=recovery&type=email", "token_hash=inert-test-hash&token_hash=other&type=recovery"]) {
    const f = fixture(); assert.notEqual((await f.callback(query)).headers.get("location"), `${origin}/reset-password`); assert.equal(f.calls.verify, 0);
  }
});
test("existing email confirmation still verifies email OTP and redirects only to dashboard", async () => {
  const f = fixture(); const response = await f.callback("token_hash=inert-test-hash&type=email&next=https://evil.invalid");
  assert.equal(response.headers.get("location"), `${origin}/dashboard`); assert.equal(f.calls.claims, 0);
  assert.equal((await fixture({ verifyError: true }).callback("token_hash=inert-test-hash&type=email")).headers.get("location"), `${origin}/sign-in?notice=confirmation`);
});
test("password update requires recovery, writes only password and ends current session", async () => {
  const f = fixture(); const result = await f.actions.resetPassword({}, passwordForm());
  assert.equal(result.success, true); assert.match(result.message!, /Return to login/);
  assert.equal(f.calls.update, 1); assert.equal(f.calls.signOut, 1); assert.equal(f.calls.revalidate, 1);
  assert.doesNotMatch(JSON.stringify(result), /new valid password/);
});
test("anonymous users and invalid input never call password update", async () => {
  const anonymous = fixture({ user: false }); assert.ok((await anonymous.actions.resetPassword({}, passwordForm())).error); assert.equal(anonymous.calls.update, 0);
  const invalid = fixture(); assert.ok((await invalid.actions.resetPassword({}, form({ password: "short", confirmPassword: "short" }))).error); assert.equal(invalid.calls.user, 0); assert.equal(invalid.calls.update, 0);
});
test("password update failures never claim success and do not expose provider details", async () => {
  for (const options of [{ updateError: { status: 401 } }, { updateError: { status: 429 } }, { updateError: { code: "weak_password" } }, { updateError: { code: "same_password" } }, { updateError: { status: 503 } }, { updateThrows: true }]) {
    const f = fixture(options); const result = await f.actions.resetPassword({}, passwordForm());
    assert.ok(result.error); assert.notEqual(result.success, true); assert.equal(f.calls.signOut, 0); assert.doesNotMatch(JSON.stringify(result), /private provider/);
  }
});
test("sign-out failure after confirmed update remains success with honest warning", async () => {
  const f = fixture({ signOutError: true }); const result = await f.actions.resetPassword({}, passwordForm());
  assert.equal(result.success, true); assert.ok(result.warning); assert.equal(f.calls.update, 1);
});
test("recovery wiring has accessible forms, pending protection, fixed links and proxy refresh", () => {
  const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  assert.match(read("src/features/auth/auth-form.tsx"), /href="\/forgot-password"/);
  const component = read("src/features/auth/recovery-form.tsx");
  assert.match(component, /disabled=\{pending \|\| !enabled\}/); assert.match(component, /!state.success/);
  assert.match(component, /autoComplete="new-password"/); assert.match(component, /role="alert"/); assert.match(component, /role="status"/);
  const page = read("src/app/(auth)/reset-password/page.tsx");
  assert.match(page, /recoveryUser\(await createClient\(\)\)/); assert.match(page, /no-referrer/);
  assert.match(read("src/proxy.ts"), /"\/forgot-password", "\/reset-password"/);
});
test("Next development logging excludes one-time callback URLs and password-bearing Server Action arguments", () => {
  const config = fixture().load("next.config.ts").default as { logging: { incomingRequests: { ignore: RegExp[] }; serverFunctions: boolean } };
  assert.equal(config.logging.serverFunctions, false);
  assert.ok(config.logging.incomingRequests.ignore.some((pattern) => pattern.test("/auth/confirm?token_hash=inert-test-hash&type=recovery")));
  assert.ok(config.logging.incomingRequests.ignore.some((pattern) => pattern.test("/auth/confirm?token_hash=inert-test-hash&type=email")));
  assert.ok(config.logging.incomingRequests.ignore.every((pattern) => !pattern.test("/learn")));
});
