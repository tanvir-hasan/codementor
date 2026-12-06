import { notFound } from "next/navigation";
import { z } from "zod";
import { contentKind } from "@/features/admin/cms-contracts";
import { getCmsEditor } from "@/features/admin/cms-data";
import { CmsEditor } from "@/features/admin/cms-editor";
import { adminFailure } from "@/features/admin/feedback";
export default async function EditContentPage({ params, searchParams }: { params: Promise<{ kind: string; id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { kind, id } = await params;
  if (!contentKind.safeParse(kind).success || !z.uuid().safeParse(id).success) notFound();
  let editor: Awaited<ReturnType<typeof getCmsEditor>>;
  try { editor = await getCmsEditor(kind, id); }
  catch (error) { return adminFailure(error); }
  return <CmsEditor key={`${id}:${editor.detail?.record.cms_revision}`} {...editor} saved={(await searchParams).saved === "1"} />;
}
