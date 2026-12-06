import { getAdminOverview } from "@/features/admin/data";
import { adminFailure } from "@/features/admin/feedback";
import { AdminOverview } from "@/features/admin/overview";
export const metadata = { title: "Overview" };
export default async function AdminOverviewPage() {
  let data: Awaited<ReturnType<typeof getAdminOverview>>;
  try { data = await getAdminOverview(); }
  catch (error) { return adminFailure(error); }
  return <AdminOverview data={data} />;
}
