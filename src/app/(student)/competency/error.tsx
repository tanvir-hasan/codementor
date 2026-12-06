"use client";

export default function CompetencyError({ reset }: { reset: () => void }) {
  return <section role="alert" className="space-y-4 rounded-xl border border-[#e0e5dd] bg-white p-6"><h1 className="text-xl font-semibold">Competency profile could not be loaded</h1><p className="text-sm leading-6 text-[#65716b]">Topic or participation records are unavailable. Your data has not been changed, and no competency result has been assumed.</p><button type="button" onClick={reset} className="min-h-11 rounded-lg bg-[#244b36] px-4 py-2 text-sm font-semibold text-white">Try again</button></section>;
}
