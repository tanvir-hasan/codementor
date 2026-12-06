import Link from "next/link";
import { notFound } from "next/navigation";
import { getLesson } from "@/features/learning/queries";
import { lessonStatus, courseProgress } from "@/features/learning/progress";
import { CourseProgress } from "@/features/learning/course-progress";
import { LessonContent } from "@/features/learning/lesson-content";
import { CompletionButton } from "@/features/learning/completion-button";

export default async function LessonPage({ params }: { params: Promise<{ courseSlug: string; lessonSlug: string }> }) {
  const { courseSlug, lessonSlug } = await params;
  const data = await getLesson(courseSlug, lessonSlug);
  if (!data) notFound();
  const index = data.lessons.findIndex((lesson) => lesson.id === data.lesson.id);
  const previous = data.lessons[index - 1];
  const next = data.lessons[index + 1];
  const completed = lessonStatus(data.lesson, data.progress) === "completed";
  const linkClass = "min-h-11 rounded-lg border border-[#cfd9cb] bg-white px-4 py-3 text-sm font-semibold text-[#244b36] hover:bg-[#edf3e9]";
  return <>
    <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap gap-2 text-sm text-[#65716b]"><Link href="/learn" className="underline underline-offset-4">Courses</Link><span aria-hidden="true">/</span><Link href={`/learn/${courseSlug}`} className="underline underline-offset-4">{data.subject.title}</Link></nav>
    <div className="grid items-start gap-6 xl:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="rounded-xl border border-[#e0e5dd] bg-white p-5 xl:sticky xl:top-6">
        <h2 className="mb-4 font-semibold">In this course</h2><CourseProgress {...courseProgress(data.lessons, data.progress)} />
        <nav aria-label="Course lessons"><ol className="mt-5 space-y-2">{data.lessons.map((lesson, i) => <li key={lesson.id}><Link aria-current={lesson.id === data.lesson.id ? "page" : undefined} href={`/learn/${courseSlug}/${lesson.slug}`} className={`block rounded-lg p-2 text-xs leading-5 ${lesson.id === data.lesson.id ? "bg-[#edf3e9] font-semibold text-[#244b36]" : "text-[#65716b] hover:bg-[#f5f7f2]"}`}><span>{i + 1}. {lesson.title}</span>{lessonStatus(lesson, data.progress) === "completed" && <span className="block text-[10px]">Completed</span>}</Link></li>)}</ol></nav>
      </aside>
      <div className="min-w-0">
        <article className="rounded-xl border border-[#e0e5dd] bg-white p-5 sm:p-8">
          <p className="text-xs font-medium tracking-wide text-[#65716b]">LESSON {index + 1} OF {data.lessons.length} · C & C++ · VERSION {data.lesson.version}</p>
          <h1 className="mt-3 mb-7 text-3xl leading-tight font-semibold tracking-tight">{data.lesson.title}</h1>
          <LessonContent markdown={data.lesson.body_markdown} />
          <div className="mt-9 border-t border-[#e0e5dd] pt-6"><CompletionButton key={`${data.lesson.id}:${data.lesson.version}`} lessonId={data.lesson.id} version={data.lesson.version} completed={completed} /><p className="mt-3 text-xs leading-5 text-[#65716b]">Mark completion when you have read the lesson. Review remains available.</p></div>
        </article>
        <nav aria-label="Previous and next lessons" className="mt-5 flex flex-wrap justify-between gap-3">
          {previous ? <Link className={linkClass} href={`/learn/${courseSlug}/${previous.slug}`}>← Previous: {previous.title}</Link> : <Link className={linkClass} href={`/learn/${courseSlug}`}>← Course overview</Link>}
          {next ? <Link className={linkClass} href={`/learn/${courseSlug}/${next.slug}`}>Next: {next.title} →</Link> : <Link className={linkClass} href={`/learn/${courseSlug}`}>Return to course →</Link>}
        </nav>
      </div>
    </div>
  </>;
}
