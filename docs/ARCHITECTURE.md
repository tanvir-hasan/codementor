# CodeMentor — Architecture

**F06 numeric contract update (prepared, not applied):** CMS save documents now use canonical decimal integer strings and lossless binary64 CPU hex strings. JSON numeric tokens are rejected at both boundaries; the editor preserves decimal text until validation and rejects precision loss. The 524288-byte limit measures this restricted wire representation. See [CMS_NUMERIC_CONTRACT](CMS_NUMERIC_CONTRACT.md) for domains, compatibility, shared vectors and unexecuted SQL validation. This supersedes earlier CMS numeric canonicalization descriptions below.

## Admin CMS Gate 3 — implementation prepared; database validation pending

**Review corrections F02/F05/F06/F07 (not applied):** authoring options now include non-archived draft parents and exercises, while publication retains strict published-parent/exercise readiness. Retirement ignores only assessment references that are permanently archived and have no attempts; references stay intact. The existing CMS advisory lock and assessment activity/lifecycle row locks preserve the admission/retirement boundary, subject to later multi-session validation. No student query or visibility policy changes.

Application and database validation now share explicit Unicode title trimming/length, bounded integral positions and a 524288-byte canonical compact JSON bundle budget (profile in DATABASE_DESIGN). Detail parsing requires complete exercise/assessment publication history; inconsistent or missing history fails closed, and published UI records freeze independently of that flag. Offline regressions and prepared, unexecuted pgTAP cases cover these corrections. No runtime or migration acceptance is claimed.

The protected admin route group now uses `[kind]` for Subjects, Lessons, Exercises and Assessments, with `/new` and `/[id]/edit`. Static `/admin/students` and `/admin/content` remain the accepted read-only views. Server-only `cms-data.ts` and Server Actions in `cms-actions.ts` independently call `requireAdmin()`; the layout is supplementary. `cms-contracts.ts` supplies strict Zod payload validation. The client editor uses ordinary labelled forms, Markdown text, structured repeatable language/example/test/question inputs, safe errors and bounded option searches. Private tests exist only in administrator editor props and its guarded action payloads, never in student imports.

### CMS security boundary

The pending migration supplies `admin_cms_list`, `admin_cms_detail`, `admin_cms_options`, `admin_cms_save` and `admin_cms_lifecycle`. All are SECURITY DEFINER with empty search paths and explicit current-caller membership checks before reads/writes. EXECUTE is authenticated-only with PUBLIC/anon/service_role explicitly revoked; no direct table grants or student policies change. Static SQL and enumerated kinds replace arbitrary table names/filters. Application requests use existing public session credentials. Database operations check expected revision, lock content, and atomically record the verified `auth.uid()` in a private append-only audit; audit rows omit authored private test values.

CMS writes serialize using a transaction advisory lock. Student-activity insert/save triggers lock the visible content and parent subject so retirement cannot race a new dependency. Deadlocks/serialization conflicts may still require a reload/retry; multi-connection qualification is pending. No application membership management, provider call or trusted-grading identity is introduced.

Published exercise/assessment semantic content remains permanently frozen after unpublishing. A compatible replacement of `private.assessment_content_guard()` permits only controlled lifecycle metadata changes, keeps referenced children frozen, and validates assessment publication. Existing attempt/response/source/evidence guards and grading functions are untouched. New draft versions copy content through the same atomic save contract. Archived or dependency-bearing records cannot be silently removed from students' access paths; retirement is blocked instead. Parent/slug/version identities are fixed for existing rows.

This section supersedes earlier read-only-only admin descriptions for source functionality. Migration application, SQL execution, effective live privileges and browser mutation acceptance are NOT VERIFIED by this implementation. Practice execution stays suspended.

## Admin experience — role-aware password login (Gate 1)

`src/features/auth/actions.ts::signIn` calls the server-only `loginDestination()` after successful Supabase password authentication, using the same session client and existing zero-argument `current_user_is_admin()` RPC. Only an error-free boolean `true` selects `/admin`; false, malformed results and lookup failures retain `/dashboard`. No email/metadata role inference, service-role client or client-selected return URL is used. Redirect remains outside the error-handling block. Destination selection does not replace the independent layout/data-loader authorization checks. Proxy, signup, confirmation, recovery, sign-out and the public-root redirect behavior are unchanged.

Gate 2 is a proposed CMS schema/security review, not implemented authoring or authorization to apply a CMS migration before that review is presented.

## Admin Phase 2 — Gate B read-only interface

`/admin`, `/admin/students` (labelled Registered Users) and `/admin/content` have an independent admin layout/navigation. The layout and each server-only data loader call the accepted `requireAdmin()` helper. Proxy matching adds `/admin` only for session refresh/login protection; it does not decide administrator membership. Authentication redirects are preserved. Membership denial/lookup failure renders a generic unavailable page; no experimental Next.js authorization configuration is enabled. Unknown errors use the generic route error boundary.

Overview uses exact published catalog counts plus the accepted directory RPC total. Registered Users uses only that RPC with a bounded page size and exact timestamp/UUID cursor values. Content uses explicit published metadata projections, deterministic ordering and up to 25 rows per catalog per request. Parent visibility remains enforced by existing RLS. Offsets advance by actual received rows if the server applies a lower cap; incomplete/count-less reads fail instead of inventing totals. These requests are not a transactionally frozen platform export.

No admin data is cached across users, no privileged application client is used, and no new API/Server Action or database permission is added. Error screens do not reveal database messages. The existing student shell, navigation, login destinations, grading and execution suspension remain unchanged. Gate B tests use offline authentication/storage doubles; real admin-browser acceptance is NOT VERIFIED because no administrator is provisioned. All future management operations remain out of scope.

## Admin authorization foundation — Phase 1

`20261205000200_admin_authorization.sql` adds private administrator membership and the zero-argument `public.current_user_is_admin()` check. It adds no admin pages, management operations or broad read access and changes no student RLS/login destination. Signup still creates only a student profile.

`src/features/admin/authorization.ts::requireAdmin()` calls the existing verified-session `requireUser()`, then checks membership through the user-session SSR client. Only an error-free boolean `true` authorizes; missing/revoked membership, malformed responses and lookup failures deny access. Errors are generic. No service-role client, editable metadata, supplied identity or persistent membership cache is used. Authentication retains the existing sign-in redirect; authorization failure throws `AdminAuthorizationError` for future callers to handle without disclosing details.

The checker needs SECURITY DEFINER to read the otherwise inaccessible private table. It has an empty search path, qualified references, no identity arguments and authenticated-only EXECUTE. Its postgres owner can read the RLS-protected table; callers receive only a boolean. The history trigger is SECURITY INVOKER because it needs no additional privileges. Application admins remain `authenticated` database users and gain no existing student-table privileges.

Future admin pages/actions/API handlers must independently call `requireAdmin()`; each future privileged database operation must also verify membership within its transaction. A helper result or layout guard alone cannot authorize later writes. Revocation affects subsequent checks under normal statement snapshots, not work already authorized. Admin UI, privileged data reads, provisioning endpoints, account management and authoring are NOT IMPLEMENTED. Practice execution suspension and assessment grading boundaries remain unchanged.

## Stage 3A.2 - Practice execution suspension (source synchronization only)

Application-level suspension is implemented in `src/features/practice/service.ts`: the fixed policy disables availability regardless of credentials, and reconciliation exits before configuration/client creation, claims or provider calls. Creation and reconciliation POST routes return unavailable after their existing validation/authentication/ownership checks. Browsing, Monaco editing, examples and owned GET/history remain available; history selection does not initiate reconciliation.

`supabase/migrations/20261204000100_suspend_practice_execution.sql` follows `20261201000100_assessments.sql`. It revokes EXECUTE on exactly `practice_begin_submission(uuid,text,text,text,uuid)` and `practice_claim_jobs(uuid,uuid)` from PUBLIC, anon, authenticated and service_role. It does not change function bodies, assessment behavior, RLS or records. Existing `practice_record_job(uuid,uuid,uuid,text,jsonb,boolean)` and `practice_submission_details(uuid)` privileges are preserved. Owners/superusers, inherited privileges and external dispatchers require their own effective-access review; existing provider-accepted work is not cancelled.

**Source synchronization is not database deployment.** Stage 3A.1 copied the migration with SHA-256 `6561A488794BC38FAA66A207EA3F3EA18029D224C7E1CE2307F9AB51221AE253`. Prior isolated validation is owner-reported historical evidence, not a run reproduced here and not proof of any original/local/hosted database's current state. Stage 3A.2 changes tests/documentation only: no SQL, migrations, tests, builds, services or databases were run/contacted. New/rewritten SQL assertions are PREPARED, NOT EXECUTED. No deployment or permission change is authorized by these notes.

Current default SQL discovery under `supabase/tests/` contains five suites: curriculum, assessments, assessment-remediation, practice and practice-execution-suspension. Practice now checks denied admission/claiming plus owned reads and preserved recorder access using synthetic job-free historical rows. Assessment remediation retains all assessment-only checks; enabled-policy Practice quota/idempotency checks are historical rather than claimed current-schema coverage. The new suspension suite prepares 28 assertions using effective named-role privileges and PUBLIC ACL expansion, including NULL/default ACL handling. Assessment authenticated/anon/PUBLIC grants are checked; service_role assessment access is diagnostic only because a pre-change effective baseline has not been supplied. It is not counted as proof of unchanged privileges.

Complete former suites are preserved verbatim with source hashes in the [historical SQL archive](DATABASE_DESIGN.md#historical-enabled-practice-tests). They are Markdown code blocks, not executable files in default SQL discovery; npm's explicit TypeScript test scripts do not execute them either. Never restore suspended privileges to make current tests pass. Historical suites require the former enabled schema/policy and separate isolated-fixture authorization; do not execute them against the suspended schema or a live provider. Their old setup comments/commands are archival, not current instructions. The unchanged `tests/practice-suspension.test.ts` remains offline application-level coverage, not database-permission evidence.

Future acceptance requires separately authorized isolated migration/test execution, effective/inherited privilege checks, catalog comparisons where unchanged permissions/policies are claimed, and browser/PostgREST verification. The revised Practice/remediation suites prepare transactional Auth and submission/assessment fixtures, but no execution jobs; fixtures roll back. Assessment trusted grading, receipt authentication, closure and competency scoring remain unavailable/deferred. Historical test counts below are not results for these revised suites.


The diagram and execution lifecycle below describe proposed/historical architecture, not an active execution path. The suspension above takes precedence; no configuration or browser action enables execution.
Status: proposed, not implemented. See [Project Overview](PROJECT_OVERVIEW.md) for scope and observed environment.

## Application shape

Use a single Next.js App Router application with TypeScript, React, Tailwind CSS, and shadcn/ui. Supabase supplies PostgreSQL and Auth. Use the Supabase client and versioned SQL migrations rather than adding an ORM or a second backend framework.

Server Components load authenticated page data. Client Components handle Monaco, forms, interactive charts, and transient UI state. Server Actions handle ordinary authenticated form mutations; Route Handlers handle submission/polling and later analysis endpoints. Both call the same feature services rather than duplicating business rules. Server-rendered pages call services directly instead of making HTTP calls back to their own API.

```mermaid
flowchart LR
  Student[Student browser] --> UI[Next.js pages and client components]
  UI --> Server[Authenticated actions and route handlers]
  UI --> Auth[Supabase Auth]
  Server --> DB[(Supabase PostgreSQL + RLS)]
  Server --> Judge[Judge0 isolated execution service]
  Server --> AI[Optional AI explanation service]
  Judge --> Server
  DB --> Engine[Deterministic competency and recommendation functions]
  Engine --> Server
```

The engine is ordinary application code and database queries, not a separate deployed service. Judge0 and AI integrations shown here are planned boundaries only.

## Proposed directory layout

Create folders as features require them, not as empty placeholder layers.

```text
docs/                         # This proposal and later operational notes
public/                       # Static assets
src/
  app/
    (auth)/                   # login, register, forgot/reset-password
    auth/callback/route.ts    # Auth code exchange when required by flow
    (student)/
      layout.tsx              # Protected education-platform shell
      dashboard/page.tsx
      learn/page.tsx
      learn/[subjectSlug]/page.tsx
      lessons/[lessonSlug]/page.tsx
      practice/page.tsx
      practice/[exerciseSlug]/page.tsx
      assessments/page.tsx
      assessments/[assessmentId]/page.tsx
      competency/page.tsx
      analytics/page.tsx
    api/
      submissions/route.ts
      submissions/[submissionId]/route.ts
      submissions/[submissionId]/analysis/route.ts
    layout.tsx
    globals.css
  components/
    ui/                       # shadcn/ui components added on demand
    layout/                   # Sidebar, header, navigation
  features/
    auth/
    learning/
    practice/
    assessments/
    competency/
    analytics/
    # Each feature contains only needed components, queries/services,
    # schemas, and tests; code-analysis joins practice when implemented.
  lib/
    supabase/                 # Browser/server clients; privileged client isolated
    judge0/                   # Later: narrow server-only HTTP integration
    ai/                       # Later: one chosen provider, schema validation
    env.ts                    # Zod-validated environment; public/private split
    utils.ts                  # Small shared utilities only
  types/database.ts           # Generated from actual database migrations
supabase/
  migrations/                 # SQL schema, grants, functions and RLS
  seed.sql                    # Curated learning content, no real student data
tests/                        # Cross-feature integration tests when needed
```

Route groups do not appear in URLs. Session refresh plumbing must follow the installed Next.js/Supabase version's conventions; do not copy a stale middleware/proxy example. Route guards improve navigation but each server operation must independently authenticate and authorize.

## Module responsibilities

| Module | Responsibility and boundary |
| --- | --- |
| Authentication | Supabase identity and cookie sessions; no custom password storage |
| Dashboard | Read model of verified progress, upcoming learning and evidence gaps |
| Structured learning / lessons | Ordered subjects, concept prerequisites, curated content and lesson participation |
| Practice Lab | Editor, language choice, sample runs, submissions and execution state |
| Code analysis | Compiler findings plus optional structured AI explanation linked to a submission |
| Assessments | Fixed item list, attempt lifecycle and deterministic rubric |
| Adaptive engine | Pure scoring rules and curated candidate selection |
| Competency profile | Per-language concept score, evidence coverage and versioned history |
| Analytics | Aggregation of trusted records, never LLM-generated metrics |

Use React state for editor and filters and URL search parameters for shareable views. No Redux, microservices, vector database, agent framework, generic repository hierarchy, message broker, or separate API server is proposed.

## Historical/proposed submission lifecycle and trust boundary

The following lifecycle is retained for design history. Current creation/reconciliation are suspended at the application layer; the synchronized sixth migration denies the corresponding database capabilities when separately applied. History GET does not restart work.

1. Authenticate the request; derive student identity from the verified session. Zod validates exercise ID, allowed language, mode, source size and input limits. A client cannot supply marks, hidden tests, execution flags, or another student's ID.
2. Load published content, language mapping, limits, and server-held test definitions. Create a submission with a student-scoped idempotency key. An assessment submission must belong to that student's active attempt and assigned item.
3. Create asynchronous Judge0 jobs with fixed server-controlled limits. Store provider tokens privately. A sample run uses public examples and supplies no competency evidence. An evaluated submission uses the fixed graded suite.
4. Return an application submission ID. The browser polls a protected application endpoint using bounded backoff. Each poll retrieves pending provider results server-side; no localhost callback or always-running worker is required for the initial local MVP.
5. Persist per-case terminal results and finalize only after the full suite reaches terminal outcomes. Infrastructure failures produce an unavailable/failed evaluation and no academic penalty. Verified compile errors, runtime errors and time limits are legitimate failed attempts under the rubric.
6. A database transaction records final outcome, eligible evidence and the updated score snapshot. Conditional status transitions and unique source keys make finalization idempotent under concurrent polls.
7. If a student closes the page, pending jobs resume reconciliation when they next open the submission or dashboard. Expired provider results become an evaluation error with a retry path; never infer success. A durable worker can be reconsidered only if this usage pattern proves inadequate.
8. Optional analysis runs after submission results are available. The score commits independently of analysis success. Show sanitized diagnostics and public test details; never expose hidden input, expected output, raw hidden-case output, or raw provider payloads.

Unknown provider acceptance after a network timeout requires reconciliation or an explicit retry; never blindly create duplicate chargeable jobs. A browser retry reuses the application idempotency key. Provider result tokens, source code, and private test content must not enter routine logs.

Never compile or execute student code using Node subprocesses, local shells, dynamic evaluation, or a local compiler on the Next.js server. Judge0 language IDs and compiler availability must be discovered for the chosen instance later.

## Deterministic competency model v1 (proposed)

The taxonomy is curated. Track each student's concept separately for `c` and `cpp`; shared concepts do not automatically imply transferable mastery. Map each exercise to one primary scored concept for v1. Secondary tags aid discovery but do not distribute an uncertain score over several concepts. Lessons may map to multiple concepts.

Select at most one eligible submission per `(student_id, exercise_family_id, language)`, across practice and assessment together. Filter to valid finalized graded submissions; for assessments, include only the designated final response of a completed attempt. Exclude sample runs, infrastructure failures, abandoned attempts and AI opinions. Order candidates by `exercise.version DESC, submissions.created_at DESC, submissions.id DESC` and select the first. `created_at` is the immutable server-assigned submission acceptance time (also evidence `occurred_at`), not provider completion or assessment grading time; PostgreSQL UUID ordering breaks equal-timestamp ties deterministically.

Exclude practice submissions accepted while that student's same exercise family/language is assigned to an active assessment. Evaluate this exclusion at acceptance and retain it permanently, even after the assessment ends. Otherwise practice and assessment have no context priority: the selected submission contributes only to its own channel, replacing any previous contribution. Later practice on the selected version can update current competency without changing the historical assessment grade. Recompute affected concepts when an assessment completes; late provider results do not change the ordering rule.

For an exercise with N equally weighted graded tests:

```text
item_quality = passed_tests / N               # N > 0
compile/runtime failure = 0 unless verified completed cases earned credit
P = mean(item_quality for eligible practice items for this concept/language)
A = mean(item_quality for eligible assessment items for this concept/language)
score = round(100 * weighted_mean(available channels, weights P=0.4, A=0.6))
```

Normalize over available channel weights; do not substitute zero for a missing channel. For example, P=0.50 and A=0.75 gives 65; P=0.50 with no assessment gives a provisional 50. No items gives `score = null`, not zero. Persist full precision inputs and round only at the final score/display boundary.

Coverage is the number of distinct eligible exercise families, broken down by the selected submissions' channels. Mark evidence as sufficient only with at least three distinct items, including at least one assessment and one practice item. Until then display a provisional score with **insufficient evidence**, without a mastery claim. Proposed bands after sufficient coverage: below 50 needs reinforcement; 50–79 developing; 80–100 strong. These thresholds and channel weights are explicit project heuristics to validate, not a scientifically validated measurement of ability.

Freeze published exercise versions and assessment item lists. When a new version supersedes an exercise, count only the latest version with student evidence for that exercise family, so publishing a revision cannot manufacture extra coverage. Preserve older evidence for audit.

Verified completion is a derived flag when the full suite passes; it is not a second numeric bonus. Lesson completion and activity inform progress and recommendation context without changing the score. Show repeated compiler/runtime categories separately (for example, occurrences across the last five distinct finalized submissions); they suggest support rather than establish conceptual failure. AI-proposed mistake classifications remain labeled advisory and outside v1 scoring.

Store a scoring version with every snapshot. Recomputing the same eligible evidence under the same version must reproduce results. Snapshots record calculation time and source evidence references. A new algorithm version requires a documented recalculation and must not rewrite historical grades.

## Recommendation rules v1

1. With insufficient evidence, offer the existing Programming Fundamentals assessment (`fundamentals-baseline`) as the baseline or an unattempted introductory item; explain the missing coverage. It uses the same attempt, response and grading flow as the other assessment, with no separate subsystem.
2. Otherwise prioritize the lowest sufficiently evidenced concept below 50, then developing concepts. Break ties by curriculum order and stable ID.
3. If a curated prerequisite is not strong or lacks evidence, suggest its lesson/diagnostic first. Missing evidence is uncertainty, not a proven weakness. Validate the prerequisite graph as acyclic.
4. Select a published mapped lesson and an uncompleted exercise in the selected language. If exhausted, offer explicit review/retry rather than inventing content. Recent participation and verified recurring errors can choose a relevant support lesson within these candidates.
5. Record the selected IDs, reason code, scoring version, and evidence reference. Dismissed/completed cards are refreshed on the next meaningful evidence change.

AI may explain an already selected recommendation or later suggest IDs from the eligible list. Validate all returned IDs. The deterministic list remains available when AI is disabled. No LLM can write marks, progress, score snapshots, or analytics.

## Security, rendering and failure behavior

- Apply RLS plus least-privilege SQL grants, server authorization, and ownership checks. Keep grading internals in a schema excluded from the Data API.
- Cookie-backed Supabase sessions follow the [official SSR guidance](https://supabase.com/docs/guides/auth/server-side). Treat session refresh and auth redirects as integration tests.
- Use explicit uncached/user-scoped reads for private pages; no shared cache of student responses.
- Mark provider and privileged database code server-only. Ordinary reads use the student's session and RLS.
- Bound submission size, concurrency, polling, analysis requests and provider spend. Use database-backed limits in the MVP so restarting the app does not reset abuse protection.
- Lazy-load Monaco in a Client Component; keep Recharts in small Client Components. Load heavy code only on relevant pages.
- Present loading, empty, error and provider-unavailable states. Preserve editor input across navigation/retry where practical and disclose when code leaves the platform for analysis.
- Render source/diagnostics as text; curated lesson Markdown must disable or sanitize raw HTML. AI response structure is validated before display and never interpreted as executable instructions.
- Store UTC timestamps; display in the student's chosen/default timezone. Activity day boundaries use the same documented timezone consistently.

## Verification plan

### Phase 2 assessment implementation boundary

`src/features/assessments` owns validated DTOs, user-session data access, independently authenticated Server Actions and the editor workflow. `/assessments` lists published versioned assessments and real owned history; `/assessments/attempts/[attemptId]` saves drafts/designates answers; `/results` reads locked records. The language is selected at attempt creation and fixed thereafter. Revision checks reject stale edits; row locks and a partial unique index serialize active attempts and final submission.

Assessment answer snapshots reuse `submissions` with complete attempt/item/assessment context, but create **no execution jobs**. A database trigger forbids assessment jobs in the legacy queue, and snapshots are immutable. Their legacy `evaluation_error` status records unavailable infrastructure, not zero marks; the assessment lifecycle independently remains `submitted/unavailable`. Practice history excludes these contextual snapshots. No assessment action imports the Judge0 dispatcher or privileged Supabase client.

`private.assessment_grade_evidence` and the owner-only `private.assessment_finalize` are future integration seams, not a working secure grader. Evidence is inaccessible to students and has no service-role writer grant or application ingestion path. Future implementation must authenticate M2 comparison/closure receipts before insertion; nonempty receipt references alone are not proof. The finalizer derives weighted marks from private passed/total counts and frozen item maxima, never legacy provider verdicts. No answered attempt completes or releases marks without that evidence. Explicit all-unanswered submissions can complete at zero without any environment or code execution. Competency evidence creation remains deferred.

The migration and pgTAP suite are prepared but unapplied/unexecuted. Unit tests use synthetic transport only. Database security, concurrent RPC behavior and authenticated browser flows require separate validation after authorized migration application. Existing Next.js build-worker settings are preserved, not extended.

Pending remediation keeps this boundary: practice acceptance excludes assessment snapshots from practice quotas and rejects assessment keys; practice history filters before its limit, with fail-closed handling except an explicit old-schema missing-column fallback. Assessment profile/attempt locks protect rolling start and snapshot budgets (five starts per student/assessment/24 hours; 50 captured sources per item/attempt). Unchanged/reselected source reuses immutable records, drafts stay in fixed response rows, and no history cleanup occurs. These storage controls are not an execution admission/capacity system. Trusted grading is still unavailable. See the database design and README for rationale and unexecuted validation requirements.

Test scoring, missing evidence, replacement/deduplication and recommendation tie-breaking with fixed fixtures. Integration-test RLS using two accounts, hidden-test isolation, expired sessions, invalid assessment ownership, concurrent finalization and provider timeouts. Verify C/C++ compiler failures, wrong answers, successful suites and oversized/infinite-loop submissions through the isolated provider later. Run lint, TypeScript checks, production build and a manual complete learning cycle before accepting the MVP.
