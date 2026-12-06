import Link from "next/link";
import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { getCurriculum } from "@/features/learning/queries";
import { CourseProgress } from "@/features/learning/course-progress";
import { completeCurriculum, retrieveActivity } from "@/features/analytics/data";
import { summarizeAnalytics, timestamp } from "@/features/analytics/summary";

const card = "rounded-xl border border-[#e0e5dd] bg-white p-5 sm:p-6";
function DateLabel({ value }: { value: string | null }) {
  return timestamp(value) === null ? <>Date unavailable</> : <time dateTime={value!}>{new Date(value!).toLocaleString("en-GB", { timeZone: "UTC" })} UTC</time>;
}
export default async function AnalyticsPage() {
  const user = await requireUser();
  const client = await createClient();
  const initial = await getCurriculum();
  const [curriculum, activity] = await Promise.all([completeCurriculum(client, user.id, initial), retrieveActivity(client, user.id)]);
  const data = summarizeAnalytics(curriculum, activity);
  return <div className="space-y-7">
    <div><p className="text-xs font-semibold uppercase tracking-wider text-[#65716b]">Your recorded learning</p><h1 className="mt-2 text-3xl font-semibold">Learning analytics</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-[#65716b]">A read-only overview of your lesson progress and saved activity. Lesson completion records participation, not demonstrated programming competency.</p></div>
    <section aria-label="Learning overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[
      ["Published lessons", data.overview.total], ["Completed lessons", data.overview.completed],
      ["Remaining lessons", data.overview.remaining], ["Overall completion", data.overview.percent === null ? "Not available" : `${data.overview.percent}%`],
    ].map(([label, value]) => <article key={label} className={card}><h2 className="text-sm text-[#65716b]">{label}</h2><p className="mt-3 text-3xl font-semibold">{value}</p></article>)}</section>
    <section className={card} aria-labelledby="subject-progress"><h2 id="subject-progress" className="text-xl font-semibold">Progress by subject</h2>{!data.subjects.length ? <p className="mt-4 text-sm text-[#65716b]">No subjects are published yet.</p> : <div className="mt-5 grid gap-6 md:grid-cols-2">{data.subjects.map((subject) => <article key={subject.id}><h3 className="mb-3 font-semibold"><Link className="underline underline-offset-4" href={`/learn/${subject.slug}`}>{subject.title}</Link></h3><CourseProgress {...subject.progress} />{subject.progress.total === 0 && <p className="mt-2 text-sm text-[#65716b]">No published lessons in this subject.</p>}</article>)}</div>}<p className="mt-4 text-xs leading-5 text-[#65716b]">Only completion of the current published lesson version counts. Updated lessons remain to be completed.</p></section>
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className={card} aria-labelledby="practice-activity"><h2 id="practice-activity" className="text-xl font-semibold">Practice activity</h2><p className="mt-2 text-sm leading-6 text-[#65716b]">Stored requests only. Execution remains suspended. Drafts and assessment answer snapshots are excluded.</p><div className="mt-5 grid gap-5 sm:grid-cols-2">{data.practice.map((group) => <article key={group.mode}><h3 className="font-semibold">{group.mode === "sample" ? "Sample run records" : "Evaluation submissions"}</h3><p className="mt-2 text-2xl font-semibold">{group.total}</p>{group.total === 0 ? <p className="mt-3 text-sm text-[#65716b]">No recorded requests.</p> : <dl className="mt-3 space-y-2 text-sm">{group.statuses.map((status) => <div key={status.status} className="flex justify-between gap-3"><dt>{status.label}</dt><dd>{status.count}</dd></div>)}</dl>}</article>)}</div><p className="mt-5 text-xs leading-5 text-[#65716b]">Evaluation unavailable indicates infrastructure or uncertain execution state, not an academic failure. Completed records are historical statuses, not independently verified competency evidence.</p><Link href="/practice" className="mt-4 inline-block text-sm font-semibold text-[#244b36] underline">Open Practice Lab</Link></section>
      <section className={card} aria-labelledby="assessment-activity"><h2 id="assessment-activity" className="text-xl font-semibold">Assessment activity</h2><dl className="mt-5 space-y-3 text-sm">{[
        ["Total attempts", data.attempts.total], ["In progress", data.attempts.inProgress], ["Submitted", data.attempts.submitted],
        ["Completed", data.attempts.completed], ["Grading unavailable", data.attempts.unavailable],
      ].map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>{data.attempts.total === 0 && <p className="mt-4 text-sm text-[#65716b]">You have no recorded assessment attempts.</p>}<p className="mt-5 text-xs leading-5 text-[#65716b]">Grading unavailable is a subset of attempts, not an additional attempt count. Submitted answers are not graded. Completed reflects the stored lifecycle, including all-unanswered completion; this page does not verify grading evidence.</p><Link href="/assessments" className="mt-4 inline-block text-sm font-semibold text-[#244b36] underline">View assessments and attempts</Link></section>
    </div>
    <section className={card} aria-labelledby="saved-drafts"><h2 id="saved-drafts" className="text-xl font-semibold">Saved Practice drafts</h2>{data.drafts === null ? <p className="mt-3 text-sm text-[#65716b]">Draft statistics are unavailable. Other analytics are unaffected.</p> : <><p className="mt-3 text-sm"><strong>{data.drafts.count}</strong> currently saved drafts</p>{data.drafts.count > 0 ? <p className="mt-2 text-sm text-[#65716b]">Latest update: <DateLabel value={data.drafts.latestUpdate} /></p> : <p className="mt-2 text-sm text-[#65716b]">No saved drafts yet.</p>}<p className="mt-3 text-xs text-[#65716b]">Current saved copies only, not a lifetime count of saves or submissions.</p></>}</section>
    <section className={card} aria-labelledby="recent-activity"><h2 id="recent-activity" className="text-xl font-semibold">Recent recorded activity</h2><p className="mt-2 text-xs leading-5 text-[#65716b]">Up to 15 latest dated events, newest first; times are UTC. This is not a complete visit history. Lesson records retain the latest recorded completion version; missing dates are omitted. No study time or lesson-open activity is inferred.</p>{!data.recent.length ? <p className="mt-5 text-sm text-[#65716b]">No dated activity is available yet.</p> : <ol className="mt-5 divide-y divide-[#e0e5dd]">{data.recent.map((event) => <li key={event.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-5"><Link href={event.href} className="min-w-0 break-words text-sm font-medium text-[#244b36] underline underline-offset-4">{event.label}</Link><span className="shrink-0 text-xs text-[#65716b]"><DateLabel value={event.timestamp} /></span></li>)}</ol>}</section>
  </div>;
}
