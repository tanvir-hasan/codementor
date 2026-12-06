"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, signUp } from "./actions";
import type { AuthFormState } from "./validation";

export function AuthForm({ mode, configured, notice }: { mode: "sign-in" | "sign-up"; configured: boolean; notice?: string }) {
  const registering = mode === "sign-up";
  const [state, action, pending] = useActionState<AuthFormState, FormData>(registering ? signUp : signIn, {});
  const inputClass = "min-h-11 w-full rounded-lg border border-[#cfd9cb] bg-white px-3 text-sm text-[#20352f] disabled:bg-[#f3f5f0]";

  return (
    <>
      {!configured && <p role="alert" className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">Account access is not configured yet. Complete the Supabase setup in README.md before signing in or creating an account.</p>}
      {notice && <p role="status" className="mb-5 rounded-lg bg-[#edf3e9] p-3 text-sm leading-6 text-[#3c5a35]">{notice}</p>}
      <form action={action}>
        <fieldset disabled={pending || !configured} className="space-y-4">
          <div className="space-y-2"><label htmlFor="email" className="block text-sm font-medium">Email address</label><input id="email" name="email" type="email" autoComplete="email" maxLength={254} required className={inputClass} /></div>
          <div className="space-y-2"><label htmlFor="password" className="block text-sm font-medium">Password</label><input id="password" name="password" type="password" autoComplete={registering ? "new-password" : "current-password"} minLength={registering ? 8 : 1} maxLength={128} required className={inputClass} aria-describedby={registering ? "password-help" : undefined} />{registering && <p id="password-help" className="text-xs text-[#65716b]">Use 8–128 characters and follow any additional project password rules.</p>}</div>
          {registering && <div className="space-y-2"><label htmlFor="confirmPassword" className="block text-sm font-medium">Confirm password</label><input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128} required className={inputClass} /></div>}
          <button type="submit" className="mt-2 min-h-11 w-full rounded-lg bg-[#244b36] px-4 text-sm font-semibold text-white hover:bg-[#183c28] disabled:cursor-not-allowed disabled:opacity-60">{pending ? "Please wait…" : registering ? "Create account" : "Sign in"}</button>
        </fieldset>
        {state.error && <p role="alert" className="mt-4 text-sm leading-6 text-red-800">{state.error}</p>}
        {state.message && <p role="status" className="mt-4 rounded-lg bg-[#edf3e9] p-3 text-sm leading-6 text-[#3c5a35]">{state.message}</p>}
      </form>
      {!registering && <p className="mt-4 text-right text-sm"><Link href="/forgot-password" className="font-semibold text-[#244b36] underline underline-offset-4">Forgot password?</Link></p>}
      <p className="mt-6 text-center text-sm text-[#65716b]">{registering ? "Already have an account?" : "New to CodeMentor?"}{" "}<Link href={registering ? "/sign-in" : "/sign-up"} className="font-semibold text-[#244b36] underline underline-offset-4">{registering ? "Sign in" : "Create an account"}</Link></p>
    </>
  );
}
