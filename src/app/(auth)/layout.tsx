import type { ReactNode } from "react";
import { Icon } from "@/components/icon";

export const dynamic = "force-dynamic";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <div className="mb-8 flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-xl bg-[#172b2a] text-[#c3edac]"><Icon name="code" className="size-6" /></span><div><p className="text-2xl font-semibold tracking-tight">CodeMentor<span className="text-[#648552]">.</span></p><p className="text-xs text-[#65716b]">Your programming learning workspace</p></div></div>
      <section className="w-full max-w-md rounded-2xl border border-[#dce5d7] bg-white p-6 shadow-sm sm:p-8">{children}</section>
      <p className="mt-7 text-center text-xs text-[#65716b]">Learn with purpose. Build your programming foundation.</p>
    </main>
  );
}
