import Link from "next/link";
import { z } from "zod";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { retrieveAttempt } from "@/features/assessments/data";
import { percentage } from "@/features/assessments/contracts";

export default async function ResultsPage({ params }: { params: Promise<{ attemptId: string }> }) {
  await requireUser();
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();
  const detail = await retrieveAttempt(await createClient(), attemptId);
  if (!detail) notFound();
  const { attempt, assessment, items } = detail;
  if (attempt.status === "in_progress") redirect(`/assessments/attempts/${attemptId}`);
  const completed = attempt.status === "completed";
  return <div className="space-y-6"><Link className="text-sm underline" href="/assessments">All assessments and attempts</Link><h1 className="text-3xl font-semibold">{assessment.title}</h1><p>Version {assessment.version} · Attempt {attempt.attempt_number} · {attempt.language === "c" ? "C" : "C++"}</p>
    <section className={completed ? "rounded-xl border bg-white p-6" : "rounded-xl border border-[#dbe5d3] bg-[#eaf0e2] p-6"}><h2 className="text-xl font-semibold">{completed ? "Completed result" : "Submission successful"}</h2>{completed ? <><p className="mt-4 text-3xl font-semibold">{attempt.earned_points} / {attempt.possible_points} marks · {percentage(attempt)}%</p><p className="mt-2 text-sm">Completed {new Date(attempt.completed_at!).toLocaleString("en-GB", { timeZone: "UTC" })} UTC</p></> : <><p className="mt-3 text-sm leading-6">Your assessment answers have been submitted and locked. You can review your submitted answers below, but they can no longer be edited.</p><aside className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-950" aria-labelledby="grading-unavailable-heading"><h3 id="grading-unavailable-heading" className="text-sm font-semibold">Automatic grading unavailable</h3><p className="mt-2 text-sm leading-6">Your answers have not been automatically evaluated. No code was executed, and marks, percentages and grades are not available.</p></aside><p className="mt-4 text-sm leading-6">A retake becomes available after this attempt completes.</p></>}</section>
    <section className="rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">{completed ? "Question-level results" : "Submitted answers"}</h2><ol className="mt-5 space-y-5">{items.map((item) => <li key={item.id} className="border-t pt-4"><h3 className="font-semibold">{item.position}. {item.title}</h3><p className="mt-2 text-sm">{completed ? `${item.earned_points} / ${item.possible_points} marks` : `Marks unavailable · Possible marks: ${item.possible_points}`} · {!item.answered ? "Unanswered" : completed ? item.earned_points === item.possible_points ? "All tests passed" : item.earned_points === 0 ? "No tests passed" : "Partially correct" : "Answer submitted"}</p>{item.answered && <details className="mt-3"><summary className="cursor-pointer text-sm underline">Review submitted source</summary><pre className="mt-3 overflow-x-auto rounded-lg bg-[#172b2a] p-4 text-sm text-white"><code>{item.draft_source}</code></pre></details>}</li>)}</ol></section>
  </div>;
}
