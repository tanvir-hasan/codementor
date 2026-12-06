import Link from "next/link";
import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { retrieveAssessments } from "@/features/assessments/data";
import { bestScore, percentage } from "@/features/assessments/contracts";
import { StartButton } from "@/features/assessments/start-button";

export default async function AssessmentsPage() {
  const user = await requireUser();
  const data = await retrieveAssessments(await createClient(), user.id);
  return <div className="space-y-7"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#65716b]">Learning checkpoints</p><h1 className="mt-2 text-3xl font-semibold">Assess your understanding</h1><p className="mt-3 max-w-2xl text-[#65716b]">Work through curated C and C++ programming tasks. Review your answers, submit a fixed record and return to your attempt history.</p></div><aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">Answer saving is available after the assessment migration is applied. Trusted grading remains unavailable; submitted answers will not run or receive invented scores.</aside>
    {!data.assessments.length && <p className="rounded-xl border bg-white p-6">No published assessments are available yet.</p>}
    <div className="grid gap-6 xl:grid-cols-2">{data.assessments.map((assessment) => {
      const items = data.items.filter((item) => item.assessment_id === assessment.id);
      const history = data.attempts.filter((attempt) => attempt.assessment_id === assessment.id);
      const active = history.find((attempt) => attempt.status !== "completed");
      const best = bestScore(history);
      return <article key={assessment.id} className="rounded-2xl border border-[#e0e6da] bg-white p-6"><p className="text-xs font-semibold uppercase tracking-wider text-[#65716b]">{data.subjects.find((subject) => subject.id === assessment.subject_id)?.title} · Version {assessment.version}{assessment.is_baseline ? " · Baseline" : ""}</p><h2 className="mt-3 text-xl font-semibold">{assessment.title}</h2><p className="mt-3 text-sm leading-6 text-[#65716b]">{assessment.description}</p><p className="mt-4 text-sm font-medium">{items.length} questions · {items.reduce((sum, item) => sum + item.max_points, 0)} marks · C / C++</p><p className="mt-2 text-sm">Best completed score: {best === null ? "Not available" : `${best}%`}</p>
        {active ? <Link className="mt-5 inline-block rounded-lg bg-[#244b36] px-5 py-3 text-sm font-semibold text-white" href={`/assessments/attempts/${active.id}${active.status === "submitted" ? "/results" : ""}`}>{active.status === "in_progress" ? "Continue attempt" : "View pending result"}</Link> : <StartButton assessmentId={assessment.id} />}
        <h3 className="mt-6 text-sm font-semibold">Previous attempts</h3>{!history.length ? <p className="mt-2 text-sm text-[#65716b]">You have not started this assessment.</p> : <ul className="mt-2 space-y-2 text-sm">{history.map((attempt) => <li key={attempt.id}><Link className="underline" href={`/assessments/attempts/${attempt.id}${attempt.status !== "in_progress" ? "/results" : ""}`}>Attempt {attempt.attempt_number} · {attempt.language === "c" ? "C" : "C++"} · {attempt.status.replaceAll("_", " ")}</Link><span className="ml-2">{percentage(attempt) === null ? "No final marks" : `${percentage(attempt)}%`}</span></li>)}</ul>}</article>;
    })}</div></div>;
}
