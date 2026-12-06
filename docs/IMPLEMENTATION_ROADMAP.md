# CodeMentor — Four-Week Implementation Roadmap

**F06 numeric contract update (prepared, not applied):** CMS save documents now use canonical decimal integer strings and lossless binary64 CPU hex strings. JSON numeric tokens are rejected at both boundaries; the editor preserves decimal text until validation and rejects precision loss. The 524288-byte limit measures this restricted wire representation. See [CMS_NUMERIC_CONTRACT](CMS_NUMERIC_CONTRACT.md) for domains, compatibility, shared vectors and unexecuted SQL validation. This supersedes earlier CMS numeric canonicalization descriptions below.

## Admin CMS Gate 3 — current source status

- **Review corrections prepared:** F02 archived-unused assessment references no longer permanently block exercise retirement; F05 draft-parent authoring options/save contracts; F06 matching title/position/canonical-bundle rules; F07 mandatory freeze metadata and defensive published-state freezing. All student visibility and historical-data safeguards remain required.
- **Next gate remains separately authorized:** static SQL review, then local migration and rollback-only pgTAP validation, multi-session retirement/attempt races and real CMS browser acceptance. No database application or SQL test execution was performed for these corrections. No production or hosted approval follows from offline checks.

- **Implemented in source:** four CMS management routes/forms, independent membership guards, bounded list/options, strict validation, private-test editor boundary, atomic save/lifecycle RPC definitions, sticky exercise/assessment versions, retained lesson revisions, dependency-safe retirement and audit.
- **Pending review/application:** new `20261206000100_admin_content_management.sql`; no database migration, membership or real content change performed.
- **Prepared, NOT EXECUTED:** `supabase/tests/admin-cms.test.sql`; requires authorized migration validation. Database rollback/concurrency and compatibility are not established by TypeScript tests.
- **Browser acceptance pending:** actual administrator authoring, student denial and published/private visibility after separately authorized local application. No browser writes were attempted before migration review.
- **Still excluded:** hard deletion, concept management, membership changes, scheduled assessments, execution, automatic grading, AI and hosted deployment.

Earlier read-only admin and Gate 2 descriptions below are historical. Current Gate 3 stops at migration preparation; apply nothing without explicit approval of reviewed SQL.

## Admin experience improvement gates — current work

- Gate 1: role-aware password sign-in routes verified current-caller administrator membership to `/admin`, otherwise `/dashboard`; existing callback, recovery and student guards are preserved. Offline regression tests are part of `test:auth`; execution outcomes must be reported separately from this implementation description.
- Gate 2: inspect existing content dependencies and present the smallest safe CMS schema/RPC, versioning and archival design. Stop before applying CMS migrations.
- Gates 3–4: CMS implementation, local-only migration application and validation follow the reviewed design; not implemented by Gate 1. Practice execution and automatic grading remain unavailable.

Earlier roadmap sections below retain historical planning context and do not supersede these gate boundaries.

## Admin Phase 1 scope update

The previously deferred multiple-role scope now has an administrator authorization foundation: private grant/revocation history, a current-caller boolean RPC and server-only `requireAdmin()`. No administrator is provisioned. Admin pages, management features, student-wide reporting, provisioning endpoints and role-management UI remain future work. Student authorization, Practice suspension and unavailable trusted grading remain unchanged. Local migration/test outcomes must be reported from actual validation; this source section is not deployment evidence or authorization for Phase 2.

## Stage 3A.2 - Current suspension synchronization status

Application suspension is implemented; database suspension migration `20261204000100_suspend_practice_execution.sql` is synchronized into source only. Its two REVOKEs preserve recording/read permissions and assessment behavior. This task does not establish application to any database.

Five current SQL suites prepare suspended-state grants, job-free Practice history and assessment regression coverage. Former enabled-policy acceptance/quota/claim tests are preserved in the [historical SQL archive](DATABASE_DESIGN.md#historical-enabled-practice-tests), outside SQL discovery. `tests/practice-suspension.test.ts` is unchanged and remains mocked application coverage.

Prior isolated validation is reported evidence, not reproduced here. Revised SQL tests were not run; effective/inherited privileges, preserved service-role assessment defaults, browser behavior and deployment require separate evidence/authorization. No migrations, jobs, provider calls or infrastructure actions occurred. Grading/competency remain deferred. The four-week schedule below is historical planning, not permission to re-enable execution.
Status: proposed schedule, beginning after architecture review. No feature work is authorized by this planning deliverable alone.

## Capacity and scope assumptions

Plan for one developer with roughly 25–30 focused hours per week and familiarity with TypeScript/React. External C/C++ content review is optional and does not block the schedule; the developer verifies reference solutions and test suites, incorporating external feedback when available. This is a small demonstrable university MVP, not a production release or a complete two-subject curriculum. Content curation and verification are part of the budget. If capacity or service access differs, revise the content budget or schedule explicitly.

Keep 15–20% of total capacity for integration problems, content correction and demonstration preparation. Begin account/quota feasibility checks early after review, but do not implement AI or configure Judge0 during initialization. Estimates depend on credentials, connectivity and API availability; no free-tier or cost assumption is guaranteed.

## Week 1 — Foundation and a real learning path

Objective: one student can sign in, read a real lesson, and retain participation safely.

- Scaffold Next.js, strict TypeScript, Tailwind, ESLint and a small shadcn/ui shell; initialize Git without pushing anywhere. Preserve planning documents.
- Record exact tool/runtime versions, commit the npm lockfile, add scripts for lint, typecheck and build. Verify `http://localhost:3000`.
- Set up development Supabase only after scaffold acceptance; add versioned identity/curriculum migrations, RLS and ownership tests.
- Implement email/password auth, cookie sessions, sign-out, verification/recovery and protected navigation. Configure localhost redirects.
- Seed two subjects, initial concept prerequisites, 2–3 lessons and several reviewed exercise statements. Build lesson list/detail and participation.
- Dashboard displays verified counts and explicit empty states. Build the exercise page shell, without pretending execution is available.
- Confirm later Judge0 availability, compiler standards, pricing/quotas and required authentication; select a single AI provider for later work without sending student code.

Exit gate: registration/recovery/session refresh work; two students are isolated; lesson participation survives reload; no browser access to authoritative grades/private data; lint/typecheck/build pass. If service access is blocked, document the dependency rather than manufacturing live results.

## Week 2 — Practice and trustworthy execution

Objective: students can submit C and C++ exercises and receive verified outcomes.

- Add Monaco with lazy loading, language-specific starter code, sample input/output and usable output panels.
- Implement submission/job/result schema and server-held test suites. Add sample Run and graded Submit as distinct modes.
- Configure the chosen isolated Judge0 endpoint now, discover language IDs and implement asynchronous creation/polling, status mapping and bounded execution.
- Add source/output limits, submission idempotency, ownership checks, database-backed request/concurrency limits and retry/reconciliation behavior.
- Persist submission history and sanitized public summaries. Handle compile errors, wrong answers, runtime/resource limits and provider failures separately.
- Complete approximately 8 reviewed exercise definitions and test both language variants; continue lesson curation.

Exit gate: known C/C++ pass/fail examples produce expected results; an infinite loop is constrained remotely; provider outage cannot award a score or lose source; concurrent retries do not duplicate grading; hidden test values and tokens never reach the browser. Student code never executes on the app host.

## Week 3 — Assessments and the core innovation

Objective: verified results produce an explainable competency profile and useful recommendations.

- Implement the two fixed coding assessments (Programming Fundamentals as `fundamentals-baseline`, plus Data Structures), active-attempt constraints, designated final item responses, retakes and server-side rubric; the baseline uses this same flow.
- Build immutable evidence creation, per-language concept scoring v1, coverage labels and versioned score snapshots.
- Add deterministic prerequisite-aware recommendations and traceable reason codes. Exercise/lesson completion and recurring-error context remain distinct from numeric mastery.
- Implement profile visualizations and a small analytics page with Recharts: real activity days, assessment outcomes and recorded concept trends.
- Finish the proposed 8 lessons, 12 exercise definitions with C/C++ variants, and 2 small assessments. Reuse bank items carefully and deduplicate competency evidence across contexts.
- Add fixture-based score/recommendation tests and integration checks for concurrent finalization, evidence replacement, missing data and assessment ownership.

Exit gate: a submission changes the correct concept/language only; identical evidence replays identically; duplicates do not inflate coverage; an unanswered item differs from an unavailable provider; a new account has no invented metrics; recommendations name real published content and show their basis.

## Week 4 — Bounded AI assistance, integration and demonstration

Objective: optional explanations improve the finished learning cycle while deterministic behavior remains reliable.

- After the verified grading flow is stable, implement one provider's structured code-analysis request for a saved submission. Validate output with Zod, label advisory findings and enforce size/rate/cost limits.
- Show explanation, likely error category, concept link and next action beside code/results. Avoid chat UX and do not let the model write scores or create auto-published exercises.
- If time permits, explain the existing rule-selected recommendation using grounded facts. This is lower priority than correct code analysis and scoring.
- Test prompt-injection handling, invalid response schemas, provider timeouts, student ownership and secret separation. Keep deterministic feedback available on failure.
- Complete keyboard/responsive checks, onboarding/empty/error states, two-account privacy review and dependency/build checks.
- Prepare reviewed demo accounts/fixtures, reproducible local setup instructions, schema/algorithm explanation, screenshots and a full end-to-end demo. Clearly mark any fixture-based offline demonstration.

Exit gate: a student can complete the full cycle at localhost; live providers and unavailable states are distinguished; no fake success or statistics; lint/typecheck/build and focused integration checks pass; known limitations are recorded. Allow the last 1–2 days for integration/demo fixes.

## Dependencies and contingency

| Dependency or risk | Needed by | Response |
| --- | --- | --- |
| Supabase project, auth redirects and mail flow | Week 1 | Resolve before private features; use a labeled local/test mail flow if supported, not a false production-mail claim |
| Judge0 account, compiler support, quotas and network access | Week 2 | Verify feasibility in week 1; if blocked, preserve editor/history work and revise milestone; do not execute code on Next.js |
| Correct curriculum, concept tags and test suites | Weeks 1–3 | Developer verifies a small vertical slice first; external review is optional; trim count before test quality |
| AI account and approved spend/provider | Week 4 | Use deterministic/compiler explanations while unavailable; report AI assistance as incomplete until tested |
| Developer capacity and integration time | Every week | Freeze scope and report changes at each gate |

Scope cuts, in order: decorative dashboards and extra charts; AI wording for recommendations; optional secondary exercise tags; additional content beyond the minimum coherent path. Keep both subjects and languages in the agreed scope, but narrow topic depth with explicit review if necessary. Never cut ownership protection, isolated execution, test integrity, honest evidence coverage, or deterministic scoring.

Defer instructor/admin authoring, multiple roles, social features, leaderboards, chat, auto-generated graded exercises, plagiarism detection, proctoring, payments, multi-file builds, full offline mode, advanced data structures, custom execution infrastructure and production deployment. None is necessary to demonstrate the core innovation.

## Current implementation status — Phase 2 assessments

- **Implemented in code:** database-backed assessment catalog/history, start/continue, fixed attempt language, Monaco answers, durable drafts, explicit answer designation, review/confirmation, locked submission and results/pending views. Assessments navigation is enabled; Competency and Analytics remain planned.
- **Prepared, pending migration review/application:** `20261201000100_assessments.sql`, two curated assessments, four public tables, contextual source snapshots, transactional RPCs, RLS, immutable content/history and private grading-evidence seam. No migration was applied automatically.
- **Tested locally:** application auth/learning/practice/assessment tests and content consistency checks. See README for verification limits; mocked transport is not database security verification.
- **Pending database validation:** `supabase/tests/assessments.test.sql` and `supabase/tests/assessment-remediation.test.sql`, including two-user isolation, suspended Practice admission, bounded assessment writes, timestamps and seed integrity. Former enabled Practice quota/context-acceptance coverage is archived separately. The pending migration contains the P2/P3 fixes; original applied migrations are unchanged. Apply only to an authorized isolated database after SQL review; do not reset a database to run it. Concurrent requests and missing/drifted-seed migration failure cases require separate disposable validation; no database tests have been executed.
- **Pending trusted infrastructure:** execution, M2 receipt authentication/ingestion, independently verified closure and grading for answered attempts. Answered attempts stay submitted with null marks; they block retakes until completed. Only explicitly all-unanswered attempts can complete at zero without execution.
- **Not implemented in this phase:** competency scoring, AI, analytics, proctoring or admin roles. Eight existing curated exercises remain the bank; the two assessments reuse seven of them. The baseline is a learning checkpoint, not a validated diagnostic.

## Historical foundation step (completed)

Create only the Next.js foundation with TypeScript, App Router, `src/`, Tailwind, ESLint and `@/*` imports; preserve `docs/`, initialize a local Git repository, and verify the initial page at `http://localhost:3000` plus lint/typecheck/build. Add only the minimal education-platform shell and environment template, with no credentials. Do not provision Supabase, configure Judge0, or implement AI in that scaffold step.

The proposed foundation commands and nonempty-directory safeguard remain in [Technical Decisions](TECHNICAL_DECISIONS.md) as historical planning context.

The next proposed gate is: **Separately authorized validation of the six-migration suspended schema in the isolated local validation environment.**

Source synchronization records the migration and test definitions in the repository; static review inspects those definitions without executing them. Isolated database validation is a separate activity requiring explicit authorization and new execution evidence for the synchronized suites. It is neither authorized nor recorded as completed by this document. No migration of the original local database or hosted Supabase is implied. Deployment approval remains a distinct, separately authorized decision and is not granted by source synchronization, static review or a future isolated validation result.
