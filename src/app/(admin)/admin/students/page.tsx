import { getAdminStudentDirectory } from "@/features/admin/data";
import { adminFailure } from "@/features/admin/feedback";
import { StudentDirectory } from "@/features/admin/student-directory";
import type { SearchParams } from "@/features/admin/contracts";
export const metadata = { title: "Registered Users" };
export default async function RegisteredUsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  let result: Awaited<ReturnType<typeof getAdminStudentDirectory>>;
  try { result = await getAdminStudentDirectory(await searchParams); }
  catch (error) { return adminFailure(error); }
  return <StudentDirectory {...result} />;
}
