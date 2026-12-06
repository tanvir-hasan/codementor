import Link from "next/link";
import { Icon, type IconName } from "@/components/icon";

type NavigationItem = {
  label: string;
  icon: IconName;
  href?: string;
};

const navigation: NavigationItem[] = [
  { label: "Dashboard", icon: "dashboard", href: "/dashboard" },
  { label: "Learn", icon: "book", href: "/learn" },
  { label: "Practice", icon: "code", href: "/practice" },
  { label: "Assessments", icon: "assessment", href: "/assessments" },
  { label: "Competency", icon: "target", href: "/competency" },
  { label: "Analytics", icon: "chart", href: "/analytics" },
];

export function PlatformNavigation({
  active = "Dashboard",
}: {
  active?: "Dashboard" | "Learn" | "Practice" | "Assessments" | "Analytics" | "Competency";
}) {
  return (
    <aside className="flex flex-col bg-[#172b2a] text-white lg:fixed lg:inset-y-0 lg:w-60">
      <div className="flex items-center gap-3 px-6 py-7 lg:px-7 lg:py-9">
        <span className="flex size-9 items-center justify-center rounded-xl bg-[#c3edac] text-[#193c2c]">
          <Icon name="code" className="size-5" />
        </span>
        <div>
          <p className="text-lg font-semibold tracking-tight">
            CodeMentor<span className="text-[#c3edac]">.</span>
          </p>
          <p className="mt-0.5 text-[10px] tracking-[0.14em] text-[#bed0ca] uppercase">
            Your learning workspace
          </p>
        </div>
      </div>

      <nav aria-label="Main navigation" className="px-4 pb-4 lg:mt-7">
        <p className="mb-3 hidden px-3 text-[10px] font-semibold tracking-[0.17em] text-[#a6beb5] uppercase lg:block">
          Workspace
        </p>
        <ul className="flex flex-wrap gap-1 lg:flex-col">
          {navigation.map(({ label, icon, href }) => {
            const isActive = active === label;
            const className = `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm ${
              isActive
                ? "bg-[#c3edac] font-semibold text-[#183929]"
                : "text-[#c5d4ce] hover:bg-white/10"
            }`;

            return (
              <li key={label} className="min-w-0">
                {href ? (
                  <Link
                    href={href}
                    aria-current={isActive ? "page" : undefined}
                    className={className}
                  >
                    <Icon name={icon} />
                    <span>{label}</span>
                    {isActive && (
                      <span className="ml-auto hidden size-1.5 rounded-full bg-[#345f37] lg:block" />
                    )}
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    title={`${label} is planned for a future milestone`}
                    className={`${className} cursor-not-allowed opacity-75`}
                  >
                    <Icon name={icon} />
                    <span>{label}</span>
                    <span className="ml-auto hidden text-[10px] text-[#a6beb5] lg:block">
                      Planned
                    </span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto hidden px-6 pb-7 lg:block">
        <div className="rounded-xl border border-white/15 p-4">
          <span className="mb-3 inline-block size-2 rounded-full bg-[#c3edac]" />
          <p className="text-sm font-medium">
            A little practice.
            <br />
            A stronger foundation.
          </p>
          <p className="mt-2 text-xs leading-5 text-[#b7cbc2]">
            Learn the concepts behind the code, one step at a time.
          </p>
        </div>
        <p className="mt-6 text-[10px] tracking-[0.13em] text-[#a6beb5] uppercase">
          C &amp; C++ · Student edition
        </p>
      </div>
    </aside>
  );
}
