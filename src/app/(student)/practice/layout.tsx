import type { ReactNode } from "react";
import { PlatformNavigation } from "@/components/platform-navigation";
import { requireUser } from "@/features/auth/require-user";
import { SignOutButton } from "@/features/auth/sign-out-button";
export const metadata = { title: "Practice Lab | CodeMentor" };
export default async function PracticeLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return <><a href="#practice-content" className="fixed top-3 left-3 z-50 -translate-y-24 rounded-lg bg-white px-4 py-3 focus:translate-y-0">Skip to Practice Lab</a><PlatformNavigation active="Practice" /><div className="min-w-0 lg:ml-60"><header className="flex min-h-20 flex-wrap items-center justify-between gap-4 border-b border-[#e4e8e1] bg-white px-5 py-4 sm:px-9"><span className="text-sm font-semibold">Practice Lab</span><div className="flex min-w-0 items-center gap-3"><span className="max-w-48 truncate text-xs text-[#65716b]">{user.email}</span><SignOutButton /></div></header><main id="practice-content" className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">{children}</main></div></>;
}
