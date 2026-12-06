"use client";

export default function LearningError({ reset }: { reset: () => void }) {
  return <div role="alert" className="rounded-xl border border-[#e0e5dd] bg-white p-8"><h1 className="text-xl font-semibold">Your learning content could not be loaded</h1><p className="mt-3 text-sm leading-6 text-[#65716b]">Your saved progress has not been replaced. Please try again, or contact the project maintainer if this continues.</p><button type="button" onClick={reset} className="mt-5 min-h-11 rounded-lg bg-[#244b36] px-4 text-sm font-semibold text-white">Try again</button></div>;
}
