import { courseProgress } from "../learning/progress.ts";
import type { ActivityData, Curriculum } from "./data.ts";

export const practiceStatuses = {
  created: "Created", queued: "Queued", running: "Running",
  completed: "Completed record", evaluation_error: "Evaluation unavailable",
} as const;
export type RecentEvent = { id: string; label: string; timestamp: string; href: string };
export function timestamp(value: string | null): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}
export function summarizeAnalytics(curriculum: Curriculum, activity: ActivityData) {
  const subjects = curriculum.subjects.map((subject) => ({
    ...subject, progress: courseProgress(curriculum.lessons.filter((lesson) => lesson.subject_id === subject.id), curriculum.progress),
  }));
  const publishedSubjects = new Map(curriculum.subjects.map((subject) => [subject.id, subject]));
  const lessons = curriculum.lessons.filter((lesson) => publishedSubjects.has(lesson.subject_id));
  const overview = courseProgress(lessons, curriculum.progress);
  const groups = (["sample", "evaluate"] as const).map((mode) => {
    const rows = activity.practice.filter((row) => row.mode === mode && row.assessment_attempt_id === null);
    return { mode, total: rows.length, statuses: Object.entries(practiceStatuses).map(([status, label]) => ({ status, label, count: rows.filter((row) => row.status === status).length })) };
  });
  const attempts = {
    total: activity.attempts.length,
    inProgress: activity.attempts.filter((row) => row.status === "in_progress").length,
    submitted: activity.attempts.filter((row) => row.status === "submitted").length,
    completed: activity.attempts.filter((row) => row.status === "completed").length,
    unavailable: activity.attempts.filter((row) => row.grading_status === "unavailable").length,
  };
  const events: RecentEvent[] = [];
  const add = (id: string, label: string, date: string | null, href: string) => {
    if (timestamp(date) !== null) events.push({ id, label, timestamp: date!, href });
  };
  const lessonMap = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  for (const row of curriculum.progress) {
    const lesson = lessonMap.get(row.lesson_id);
    if (!lesson) continue;
    const subject = publishedSubjects.get(lesson.subject_id)!;
    add(`lesson:${row.lesson_id}`, `Lesson completion recorded: ${lesson.title} (version ${row.lesson_version})`, row.completed_at, `/learn/${subject.slug}/${lesson.slug}`);
  }
  for (const row of activity.practice) {
    if (row.assessment_attempt_id !== null) continue;
    add(`practice:${row.id}`, `Practice ${row.mode === "sample" ? "sample run request" : "evaluation submission"} recorded`, row.created_at, "/practice");
  }
  for (const row of activity.attempts) {
    const prefix = `Assessment attempt ${row.attempt_number}`;
    const href = `/assessments/attempts/${row.id}${row.status === "in_progress" ? "" : "/results"}`;
    add(`attempt:${row.id}:started`, `${prefix} started`, row.started_at, href);
    if (row.status !== "in_progress") add(`attempt:${row.id}:submitted`, `${prefix} submitted`, row.submitted_at, href);
    if (row.status === "completed") add(`attempt:${row.id}:completed`, `${prefix} marked completed`, row.completed_at, href);
  }
  events.sort((a, b) => timestamp(b.timestamp)! - timestamp(a.timestamp)! || a.id.localeCompare(b.id));
  return { overview: { ...overview, remaining: overview.total - overview.completed }, subjects, practice: groups, attempts, recent: events.slice(0, 15), drafts: activity.drafts };
}
