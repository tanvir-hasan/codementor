"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";
const items: { href: string; label: string; icon: IconName }[] = [
  { href: "/admin", label: "Overview", icon: "dashboard" },
  { href: "/admin/students", label: "Registered Users", icon: "layers" },
  { href: "/admin/content", label: "Published Content", icon: "book" },
];
const management = ["subjects", "lessons", "exercises", "assessments"] as const;
export function AdminNavigation() {
  const pathname = usePathname();
  return <aside className="flex flex-col overflow-y-auto bg-[#20352f] text-white lg:fixed lg:inset-y-0 lg:w-60"><div className="px-6 py-6 lg:py-9"><Link href="/admin" className="text-xl font-semibold">CodeMentor<span className="text-[#c3edac]">.</span></Link><p className="mt-2 text-xs tracking-wider text-[#c3edac] uppercase">Administration</p></div><nav aria-label="Administration navigation" className="px-4 pb-5"><ul className="flex flex-wrap gap-2 lg:flex-col">{items.map((item) => <li key={item.href}><Link href={item.href} prefetch={false} aria-current={pathname === item.href ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm ${pathname === item.href ? "bg-[#c3edac] font-semibold text-[#20352f]" : "text-[#d0ddd5] hover:bg-white/10"}`}><Icon name={item.icon} />{item.label}</Link></li>)}</ul><h2 className="mt-6 px-3 text-xs font-semibold tracking-wide text-[#c3edac] uppercase">Content Management</h2><ul className="mt-2 flex flex-wrap gap-2 lg:flex-col">{management.map(kind => { const href = `/admin/${kind}`, active = pathname === href || pathname.startsWith(`${href}/`); return <li key={kind}><Link href={href} prefetch={false} aria-current={active ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg px-3 text-sm capitalize ${active ? "bg-[#c3edac] font-semibold text-[#20352f]" : "text-[#d0ddd5] hover:bg-white/10"}`}>{kind}</Link></li>; })}</ul></nav><div className="mt-auto px-6 pb-6 text-xs leading-6 text-[#c7d5cd]"><p>Content administration · No hard deletion</p><Link href="/dashboard" className="underline underline-offset-4">Return to student area</Link></div></aside>;
}
