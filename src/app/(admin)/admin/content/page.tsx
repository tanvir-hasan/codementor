import { getAdminContentOverview } from "@/features/admin/data";
import { adminFailure } from "@/features/admin/feedback";
import { ContentOverview } from "@/features/admin/content-overview";
import type { SearchParams } from "@/features/admin/contracts";
export const metadata = { title: "Published Content" };
export default async function PublishedContentPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  let result: Awaited<ReturnType<typeof getAdminContentOverview>>;
  try { result = await getAdminContentOverview(await searchParams); }
  catch (error) { return adminFailure(error); }
  return <ContentOverview {...result} />;
}
