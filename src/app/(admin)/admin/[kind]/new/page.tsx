import { notFound } from "next/navigation";
import { z } from "zod";
import { contentKind } from "@/features/admin/cms-contracts";
import { getCmsEditor } from "@/features/admin/cms-data";
import { CmsEditor } from "@/features/admin/cms-editor";
import { adminFailure } from "@/features/admin/feedback";
export default async function NewContentPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ copyFrom?: string | string[] }> }) {
  const { kind } = await params, { copyFrom } = await searchParams;
  if (!contentKind.safeParse(kind).success || (copyFrom !== undefined && (!z.uuid().safeParse(copyFrom).success || !["exercises", "assessments"].includes(kind)))) notFound();
  let editor: Awaited<ReturnType<typeof getCmsEditor>>;
  try { editor = await getCmsEditor(kind, copyFrom as string | undefined); }
  catch (error) { return adminFailure(error); }
  return <CmsEditor key={`${kind}:${copyFrom ?? "new"}`} {...editor} copyFrom={copyFrom as string | undefined} />;
}
