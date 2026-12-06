import Link from "next/link";

export default function LessonNotFound() {
  return <section className="rounded-xl border border-[#e0e5dd] bg-white p-8"><h1 className="text-2xl font-semibold">This course or lesson is not available</h1><p className="mt-3 text-sm text-[#65716b]">It may have moved or may no longer be published.</p><Link href="/learn" className="mt-5 inline-block text-sm font-semibold text-[#244b36] underline underline-offset-4">Return to courses</Link></section>;
}
