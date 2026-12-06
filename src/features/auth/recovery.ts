import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

export type RecoveryState = { error?: string; message?: string; success?: boolean; warning?: string };
export const recoveryWindowSeconds = 15 * 60;
export const recoveryExpired = "This recovery session is missing or expired. Request a new password reset email.";

export function validateRecoveryEmail(form: FormData) {
  return z.object({ email: z.string().trim().max(254, "Email is too long.").email("Enter a valid email address.") })
    .safeParse({ email: form.get("email") });
}

export function validateRecoveryPassword(form: FormData) {
  return z.object({
    password: z.string().min(8, "Use a password with at least 8 characters.").max(128, "Password must be at most 128 characters."),
    confirmPassword: z.string(),
  }).refine((value) => value.password === value.confirmPassword, { message: "Passwords do not match." })
    .safeParse({ password: form.get("password"), confirmPassword: form.get("confirmPassword") });
}

// Never derive email destinations from form values or a forwarded host.
export function recoveryRedirect(origin: string | null, appUrl: string | undefined) {
  try {
    const url = new URL(appUrl ?? "");
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) return null;
    if (origin !== url.origin) return null;
    return new URL("/auth/confirm", url.origin).href;
  } catch { return null; }
}

// A verified ordinary login is NOT a recovery session. Never authorize with
// decoded JWT JSON, browser flags or editable user_metadata.
export async function recoveryUser(client: SupabaseClient, now = Date.now()) {
  const userResult = await client.auth.getUser();
  if (userResult.error || !userResult.data.user) return null;
  const result = await client.auth.getClaims(); // SDK verifies signature and expiry.
  const claims = result.data?.claims;
  const seconds = Math.floor(now / 1000);
  if (result.error || !claims || claims.sub !== userResult.data.user.id ||
    claims.role !== "authenticated" || typeof claims.session_id !== "string" || !claims.session_id ||
    typeof claims.exp !== "number" || claims.exp <= seconds || !Array.isArray(claims.amr)) return null;
  const recent = claims.amr.some((entry: unknown) => {
    const method = z.object({ method: z.literal("recovery"), timestamp: z.number().int() }).safeParse(entry);
    return method.success && method.data.timestamp <= seconds &&
      method.data.timestamp > seconds - recoveryWindowSeconds;
  });
  return recent ? userResult.data.user : null;
}
