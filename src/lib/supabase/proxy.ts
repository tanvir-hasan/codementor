import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./config";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "private, no-store");
  const protectedRoute = ["/dashboard", "/learn", "/practice", "/assessments", "/analytics", "/competency", "/admin"].some((path) => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(path + "/"));

  function signInRedirect(notice?: string) {
    const target = new URL("/sign-in", request.url);
    if (notice) target.searchParams.set("notice", notice);
    const redirect = NextResponse.redirect(target);
    // Preserve refreshed/cleared cookies and the library's anti-cache headers.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    for (const header of ["cache-control", "expires", "pragma"]) {
      const value = response.headers.get(header);
      if (value) redirect.headers.set(header, value);
    }
    return redirect;
  }

  const config = getSupabaseConfig();
  if (!config) return protectedRoute ? signInRedirect("configuration") : response;

  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        const previousCookies = response.cookies.getAll();
        const previousHeaders = new Headers(response.headers);
        response = NextResponse.next({ request });
        for (const cookie of previousCookies) response.cookies.set(cookie);
        for (const header of ["cache-control", "expires", "pragma"]) {
          const value = previousHeaders.get(header);
          if (value) response.headers.set(header, value);
        }
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });

  // Verify immediately; never authorize using getSession() or cookie contents.
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (protectedRoute && (error || !data?.claims?.sub)) return signInRedirect();
  } catch {
    if (protectedRoute) return signInRedirect("unavailable");
  }
  return response;
}
