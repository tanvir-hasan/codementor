"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { beginAssessment } from "./actions";

export function StartButton({ assessmentId }: { assessmentId: string }) {
  const [language, setLanguage] = useState<"c" | "cpp">("c");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return <form className="mt-5 space-y-3" action={() => startTransition(async () => {
    setError("");
    const result = await beginAssessment({ assessmentId, language });
    if (result.error) setError(result.error);
    else if (result.id) router.push(`/assessments/attempts/${result.id}`);
  })}>
    <label className="block text-sm font-medium">Attempt language
      <select value={language} disabled={pending} onChange={(event) => setLanguage(event.target.value as "c" | "cpp")} className="ml-3 rounded-lg border bg-white p-2">
        <option value="c">C · C11</option><option value="cpp">C++ · C++17</option>
      </select>
    </label>
    <p className="text-xs text-[#65716b]">Language is fixed for this attempt. Retakes may use another language.</p>
    <button disabled={pending} className="rounded-lg bg-[#244b36] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Opening attempt…" : "Start assessment"}</button>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
  </form>;
}
