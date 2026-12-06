import Link from "next/link";
import { getCurriculum } from "@/features/learning/queries";
import { courseProgress } from "@/features/learning/progress";
import { CourseProgress } from "@/features/learning/course-progress";
import { Icon } from "@/components/icon";

export default async function CoursesPage() {
  const data = await getCurriculum();
  return <>
    <p className="text-xs font-semibold tracking-widest text-[#6c7b6c] uppercase">Learn at your own pace</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-tight">Your programming courses</h1>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-[#65716b]">Build your foundation, then explore how data is organized. Each course includes C and C++ examples. Return to any lesson whenever you need a refresher.</p>
    {data.subjects.length === 0 ? <p className="mt-8 rounded-xl border border-[#e0e5dd] bg-white p-6">No courses are available yet. Please check back soon.</p> : <div className="mt-8 grid gap-5 md:grid-cols-2">{data.subjects.map((subject) => {
      const lessons = data.lessons.filter((lesson) => lesson.subject_id === subject.id);
      const progress = courseProgress(lessons, data.progress);
      return <Link key={subject.id} href={`/learn/${subject.slug}`} className="flex flex-col rounded-xl border border-[#dce5d7] bg-white p-6 transition-colors hover:border-[#88a06b]">
        <div className="mb-6 flex items-center justify-between"><span className="flex size-11 items-center justify-center rounded-xl bg-[#edf3e9] text-[#4c6b3d]"><Icon name="book" /></span><span className="text-xs text-[#65716b]">C & C++</span></div>
        <h2 className="text-xl font-semibold tracking-tight">{subject.title}</h2><p className="mt-3 mb-7 text-sm leading-6 text-[#65716b]">{subject.description}</p>
        <div className="mt-auto"><CourseProgress {...progress} /><p className="mt-5 flex items-center gap-2 text-sm font-semibold text-[#244b36]">Open course<Icon name="arrow" className="size-4" /></p></div>
      </Link>;
    })}</div>}
    <p className="mt-7 text-xs leading-6 text-[#65716b]">Lesson completion records participation. It does not measure programming mastery.</p>
  </>;
}
