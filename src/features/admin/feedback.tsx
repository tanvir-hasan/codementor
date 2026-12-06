import Link from "next/link";
import { AdminAuthorizationError } from "./authorization";
import { AdminDataError, AdminInputError } from "./contracts";

export function adminFailure(error: unknown) {
  const denied = error instanceof AdminAuthorizationError, invalid = error instanceof AdminInputError;
  if (!denied && !invalid && !(error instanceof AdminDataError)) throw error; // Preserve sign-in redirects.
  return <section role="alert" className="rounded-xl border border-[#dce3dc] bg-white p-6 sm:p-8"><h1 className="text-2xl font-semibold">{denied ? "Administrator access unavailable" : invalid ? "Page address unavailable" : "Administration data unavailable"}</h1><p className="mt-3 max-w-xl text-sm leading-6 text-[#65716b]">{denied ? "This account cannot access this administration area, or access could not be verified." : invalid ? "The page address is invalid or its cursor has changed. Return to the first page to continue." : "The requested data could not be loaded. Missing counts have not been represented as zero. Please try again."}</p><div className="mt-5 flex flex-wrap gap-5 text-sm font-semibold text-[#244b36]"><Link href="/dashboard" className="underline">Student dashboard</Link>{!denied && <Link href="/admin" className="underline">Admin overview</Link>}{invalid && <><Link href="/admin/students" className="underline">Registered Users: first page</Link><Link href="/admin/content" className="underline">Published content: first page</Link></>}</div></section>;
}
