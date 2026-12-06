import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

// Call only after successful authentication, using that user's session client.
// This selects a landing page; requireAdmin() still guards every admin boundary.
export async function loginDestination(client: SupabaseClient<Database>): Promise<"/admin" | "/dashboard"> {
  try {
    const { data, error } = await client.rpc("current_user_is_admin");
    if (!error && data === true) return "/admin";
  } catch {
    // Membership availability must never elevate access or break student login.
  }
  return "/dashboard";
}
