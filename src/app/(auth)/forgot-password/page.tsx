import type { Metadata } from "next";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { RecoveryForm } from "@/features/auth/recovery-form";

export const metadata: Metadata = { title: "Forgot password | CodeMentor", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const configured = Boolean(getSupabaseConfig() && process.env.NEXT_PUBLIC_APP_URL);
  return <>
    <h1 className="text-2xl font-semibold tracking-tight">Forgot your password?</h1>
    <p className="mt-2 mb-6 text-sm leading-6 text-[#65716b]">Enter your account email to request a password reset link.</p>
    {notice === "recovery" && <p role="alert" className="mb-5 rounded-lg bg-amber-50 p-3 text-sm leading-6 text-amber-950">This recovery link is invalid, expired or already used. Request a new link below.</p>}
    {!configured && <p role="alert" className="mb-5 text-sm text-amber-950">Password recovery is not configured. Contact the project maintainer.</p>}
    <RecoveryForm mode="request" enabled={configured} />
  </>;
}
