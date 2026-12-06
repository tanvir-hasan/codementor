import "server-only";

import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";

export class AdminAuthorizationError extends Error {
  constructor() {
    super("Administrator access could not be verified.");
    this.name = "AdminAuthorizationError";
  }
}

// Call at every privileged data/action boundary, not just a future layout.
// Membership is deliberately not cached: revocation is checked on each call.
export async function requireAdmin() {
  const user = await requireUser();
  try {
    const client = await createClient();
    const { data, error } = await client.rpc("current_user_is_admin");
    if (!error && data === true) return user;
  } catch {
    // Never expose provider/database details or fall back to metadata/credentials.
  }
  throw new AdminAuthorizationError();
}
