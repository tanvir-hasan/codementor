import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { AdminDirectoryPage, AdminDirectoryProfile, Database } from "../src/types/database.ts";

const id = "99000000-0000-4000-8000-000000000001";
const cursor = { created_at: "2026-12-05T09:00:00.123456+00:00", id };
const profile: AdminDirectoryProfile = { id, display_name: null, preferred_language: "c", created_at: cursor.created_at };
const page: AdminDirectoryPage = { total_count: 3, profiles: [profile], next_cursor: cursor };

// Offline SDK/type/transport contract checks, NOT database authorization proof.
function fixture(response: unknown = page, status = 200) {
  const requests: { pathname: string; body: unknown }[] = [];
  const client = createClient<Database>("https://admin-directory.invalid", "offline-public-placeholder", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      requests.push({ pathname: url.pathname, body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify(response), { status, headers: { "content-type": "application/json" } });
    } },
  });
  return { client, requests };
}

test("directory first-page RPC uses database defaults without an identity argument", async () => {
  const f = fixture();
  const { data, error } = await f.client.rpc("admin_profile_directory");
  assert.equal(error, null); assert.deepEqual(data, page);
  assert.deepEqual(f.requests, [{ pathname: "/rest/v1/rpc/admin_profile_directory", body: {} }]);
});
test("directory continuation preserves the exact timestamp and UUID cursor", async () => {
  const f = fixture();
  await f.client.rpc("admin_profile_directory", { p_limit: 2, p_after_created_at: cursor.created_at, p_after_id: cursor.id });
  assert.deepEqual(f.requests[0].body, { p_limit: 2, p_after_created_at: cursor.created_at, p_after_id: id });
});
test("directory supports explicit first-page null cursor and nullable names", async () => {
  const f = fixture({ ...page, next_cursor: null });
  const { data } = await f.client.rpc("admin_profile_directory", { p_limit: 50, p_after_created_at: null, p_after_id: null });
  assert.equal(data?.profiles[0].display_name, null);
  assert.equal(data?.next_cursor, null);
  assert.deepEqual(Object.keys(data!.profiles[0]).sort(), ["created_at", "display_name", "id", "preferred_language"]);
});
test("directory denial has no fabricated page or total", async () => {
  const f = fixture({ code: "42501", message: "Administrator access required" }, 403);
  const result = await f.client.rpc("admin_profile_directory", { p_limit: 25 });
  assert.equal(result.data, null); assert.equal(result.error?.code, "42501");
});
test("directory cursor validation errors remain errors, not an empty directory", async () => {
  const f = fixture({ code: "22023", message: "Cursor is no longer valid; restart pagination" }, 400);
  const result = await f.client.rpc("admin_profile_directory", { p_after_created_at: cursor.created_at, p_after_id: id });
  assert.equal(result.data, null); assert.equal(result.error?.code, "22023");
});
