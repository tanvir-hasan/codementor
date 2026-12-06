import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { recoveryUser } from "@/features/auth/recovery";
import { RecoveryForm } from "@/features/auth/recovery-form";

export const metadata: Metadata = { title: "Reset password | CodeMentor", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default async function ResetPasswordPage() {
  let allowed = false;
  try { allowed = Boolean(getSupabaseConfig() && await recoveryUser(await createClient())); } catch { /* Fail closed. */ }
  return <>
    <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
    {allowed ? <><p className="mt-2 mb-6 text-sm leading-6 text-[#65716b]">Choose a new password. This recovery session is available for up to 15 minutes after verification.</p><RecoveryForm mode="reset" enabled /></> : <>
      <p role="alert" className="mt-4 text-sm leading-6 text-amber-950">A valid, recent password recovery session is required. Open a fresh reset email; signing in normally does not enable this page.</p>
      <Link href="/forgot-password" className="mt-5 inline-block font-semibold text-[#244b36] underline">Request a new reset link</Link>
      <p className="mt-5 text-sm"><Link href="/login" className="underline">Back to login</Link></p>
    </>}
  </>;
}
