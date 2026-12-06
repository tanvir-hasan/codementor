"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, resetPassword } from "./recovery-actions";
import type { RecoveryState } from "./recovery";

export function RecoveryForm({ mode, enabled }: { mode: "request" | "reset"; enabled: boolean }) {
  const resetting = mode === "reset";
  const [state, action, pending] = useActionState<RecoveryState, FormData>(resetting ? resetPassword : requestPasswordReset, {});
  const input = "min-h-11 w-full rounded-lg border border-[#cfd9cb] bg-white px-3 text-sm text-[#20352f] disabled:bg-[#f3f5f0]";
  return <>
    {!state.success && <form action={action}>
      <fieldset disabled={pending || !enabled} className="space-y-4">
        {resetting ? <>
          <div className="space-y-2"><label htmlFor="password" className="block text-sm font-medium">New password</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required aria-describedby="password-help" className={input} /><p id="password-help" className="text-xs text-[#65716b]">Use 8–128 characters and follow any additional project password rules.</p></div>
          <div className="space-y-2"><label htmlFor="confirmPassword" className="block text-sm font-medium">Confirm new password</label><input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128} required className={input} /></div>
        </> : <div className="space-y-2"><label htmlFor="email" className="block text-sm font-medium">Email address</label><input id="email" name="email" type="email" autoComplete="email" maxLength={254} required className={input} /></div>}
        <button type="submit" className="min-h-11 w-full rounded-lg bg-[#244b36] px-4 text-sm font-semibold text-white hover:bg-[#183c28] disabled:cursor-not-allowed disabled:opacity-60">{pending ? "Please wait…" : resetting ? "Update password" : "Send reset email"}</button>
      </fieldset>
    </form>}
    {state.error && <p role="alert" className="mt-4 text-sm leading-6 text-red-800">{state.error}</p>}
    {state.message && <p role="status" aria-live="polite" className="mt-4 rounded-lg bg-[#edf3e9] p-3 text-sm leading-6 text-[#3c5a35]">{state.message}</p>}
    {state.warning && <p role="alert" className="mt-4 text-sm leading-6 text-amber-900">{state.warning}</p>}
    <p className="mt-6 text-center text-sm"><Link href="/login" className="font-semibold text-[#244b36] underline underline-offset-4">Back to login</Link></p>
  </>;
}
