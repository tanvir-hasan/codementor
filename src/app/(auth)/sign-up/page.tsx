import type { Metadata } from "next";
import { AuthForm } from "@/features/auth/auth-form";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Create account | CodeMentor" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Start your learning journey</h1>
      <p className="mt-2 mb-6 text-sm leading-6 text-[#65716b]">Create your student account. We will email you a confirmation link.</p>
      <AuthForm mode="sign-up" configured={Boolean(getSupabaseConfig())} />
    </>
  );
}
