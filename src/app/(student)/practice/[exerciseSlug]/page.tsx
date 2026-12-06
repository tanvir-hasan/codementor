import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { retrieveExercise } from "@/features/practice/data";
import { retrieveDrafts, draftStorageUnavailable, type PracticeDraft } from "@/features/practice/drafts";
import { executionAvailable } from "@/features/practice/service";
import { PracticeWorkspace } from "@/features/practice/workspace";
import { LessonContent } from "@/features/learning/lesson-content";
export default async function ExercisePage({ params }: { params: Promise<{ exerciseSlug: string }> }) {
  const user = await requireUser();
  const { exerciseSlug } = await params;
  const data = await retrieveExercise(await createClient(), exerciseSlug, user.id);
  if (!data) notFound();
  let savedDrafts: PracticeDraft[] = [];
  let draftLoadError: string | undefined;
  try { savedDrafts = await retrieveDrafts(await createClient(), data.exercise.id, user.id); }
  catch { draftLoadError = draftStorageUnavailable; }
  return <><Link href="/practice" className="text-sm text-[#244b36] underline underline-offset-4">All exercises</Link><h1 className="mt-4 text-3xl font-semibold tracking-tight">{data.exercise.title}</h1><p className="mt-2 mb-7 text-sm text-[#65716b]">{data.exercise.difficulty} · Version {data.exercise.version} · {data.languages.map((language) => language.compile_standard).join(" / ")} · CPU {data.languages[0]?.cpu_time_limit ?? "—"}s · Memory {(data.languages[0]?.memory_limit ?? 0) / 1024} MiB</p><div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]"><article className="min-w-0 rounded-xl border border-[#dce5d7] bg-white p-5 sm:p-7"><LessonContent markdown={data.exercise.statement} /></article><div className="min-w-0"><PracticeWorkspace key={`${user.id}:${data.exercise.id}`} exerciseId={data.exercise.id} languages={data.languages} examples={data.examples} initialHistory={data.history} initialDrafts={savedDrafts} draftLoadError={draftLoadError} available={executionAvailable()} /></div></div></>;
}
