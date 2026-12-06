"use client";

export default function AnalyticsError({ reset }: { reset: () => void }) {
  return <section role="alert" className="space-y-4 rounded-xl border border-[#e0e5dd] bg-white p-6"><h1 className="text-xl font-semibold">Analytics could not be loaded</h1><p className="text-sm leading-6 text-[#65716b]">Your records have not been changed. The service may be unavailable, or the required tables may not be configured. Missing data has not been counted as zero.</p><button type="button" className="min-h-11 rounded-lg bg-[#244b36] px-4 py-2 text-sm font-semibold text-white" onClick={reset}>Try again</button></section>;
}
