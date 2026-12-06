# CodeMentor — Initial Database Design

**F06 numeric contract update (prepared, not applied):** CMS save documents now use canonical decimal integer strings and lossless binary64 CPU hex strings. JSON numeric tokens are rejected at both boundaries; the editor preserves decimal text until validation and rejects precision loss. The 524288-byte limit measures this restricted wire representation. See [CMS_NUMERIC_CONTRACT](CMS_NUMERIC_CONTRACT.md) for domains, compatibility, shared vectors and unexecuted SQL validation. This supersedes earlier CMS numeric canonicalization descriptions below.

## Admin CMS Gate 3 — pending `20261206000100`

### Static review corrections F02/F05/F06/F07 — NOT APPLIED

- **Retirement:** an exercise reference blocks retirement if its assessment is non-archived, published, or has any attempt. Only permanently archived, unused references are ignored. Items/exercises are retained. Assessments with attempts still cannot archive or unpublish. CMS mutations serialize through the existing transaction advisory lock; lifecycle row locks serialize assessment archival against attempt creation's activity-guard row lock. Once archived, publication and new attempts are rejected. Direct owner/superuser bypass is outside the application trust boundary. Real multi-session concurrency and PostgreSQL execution remain unvalidated.
- **Draft authoring:** guarded admin options include all non-archived subjects, existing concepts under non-archived subjects, and non-archived exercises under non-archived subjects. Draft assessment saves accept available same-subject draft exercises. Publication readiness still requires a published parent and published exercises with both C/C++ language configurations. No concepts are created by this change; subjects without existing concepts cannot yet author topic-linked exercises. Student loaders, grants and policies are unchanged.
- **Titles:** JSON string, valid PostgreSQL Unicode text (no NUL/unpaired surrogate), ECMAScript `trim()` edge character set, then 1–200 Unicode scalar values. Interior spaces, case and Unicode normalization forms are retained. SQL stores the normalized title just as application validation does. Subject/lesson positions are integral numbers in `[1,1000000]`; child positions remain `[1,8]` and assessment points `[1,1000]`. Editor decimal spellings such as `1.0` normalize to the wire string `"1"`; JSON numeric tokens are rejected.
- **Bundle budget:** normalize title first, validate the fixed document schema, then permit at most **524288 UTF-8 bytes** of canonical compact JSON. ASCII schema object keys sort lexically (`COLLATE "C"` in SQL); arrays keep their order; string escaping is JSON escaping; booleans/null use literals; all numeric fields use the cm.cms.numeric.v1 wire strings described above, with JSON numeric tokens rejected. No separator whitespace. Application `canonicalCmsJson` and private, non-application-executable `admin_cms_canonical_json(jsonb)` implement this size representation. This is not a receipt-signing profile. The budget is not raw HTTP JSON size and never truncates content. SQL over-budget failure rolls back the entire save, including parent/children, before audit success.
- **Editor metadata:** exercise/assessment detail validation requires boolean `published_once` and positive `version`. A published response with `published_once=false` fails closed; missing metadata is an error. The editor independently freezes on either `published` or `published_once`.

`supabase/tests/admin-cms.test.sql` contains rollback-only regression scenarios for these rules, including retained archived references, active-reference denials, attempt-history protections, draft-parent invisibility and publication readiness, Unicode titles, numeric boundaries, canonical golden bytes and the exact bundle-size boundary. They have not been executed. The offline application tests do not establish SQL syntax, live permissions or lock behavior. No student RLS or table privilege changes accompany these corrections.

**PREPARED, NOT APPLIED.** The additive migration adds `archived_at`, positive `cms_revision` and `cms_updated_at` to subjects/lessons/exercises/assessments; archived implies unpublished. Exercises and assessments gain sticky `published_once`. Existing published/used exercise content and published/attempted assessments are conservatively frozen during backfill; this boolean is not a claim about a historical publication timestamp. Exercise families retain UUID `family_id`; assessment families retain the existing slug plus unique version. Versions are allocated inside serialized CMS transactions, not chosen by the browser. New exercise versions need unique slugs because Practice routes resolve globally unique exercise slugs.

`private.admin_content_audit` records actor UUID, kind, content ID, operation, resulting revision and time, with RLS/no application privileges and update/delete rejection. `private.lesson_content_versions` retains initial/previous lesson title and Markdown by `(lesson_id,version)` under the same private read restrictions; current content remains in `public.lessons`. It does not reconstruct pre-migration text. No student progress row is rewritten by lesson edits.

Public authenticated-only guarded RPC signatures:

| Function | Contract |
| --- | --- |
| `admin_cms_list(text,text,text,integer)` | Fixed content kind, bounded search/state/offset; exact total and up to 25 metadata rows |
| `admin_cms_detail(text,uuid)` | Dedicated administrator editor projection, including private exercise test cases only after membership verification |
| `admin_cms_options(text,text,integer)` | Up to 25 non-archived draft/published subject/exercise or existing-topic options with non-archived parents; no concept mutation |
| `admin_cms_save(text,uuid,integer,jsonb,uuid)` | New/edit/copy; strict field allowlist, immutable identity, optimistic revision, one transaction for parent/children/audit; returns UUID |
| `admin_cms_lifecycle(text,uuid,integer,text)` | Publish, unpublish or archive with expected revision, readiness and dependency checks; never hard-delete |

Exercise bundles contain 1–2 distinct C11/C++17 configurations, 1–8 ordered public examples and 1–8 private tests. Draft assessment bundles contain 1–8 distinct, non-archived same-subject exercises with bounded ordering and marks; publication requires a published parent and published exercises with both languages. Existing foreign keys/uniqueness constraints reject inconsistent items. Draft child replacement rolls back with its parent and audit on failure; referenced exercise child rows are not replaced.

The migration replaces only the content guard definition in a new versioned file; historical migration files and student RLS remain untouched. The strengthened guard freezes publication permanently, while allowing lifecycle-only metadata changes. It does not replace assessment finalization, answer saving, ownership, source-history or no-legacy-job guards. Retirement is refused for lesson progress, exercise drafts/submissions and protected assessment references (as defined above), assessment attempts, and parent subjects with visible children or student dependencies. No restore/hard-delete operation is exposed. New activity triggers obtain parent share locks to coordinate with retirement; their behavior and lock interactions need database validation.

`supabase/tests/admin-cms.test.sql` prepares synthetic Auth/membership/content fixtures, role-based denials, visibility, atomic rollback failures, sticky freezing, copy/versioning, lesson revisions, archival safeguards and unchanged execution/grading counts inside BEGIN/ROLLBACK. These are prepared assertions, not executed evidence. Existing canonical SQL suites have seed-count prerequisites. No database was contacted for Gate 3 preparation.

## Admin experience Gate 1 — no schema change

Role-aware password login reuses `current_user_is_admin()` and existing session credentials. No new table, migration, grant, policy or membership provisioning is required. A failed/malformed lookup cannot route to `/admin`; independent admin guards still deny access. CMS data mutations and archival/versioning are pending Gate 2 design review and are not provided by this change.

## Admin Phase 2 — Gate A directory contract

`20261205000300_admin_directory.sql` adds only `public.admin_profile_directory(p_limit integer default 25, p_after_created_at timestamptz default null, p_after_id uuid default null) returns jsonb`. It lists **all registered profiles, including administrator profiles**. Each row exposes exactly `id`, nullable `display_name`, `preferred_language`, and `created_at` (registration timestamp). The envelope contains `total_count`, `profiles`, and `next_cursor`. No Auth email/metadata, timezone, membership details, learning/activity records, source, private tests or grading evidence are returned.

The function checks `public.current_user_is_admin()` inside the database before profile reads/totals. Only authenticated EXECUTE is granted; PUBLIC, anon and service_role are explicitly denied. SECURITY DEFINER is necessary for the narrow cross-profile read, uses an empty search path and qualified database references, and grants no direct table access. There is no dynamic SQL, new table, student-policy change or application management endpoint.

Page size is an integer from 1 through 50 (default 25). Ordering is ascending `(created_at,id)`; the next cursor contains the last returned timestamp and UUID. Pass **both exact cursor values unchanged**, without converting timestamps through JavaScript Date (which loses microseconds), as `p_after_created_at` and `p_after_id`; omit both or pass both SQL nulls for the first page. Typed PostgreSQL parameters reject malformed UUID/timestamp input. Incomplete or nonexistent/mismatched boundaries return `22023`; typed cast errors may instead use `22P02`/`22007`/`22008`. A valid altered boundary only navigates the already-authorized directory; it is not an authorization token or arbitrary filter/sort. Invalid boundary errors disclose no information to non-admin callers because membership is checked first; argument type parsing can fail before function entry without reading data.

The total, bounded page and continuation are computed in one statement snapshot; the total includes all profiles, not just remaining rows. `next_cursor` is null when no continuation exists. A valid cursor at the final row returns an empty page with the authorized total. Across separate calls, concurrent registrations/deletions can change totals; this is not a frozen export. A removed/changed boundary requires restarting pagination. No retention or user data is changed.

`supabase/tests/admin-directory.test.sql` prepares rollback-only synthetic users/memberships, more than 50 profiles, tied/microsecond timestamps, full traversal, projection, permission and revocation checks. `node --test --test-isolation=none tests/admin-directory.test.ts` runs offline SDK/type/transport contract tests; those mocks do not establish database authorization. Validation results must come from actual command output, not this contract description. No administrator provisioning, `/admin` pages, layout, navigation or directory UI is implemented by Gate A.

## Admin authorization foundation — Phase 1

Migration `20261205000200_admin_authorization.sql` adds `private.admin_memberships`: each grant period has a UUID, Auth `user_id`, active/revoked status, grant/revocation timestamps, reasons, optional Auth actor UUIDs and captured database-session actor names. A partial unique index permits one active grant per user. RLS is enabled with no policies; all table privileges are revoked from PUBLIC, anon, authenticated and service_role. The table is not added to public application types or exposed API schemas.

`private.admin_membership_guard()` preserves grant fields and forbids deleting or reactivating history. Only active → revoked updates are allowed; regrant inserts a fresh row. The trigger sets timestamps/database actors; constraints require meaningful reasons and valid Auth references. Auth references use RESTRICT so deletion cannot silently erase audit history; deleting a previously privileged account needs a separate retention review. Owners remain trusted and can alter controls: this is not tamper-proof auditing against postgres. Optional Auth actor IDs are privileged-operator assertions, not independently authenticated human identities.

`public.current_user_is_admin()` derives identity only from `auth.uid()`, accepts no arguments and returns a boolean. Missing identity/membership or revoked membership returns false. SECURITY DEFINER is necessary to read the private table without granting callers access. The function has an empty search path and authenticated-only EXECUTE; anon, PUBLIC and service_role are explicitly denied. Students and application admins cannot write memberships. Existing student policies/RPC grants, execution suspension and grading permissions are untouched.

Provisioning has no public API or migration seed. An owner must separately authorize a trusted database operator, verify the environment and exact existing Auth UUID, record the human authorization reference in the reason, and grant/revoke through a reviewed privileged procedure. Do not infer admin status from email/domain, editable metadata or browser fields. No real administrator is created in Phase 1. Service-role credentials are not administrator identities and receive no membership-management access.

`supabase/tests/admin-authorization.test.sql` uses random ID-only Auth fixtures, synthetic grant/revoke/regrant history and rollback. It checks identity, recognition, access denial, audit retention and student boundaries. These fixtures are not login accounts. Application tests mock external authentication/storage; browser acceptance and future privileged operations require separate validation.

## Stage 3A.2 - Practice execution suspension (source synchronization only)

Application-level suspension is implemented in `src/features/practice/service.ts`: the fixed policy disables availability regardless of credentials, and reconciliation exits before configuration/client creation, claims or provider calls. Creation and reconciliation POST routes return unavailable after their existing validation/authentication/ownership checks. Browsing, Monaco editing, examples and owned GET/history remain available; history selection does not initiate reconciliation.

`supabase/migrations/20261204000100_suspend_practice_execution.sql` follows `20261201000100_assessments.sql`. It revokes EXECUTE on exactly `practice_begin_submission(uuid,text,text,text,uuid)` and `practice_claim_jobs(uuid,uuid)` from PUBLIC, anon, authenticated and service_role. It does not change function bodies, assessment behavior, RLS or records. Existing `practice_record_job(uuid,uuid,uuid,text,jsonb,boolean)` and `practice_submission_details(uuid)` privileges are preserved. Owners/superusers, inherited privileges and external dispatchers require their own effective-access review; existing provider-accepted work is not cancelled.

**Source synchronization is not database deployment.** Stage 3A.1 copied the migration with SHA-256 `6561A488794BC38FAA66A207EA3F3EA18029D224C7E1CE2307F9AB51221AE253`. Prior isolated validation is owner-reported historical evidence, not a run reproduced here and not proof of any original/local/hosted database's current state. Stage 3A.2 changes tests/documentation only: no SQL, migrations, tests, builds, services or databases were run/contacted. New/rewritten SQL assertions are PREPARED, NOT EXECUTED. No deployment or permission change is authorized by these notes.

Current default SQL discovery under `supabase/tests/` contains five suites: curriculum, assessments, assessment-remediation, practice and practice-execution-suspension. Practice now checks denied admission/claiming plus owned reads and preserved recorder access using synthetic job-free historical rows. Assessment remediation retains all assessment-only checks; enabled-policy Practice quota/idempotency checks are historical rather than claimed current-schema coverage. The new suspension suite prepares 28 assertions using effective named-role privileges and PUBLIC ACL expansion, including NULL/default ACL handling. Assessment authenticated/anon/PUBLIC grants are checked; service_role assessment access is diagnostic only because a pre-change effective baseline has not been supplied. It is not counted as proof of unchanged privileges.

Complete former suites are preserved verbatim with source hashes in the [historical SQL archive](DATABASE_DESIGN.md#historical-enabled-practice-tests). They are Markdown code blocks, not executable files in default SQL discovery; npm's explicit TypeScript test scripts do not execute them either. Never restore suspended privileges to make current tests pass. Historical suites require the former enabled schema/policy and separate isolated-fixture authorization; do not execute them against the suspended schema or a live provider. Their old setup comments/commands are archival, not current instructions. The unchanged `tests/practice-suspension.test.ts` remains offline application-level coverage, not database-permission evidence.

Future acceptance requires separately authorized isolated migration/test execution, effective/inherited privilege checks, catalog comparisons where unchanged permissions/policies are claimed, and browser/PostgREST verification. The revised Practice/remediation suites prepare transactional Auth and submission/assessment fixtures, but no execution jobs; fixtures roll back. Assessment trusted grading, receipt authentication, closure and competency scoring remain unavailable/deferred. Historical test counts below are not results for these revised suites.


The following initial-design and Phase 2 sections retain their historical/proposed context; the suspension status above takes precedence for Practice execution.
Status: logical proposal only. No SQL, migrations or database resources have been applied. PostgreSQL in Supabase is the system of record; Supabase Auth owns credentials.

## Conventions

Use UUID primary keys, foreign keys, UTC `timestamptz`, and explicit constraints. Student-owned rows use `student_id` referencing `profiles.id`; profiles reference `auth.users.id`. Use normalized relations for ownership, curriculum and evidence. JSONB is appropriate for structured advisory findings and frozen calculation inputs, not as a replacement for core foreign keys.

Use an exposed application schema (normally `public`) for authorized student views and a `private` schema excluded from the Data API for test secrets, provider jobs and raw grading internals. Exact DDL and SQL function permissions are a week-one deliverable.

## Identity and curriculum

| Entity | Principal fields and relationships |
| --- | --- |
| `profiles` | `id -> auth.users`, `display_name`, `preferred_language` (`c`/`cpp`), `timezone`, timestamps; no role hierarchy |
| `subjects` | `id`, unique `slug`, `title`, `description`, `position`, `published`; two initial subjects |
| `concepts` | `id`, `subject_id`, unique `slug`, `title`, `position` |
| `concept_prerequisites` | Composite key `(concept_id, prerequisite_id)`; reject self edges and cycles in content validation |
| `lessons` | `id`, `subject_id`, unique `slug`, `title`, `body_markdown`, `position`, `version`, `published` |
| `lesson_concepts` | Composite key `(lesson_id, concept_id)` |
| `lesson_progress` | Unique `(student_id, lesson_id)`, `lesson_version`, `opened_at`, `completed_at`, `updated_at` |
| `exercises` | `id`, `family_id` (stable UUID across revisions), `version`, unique `slug`, `subject_id`, `primary_concept_id`, `title`, `statement`, `difficulty`, `published`; unique `(family_id, version)` |
| `exercise_languages` | Unique `(exercise_id, language)`, `starter_code`, allowed compile standard, CPU/memory limits; language is `c` or `cpp` |
| `exercise_concepts` | Optional secondary discovery tags `(exercise_id, concept_id)`; primary scored concept stays explicit on exercise |
| `exercise_examples` | `id`, `exercise_id`, `position`, public `input`, public `expected_output`, explanation |
| `private.exercise_test_cases` | `id`, `exercise_id`, `position`, `stdin`, `expected_stdout`, grading flag; unique `(exercise_id, position)` |

Published exercise/test definitions are immutable. Revise by adding a new exercise version. Lessons retain a version marker; existing completion records indicate which version was completed. Subject completion counts completion against current published lessons and shows outdated lesson completion separately if content materially changes.

Milestone 2 clarification: UI “courses” are the existing `subjects` (Programming Fundamentals and Data Structures), with C/C++ examples sharing eight lessons; no parallel courses table or language-specific progress is added. Only `profiles`, `subjects`, `lessons` and `lesson_progress` are needed now; concept mapping is deferred. Existing Auth users receive minimal profiles via migration backfill, and new users via an Auth insert trigger. Completion uses `complete_lesson(uuid, integer)` with session-derived ownership, published-content checks and idempotent upsert. `opened_at` stays null until actual open tracking exists; completion does not imply mastery. Revised lessons retain outdated completion until explicitly completed at the new version. Canonical lesson Markdown generates a versioned seed migration; content changes after application require a new migration.

For v1 each graded test carries equal weight. Public examples and the graded test suite are separate: examples support Run, while all graded cases remain server-held. Do not give students SELECT access to a table that contains hidden values and rely on frontend filtering.

Milestone 3 implements practice-only submissions and the required concept/exercise relations. Every private test is graded; no separate grading flag is needed yet. Hidden raw stdout/diagnostics are discarded rather than retained; public sample diagnostics are bounded. Assessment columns, secondary concept joins and evidence/snapshot finalization remain deferred. Worker claim/record RPCs are service-only; student acceptance derives ownership from Auth and final summary writes remain privileged.

## Practice and assessments

| Entity | Principal fields and relationships |
| --- | --- |
| `assessments` | `id`, `subject_id`, unique `slug`, `title`, `version`, `published`; fixed coding-only format |
| `assessment_items` | `id`, `assessment_id`, `exercise_id`, `position`, `max_points`; unique exercise/position within assessment; positive points |
| `assessment_attempts` | `id`, `student_id`, `assessment_id`, `language`, `attempt_number`, `status`, `started_at`, `submitted_at`, `graded_at`, server-written `earned_points`, `possible_points` |
| `submissions` | `id`, `student_id`, `exercise_id`, `language`, `source_code`, `mode` (sample/evaluate), optional `assessment_attempt_id` and `assessment_item_id`, `idempotency_key`, lifecycle status, verified summary counts, timestamps |
| `assessment_responses` | Unique `(attempt_id, assessment_item_id)`, `final_submission_id`, `earned_points`, `possible_points`; fixes which submission counts on completion |
| `private.execution_jobs` | `id`, `submission_id`, optional graded `test_case_id` or public `example_id`, unique provider token when known, dispatch state, poll state, bounded diagnostics, timestamps |
| `private.test_case_results` | Unique `(submission_id, test_case_id)`, outcome, runtime/memory, private actual output and diagnostics |
| `code_analyses` | `id`, unique `submission_id` for v1, `status`, validated advisory `findings` JSONB, provider/model metadata, prompt/schema version, timestamps; student ownership inherited from submission |

Of the existing two assessments, Programming Fundamentals (`fundamentals-baseline`) is the baseline; Data Structures is the second checkpoint. Both use these same tables and grading rules.

Example submission lifecycle: `created -> queued -> running -> completed`; `evaluation_error` is a separate infrastructure outcome. Academic verdict (accepted, wrong answer, compile error, runtime error, time/memory limit) is distinct from job transport status. Summary fields stay null until trusted finalization. Limit raw output sizes and sanitize persisted diagnostics.

One active assessment attempt per student/assessment is enforced with a partial unique index. Retakes are permitted after completion and retain history. No timer/proctoring subsystem is required for this MVP. While an assessment is active, restrict submissions to its assigned items and language. Finalize only designated, terminal submissions; allow a student to explicitly leave items unanswered for zero points. A provider infrastructure failure blocks grading of that item until retry, rather than silently scoring it zero.

Assessment grade = `100 * sum(earned_points) / sum(possible_points)`. Item earned points = fixed item points times verified passed-test fraction. An unanswered item earns zero. The item list, point values and exercise versions are frozen once published/attempted. A later practice attempt can change present competency but never the stored historical assessment grade.

Required integrity constraints (supporting key columns may be repeated on child rows for composite foreign keys):

- Attempts: unique `(student_id, assessment_id, attempt_number)`, positive attempt number, and a partial unique `(student_id, assessment_id)` where status is active. Freeze student, assessment and language after creation; constrain status transitions and timestamp/point consistency in the trusted transaction.
- Items: unique `(assessment_id, exercise_id)` and `(assessment_id, position)`, positive points, and unique composite reference key `(id, assessment_id, exercise_id)`.
- Submissions: assessment attempt/item IDs are either both null (practice) or both non-null. For assessment context, composite foreign keys `(assessment_attempt_id, student_id, assessment_id, language)` to the attempt and `(assessment_item_id, assessment_id, exercise_id)` to the item enforce the same student, assessment, exercise and language. Add corresponding unique reference keys to parents and enforce `(exercise_id, language)` against `exercise_languages`. Persist server-written `competency_excluded` at acceptance for practice during an active assessment; students cannot edit it.
- Responses: primary/unique `(attempt_id, assessment_item_id)`, composite attempt/item references as above, and a composite foreign key from a non-null final submission plus student/attempt/item/assessment/exercise/language to the matching submission reference key. A null final submission denotes an explicitly unanswered item only. Grading must reject sample mode, nonterminal results and infrastructure errors; these cross-row/state rules require a locked trusted transaction or trigger, not a cross-table CHECK.

The trusted transaction checks the verified caller, locks the active attempt, verifies the assigned item/language, and prevents new or reassigned submissions/responses after attempt closure. Published items and completed responses/grades are immutable. Independent foreign keys or application-only ownership checks are insufficient.

## Competency, activity and recommendations

| Entity | Principal fields and relationships |
| --- | --- |
| `competency_evidence` | `id`, `student_id`, `concept_id`, `language`, `exercise_id`, unique `source_submission_id`, context, passed/total graded cases, derived quality, `occurred_at`; immutable trusted facts |
| `competency_snapshots` | `id`, `student_id`, `concept_id`, `language`, nullable `score`, practice/assessment/distinct evidence counts, `coverage_status`, `scoring_version`, calculation input references JSONB, `calculated_at`, revision; append-only history |
| `mistake_observations` | `id`, `submission_id`, `concept_id` nullable, `category`, `source` (compiler/runtime/ai), advisory flag, explanation; unique source/category per submission where appropriate |
| `learning_events` | `id`, `student_id`, allowlisted `event_type`, optional lesson/submission/attempt foreign keys, `occurred_at`; server-produced, deduplicated by source/action |
| `recommendations` | `id`, `student_id`, `language`, `concept_id`, optional lesson/exercise/assessment FK target, `reason_code`, `snapshot_id` nullable, `rules_version`, `status`, timestamps; exactly one target |

Only graded, eligible submissions create evidence. Completed assessments create evidence from their designated item submissions, not an additional copy of the assessment percentage. Across both contexts, partition by student/exercise family/language and select one row ordered by `exercise.version DESC, submissions.created_at DESC, submissions.id DESC`, after eligibility filtering as defined in [Architecture](ARCHITECTURE.md). Evidence `occurred_at` retains the immutable server acceptance time; grading time cannot promote older work. Retain superseded evidence for audit; never count one family in both channels or count revisions as extra coverage.

A unique snapshot revision key and transactionally serialized update per `(student_id, concept_id, language)` prevent racing finalizers from publishing inconsistent current results. Read the newest revision for the current profile; snapshots supply real historical chart points. Record source evidence IDs and rubric inputs so a calculation can be reproduced without asking an LLM.

Keep analytics as SQL queries/views initially:

- Lesson completion = current completed published lessons / current published lessons; empty denominator displays no content available.
- Solved exercises = distinct published exercise families with a valid full-suite pass in the selected language; display this as historical achievement, separately from current competency.
- Assessment history = completed attempt grades, clearly labeled by attempt/version.
- Activity days = distinct local calendar dates of allowlisted server-recorded learning events; do not claim inferred active study time.
- Competency trend = recorded snapshot revisions; no interpolated data presented as actual student observations.

No analytics warehouse, machine-learning feature store or stored synthetic score is needed. Recommendation and analysis records are supporting output, not evidence of student ability.

## Relationship summary

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : identifies
  SUBJECTS ||--o{ LESSONS : contains
  SUBJECTS ||--o{ CONCEPTS : defines
  SUBJECTS ||--o{ EXERCISES : offers
  LESSONS ||--o{ LESSON_PROGRESS : tracked_by
  PROFILES ||--o{ SUBMISSIONS : creates
  EXERCISES ||--o{ SUBMISSIONS : receives
  EXERCISES ||--o{ TEST_CASES : graded_by
  ASSESSMENTS ||--o{ ASSESSMENT_ITEMS : contains
  PROFILES ||--o{ ASSESSMENT_ATTEMPTS : starts
  ASSESSMENT_ATTEMPTS ||--o{ ASSESSMENT_RESPONSES : fixes
  SUBMISSIONS ||--o{ TEST_CASE_RESULTS : produces
  SUBMISSIONS ||--o| CODE_ANALYSES : explained_by
  SUBMISSIONS ||--o| COMPETENCY_EVIDENCE : supplies
  CONCEPTS ||--o{ COMPETENCY_EVIDENCE : measures
  PROFILES ||--o{ COMPETENCY_SNAPSHOTS : receives
  PROFILES ||--o{ RECOMMENDATIONS : receives
```

This diagram omits join tables and some ownership links for readability; the entity tables define the complete proposed logical relationships.

## Authorization and write authority

| Data | Student permissions | Trusted write authority |
| --- | --- | --- |
| Published curriculum and examples | Read published records only | Reviewed SQL seed/migration; no authoring UI |
| Profile | Read self; update allowlisted name/preferences | Auth-linked initialization; no editable identity keys |
| Lesson participation | Read self; request open/complete actions | Authenticated server validates published lesson/version |
| Source submissions / attempts | Read self; create/finalize through validated server operations | Server establishes identity, ownership, limits and state |
| Grade/result summaries, evidence and snapshots | Read self, no direct writes | Trusted grader transaction only |
| Recommendations / analyses | Read self; request dismiss/analysis via server | Rules engine / validated analysis service |
| Private tests, raw outputs and provider tokens | No access | Separate server-only privileged path |

Enable RLS on every exposed table, including join tables where applicable, and revoke default mutation grants. Student-owned reads use `auth.uid() = student_id`; child records authorize through the owned parent. RLS alone does not stop a student from writing a fake score to their own row: prohibit direct INSERT/UPDATE/DELETE on authoritative fields/tables.

Prefer user-session clients for reads and ordinary writes through narrowly scoped database functions. Any `SECURITY DEFINER` function needs a fixed safe search path, explicit caller/ownership checks, constrained inputs and restricted EXECUTE grants. Grader-only functions are not executable by `anon` or `authenticated`. A server secret client may invoke those functions after session/ownership validation; it must not be a generic browser-facing database proxy. Supabase secret/service-role credentials bypass RLS and demand this separate privilege boundary ([official guidance](https://supabase.com/docs/guides/getting-started/api-keys)).

## Constraints, indexes and lifecycle

- Check score bounds 0–100, quality 0–1, `passed <= total`, positive graded case totals, nonnegative points, supported languages and valid statuses.
- Require a supported `(exercise_id, language)` pair on submissions. Verify concept and exercise subject consistency at content publication.
- Unique `(student_id, idempotency_key)` on submissions; unique execution job per submission/test or sample example; unique source evidence prevents retry duplication.
- Index all frequent foreign keys and ownership lookups; add `(student_id, created_at DESC)` for history and `(student_id, concept_id, language, revision DESC)` for snapshots.
- Make the finalization transaction update submission, item outcome, evidence and affected snapshots atomically. Replay safely after interruption; no duplicated events or snapshots for the same revision.
- Published referenced content uses restricted deletion/unpublishing instead of destructive cascades. Student-owned private data follows a documented account-deletion cascade; provider retention must be reviewed separately.
- Plan an initial 30-day retention for verbose raw execution diagnostics, subject to provider policy and project review. Keep concise outcomes and provenance for the academic demo. Do not log source by default.
- Version schema with SQL migrations and curated seed data. Test access rules with anonymous access and two distinct student accounts before adding private student features.

Exact enum/check implementation, function signatures, deletion policy and migration rollback procedure remain schema-implementation work after review.

## Phase 2 migration contract (pending application)

`20261201000100_assessments.sql` implements `assessments`, `assessment_items`, `assessment_attempts` and `assessment_responses`. Published assessment versions/items and all referenced exercise content (including languages, examples and private cases) are immutable; a new version must use new content rows. Items enforce matching assessment/exercise subjects. Attempts enforce one active (`in_progress` or `submitted`) row per student/assessment, unique attempt numbers and consistent timestamps/marks. Start locks the student profile and assessment; response saving and submission lock the owned attempt and check its revision.

All four tables enable RLS. Authenticated students read published catalog content and their own attempts/responses, with no direct mutation grants. `assessment_start_attempt`, `assessment_save_response`, `assessment_submit_attempt` and `assessment_attempt_details` derive identity from `auth.uid()` and use fixed empty search paths. Composite foreign keys bind every contextual submission and response to its exact owner, assessment, attempt, item, exercise and language. Only evaluate-mode snapshots can be designated. Save creates an immutable snapshot; drafts may remain unanswered. Repeated final submission is idempotent; completed records cannot be changed or deleted.

Assessment snapshots currently record infrastructure-unavailable `evaluation_error` with null provider grades and no jobs. Assessment status/marks are separate: answered submissions remain `submitted/unavailable` with null item and total marks. A private, owner-only future finalizer consumes immutable private evidence, checks suite totals, derives partial credit and freezes history. No application or service-role evidence writer is provided. Explicit all-unanswered attempts can complete deterministically at zero; this is not a fabricated execution result. Receipt authentication, manifest provenance, capacity, closure observation and trusted grading ingestion remain unimplemented. `competency_excluded` and competency evidence are deferred with that later module; current assessment records do not change competency scores.

Seeds use four existing Fundamentals exercises for `fundamentals-baseline` and three Data Structures exercises for `data-structures-checkpoint`. This reuses visible practice problems and is not a scientifically validated or high-stakes assessment bank. SQL tests cover real grants/constraints only when run against an authorized isolated database after application; they have not been executed here.

Pending P2/P3 remediation: new attempts are limited to five per student/assessment per rolling 24 hours under the profile lock, after the active-attempt continuation check. Included-source snapshots are limited to 50 per item/attempt under the attempt lock. These generous manual-use budgets bound record creation without a lifetime retake cap; unchanged saves and re-selecting an existing source allocate nothing, draft-only saves overwrite a fixed response, and final submission remains available. Superseded snapshots remain immutable and count toward the limit; no history is deleted or retention subsystem added. Receipt ingestion and grading authority remain disabled.

The pending migration replaces `practice_begin_submission` compatibly, excluding assessment context from all practice-specific quota/expiry operations and rejecting cross-context idempotency keys. The original applied migration remains untouched. Exact seed IDs/slugs/subjects/versions are checked through a temporary on-commit-drop manifest; four/three item counts and mapping are asserted before publishing only the two seeded IDs. Attempt timestamps obey chronological checks; included source uses ECMAScript-compatible whitespace validation. Application transport/static regressions and additional prepared pgTAP boundary tests cover the contracts, but database execution, concurrency and seed failure-injection validation remain pending separate authorization.

## Historical enabled Practice tests

**ARCHIVE ONLY - FORMER ENABLED EXECUTION POLICY. NOT CURRENT-SCHEMA TESTS. DO NOT RUN.**

These complete pre-Stage-3A.2 suites preserve business-rule assertions and their dependent fixtures without restoring execution privileges in current tests. They require the former five-migration schema and separately authorized disposable test setup. They contain job-creation/claim fixtures and must not be run under the current no-execution-job boundary. No historical assertions are relabelled as passing. The fenced bodies are exact UTF-8/LF originals; their hashes identify source bytes before relocation.

### Historical practice.test.sql

Original path: `supabase/tests/practice.test.sql`. Original SHA-256: `1ED186212FE662B649D929CB6DBF819653BA6F1278FFD23B2314762091ABBCCB`. Retains enabled input validation, idempotency, quotas, claim ownership/leases, result aggregation, diagnostics and provider-error recording.

```sql
-- ISOLATED DEVELOPMENT DATABASE ONLY, after all four migrations.
-- SQL fixtures and simulated worker results test database permissions/state;
-- they do not exercise real Supabase Auth login or real Judge0 execution.
-- CLI extension setup may occur outside this rollback. Never use --remote
-- from this checkout: its existing link is production.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_catalog;
set local row_security = on;
set local "request.jwt.claim.sub" = '';
set local "request.jwt.claim.role" = '';
set local "request.jwt.claims" = '{}';
do $$ begin
  if exists(select 1 from auth.users where id in ('93000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002'))
    or exists(select 1 from public.profiles where id in ('93000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002')) then
    raise exception 'Reserved practice test users exist; use an isolated database';
  end if;
end $$;
select no_plan();
insert into auth.users(id) values ('93000000-0000-4000-8000-000000000001'),('93000000-0000-4000-8000-000000000002');
create temporary table fixture_submissions(label text primary key,id uuid);
create temporary table fixture_jobs(payload jsonb);
grant select,insert on fixture_submissions to authenticated;
grant select on fixture_submissions to service_role;
grant select,insert on fixture_jobs to service_role;

select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.exercises'::regclass,'public.exercise_languages'::regclass,'public.exercise_examples'::regclass,'public.submissions'::regclass,'private.exercise_test_cases'::regclass,'private.execution_jobs'::regclass,'private.test_case_results'::regclass)), 'RLS enabled on practice tables');
set local role anon;
select throws_ok('select * from public.exercises','42501',null,'Anonymous exercise access denied');
select throws_ok($$select public.practice_begin_submission('70000000-0000-4000-8000-000000000001','c','source','evaluate',gen_random_uuid())$$,'42501',null,'Anonymous submission denied');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(current_user::text,'authenticated','Assertions use the real student role');
select ok((select not rolsuper and not rolbypassrls from pg_roles where rolname=current_user),'Student role cannot bypass RLS');
select is((select count(*)::integer from public.exercises),8,'Eight published exercises readable');
select is((select count(*)::integer from public.exercise_languages),16,'Both C and C++ available');
select is((select count(*)::integer from public.exercise_examples),16,'Public samples readable');
select throws_ok('select * from private.exercise_test_cases','42501',null,'Hidden inputs and expected outputs inaccessible');
select throws_ok('select * from private.execution_jobs','42501',null,'Provider tokens and jobs inaccessible');
select throws_ok('select * from private.test_case_results','42501',null,'Private results inaccessible');
select throws_ok($$update public.exercises set statement='tampered'$$,'42501',null,'Students cannot modify exercise content');
select throws_ok($$insert into public.submissions(student_id,exercise_id,language,source_code,mode,idempotency_key) values ('93000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000001','c','source','evaluate',gen_random_uuid())$$,'42501',null,'Direct/forged-owner submission insertion denied');
select throws_ok($$select public.practice_claim_jobs(auth.uid(),gen_random_uuid())$$,'42501',null,'Student cannot call grader claim function');
select throws_ok($$select public.practice_record_job(auth.uid(),gen_random_uuid(),gen_random_uuid(),null,'{"verdict":"accepted"}',false)$$,'42501',null,'Student cannot forge grader results');
select throws_ok($$select public.practice_begin_submission('70000000-0000-4000-8000-000000000001','python','source','evaluate',gen_random_uuid())$$,'22023','Invalid submission','Unsupported language rejected');
select throws_ok($$select public.practice_begin_submission('70000000-0000-4000-8000-000000000001','c','','evaluate',gen_random_uuid())$$,'22023','Invalid submission','Empty source rejected');
select throws_ok($$select public.practice_begin_submission('70000000-0000-4000-8000-000000000001','c',repeat('é',16385),'evaluate',gen_random_uuid())$$,'22023','Invalid submission','UTF-8 source size enforced in database');
insert into fixture_submissions values ('graded',public.practice_begin_submission('70000000-0000-4000-8000-000000000001','c','source','evaluate','94000000-0000-4000-8000-000000000001'));
select is(public.practice_begin_submission('70000000-0000-4000-8000-000000000001','c','source','evaluate','94000000-0000-4000-8000-000000000001'),(select id from fixture_submissions where label='graded'),'Duplicate request returns the same submission');
select is((select count(*)::integer from public.submissions),1,'Duplicate request creates no extra row');
select is((select student_id from public.submissions),auth.uid(),'Ownership derives from Auth identity');
select throws_ok($$select public.practice_begin_submission('70000000-0000-4000-8000-000000000001','c','changed','evaluate','94000000-0000-4000-8000-000000000001')$$,'22023','Idempotency key belongs to different input','Changed payload cannot reuse key');
select throws_ok($$update public.submissions set verdict='accepted',passed_tests=4,total_tests=4$$,'42501',null,'Student cannot edit authoritative outcomes');
select throws_ok('delete from public.submissions','42501',null,'Student cannot delete submission history');
select is((select verdict from public.submissions),null::text,'Pending work has no fabricated verdict');
insert into fixture_submissions values ('sample',public.practice_begin_submission('70000000-0000-4000-8000-000000000001','cpp','source','sample',gen_random_uuid()));
select throws_ok($$select public.practice_begin_submission('70000000-0000-4000-8000-000000000001','c','source','evaluate',gen_random_uuid())$$,'P0001','Submission limit reached; wait before retrying','Two-active quota enforced');

set local "request.jwt.claims" = '{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(auth.uid(),'93000000-0000-4000-8000-000000000002'::uuid,'Second student identity active');
select is((select count(*)::integer from public.submissions),0,'Student B cannot SELECT student A submissions');
select is(public.practice_submission_details((select id from fixture_submissions where label='graded')),null::jsonb,'Foreign submission details return no information');
insert into fixture_submissions values ('student-b',public.practice_begin_submission('70000000-0000-4000-8000-000000000001','c','other source','evaluate',gen_random_uuid()));
select is((select count(*)::integer from public.submissions),1,'Student B sees exactly their own submission');

reset role;
set local role service_role;
select throws_ok($$select public.practice_claim_jobs('93000000-0000-4000-8000-000000000002',(select id from fixture_submissions where label='graded'))$$,'P0002','Submission not found','Even trusted worker must match submission owner');
insert into fixture_jobs select jsonb_array_elements(public.practice_claim_jobs('93000000-0000-4000-8000-000000000001',(select id from fixture_submissions where label='graded')));
select is((select count(*)::integer from fixture_jobs),4,'Worker receives exactly four graded jobs');
select is(jsonb_array_length(public.practice_claim_jobs('93000000-0000-4000-8000-000000000001',(select id from fixture_submissions where label='graded'))),0,'Immediate duplicate claim dispatches no extra jobs');
-- Simulated trusted provider responses, not claims of actual code execution.
do $$ declare j jsonb; s uuid; begin
  select id into s from fixture_submissions where label='graded';
  for j in select payload from fixture_jobs loop
    perform public.practice_record_job('93000000-0000-4000-8000-000000000001',s,(j->>'id')::uuid,'fixture-'||(j->>'id'),null,false);
    perform public.practice_record_job('93000000-0000-4000-8000-000000000001',s,(j->>'id')::uuid,null,'{"state":"completed","verdict":"accepted","stdout":"DO_NOT_LEAK","compile_output":"DO_NOT_LEAK","time":0.01,"memory":1024}',false);
  end loop;
end $$;
reset role;
select is((select count(*)::integer from private.test_case_results where submission_id=(select id from fixture_submissions where label='graded')),4,'One private result per graded case');
select ok(not exists(select 1 from private.execution_jobs where submission_id=(select id from fixture_submissions where label='graded') and (stdout is not null or compile_output is not null)),'Hidden raw output is never persisted');
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is((select count(*)::integer from public.submissions),2,'Student A still sees only own submissions');
select is((public.practice_submission_details((select id from fixture_submissions where label='graded'))->'submission'->>'verdict'),'accepted','Final summary reflects trusted results');
select is((public.practice_submission_details((select id from fixture_submissions where label='graded'))->'submission'->>'passed_tests'),'4','Final passed count is deterministic');
select is((public.practice_submission_details((select id from fixture_submissions where label='graded'))->'samples'),'[]'::jsonb,'Graded work exposes no case output');
select doesnt_match(public.practice_submission_details((select id from fixture_submissions where label='graded'))::text,'DO_NOT_LEAK','Graded detail excludes private output/diagnostics');
select doesnt_match(public.practice_submission_details((select id from fixture_submissions where label='graded'))::text,'provider_token','Graded detail excludes provider tokens');

-- A provider failure is an infrastructure outcome, never an academic zero.
reset role;
set local role service_role;
do $$ declare jobs jsonb; s uuid; begin
  select id into s from fixture_submissions where label='sample';
  jobs:=public.practice_claim_jobs('93000000-0000-4000-8000-000000000001',s);
  perform public.practice_record_job('93000000-0000-4000-8000-000000000001',s,(jobs->0->>'id')::uuid,null,null,true);
end $$;
set local role authenticated;
select is((select status from public.submissions where id=(select id from fixture_submissions where label='sample')),'evaluation_error','Provider failure has explicit unavailable state');
select ok((select verdict is null and passed_tests is null and total_tests is null from public.submissions where id=(select id from fixture_submissions where label='sample')),'Provider failure does not invent a score');
reset role;
select * from finish();
rollback;
```

### Historical assessment-remediation.test.sql

Original path: `supabase/tests/assessment-remediation.test.sql`. Original SHA-256: `FEBF7D202F3BAD6474BC9263E6A42C53D58A2277EF1C6145DBDAB95D208DF363`. Retains the complete former suite, including Practice/assessment quota separation, idempotency-key rejection and Practice rate-window recovery, plus its original assessment coverage.

```sql
-- PREPARED ONLY. Isolated disposable DB, after the reviewed pending migration.
-- No provider calls: source strings and practice jobs below are SQL fixtures.
-- Sequential boundary tests do not establish concurrent-connection behavior.
\set ON_ERROR_STOP on
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,pg_catalog;
set local row_security=on;
set local "request.jwt.claim.sub"='';
set local "request.jwt.claim.role"='';
set local "request.jwt.claims"='{}';
select no_plan();
create temporary table remediation_fixture (
  student uuid default gen_random_uuid(), retake_student uuid default gen_random_uuid(),
  assessment uuid, attempt uuid, item uuid, exercise uuid, practice_key uuid default gen_random_uuid(),
  practice_one uuid, practice_two uuid, fifth_attempt uuid
);
insert into remediation_fixture(assessment,item,exercise)
 select a.id,i.id,i.exercise_id from public.assessments a join public.assessment_items i on i.assessment_id=a.id
 where a.slug='fundamentals-baseline' and a.version=1 and i.position=1;
do $$ begin if (select count(*) from remediation_fixture)<>1 then raise exception 'Expected reviewed assessment seed is missing'; end if; end $$;
insert into auth.users(id) select student from remediation_fixture union all select retake_student from remediation_fixture;
grant select,update on remediation_fixture to authenticated;

-- Verify the actual seeded versions, subjects, order and points, not just count.
select is((select count(*)::int from public.assessment_items where assessment_id='a1000000-0000-4000-8000-000000000001'),4,'baseline has exactly four items');
select is((select count(*)::int from public.assessment_items where assessment_id='a1000000-0000-4000-8000-000000000002'),3,'DS has exactly three items');
select is((select count(*)::int from (values
 ('fundamentals-baseline','sum-two-integers','10000000-0000-4000-8000-000000000001'::uuid,1,25),
 ('fundamentals-baseline','even-or-odd','10000000-0000-4000-8000-000000000001'::uuid,2,25),
 ('fundamentals-baseline','sum-even-range','10000000-0000-4000-8000-000000000001'::uuid,3,25),
 ('fundamentals-baseline','array-maximum','10000000-0000-4000-8000-000000000001'::uuid,4,25),
 ('data-structures-checkpoint','linear-search','10000000-0000-4000-8000-000000000002'::uuid,1,10),
 ('data-structures-checkpoint','stack-operations','10000000-0000-4000-8000-000000000002'::uuid,2,10),
 ('data-structures-checkpoint','queue-operations','10000000-0000-4000-8000-000000000002'::uuid,3,10)
 ) x(assessment_slug,exercise_slug,subject_id,position,points)
 join public.assessments a on a.slug=x.assessment_slug and a.version=1 and a.subject_id=x.subject_id and a.published
 join public.assessment_items i on i.assessment_id=a.id and i.position=x.position and i.max_points=x.points and i.subject_id=x.subject_id
 join public.exercises e on e.id=i.exercise_id and e.slug=x.exercise_slug and e.version=1 and e.subject_id=x.subject_id),7,'all seven exact seed mappings match');

set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',(select student from remediation_fixture),'role','authenticated')::text,true);
update remediation_fixture set attempt=public.assessment_start_attempt(assessment,'c');
select throws_ok($$select public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),E'\t\n\r',true,0)$$,'22023',null,'direct RPC rejects tabs/newlines-only included source');
select throws_ok($$select public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),U&'\00A0\FEFF\2028\2029\3000',true,0)$$,'22023',null,'direct RPC rejects ECMAScript Unicode whitespace');
select throws_ok($$select public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),'   ',true,0)$$,'22023',null,'direct RPC rejects spaces-only included source');
do $$ declare f remediation_fixture; revision integer:=0; begin
  select * into f from remediation_fixture;
  for n in 1..50 loop
    revision:=public.assessment_save_response(f.attempt,f.item,'TEST-ONLY answer '||n,true,revision);
  end loop;
end $$;
select is((select count(*)::int from public.submissions where assessment_attempt_id=(select attempt from remediation_fixture)),50,'50 distinct included snapshots permitted');
select is(public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),'TEST-ONLY answer 50',true,50),50,'unchanged save consumes neither snapshot nor revision');
select throws_ok($$select public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),'TEST-ONLY answer 51',true,50)$$,'P0001',null,'51st distinct snapshot rejected');
select is((select revision from public.assessment_attempts where id=(select attempt from remediation_fixture)),50,'rejected save preserves revision');
select is((select draft_source from public.assessment_responses where attempt_id=(select attempt from remediation_fixture) and item_id=(select item from remediation_fixture)),'TEST-ONLY answer 50','rejected save preserves included source');
select is(public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),E'\t\n',false,50),51,'draft saving still allowed at snapshot limit');
select is(public.assessment_save_response((select attempt from remediation_fixture),(select item from remediation_fixture),'TEST-ONLY answer 50',true,51),52,'previous captured source can be included again at limit');
select is((select count(*)::int from public.submissions where assessment_attempt_id=(select attempt from remediation_fixture)),50,'reselection does not allocate snapshot 51');

update remediation_fixture set practice_one=public.practice_begin_submission(exercise,'c','TEST-ONLY practice','evaluate',practice_key);
select ok((select practice_one is not null from remediation_fixture),'50 assessment snapshots do not consume practice quota');
select is(public.practice_begin_submission((select exercise from remediation_fixture),'c','TEST-ONLY practice','evaluate',(select practice_key from remediation_fixture)),(select practice_one from remediation_fixture),'practice idempotency returns original record');
select throws_ok($$select public.practice_begin_submission((select exercise from remediation_fixture),'c','TEST-ONLY answer 50','evaluate',(select idempotency_key from public.submissions where assessment_attempt_id=(select attempt from remediation_fixture) and source_code='TEST-ONLY answer 50'))$$,'22023',null,'matching assessment key and payload cannot return assessment through practice');
select throws_ok($$select public.practice_begin_submission((select exercise from remediation_fixture),'c','changed','evaluate',(select practice_key from remediation_fixture))$$,'22023',null,'practice key still rejects changed payload');
update remediation_fixture set practice_two=public.practice_begin_submission(exercise,'c','TEST-ONLY second practice','evaluate',gen_random_uuid());
select throws_ok($$select public.practice_begin_submission((select exercise from remediation_fixture),'c','TEST-ONLY third practice','evaluate',gen_random_uuid())$$,'P0001',null,'two-active practice quota still enforced');

reset role;
select is((select count(*)::int from private.execution_jobs j join public.submissions s on s.id=j.submission_id where s.assessment_attempt_id=(select attempt from remediation_fixture)),0,'assessment snapshots have no legacy jobs');
-- Synthetic terminal practice fixtures test only the ten-per-ten-minute quota.
update public.submissions set status='evaluation_error',finalized_at=now() where student_id=(select student from remediation_fixture) and assessment_attempt_id is null;
insert into public.submissions(student_id,exercise_id,language,source_code,mode,idempotency_key,status,finalized_at)
 select f.student,f.exercise,'c','TEST-ONLY quota fixture '||n,'evaluate',gen_random_uuid(),'evaluation_error',now() from remediation_fixture f cross join generate_series(1,8) n;
set local role authenticated;
select throws_ok($$select public.practice_begin_submission((select exercise from remediation_fixture),'c','TEST-ONLY over rate','evaluate',gen_random_uuid())$$,'P0001',null,'ten recent practice submissions still block the eleventh');
select is(public.practice_begin_submission((select exercise from remediation_fixture),'c','TEST-ONLY practice','evaluate',(select practice_key from remediation_fixture)),(select practice_one from remediation_fixture),'idempotent practice retry works even at quota');
select is(public.assessment_submit_attempt((select attempt from remediation_fixture),52),'submitted','snapshot limit does not prevent final submission');
select is((select earned_points from public.assessment_attempts where id=(select attempt from remediation_fixture)),null::numeric,'no fake grading introduced by write limits');
reset role;
update public.submissions set created_at=now()-interval '11 minutes' where student_id=(select student from remediation_fixture) and assessment_attempt_id is null;
set local role authenticated;
select ok(public.practice_begin_submission((select exercise from remediation_fixture),'c','TEST-ONLY fresh practice','evaluate',gen_random_uuid()) is not null,'practice rate budget recovers after its rolling window');

reset role;
select throws_ok($$insert into public.assessment_attempts(student_id,assessment_id,language,attempt_number,possible_points,status,grading_status,started_at,submitted_at) select retake_student,assessment,'c',1,100,'submitted','unavailable',now(),now()-interval '1 second' from remediation_fixture$$,'23514',null,'submitted timestamp cannot precede start');
select throws_ok($$insert into public.assessment_attempts(student_id,assessment_id,language,attempt_number,possible_points,status,grading_status,started_at,submitted_at,completed_at,earned_points) select retake_student,assessment,'c',1,100,'completed','completed',now()-interval '1 hour',now(),now()-interval '1 second',0 from remediation_fixture$$,'23514',null,'completion cannot precede submission');
-- An older immutable historical fixture must not consume today's retake budget.
insert into public.assessment_attempts(student_id,assessment_id,language,attempt_number,possible_points,status,grading_status,started_at,submitted_at,completed_at,earned_points)
 select retake_student,assessment,'c',1,100,'completed','completed',now()-interval '25 hours',now()-interval '25 hours',now()-interval '25 hours',0 from remediation_fixture;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',(select retake_student from remediation_fixture),'role','authenticated')::text,true);
do $$ declare f remediation_fixture; active uuid; begin
  select * into f from remediation_fixture;
  for n in 1..4 loop
    active:=public.assessment_start_attempt(f.assessment,'c');
    perform public.assessment_submit_attempt(active,0);
  end loop;
end $$;
update remediation_fixture set fifth_attempt=public.assessment_start_attempt(assessment,'c');
select is(public.assessment_start_attempt((select assessment from remediation_fixture),'c'),(select fifth_attempt from remediation_fixture),'continuation is allowed with five recent starts');
select is(public.assessment_submit_attempt((select fifth_attempt from remediation_fixture),0),'completed','fifth retake may complete normally');
select throws_ok($$select public.assessment_start_attempt((select assessment from remediation_fixture),'c')$$,'P0001',null,'sixth new attempt inside 24 hours rejected');
select is((select count(*)::int from public.assessment_attempts where student_id=(select retake_student from remediation_fixture)),6,'old history retained plus five recent attempts, with no partial sixth start');
select is((select count(*)::int from public.assessment_responses where student_id=(select retake_student from remediation_fixture)),20,'rejected start adds no response records');
select * from finish();
rollback;
```
