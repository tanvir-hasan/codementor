/** Public project configuration only. No service-role/secret client exists. */
export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;

  try {
    const endpoint = new URL(url);
    if (endpoint.protocol !== "https:" && !(endpoint.protocol === "http:" && ["localhost", "127.0.0.1"].includes(endpoint.hostname))) return null;
    if (endpoint.username || endpoint.password) return null;
    // This is a key-type check, not JWT verification. Auth verifies sessions.
    const isPublishable = key.startsWith("sb_publishable_");
    const legacyPayload = !isPublishable && key.split(".")[1];
    const isAnon = legacyPayload && JSON.parse(atob(legacyPayload.replace(/-/g, "+").replace(/_/g, "/"))).role === "anon";
    if (!isPublishable && !isAnon) return null;
    return { url, key };
  } catch {
    return null;
  }
}
