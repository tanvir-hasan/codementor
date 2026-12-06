import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourse } from "@/features/learning/queries";
import { courseProgress, lessonStatus } from "@/features/learning/progress";
import { CourseProgress } from "@/features/learning/course-progress";
import { Icon } from "@/components/icon";

export default async function CoursePage({ params }: { params: Promise<{ courseSlug: string }> }) {
  const { courseSlug } = await params;
  const course = await getCourse(courseSlug);
  if (!course) notFound();
  return <>
    <Link href="/learn" className="text-sm text-[#4c6b3d] underline underline-offset-4">All courses</Link>
    <h1 className="mt-5 text-3xl font-semibold tracking-tight">{course.subject.title}</h1>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-[#65716b]">{course.subject.description}</p>
    <div className="mt-6 max-w-xl"><CourseProgress {...courseProgress(course.lessons, course.progress)} /></div>
    <h2 className="mt-9 mb-4 text-xl font-semibold">Course lessons</h2>
    {course.lessons.length === 0 ? <p className="rounded-xl border border-[#e0e5dd] bg-white p-6">Lessons for this course are being prepared.</p> : <ol className="space-y-3">{course.lessons.map((lesson, index) => {
      const status = lessonStatus(lesson, course.progress);
      return <li key={lesson.id}><Link href={`/learn/${courseSlug}/${lesson.slug}`} className="flex min-h-24 flex-wrap items-center gap-4 rounded-xl border border-[#e0e5dd] bg-white p-5 hover:border-[#88a06b]">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#edf3e9] font-mono text-sm text-[#4c6b3d]">{String(index + 1).padStart(2, "0")}</span>
        <div className="min-w-0 flex-1"><h3 className="font-semibold">{lesson.title}</h3><p className="mt-1 text-xs text-[#65716b]">{status === "completed" ? "Completed · Open to review" : status === "updated" ? "Updated since completion · Review this version" : "Ready to read"}</p></div>
        <Icon name="arrow" className="size-4 text-[#65716b]" />
      </Link></li>;
    })}</ol>}
  </>;
}
