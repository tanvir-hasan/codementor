import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

// React cache is scoped to this render/request; no shared user-data cache.
export const requireUser = cache(async () => {
  if (!getSupabaseConfig()) redirect("/sign-in?notice=configuration");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser().catch(() => ({ data: { user: null }, error: true }));
  if (error || !data.user) redirect("/sign-in?notice=session");
  return data.user;
});
