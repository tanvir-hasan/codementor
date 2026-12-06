import { z } from "zod";

export type AuthFormState = { error?: string; message?: string };

const credentials = z.object({
  email: z.string().trim().max(254, "Email is too long.").email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.").max(128, "Password must be at most 128 characters."),
});

export function validateCredentials(formData: FormData, mode: "sign-in" | "sign-up") {
  const result = credentials.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!result.success) return { error: result.error.issues[0].message };
  if (mode === "sign-up" && result.data.password.length < 8) return { error: "Use a password with at least 8 characters." };
  if (mode === "sign-up" && result.data.password !== formData.get("confirmPassword")) return { error: "Passwords do not match." };
  return { data: result.data };
}
