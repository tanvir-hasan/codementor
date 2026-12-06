import "server-only";
import { createClient } from "@/lib/supabase/server";

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
export function sameOrigin(request: Request) {
  return request.headers.get("origin") === new URL(request.url).origin;
}
export async function authenticatedClient() {
  try {
    const client = await createClient({ writable: true });
    const { data, error } = await client.auth.getUser();
    return !error && data.user ? { client, user: data.user } : null;
  } catch { return null; }
}
export async function readSubmissionJson(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json") || !request.body) throw new Error("JSON required");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = []; let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    bytes += value.length;
    if (bytes > 65536) { await reader.cancel(); throw new Error("Request too large"); }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}
