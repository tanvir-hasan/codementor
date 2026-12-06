import type { ReactNode } from "react";
import { requireAdmin } from "@/features/admin/authorization";
import { adminFailure } from "@/features/admin/feedback";
import { AdminNavigation } from "@/components/admin/admin-navigation";
import { AdminHeader } from "@/components/admin/admin-header";
export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Administration | CodeMentor", template: "%s | CodeMentor Admin" }, robots: { index: false, follow: false } };
export default async function AdminLayout({ children }: { children: ReactNode }) {
  try { await requireAdmin(); }
  catch (error) { return <main className="mx-auto max-w-3xl px-5 py-12">{adminFailure(error)}</main>; }
  return <><a href="#admin-content" className="fixed top-3 left-3 z-50 -translate-y-24 rounded-lg bg-white px-4 py-3 font-semibold shadow-lg focus:translate-y-0">Skip to administration content</a><AdminNavigation /><div className="min-w-0 lg:ml-60"><AdminHeader /><main id="admin-content" className="mx-auto max-w-[1440px] px-5 py-8 sm:px-9">{children}</main></div></>;
}
