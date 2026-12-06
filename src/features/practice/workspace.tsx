"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ExerciseExample, ExerciseLanguage } from "@/types/database";
import { detailView, isPending, verdictLabels, type SubmissionDetail, type SubmissionView } from "./contracts";
import { draftView, type PracticeDraft } from "./drafts";

const CodeEditor = dynamic(() => import("./monaco-editor"), { ssr: false, loading: () => <p role="status" className="p-5 text-sm">Preparing editor…</p> });
type Props = { exerciseId: string; languages: ExerciseLanguage[]; examples: ExerciseExample[]; initialHistory: SubmissionView[]; available: boolean; initialDrafts?: PracticeDraft[]; draftLoadError?: string };

export function PracticeWorkspace({ exerciseId, languages, examples, initialHistory, available, initialDrafts = [], draftLoadError }: Props) {
  const [language, setLanguage] = useState<"c" | "cpp">(initialDrafts[0]?.language ?? languages[0]?.language ?? "c");
  const [drafts, setDrafts] = useState<Record<string, string>>(Object.fromEntries(languages.map((item) => [item.language, initialDrafts.find((saved) => saved.language === item.language)?.source_code ?? item.starter_code])));
  const [savedDrafts, setSavedDrafts] = useState<Record<string, PracticeDraft | undefined>>(Object.fromEntries(initialDrafts.map((saved) => [saved.language, saved])));
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftMessage, setDraftMessage] = useState("");
  const [draftError, setDraftError] = useState(draftLoadError ?? "");
  const [simple, setSimple] = useState(false);
  const [busy, setBusy] = useState(false);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<SubmissionDetail | null>(null);
  const [history, setHistory] = useState(initialHistory);
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const accept = useCallback((data: SubmissionDetail) => {
    setDetail(data);
    setHistory((rows) => [data.submission, ...rows.filter((row) => row.id !== data.submission.id)].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20));
  }, []);
  const selectedId = detail?.submission.id;
  const selectedStatus = detail?.submission.status;
  const unsaved = Object.values(dirty).some(Boolean);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (unsaved) event.preventDefault(); };
    const navigate = (event: MouseEvent) => {
      if (!unsaved || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const target = new URL(anchor.href, window.location.href);
      if (target.origin === window.location.origin && target.pathname === window.location.pathname && target.search === window.location.search) return;
      if (!window.confirm("You have unsaved Practice edits. Leave without saving them?")) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", navigate, true);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", navigate, true); };
  }, [unsaved]);

  function edit(source: string) {
    setDrafts((old) => ({ ...old, [language]: source }));
    const baseline = savedDrafts[language]?.source_code ?? languages.find((item) => item.language === language)?.starter_code ?? "";
    setDirty((old) => ({ ...old, [language]: source !== baseline }));
    setDraftMessage("");
  }
  async function changeDraft(remove: boolean) {
    if (draftBusy || draftLoadError || languages.length === 0) return;
    const saved = savedDrafts[language];
    if (remove && (!saved || !window.confirm("Delete this language's saved draft? The code in your editor will be kept, but the saved copy will be removed."))) return;
    const source = drafts[language] ?? "";
    if (!remove && new TextEncoder().encode(source).length > 32768) { setDraftError("Drafts must fit within 32 KiB."); return; }
    setDraftBusy(true); setDraftMessage(""); setDraftError("");
    try {
      const response = await fetch(`/api/practice-drafts/${exerciseId}`, {
        method: remove ? "DELETE" : "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, revision: saved?.revision ?? 0, draftId: saved?.id ?? null, ...(!remove ? { source } : {}) }),
      });
      const raw = await response.json();
      if (!response.ok) { setDraftError(typeof raw.error === "string" ? raw.error : "Draft change could not be confirmed. Reload before retrying."); return; }
      if (remove) {
        setSavedDrafts((old) => ({ ...old, [language]: undefined }));
        setDirty((old) => ({ ...old, [language]: true }));
        setDraftMessage("Saved draft deleted. Your editor code is kept as unsaved edits.");
      } else {
        const result = draftView.parse(raw.draft);
        if (result.exercise_id !== exerciseId || result.language !== language || result.source_code !== source) throw new Error("Unexpected draft response");
        setSavedDrafts((old) => ({ ...old, [language]: result }));
        setDirty((old) => ({ ...old, [language]: false }));
        setDraftMessage("Draft saved. No code was submitted or executed.");
      }
    } catch { setDraftError("Draft change could not be confirmed. Your code is still in the editor. Reload to check the saved copy before retrying."); }
    finally { setDraftBusy(false); }
  }
  useEffect(() => {
    if (!polling || !available || !selectedId || !selectedStatus || !isPending(selectedStatus)) return;
    let stopped = false; let count = 0; let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const response = await fetch(`/api/submissions/${selectedId}`, { method: "POST", cache: "no-store" });
        const raw = await response.json();
        if (stopped) return;
        if (!response.ok) { setError(typeof raw.error === "string" ? raw.error : "Status unavailable. Reopen this submission shortly."); setPolling(false); return; }
        const data = detailView.parse(raw); accept(data);
        if (!isPending(data.submission.status)) { setPolling(false); return; }
        if (++count >= 40) { setError("Processing has not finished. Use Check status to resume; no result has been assumed."); setPolling(false); return; }
        timer = setTimeout(poll, Math.min(2500 + count * 250, 10000));
      } catch { if (!stopped) { setError("Status could not be confirmed. Use Check status or reopen history."); setPolling(false); } }
    };
    timer = setTimeout(poll, 2500);
    return () => { stopped = true; clearTimeout(timer); };
  }, [selectedId, selectedStatus, polling, available, accept]);

  async function openHistory(id: string) {
    setBusy(true); setError(""); setPolling(false);
    try {
      const response = await fetch(`/api/submissions/${id}`, { cache: "no-store" });
      const raw = await response.json();
      if (!response.ok) throw new Error("Submission unavailable.");
      // History selection is read-only, including previously pending work.
      const data = detailView.parse(raw); accept(data);
      attempt.current = null;
    } catch { setError("Saved submission could not be opened. Please try again."); }
    finally { setBusy(false); }
  }
  async function submit(mode: "sample" | "evaluate") {
    if (!available) { setError("Execution is temporarily suspended. You can still edit and view recorded history."); return; }
    const source = drafts[language] ?? "";
    if (!source.trim() || new TextEncoder().encode(source).length > 32768) { setError("Enter source code no larger than 32 KiB."); return; }
    const signature = JSON.stringify([exerciseId, language, source, mode]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
    setBusy(true); setPolling(false); setError("");
    try {
      const response = await fetch("/api/submissions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId, language, source, mode, idempotencyKey: attempt.current.key }) });
      const raw = await response.json();
      if (!response.ok) {
        if (typeof raw.submissionId === "string") await openHistory(raw.submissionId);
        setError(typeof raw.error === "string" ? raw.error : "Execution could not be confirmed.");
        return;
      }
      const data = detailView.parse(raw); accept(data); attempt.current = null; setPolling(isPending(data.submission.status));
    } catch { setError("The request could not be confirmed. Retry unchanged code to reuse the same request, or check history before starting again."); }
    finally { setBusy(false); }
  }
  const running = busy || polling;
  return <div className="space-y-6">
    <section aria-labelledby="editor-heading" className="overflow-hidden rounded-xl border border-[#dce5d7] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dce5d7] p-4"><h2 id="editor-heading" className="font-semibold">Your solution</h2><div className="flex items-center gap-3"><label className="text-sm">Language <select aria-label="Programming language" disabled={draftBusy} value={language} onChange={(event) => setLanguage(event.target.value as "c" | "cpp")} className="ml-2 min-h-10 rounded-lg border border-[#cfd9cb] px-3">{languages.map((item) => <option key={item.language} value={item.language}>{item.compile_standard}</option>)}</select></label><button type="button" onClick={() => setSimple(!simple)} className="min-h-10 rounded-lg border px-3 text-xs">{simple ? "Use Monaco" : "Use simple editor"}</button></div></div>
      <div inert={draftBusy}>{simple ? <textarea aria-label="Source code" value={drafts[language] ?? ""} onChange={(event) => edit(event.target.value)} spellCheck={false} className="h-[420px] w-full p-4 font-mono text-sm" /> : <CodeEditor value={drafts[language] ?? ""} language={language} onChange={edit} />}</div>
      <div className="space-y-3 border-t border-[#dce5d7] p-4"><p className="text-xs leading-5 text-[#65716b]">Editor: Ctrl+M toggles Tab navigation. Single source file · 32 KiB maximum. Save a private draft for each language to continue later; drafts never enter submission history.</p>
        <div className="flex flex-wrap gap-3"><button type="button" onClick={() => changeDraft(false)} disabled={draftBusy || Boolean(draftLoadError) || languages.length === 0} className="min-h-11 rounded-lg bg-[#244b36] px-4 text-sm font-semibold text-white disabled:opacity-50">{draftBusy ? "Saving changes…" : "Save Draft"}</button><button type="button" onClick={() => changeDraft(true)} disabled={draftBusy || Boolean(draftLoadError) || !savedDrafts[language]} className="min-h-11 rounded-lg border px-4 text-sm font-semibold disabled:opacity-50">Delete saved draft</button></div>
        <p role="status" aria-live="polite" className="text-xs leading-5 text-[#65716b]">{draftBusy ? "Saving draft changes…" : draftMessage || (dirty[language] ? "Unsaved edits in this language." : savedDrafts[language] ? `Saved draft loaded · ${savedDrafts[language]!.updated_at.replace("T", " ")} · ${language === "c" ? "C" : "C++"}` : "No saved draft for this language.")}{unsaved && !dirty[language] ? " Another language has unsaved edits." : ""}</p>
        {draftError && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{draftError}</p>}
        {!available && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Practice Lab execution is temporarily suspended for the demonstration. You can browse exercises, edit code and view recorded submission history. No new execution is available.</p>}
        <div className="flex flex-wrap gap-3"><button type="button" onClick={() => submit("sample")} disabled={!available || running || languages.length === 0} className="min-h-11 rounded-lg border border-[#244b36] px-4 text-sm font-semibold text-[#244b36] disabled:opacity-50">Run samples</button><button type="button" onClick={() => submit("evaluate")} disabled={!available || running || languages.length === 0} className="min-h-11 rounded-lg bg-[#244b36] px-4 text-sm font-semibold text-white disabled:opacity-50">{running ? "Processing…" : "Submit for evaluation"}</button></div><p className="text-xs leading-5 text-[#65716b]">Run samples and evaluation are execution actions. Recorded results remain readable while these actions are suspended.</p>
      </div>
    </section>
    {error && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">{error}</p>}
    <section aria-labelledby="result-heading" className="rounded-xl border border-[#dce5d7] bg-white p-5"><h2 id="result-heading" className="mb-3 font-semibold">Execution feedback</h2>
      {!detail ? <p className="text-sm text-[#65716b]">Select an existing submission below to view its recorded feedback.</p> : <>
        <p role="status" className="text-sm font-semibold">{detail.submission.status === "evaluation_error" ? "Evaluation unavailable — no grade awarded" : detail.submission.verdict ? verdictLabels[detail.submission.verdict] : "No final result recorded"}</p>
        <p className="mt-2 text-sm text-[#65716b]">{detail.submission.mode === "sample" ? "Sample run" : "Graded submission"} · {detail.submission.language === "c" ? "C" : "C++"}{detail.submission.status === "completed" ? ` · ${detail.submission.passed_tests}/${detail.submission.total_tests} cases passed` : ""}</p>
        {detail.submission.status === "evaluation_error" && <p className="mt-3 text-sm leading-6">A provider/storage failure or uncertain job state prevented grading. Your source remains saved; no new result has been assumed.</p>}
        {isPending(detail.submission.status) && <button type="button" disabled={running || !available} onClick={() => { setError(""); setPolling(true); }} className="mt-3 min-h-10 rounded-lg border px-3 text-sm disabled:opacity-50">Check status</button>}
        {detail.submission.mode === "evaluate" && <p className="mt-3 text-xs leading-5 text-[#65716b]">Hidden-case inputs, outputs and diagnostics are private. Recorded sample runs may contain public compiler/runtime diagnostics.</p>}
        {detail.samples.map((sample, index) => <div key={sample.example_id} className="mt-4 rounded-lg bg-[#f4f6f1] p-4"><h3 className="text-sm font-semibold">Sample {index + 1}: {sample.verdict ? verdictLabels[sample.verdict] : "Pending"}</h3><pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs">{sample.stdout ?? "(no output yet)"}</pre>{sample.compile_output && <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs">{sample.compile_output}</pre>}</div>)}
        <details className="mt-4"><summary className="cursor-pointer text-sm font-medium">View saved source</summary><pre tabIndex={0} className="mt-3 overflow-x-auto rounded-lg bg-[#172b2a] p-4 text-xs text-white"><code>{detail.submission.source_code}</code></pre></details>
      </>}
    </section>
    <section aria-labelledby="examples-heading" className="rounded-xl border border-[#dce5d7] bg-white p-5"><h2 id="examples-heading" className="font-semibold">Public examples</h2>{examples.map((example, i) => <article key={example.id} className="mt-5 border-t border-[#e0e5dd] pt-4"><h3 className="mb-3 text-sm font-semibold">Example {i + 1}</h3><div className="grid gap-3 sm:grid-cols-2"><div><p className="mb-1 text-xs font-semibold">Input</p><pre tabIndex={0} className="overflow-x-auto rounded bg-[#f2f5ee] p-3 text-sm">{example.input}</pre></div><div><p className="mb-1 text-xs font-semibold">Expected output</p><pre tabIndex={0} className="overflow-x-auto rounded bg-[#f2f5ee] p-3 text-sm">{example.expected_output || "(empty output)"}</pre></div></div><p className="mt-3 text-sm text-[#65716b]">{example.explanation}</p></article>)}</section>
    <section aria-labelledby="history-heading" className="rounded-xl border border-[#dce5d7] bg-white p-5"><h2 id="history-heading" className="font-semibold">Your recent submissions</h2>{history.length === 0 ? <p className="mt-3 text-sm text-[#65716b]">No submissions yet. Your most recent 20 submissions for this exercise will appear here.</p> : <ul className="mt-3 divide-y divide-[#e0e5dd]">{history.map((row) => <li key={row.id}><button type="button" disabled={busy} onClick={() => openHistory(row.id)} className="flex min-h-14 w-full flex-wrap items-center justify-between gap-2 py-3 text-left text-sm"><span>{row.language === "c" ? "C" : "C++"} · {row.mode === "sample" ? "Samples" : "Graded"} · {row.verdict ? verdictLabels[row.verdict] : row.status.replaceAll("_", " ")}</span><span className="text-xs text-[#65716b]">{new Date(row.created_at).toISOString().replace("T", " ").slice(0, 19)} UTC · Open</span></button></li>)}</ul>}</section>
  </div>;
}
