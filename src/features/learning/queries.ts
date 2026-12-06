import "server-only";
import { cache } from "react";
import { requireUser } from "@/features/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { retrieveCurriculum, retrieveLesson } from "./data";

export const getCurriculum = cache(async () => {
  const user = await requireUser();
  return retrieveCurriculum(await createClient(), user.id);
});

export async function getCourse(slug: string) {
  const data = await getCurriculum();
  const subject = data.subjects.find((item) => item.slug === slug);
  if (!subject) return null;
  return { subject, lessons: data.lessons.filter((lesson) => lesson.subject_id === subject.id), progress: data.progress };
}

export async function getLesson(courseSlug: string, lessonSlug: string) {
  const course = await getCourse(courseSlug);
  if (!course) return null;
  const lesson = await retrieveLesson(await createClient(), course.subject.id, lessonSlug);
  return lesson ? { ...course, lesson } : null;
}
