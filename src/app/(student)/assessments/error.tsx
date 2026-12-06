"use client";
export default function AssessmentError({ reset }: { reset: () => void }) {
  return <section role="alert" className="space-y-4 rounded-xl border bg-white p-6"><h1 className="text-xl font-semibold">Assessments could not be loaded</h1><p>Your saved records have not been replaced. The database migration may still be pending, or the service may be unavailable.</p><button className="rounded-lg bg-[#244b36] px-4 py-2 text-white" onClick={reset}>Try again</button></section>;
}
