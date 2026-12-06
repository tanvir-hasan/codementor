import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PlatformNavigation } from "@/components/platform-navigation";
import { requireUser } from "@/features/auth/require-user";
import { SignOutButton } from "@/features/auth/sign-out-button";

export const metadata: Metadata = { title: "Learn | CodeMentor" };

export default async function LearningLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return <>
    <a href="#learning-content" className="fixed top-3 left-3 z-50 -translate-y-24 rounded-lg bg-white px-4 py-3 font-semibold shadow-lg focus:translate-y-0">Skip to learning content</a>
    <PlatformNavigation active="Learn" />
    <div className="min-w-0 lg:ml-60">
      <header className="flex min-h-20 flex-wrap items-center justify-between gap-4 border-b border-[#e4e8e1] bg-white px-5 py-4 sm:px-9"><span className="text-sm font-semibold">Learning workspace</span><div className="flex min-w-0 items-center gap-3"><span className="max-w-40 truncate text-xs text-[#65716b] sm:max-w-64" title={user.email}>{user.email}</span><SignOutButton /></div></header>
      <main id="learning-content" className="mx-auto max-w-[1400px] px-5 py-8 sm:px-9">{children}</main>
    </div>
  </>;
}
