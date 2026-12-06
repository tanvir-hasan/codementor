import Link from "next/link";
export default function AssessmentNotFound() { return <section className="space-y-4 rounded-xl border bg-white p-6"><h1 className="text-xl font-semibold">Attempt not available</h1><p>This attempt does not exist or does not belong to your account.</p><Link href="/assessments" className="underline">Return to assessments</Link></section>; }
