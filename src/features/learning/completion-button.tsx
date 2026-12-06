"use client";

import { useActionState } from "react";
import { completeLesson, type CompletionState } from "./actions";

export function CompletionButton({ lessonId, version, completed }: { lessonId: string; version: number; completed: boolean }) {
  const [state, action, pending] = useActionState<CompletionState, FormData>(completeLesson, {});
  return <form action={action} aria-busy={pending}>
    <input type="hidden" name="lessonId" value={lessonId} />
    <input type="hidden" name="version" value={version} />
    <button type="submit" disabled={completed || pending} className="min-h-11 rounded-lg bg-[#244b36] px-5 text-sm font-semibold text-white hover:bg-[#183c28] disabled:cursor-default disabled:opacity-65">{pending ? "Saving completion…" : completed ? "Lesson completed" : "Mark lesson as completed"}</button>
    {state.error && <p role="alert" className="mt-3 text-sm text-red-800">{state.error}</p>}
    {state.message && <p role="status" className="mt-3 text-sm text-[#4d6843]">{state.message}</p>}
  </form>;
}
