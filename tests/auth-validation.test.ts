import assert from "node:assert/strict";
import { test } from "node:test";
import { validateCredentials } from "../src/features/auth/validation.ts";
import { getSupabaseConfig } from "../src/lib/supabase/config.ts";

function form(values: Record<string, string | Blob>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

test("server validation rejects malformed email, non-string fields, weak and mismatched signup passwords", () => {
  for (const values of [
    { email: "invalid", password: "A-valid-length-password", confirmPassword: "A-valid-length-password" },
    { email: "student@example.com", password: "short", confirmPassword: "short" },
    { email: "student@example.com", password: "A-valid-length-password", confirmPassword: "different" },
    { email: new Blob(["student@example.com"]), password: "A-valid-length-password", confirmPassword: "A-valid-length-password" },
    { email: "student@example.com", password: "a".repeat(129), confirmPassword: "a".repeat(129) },
  ]) assert.ok(validateCredentials(form(values), "sign-up").error);
});

test("email whitespace is normalized but password whitespace is preserved", () => {
  const password = "  learner-selected phrase  ";
  const result = validateCredentials(form({ email: " student@example.com ", password, confirmPassword: password }), "sign-up");
  assert.deepEqual(result.data, { email: "student@example.com", password });
});

test("sign-in does not impose signup password minimum on existing accounts", () => {
  assert.ok(validateCredentials(form({ email: "student@example.com", password: "short" }), "sign-in").data);
  assert.ok(validateCredentials(form({ email: "student@example.com", password: "" }), "sign-in").error);
});

test("public config fails closed for missing, invalid and privileged keys", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    assert.equal(getSupabaseConfig(), null);
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_secret_test-only-placeholder";
    assert.equal(getSupabaseConfig(), null);
    // Unsigned synthetic JWT-shaped fixtures test key-type validation only.
    const jwt = (role: string) => `header.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.signature`;
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = jwt("service_role");
    assert.equal(getSupabaseConfig(), null);
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = jwt("anon");
    assert.ok(getSupabaseConfig());
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://remote.example.com";
    assert.equal(getSupabaseConfig(), null);
    process.env.NEXT_PUBLIC_SUPABASE_URL = "not a URL";
    assert.equal(getSupabaseConfig(), null);
  } finally {
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;
  }
});
