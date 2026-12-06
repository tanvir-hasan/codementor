"use client";

import { useActionState } from "react";
import { signOut } from "./actions";
import type { AuthFormState } from "./validation";

export function SignOutButton() {
  const [state, action, pending] = useActionState<AuthFormState>(signOut, {});
  return (
    <form action={action} className="shrink-0">
      <button type="submit" disabled={pending} className="min-h-10 rounded-lg border border-[#cfd9cb] bg-white px-3 text-xs font-semibold hover:bg-[#f2f6ed] disabled:opacity-60">{pending ? "Signing out…" : "Sign out"}</button>
      {state.error && <p role="alert" className="mt-2 max-w-48 text-xs text-red-800">{state.error}</p>}
    </form>
  );
}
