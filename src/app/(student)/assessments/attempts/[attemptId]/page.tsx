import { z } from "zod";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { retrieveAttempt } from "@/features/assessments/data";
import { AssessmentWorkspace } from "@/features/assessments/workspace";

export default async function AttemptPage({ params }: { params: Promise<{ attemptId: string }> }) {
  await requireUser();
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();
  const detail = await retrieveAttempt(await createClient(), attemptId);
  if (!detail) notFound();
  if (detail.attempt.status !== "in_progress") redirect(`/assessments/attempts/${attemptId}/results`);
  return <AssessmentWorkspace key={`${detail.attempt.id}:${detail.attempt.revision}`} detail={detail} />;
}
