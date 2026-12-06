"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { recoveryExpired, recoveryRedirect, recoveryUser, validateRecoveryEmail, validateRecoveryPassword, type RecoveryState } from "./recovery";

const unavailable = "The account service is unavailable. Please try again shortly.";
const neutral = "If this address is eligible for password recovery, a reset link will arrive in its inbox. Check your spam folder too.";

export async function requestPasswordReset(_previous: RecoveryState, form: FormData): Promise<RecoveryState> {
  const input = validateRecoveryEmail(form);
  if (!input.success) return { error: input.error.issues[0].message };
  if (!getSupabaseConfig()) return { error: unavailable };
  try {
    const target = recoveryRedirect((await headers()).get("origin"), process.env.NEXT_PUBLIC_APP_URL);
    if (!target) return { error: "Open this form at the configured CodeMentor address. Password recovery also requires NEXT_PUBLIC_APP_URL to match that address." };
    const client = await createClient({ writable: true });
    const { error } = await client.auth.resetPasswordForEmail(input.data.email, { redirectTo: target });
    if (error?.status === 429) return { error: "Too many recovery requests. Please wait before trying again." };
    // Only known account-eligibility rejections share the neutral response.
    // Misconfiguration/CAPTCHA/unexpected failures must not claim mail delivery.
    if (error && !["user_not_found", "user_banned", "email_not_confirmed", "email_address_not_authorized"].includes(error.code ?? "")) return { error: unavailable };
    return { message: neutral };
  } catch { return { error: unavailable }; }
}

export async function resetPassword(_previous: RecoveryState, form: FormData): Promise<RecoveryState> {
  const input = validateRecoveryPassword(form);
  if (!input.success) return { error: input.error.issues[0].message };
  if (!getSupabaseConfig()) return { error: recoveryExpired };
  try {
    const client = await createClient({ writable: true });
    if (!await recoveryUser(client)) return { error: recoveryExpired };
    const { data, error } = await client.auth.updateUser({ password: input.data.password });
    if (error || !data.user) {
      if (error?.status === 429) return { error: "Too many attempts. Please wait before trying again." };
      if (error?.code === "weak_password") return { error: "Choose a stronger password that meets the project's password policy." };
      if (error?.code === "same_password") return { error: "Choose a password different from your previous password." };
      if (error?.status === 401 || error?.status === 403) return { error: recoveryExpired };
      return { error: "Your password change could not be confirmed. Request a fresh link or try signing in before retrying." };
    }
    // Update succeeded: a sign-out failure must not prompt another password write.
    let warning: string | undefined;
    try {
      const signedOut = await client.auth.signOut({ scope: "local" });
      if (signedOut.error) warning = "Your password changed, but signing out could not be confirmed. Sign out of this browser when you are finished.";
    } catch { warning = "Your password changed, but signing out could not be confirmed. Sign out of this browser when you are finished."; }
    revalidatePath("/", "layout");
    return { success: true, message: "Password updated. Return to login and sign in with your new password.", warning };
  } catch { return { error: "Your password change could not be confirmed. Try signing in or request a fresh recovery link." }; }
}
