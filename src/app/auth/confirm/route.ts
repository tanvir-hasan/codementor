import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { recoveryUser } from "@/features/auth/recovery";

export async function GET(request: NextRequest) {
  // Fixed same-origin targets: never accept a redirect URL from the query string.
  const response = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    redirect.headers.set("Cache-Control", "private, no-store");
    redirect.headers.set("Referrer-Policy", "no-referrer");
    return redirect;
  };
  if (!getSupabaseConfig()) return response("/sign-in?notice=configuration");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const recovery = type === "recovery";
  const invalid = recovery ? "/forgot-password?notice=recovery" : "/sign-in?notice=confirmation";
  if (!tokenHash || tokenHash.length > 2048 || tokenHash.trim() !== tokenHash ||
    request.nextUrl.searchParams.getAll("token_hash").length !== 1 || request.nextUrl.searchParams.getAll("type").length !== 1 ||
    (type !== "email" && type !== "recovery")) return response(invalid);

  try {
    const supabase = await createClient({ writable: true });
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return response(invalid);
    if (recovery && (!data.session || !data.user || !await recoveryUser(supabase))) return response(invalid);
  } catch {
    return response(recovery ? "/forgot-password?notice=recovery" : "/sign-in?notice=unavailable");
  }
  return response(recovery ? "/reset-password" : "/dashboard");
}
