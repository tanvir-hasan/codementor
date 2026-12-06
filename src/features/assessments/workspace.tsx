"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LessonContent } from "@/features/learning/lesson-content";
import { persistAnswer, finishAssessment } from "./actions";
import type { AssessmentDetail } from "./contracts";

const CodeEditor = dynamic(() => import("@/features/practice/monaco-editor"), { ssr: false, loading: () => <p role="status">Loading editor…</p> });
const button = "rounded-lg border border-[#ccd6c5] px-4 py-2 text-sm font-medium disabled:opacity-50";

export function AssessmentWorkspace({ detail }: { detail: AssessmentDetail }) {
  const { attempt, assessment, items } = detail;
  const [answers, setAnswers] = useState(items.map((item) => ({ source: item.draft_source, answered: item.answered, dirty: false })));
  const [revision, setRevision] = useState(attempt.revision);
  const [index, setIndex] = useState(0);
  const [review, setReview] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const dirty = answers.some((answer) => answer.dirty);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save(itemIndex: number, answered: boolean, currentRevision: number) {
    const result = await persistAnswer({ attemptId: attempt.id, revision: currentRevision, itemId: items[itemIndex].id, source: answers[itemIndex].source, answered });
    if (result.error || result.revision === undefined) { setError(result.error ?? "Save could not be confirmed."); return null; }
    setRevision(result.revision);
    setAnswers((previous) => previous.map((answer, i) => i === itemIndex ? { ...answer, answered, dirty: false } : answer));
    return result.revision;
  }
  const current = items[index];
  const answer = answers[index];
  const included = answers.filter((value) => value.answered).length;
  return <div className="space-y-6">
    <div><p className="text-xs font-semibold uppercase tracking-wider text-[#65716b]">Attempt {attempt.attempt_number} · Version {assessment.version} · {attempt.language === "c" ? "C11" : "C++17"}</p><h1 className="mt-2 text-3xl font-semibold">{assessment.title}</h1><p className="mt-3 text-sm text-[#65716b]">{included} of {items.length} answers included. {dirty ? "Unsaved edits remain in this tab." : "All changes saved."}</p><progress aria-label="Answers included" value={included} max={items.length} className="mt-3 w-full accent-[#244b36]" /></div>
    <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">Trusted assessment grading is unavailable. You can save and submit answers, but no code will run and answered attempts will remain pending without marks. A submitted attempt cannot be edited or retaken until completed.</aside>
    <nav aria-label="Assessment questions" className="flex flex-wrap gap-2">{items.map((item, i) => <button key={item.id} disabled={pending} aria-current={!review && i === index ? "step" : undefined} onClick={() => { setIndex(i); setReview(false); }} className={`${button} ${!review && i === index ? "bg-[#dcedd1]" : "bg-white"}`}>{i + 1}. {answers[i].answered ? "Included" : "Unanswered"}{answers[i].dirty ? " *" : ""}</button>)}<button disabled={pending} className={button} onClick={() => setReview(true)}>Review answers</button></nav>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
    {feedback && <p role="status" className="text-sm text-[#244b36]">{feedback}</p>}
    {review ? <section className="rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">Review before submission</h2><p className="mt-3 text-sm">Draft-only answers are not included. Unanswered items receive zero only when the whole attempt can be validly finalized. Submission locks every answer.</p><ol className="my-5 space-y-3">{items.map((item, i) => <li key={item.id}><button className="text-left underline" onClick={() => { setIndex(i); setReview(false); }}>{i + 1}. {item.title}</button><span className="ml-3 text-sm">{answers[i].answered ? "Included answer" : "Unanswered / draft only"} · {item.possible_points} marks{answers[i].dirty ? " · unsaved edits" : ""}</span></li>)}</ol><button disabled={pending} className={`${button} bg-[#244b36] text-white`} onClick={() => {
      if (!window.confirm(`Submit ${included} included answers and ${items.length - included} unanswered items? You cannot edit after submission.`)) return;
      startTransition(async () => {
        setError(""); setFeedback("");
        let nextRevision = revision;
        for (let i = 0; i < items.length; i++) {
          if (!answers[i].dirty) continue;
          const saved = await save(i, answers[i].answered, nextRevision);
          if (saved === null) return;
          nextRevision = saved;
        }
        const result = await finishAssessment({ attemptId: attempt.id, revision: nextRevision });
        if (result.error) setError(result.error);
        else router.push(`/assessments/attempts/${attempt.id}/results`);
      });
    }}>{pending ? "Saving and submitting…" : "Confirm final submission"}</button></section> : <>
      <section className="min-w-0 rounded-xl border bg-white p-5 sm:p-7"><p className="text-sm text-[#65716b]">Question {index + 1} of {items.length} · {current.possible_points} marks</p><h2 className="mt-2 text-2xl font-semibold">{current.title}</h2><LessonContent markdown={current.statement} /><h3 className="mt-6 font-semibold">Public examples</h3><div className="mt-3 grid gap-4 md:grid-cols-2">{current.examples.map((example, i) => <figure key={i} className="min-w-0 rounded-lg bg-[#f3f6ef] p-4 text-sm"><figcaption className="font-semibold">Example {i + 1}</figcaption><p className="mt-2">Input</p><pre className="overflow-x-auto">{example.input}</pre><p className="mt-2">Expected output</p><pre className="overflow-x-auto">{example.expected_output}</pre><p className="mt-2">{example.explanation}</p></figure>)}</div></section>
      <section className="min-w-0 overflow-hidden rounded-xl border bg-white"><div className="flex flex-wrap items-center justify-between gap-3 p-4"><h3 className="font-semibold">Your {attempt.language === "c" ? "C" : "C++"} answer</h3><span className="text-xs">32 KiB maximum · No execution available</span></div><div inert={pending}><CodeEditor value={answer.source} language={attempt.language} onChange={(source) => setAnswers((previous) => previous.map((value, i) => i === index ? { ...value, source, dirty: true } : value))} /></div><div className="flex flex-wrap gap-3 p-4"><button disabled={pending} className={`${button} bg-[#244b36] text-white`} onClick={() => startTransition(async () => { setError(""); if (await save(index, true, revision) !== null) setFeedback("Answer saved and included for final submission."); })}>Save and include answer</button><button disabled={pending} className={button} onClick={() => startTransition(async () => { setError(""); if (await save(index, false, revision) !== null) setFeedback("Draft saved. This question is currently unanswered."); })}>Save draft / leave unanswered</button></div></section>
      <div className="flex justify-between"><button className={button} disabled={pending || index === 0} onClick={() => setIndex(index - 1)}>Previous question</button><button className={button} disabled={pending} onClick={() => index + 1 < items.length ? setIndex(index + 1) : setReview(true)}>{index + 1 < items.length ? "Next question" : "Review answers"}</button></div>
    </>}
  </div>;
}
