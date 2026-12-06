"use client";
export default function AdminError({ reset }: { reset: () => void }) {
  return <section role="alert" className="rounded-xl border border-[#e0e5dd] bg-white p-6"><h1 className="text-xl font-semibold">Administration data unavailable</h1><p className="mt-3 text-sm leading-6 text-[#65716b]">This request could not be completed. No records were changed and unavailable counts are not shown as zero.</p><button onClick={reset} type="button" className="mt-5 min-h-11 rounded-lg bg-[#244b36] px-4 py-2 text-sm font-semibold text-white">Try again</button></section>;
}
