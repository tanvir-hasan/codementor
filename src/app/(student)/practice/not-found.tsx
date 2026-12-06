import Link from "next/link";
export default function NotFound() { return <section className="rounded-xl border bg-white p-7"><h1 className="text-xl font-semibold">Exercise not available</h1><Link href="/practice" className="mt-4 inline-block underline">Return to Practice Lab</Link></section>; }
