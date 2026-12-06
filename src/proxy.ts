import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ["/", "/admin/:path*", "/dashboard/:path*", "/learn/:path*", "/practice/:path*", "/assessments/:path*", "/analytics/:path*", "/competency/:path*", "/api/submissions/:path*", "/login", "/signup", "/sign-in", "/sign-up", "/forgot-password", "/reset-password", "/auth/confirm"],
};
