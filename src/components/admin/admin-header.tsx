import { SignOutButton } from "@/features/auth/sign-out-button";
export function AdminHeader() {
  return <header className="flex min-h-20 flex-wrap items-center justify-between gap-4 border-b border-[#e0e5dd] bg-white px-5 py-4 sm:px-9"><div><p className="text-sm font-semibold">Administration workspace</p><p className="mt-1 text-xs text-[#65716b]">Content management · Registered Users remains read-only</p></div><SignOutButton /></header>;
}
