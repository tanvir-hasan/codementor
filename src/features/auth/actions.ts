"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { validateCredentials, type AuthFormState } from "./validation";
import { loginDestination } from "./login-destination";

const configurationError = "Account access is not configured yet. Follow the Supabase setup steps in README.md.";
const unavailableError = "We could not reach the account service. Please try again shortly.";

export async function signIn(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const input = validateCredentials(formData, "sign-in");
  if (!input.data) return { error: input.error };
  if (!getSupabaseConfig()) return { error: configurationError };

  let destination: "/admin" | "/dashboard" = "/dashboard";
  try {
    const supabase = await createClient({ writable: true });
    const { error } = await supabase.auth.signInWithPassword(input.data);
    if (error) {
      if (error.code === "email_not_confirmed") return { error: "Confirm your email using the link in your inbox, then sign in." };
      if (error.status === 429) return { error: "Too many attempts. Please wait before trying again." };
      if (!error.status || error.status >= 500) return { error: unavailableError };
      return { error: "We could not sign you in. Check your email and password." };
    }
    destination = await loginDestination(supabase);
  } catch {
    return { error: unavailableError };
  }
  revalidatePath("/", "layout");
  redirect(destination);
}

export async function signUp(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const input = validateCredentials(formData, "sign-up");
  if (!input.data) return { error: input.error };
  if (!getSupabaseConfig()) return { error: configurationError };

  let signedIn = false;
  try {
    const supabase = await createClient({ writable: true });
    const { data, error } = await supabase.auth.signUp(input.data);
    if (error) {
      if (error.status === 429) return { error: "Too many requests. Please wait before trying again." };
      if (error.code === "weak_password") return { error: "Choose a stronger password that meets the project's password policy." };
      if (!error.status || error.status >= 500) return { error: unavailableError };
      return { error: "We could not create the account. Check your details, or sign in if you already registered." };
    }
    signedIn = Boolean(data.session);
  } catch {
    return { error: unavailableError };
  }
  if (signedIn) {
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }
  return { message: "If this address is eligible for registration, a confirmation link will arrive in your inbox. Check your spam folder too, then confirm your email before signing in." };
}

export async function signOut(): Promise<AuthFormState> {
  if (!getSupabaseConfig()) return { error: configurationError };
  try {
    const supabase = await createClient({ writable: true });
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) return { error: "We could not sign you out. Please try again." };
  } catch {
    return { error: unavailableError };
  }
  revalidatePath("/", "layout");
  redirect("/sign-in?notice=signed-out");
}
