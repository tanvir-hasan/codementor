import type { Metadata } from "next";
import { AuthForm } from "@/features/auth/auth-form";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Sign in | CodeMentor" };
const notices: Record<string, string> = {
  "signed-out": "You have signed out of this browser.",
  session: "Please sign in to access your dashboard. Your session may have expired.",
  unavailable: "The account service is temporarily unavailable. Please try again.",
  confirmation: "This confirmation link is invalid or expired. Try signing in if you already confirmed, or request a new confirmation through sign-up.",
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-2 mb-6 text-sm leading-6 text-[#65716b]">Sign in to your CodeMentor workspace.</p>
      <AuthForm mode="sign-in" configured={Boolean(getSupabaseConfig())} notice={typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice] : undefined} />
    </>
  );
}
