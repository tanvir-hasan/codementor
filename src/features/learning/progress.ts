import type { LessonProgress, LessonSummary } from "../../types/database.ts";

export function lessonStatus(lesson: Pick<LessonSummary, "id" | "version">, progress: LessonProgress[]) {
  const row = progress.find((item) => item.lesson_id === lesson.id);
  if (!row?.completed_at) return "not-started";
  return row.lesson_version === lesson.version ? "completed" : "updated";
}

export function courseProgress(lessons: LessonSummary[], progress: LessonProgress[]) {
  const unique = [...new Map(lessons.map((lesson) => [lesson.id, lesson])).values()];
  const completed = unique.filter((lesson) => lessonStatus(lesson, progress) === "completed").length;
  return { completed, total: unique.length, percent: unique.length ? Math.round(100 * completed / unique.length) : null };
}
