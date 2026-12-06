import Link from "next/link";
import { Icon } from "@/components/icon";
import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { getCurriculum } from "@/features/learning/queries";
import { completeCurriculum } from "@/features/analytics/data";
import { retrieveTopicCatalog } from "@/features/competency/data";
import { buildCompetencyProfile, evidenceExplanation } from "@/features/competency/profile";

const card = "rounded-xl border border-[#e0e5dd] bg-white p-5 sm:p-6";
export default async function CompetencyPage() {
  const user = await requireUser();
  const client = await createClient();
  const initial = await getCurriculum();
  const [curriculum, catalog] = await Promise.all([completeCurriculum(client, user.id, initial), retrieveTopicCatalog(client)]);
  const subjects = buildCompetencyProfile(curriculum, catalog, user.id);
  return <div className="space-y-7">
    <div><p className="text-xs font-semibold uppercase tracking-wider text-[#65716b]">Understand your learning evidence</p><h1 className="mt-2 text-3xl font-semibold">Competency Profile</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-[#65716b]">CodeMentor tracks learning evidence to help you understand your programming development. This profile shows published topics, related exercises and recorded lesson participation. Completing lessons or saving code does not automatically establish programming competency.</p></div>
    <section aria-label="Understanding the evidence" className="grid gap-4 md:grid-cols-3">
      <article className={card}><Icon name="book" className="mb-3 size-6 text-[#4d6843]" /><h2 className="font-semibold">Learning participation</h2><p className="mt-3 text-sm leading-6 text-[#65716b]">Completed current-version lessons show recorded participation. They do not demonstrate mastery of a topic or of either programming language.</p></article>
      <article className={card}><Icon name="code" className="mb-3 size-6 text-[#4d6843]" /><h2 className="font-semibold">Practice activity</h2><p className="mt-3 text-sm leading-6 text-[#65716b]">Practice attempts, sample runs and saved drafts are activity, not verified competency. Execution remains suspended.</p><Link href="/analytics" className="mt-4 inline-block text-sm font-semibold text-[#244b36] underline">Review recorded activity</Link></article>
      <article className={card}><Icon name="target" className="mb-3 size-6 text-[#4d6843]" /><h2 className="font-semibold">Demonstrated competency</h2><p className="mt-3 text-sm leading-6 text-[#65716b]">Trustworthy conclusions require validated assessment evidence. Legacy provider verdicts and pending assessment results are not verified evidence. No competency scores are calculated here.</p></article>
    </section>
    {!subjects.length && <section className={card}><h2 className="text-xl font-semibold">No published subjects yet</h2><p className="mt-3 text-sm text-[#65716b]">Topic coverage will appear when subjects and their programming topics are available.</p></section>}
    {subjects.map((subject) => <section key={subject.id} className={card} aria-labelledby={`subject-${subject.id}`}>
      <h2 id={`subject-${subject.id}`} className="text-2xl font-semibold">{subject.title}</h2>
      <div className="mt-4 rounded-lg border border-[#dbe5d3] bg-[#edf3e9] p-4"><h3 className="text-sm font-semibold">Subject learning participation</h3>{subject.participation.total === 0 ? <p className="mt-2 text-sm text-[#65716b]">No published lessons in this subject.</p> : <><p className="mt-2 text-sm">{subject.participation.completed} of {subject.participation.total} current-version lessons completed</p><progress aria-label={`${subject.title} lesson participation, not competency`} value={subject.participation.completed} max={subject.participation.total} className="mt-3 block h-2 w-full accent-[#426b43]" /></>}<p className="mt-3 text-xs leading-5 text-[#65716b]">Participation is shown for the subject only. No lesson-to-topic mapping or separate C/C++ mastery is inferred.</p><Link href={`/learn/${subject.slug}`} className="mt-3 inline-block text-sm font-semibold text-[#244b36] underline">Browse subject lessons</Link></div>
      {!subject.topics.length ? <p className="mt-5 text-sm text-[#65716b]">No programming topics are configured for this published subject.</p> : <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">{subject.topics.map((topic) => <article key={topic.id} className="min-w-0 rounded-xl border border-[#e0e5dd] p-5"><h3 className="text-lg font-semibold">{topic.title}</h3><p className="mt-3 inline-block rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-950">{topic.evidenceStatus}</p><p className="mt-3 text-sm leading-6 text-[#65716b]">{evidenceExplanation}</p><h4 className="mt-5 text-sm font-semibold">Related Practice exercises</h4>{!topic.families.length ? <p className="mt-2 text-sm text-[#65716b]">No published exercises are linked to this topic.</p> : <ul className="mt-3 space-y-4">{topic.families.map((family) => <li key={family.familyId}><ul className="space-y-2">{family.versions.map((exercise) => <li key={exercise.id}><Link href={`/practice/${exercise.slug}`} className="break-words text-sm font-medium text-[#244b36] underline underline-offset-4">{exercise.title} · Version {exercise.version}</Link></li>)}</ul>{family.versions.length > 1 && <p className="mt-1 text-xs text-[#65716b]">Published versions of the same exercise family, newest first.</p>}</li>)}</ul>}<p className="mt-4 text-xs leading-5 text-[#65716b]">Exercise links show topic coverage, not completed work or a competency recommendation.</p></article>)}</div>}
    </section>)}
  </div>;
}
