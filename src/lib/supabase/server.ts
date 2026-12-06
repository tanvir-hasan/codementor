import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";
import type { Database } from "@/types/database";

/** Only Actions and Route Handlers may opt into writing response cookies. */
export async function createClient({ writable = false } = {}) {
  const config = getSupabaseConfig();
  if (!config) throw new Error("Supabase public project configuration is missing or invalid.");
  const cookieStore = await cookies();

  return createServerClient<Database>(config.url, config.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        // Server Components cannot set cookies. Proxy refreshes before rendering.
        if (!writable) return;
        for (const { name, value, options } of cookiesToSet) {
          cookieStore.set(name, value, options);
        }
      },
    },
  });
}
