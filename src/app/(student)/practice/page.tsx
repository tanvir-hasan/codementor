import Link from "next/link";
import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { listExercises } from "@/features/practice/data";
export default async function PracticePage() {
  await requireUser();
  const exercises = await listExercises(await createClient());
  return <><p className="text-xs font-semibold tracking-widest text-[#6c7b6c] uppercase">Learn by doing</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Practice Lab</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#65716b]">Solve curated problems in C or C++. Explore the examples, write your solution, and use verified test results to guide your next revision.</p>{exercises.length === 0 ? <p className="mt-8 rounded-xl border bg-white p-6">No exercises are published yet. Please check back soon.</p> : <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{exercises.map((exercise) => <Link key={exercise.id} href={`/practice/${exercise.slug}`} className="rounded-xl border border-[#dce5d7] bg-white p-6 hover:border-[#88a06b]"><p className="text-xs text-[#65716b]">{exercise.difficulty} · C11 / C++17</p><h2 className="mt-3 text-lg font-semibold">{exercise.title}</h2><p className="mt-5 text-sm font-semibold text-[#244b36]">Open exercise →</p></Link>)}</div>}</>;
}
