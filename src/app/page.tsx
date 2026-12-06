import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { LandingPage } from "@/components/landing-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "CodeMentor | Learn programming with purpose",
  description: "Build your C and C++ foundations with structured lessons, hands-on programming practice and recorded lesson progress.",
};

export default async function HomePage() {
  // A public page must remain available without account configuration or when
  // Auth is unavailable. Only a verified user receives the dashboard redirect.
  let authenticated = false;
  if (getSupabaseConfig()) {
    try {
      const client = await createClient();
      const { data, error } = await client.auth.getUser();
      authenticated = !error && Boolean(data.user);
    } catch { /* Visitors can still read the public landing page. */ }
  }
  if (authenticated) redirect("/dashboard");
  return <LandingPage />;
}
