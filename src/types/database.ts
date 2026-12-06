// Initial migration contract. Regenerate against Supabase after applying SQL.
// Optional on existing student projections while the CMS migration is pending;
// CMS editor/list contracts independently require the new lifecycle metadata.
type ContentLifecycle = { archived_at?: string | null; cms_revision?: number; cms_updated_at?: string };
export type Subject = { id: string; slug: string; title: string; description: string; position: number; published: boolean } & ContentLifecycle;
export type Lesson = { id: string; subject_id: string; slug: string; title: string; body_markdown: string; position: number; version: number; published: boolean } & ContentLifecycle;
export type LessonSummary = Omit<Lesson, "body_markdown" | "published">;
export type LessonProgress = { id: string; student_id: string; lesson_id: string; lesson_version: number; opened_at: string | null; completed_at: string | null; updated_at: string };
type Profile = { id: string; display_name: string | null; preferred_language: string; timezone: string; created_at: string; updated_at: string };
type ReadTable<Row> = { Row: Row; Insert: never; Update: never; Relationships: [] };
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json | undefined };
// Gate A metadata contract only; no admin UI or privileged application client.
export type AdminDirectoryProfile = { id: string; display_name: string | null; preferred_language: "c" | "cpp"; created_at: string };
export type AdminDirectoryCursor = { created_at: string; id: string };
export type AdminDirectoryPage = { total_count: number; profiles: AdminDirectoryProfile[]; next_cursor: AdminDirectoryCursor | null };
export type Exercise = { id: string; family_id: string; version: number; slug: string; subject_id: string; primary_concept_id: string; title: string; statement: string; difficulty: "beginner" | "intermediate"; published: boolean; published_once?: boolean } & ContentLifecycle;
export type ExerciseLanguage = { exercise_id: string; language: "c" | "cpp"; starter_code: string; compile_standard: string; cpu_time_limit: number; memory_limit: number };
export type ExerciseExample = { id: string; exercise_id: string; position: number; input: string; expected_output: string; explanation: string };
export type SubmissionRow = { id: string; student_id: string; exercise_id: string; language: "c" | "cpp"; source_code: string; mode: "sample" | "evaluate"; idempotency_key: string; status: string; verdict: string | null; passed_tests: number | null; total_tests: number | null; created_at: string; finalized_at: string | null; last_reconciled_at: string | null; assessment_attempt_id?: string | null; assessment_item_id?: string | null; assessment_id?: string | null };
export type Database = {
  public: {
    Tables: {
      practice_drafts: ReadTable<{ id: string; student_id: string; exercise_id: string; language: "c" | "cpp"; source_code: string; revision: number; created_at: string; updated_at: string }>;
      assessments: ReadTable<{ id: string; subject_id: string; slug: string; version: number; title: string; description: string; is_baseline: boolean; published: boolean; published_once?: boolean } & ContentLifecycle>;
      assessment_items: ReadTable<{ id: string; assessment_id: string; subject_id: string; exercise_id: string; position: number; max_points: number }>;
      assessment_attempts: ReadTable<{ id: string; student_id: string; assessment_id: string; language: "c" | "cpp"; attempt_number: number; revision: number; status: "in_progress" | "submitted" | "completed"; grading_status: "not_requested" | "unavailable" | "completed"; started_at: string; submitted_at: string | null; completed_at: string | null; earned_points: number | null; possible_points: number }>;
      assessment_responses: ReadTable<{ attempt_id: string; item_id: string; student_id: string; assessment_id: string; exercise_id: string; language: "c" | "cpp"; draft_source: string; final_submission_id: string | null; earned_points: number | null; possible_points: number }>;
      profiles: ReadTable<Profile>;
      subjects: ReadTable<Subject>;
      lessons: ReadTable<Lesson>;
      lesson_progress: ReadTable<LessonProgress>;
      concepts: ReadTable<{ id: string; subject_id: string; slug: string; title: string; position: number }>;
      exercises: ReadTable<Exercise>;
      exercise_languages: ReadTable<ExerciseLanguage>;
      exercise_examples: ReadTable<ExerciseExample>;
      submissions: ReadTable<SubmissionRow>;
    };
    Views: Record<string, never>;
    Functions: {
      admin_cms_list: { Args: { p_kind: string; p_search?: string; p_state?: string; p_offset?: number }; Returns: Json };
      admin_cms_detail: { Args: { p_kind: string; p_id: string }; Returns: Json };
      admin_cms_options: { Args: { p_kind: string; p_search?: string; p_offset?: number }; Returns: Json };
      admin_cms_save: { Args: { p_kind: string; p_id: string | null; p_revision: number; p_document: Json; p_copy_from?: string | null }; Returns: string };
      admin_cms_lifecycle: { Args: { p_kind: string; p_id: string; p_revision: number; p_operation: string }; Returns: undefined };
      admin_profile_directory: { Args: { p_limit?: number; p_after_created_at?: string | null; p_after_id?: string | null }; Returns: AdminDirectoryPage };
      current_user_is_admin: { Args: Record<string, never>; Returns: boolean };
      practice_save_draft: { Args: { p_exercise_id: string; p_language: string; p_source_code: string; p_revision: number; p_draft_id: string | null }; Returns: Json };
      practice_delete_draft: { Args: { p_exercise_id: string; p_language: string; p_revision: number; p_draft_id: string }; Returns: boolean };
      assessment_start_attempt: { Args: { p_assessment_id: string; p_language: string }; Returns: string };
      assessment_save_response: { Args: { p_attempt_id: string; p_item_id: string; p_source: string; p_answered: boolean; p_revision: number }; Returns: number };
      assessment_submit_attempt: { Args: { p_attempt_id: string; p_revision: number }; Returns: string };
      assessment_attempt_details: { Args: { p_attempt_id: string }; Returns: Json };
      complete_lesson: { Args: { p_lesson_id: string; p_lesson_version: number }; Returns: LessonProgress };
      practice_begin_submission: { Args: { p_exercise_id: string; p_language: string; p_source_code: string; p_mode: string; p_key: string }; Returns: string };
      practice_submission_details: { Args: { p_submission_id: string }; Returns: Json };
      practice_claim_jobs: { Args: { p_student_id: string; p_submission_id: string }; Returns: Json };
      practice_record_job: { Args: { p_student_id: string; p_submission_id: string; p_job_id: string; p_token: string | null; p_result: Json; p_error: boolean }; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
