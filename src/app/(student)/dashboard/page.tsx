import Link from "next/link";
import { Icon } from "@/components/icon";
import { PlatformNavigation } from "@/components/platform-navigation";
import { requireUser } from "@/features/auth/require-user";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { getCurriculum } from "@/features/learning/queries";
import { courseProgress, lessonStatus } from "@/features/learning/progress";

export default async function DashboardPage() {
  const user = await requireUser();
  const curriculum = await getCurriculum();

  const courses = curriculum.subjects.map((subject) => {
    const lessons = curriculum.lessons.filter(
      (lesson) => lesson.subject_id === subject.id,
    );
    return {
      subject,
      lessons,
      progress: courseProgress(lessons, curriculum.progress),
    };
  });

  const totalLessons = curriculum.lessons.length;
  const completedLessons = curriculum.lessons.filter(
    (lesson) => lessonStatus(lesson, curriculum.progress) === "completed",
  ).length;
  const nextLesson = courses
    .flatMap(({ subject, lessons }) =>
      lessons.map((lesson) => ({ subject, lesson })),
    )
    .find(
      ({ lesson }) =>
        lessonStatus(lesson, curriculum.progress) !== "completed",
    );

  return (
    <>
      <a
        href="#main-content"
        className="fixed top-3 left-3 z-50 -translate-y-24 rounded-lg bg-white px-4 py-3 font-semibold shadow-lg focus:translate-y-0"
      >
        Skip to content
      </a>
      <PlatformNavigation />
      <div className="min-w-0 lg:ml-60">
        <header className="flex min-h-20 items-center justify-between gap-4 border-b border-[#e4e8e1] bg-white px-5 sm:px-9 lg:px-10">
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-[#6a776f] sm:inline">Workspace</span>
            <Icon name="chevron" className="hidden size-3 text-[#99a29a] sm:block" />
            <span className="font-semibold">Dashboard</span>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-3">
            <span
              className="max-w-40 truncate text-xs text-[#4d6843] sm:max-w-64"
              title={user.email ?? undefined}
            >
              Signed in: {user.email ?? "Student account"}
            </span>
            <SignOutButton />
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto max-w-[1440px] px-5 py-8 sm:px-9 lg:px-10 lg:py-10"
        >
          <section aria-labelledby="welcome-heading" className="mb-9">
            <p className="mb-2 text-[11px] font-semibold tracking-[0.16em] text-[#6c7b6c] uppercase">
              A space to learn. A place to grow.
            </p>
            <h1
              id="welcome-heading"
              className="text-3xl font-semibold tracking-tight sm:text-4xl"
            >
              Welcome to CodeMentor
              <span className="text-[#648552]">.</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#65716b]">
              Continue your programming journey with lessons and practice built
              around C and C++.
            </p>
          </section>

          <section
            aria-label="Learning overview"
            className="mb-8 grid gap-4 sm:grid-cols-3"
          >
            <article className="rounded-xl border border-[#e0e5dd] bg-white p-5">
              <p className="text-xs text-[#71806e]">Published courses</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight">
                {curriculum.subjects.length}
              </p>
            </article>
            <article className="rounded-xl border border-[#e0e5dd] bg-white p-5">
              <p className="text-xs text-[#71806e]">Lessons completed</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight">
                {completedLessons}
                <span className="ml-1 text-base font-normal text-[#829084]">
                  / {totalLessons}
                </span>
              </p>
            </article>
            <article className="rounded-xl border border-[#e0e5dd] bg-white p-5">
              <p className="text-xs text-[#71806e]">Lesson progress</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight">
                {totalLessons
                  ? `${Math.round((completedLessons / totalLessons) * 100)}%`
                  : "—"}
              </p>
            </article>
          </section>

          <section
            aria-labelledby="continue-heading"
            className="mb-9 flex flex-col justify-between gap-5 rounded-2xl border border-[#dbe5d3] bg-[#eaf0e2] p-6 sm:flex-row sm:items-center sm:p-8"
          >
            <div className="max-w-2xl">
              <p className="text-[10px] font-semibold tracking-[0.14em] text-[#607653] uppercase">
                Your next step
              </p>
              <h2
                id="continue-heading"
                className="mt-2 text-2xl font-semibold tracking-tight"
              >
                {nextLesson ? "Pick up where you left off." : "Your learning path is ready."}
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#5c7052]">
                {nextLesson
                  ? `${nextLesson.lesson.title} · ${nextLesson.subject.title}`
                  : totalLessons
                    ? "You have completed every currently published lesson. Revisit a course whenever you want to review."
                    : "There are no published lessons available yet."}
              </p>
            </div>
            {nextLesson ? (
              <Link
                href={`/learn/${nextLesson.subject.slug}/${nextLesson.lesson.slug}`}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-3 rounded-lg bg-[#244b36] px-4 text-sm font-medium text-white transition-colors hover:bg-[#183c28]"
              >
                Continue learning <Icon name="arrow" className="size-4" />
              </Link>
            ) : (
              <Link
                href="/learn"
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-3 rounded-lg bg-[#244b36] px-4 text-sm font-medium text-white transition-colors hover:bg-[#183c28]"
              >
                Browse courses <Icon name="arrow" className="size-4" />
              </Link>
            )}
          </section>

          <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_300px]">
            <section aria-labelledby="courses-heading">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="mb-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#7b877d] uppercase">
                    Learn at your own pace
                  </p>
                  <h2
                    id="courses-heading"
                    className="text-xl font-semibold tracking-tight"
                  >
                    Your courses
                  </h2>
                </div>
                <Link
                  href="/learn"
                  className="text-xs font-semibold text-[#426b43] hover:underline"
                >
                  View all courses
                </Link>
              </div>

              {courses.length ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {courses.map(({ subject, lessons, progress }) => (
                    <article
                      key={subject.id}
                      className="flex flex-col rounded-xl border border-[#e0e5dd] bg-white p-5 sm:p-6"
                    >
                      <div className="mb-5 flex items-center justify-between">
                        <span className="flex size-11 items-center justify-center rounded-xl bg-[#edf3e9] text-[#4c6b3d]">
                          <Icon name="book" className="size-6" />
                        </span>
                        <span className="text-xs text-[#65716b]">C &amp; C++</span>
                      </div>
                      <h3 className="text-lg font-semibold tracking-tight">
                        {subject.title}
                      </h3>
                      <p className="mt-2 mb-6 text-sm leading-6 text-[#69756e]">
                        {subject.description}
                      </p>
                      <div className="mt-auto">
                        <div className="mb-2 flex justify-between gap-3 text-xs text-[#65716b]">
                          <span>
                            {progress.completed} of {progress.total} lessons
                            completed
                          </span>
                          <span>
                            {progress.percent === null
                              ? "No lessons"
                              : `${progress.percent}%`}
                          </span>
                        </div>
                        {progress.total > 0 && (
                          <progress
                            aria-label={`${subject.title} lesson completion`}
                            value={progress.completed}
                            max={progress.total}
                            className="block h-2 w-full overflow-hidden rounded-full accent-[#426b43]"
                          />
                        )}
                        <Link
                          href={`/learn/${subject.slug}`}
                          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#244b36] hover:underline"
                        >
                          Open course <Icon name="arrow" className="size-4" />
                        </Link>
                        {lessons.length === 0 && (
                          <p className="mt-2 text-xs text-[#758171]">
                            No published lessons in this course yet.
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-[#e0e5dd] bg-white p-6 text-sm text-[#65716b]">
                  No courses are published yet. Please check back later.
                </p>
              )}
              <p className="mt-4 text-xs leading-5 text-[#758171]">
                Lesson completion records participation. It does not measure
                programming mastery.
              </p>
            </section>

            <aside className="rounded-xl border border-[#e0e5dd] bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold tracking-tight">
                  Competency profile
                </h2>
                <Icon name="target" className="size-5 text-[#7b8d72]" />
              </div>
              <span className="mt-2 inline-block text-[10px] font-medium tracking-wide text-[#7b877d] uppercase">
                Not available yet
              </span>
              <div className="my-7 flex justify-center" aria-hidden="true">
                <div className="flex size-28 items-center justify-center rounded-full border-2 border-dashed border-[#d7e1d0]">
                  <div className="flex size-20 items-center justify-center rounded-full bg-[#f2f6ed]">
                    <Icon name="target" className="size-9 text-[#7c9670]" />
                  </div>
                </div>
              </div>
              <h3 className="text-center text-sm font-semibold">
                Skills need evidence.
              </h3>
              <p className="mt-2 text-center text-xs leading-5 text-[#6d796f]">
                CodeMentor will show concept-level strengths after the
                assessment and competency features are implemented.
              </p>
              <div className="mt-6 border-t border-[#edf0e9] pt-5">
                <p className="text-[10px] font-semibold tracking-[0.1em] text-[#7b877d] uppercase">
                  Planned evidence sources
                </p>
                <ul className="mt-4 space-y-3 text-xs text-[#61705f]">
                  {[
                    "Assessment results",
                    "Exercise test performance",
                    "Concept-level programming evidence",
                  ].map((label) => (
                    <li key={label} className="flex items-center gap-2.5">
                      <span className="size-1.5 rounded-full bg-[#9aad8b]" />
                      {label}
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>

          <section
            aria-labelledby="practice-heading"
            className="mt-8 flex flex-col justify-between gap-4 rounded-xl border border-[#e0e5dd] bg-white p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <div className="flex items-start gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#edf3e9] text-[#4c6b3d]">
                <Icon name="code" />
              </span>
              <div>
                <h2 id="practice-heading" className="text-sm font-semibold">
                  Ready to put a concept into practice?
                </h2>
                <p className="mt-1 text-xs leading-5 text-[#6a766e]">
                  Open the Practice Lab to explore the available C and C++
                  exercises.
                </p>
              </div>
            </div>
            <Link
              href="/practice"
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-[#cbd8c5] px-4 text-sm font-semibold text-[#31553a] hover:bg-[#f4f7f1]"
            >
              Open Practice Lab <Icon name="arrow" className="size-4" />
            </Link>
          </section>

          <footer className="mt-9 flex flex-col justify-between gap-2 border-t border-[#e0e5dd] pt-5 text-[11px] leading-5 text-[#758171] sm:flex-row">
            <p>CodeMentor · Learn with purpose.</p>
            <p>Progress reflects recorded lesson completion, not mastery.</p>
          </footer>
        </main>
      </div>
    </>
  );
}
