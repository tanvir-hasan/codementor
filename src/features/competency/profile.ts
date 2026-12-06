import { courseProgress } from "../learning/progress.ts";
import type { Curriculum } from "../analytics/data.ts";
import type { RelatedExercise, TopicCatalog } from "./data.ts";

export const evidenceStatus = "Insufficient verified evidence";
export const evidenceExplanation = "Trustworthy competency scoring requires validated assessment evidence. A qualified evidence-verification path is not available in this profile yet.";

// This is a coverage/participation projection, not an evidence eligibility or
// scoring engine. Do not accept Practice verdicts or pending grades as inputs.
export function buildCompetencyProfile(curriculum: Curriculum, catalog: TopicCatalog, studentId: string) {
  if (curriculum.progress.some((row) => row.student_id !== studentId)) throw new Error("Learning participation could not be loaded for this account.");
  const order = (a: { position: number; id: string }, b: { position: number; id: string }) => a.position - b.position || a.id.localeCompare(b.id);
  return curriculum.subjects.filter((subject) => subject.published).toSorted(order).map((subject) => {
    const lessons = curriculum.lessons.filter((lesson) => lesson.subject_id === subject.id);
    const participation = courseProgress(lessons, curriculum.progress);
    return {
      id: subject.id, slug: subject.slug, title: subject.title,
      participation: { completed: participation.completed, total: participation.total },
      topics: catalog.topics.filter((topic) => topic.subject_id === subject.id).toSorted(order).map((topic) => {
        const families = new Map<string, RelatedExercise[]>();
        for (const exercise of catalog.exercises) {
          if (!exercise.published || exercise.subject_id !== subject.id || exercise.primary_concept_id !== topic.id) continue;
          const versions = families.get(exercise.family_id) ?? [];
          versions.push(exercise); families.set(exercise.family_id, versions);
        }
        const related = [...families].sort(([a], [b]) => a.localeCompare(b)).map(([familyId, versions]) => ({
          familyId,
          versions: versions.toSorted((a, b) => b.version - a.version || a.id.localeCompare(b.id)).map((exercise) => ({
            id: exercise.id, title: exercise.title, slug: exercise.slug, version: exercise.version,
          })),
        }));
        return { id: topic.id, title: topic.title, evidenceStatus, families: related };
      }),
    };
  });
}
