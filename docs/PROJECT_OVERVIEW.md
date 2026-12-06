# CodeMentor — Project Overview

Status: proposed for review; application implementation has not started.
Inspection date: 2026-11-09 (Asia/Dhaka).

## Purpose

CodeMentor is an adaptive programming learning platform for university students. Students follow lessons, solve curated coding exercises, complete assessments, inspect feedback, and use a Programming Competency Profile to decide what to study next.

The product is an education platform. Navigation centers on Dashboard, Learn, Practice Lab, Assessments, Competency Profile, and Analytics. Code analysis appears beside a submission as structured findings and explanations. There is no general chat screen, conversational transcript, or chatbot-centered home page.

## Inspected environment

| Item | Observed result |
| --- | --- |
| Workspace | `D:\Islamic University\Final Project\CodeMentor` |
| Shell / OS | PowerShell / Windows |
| Directory contents before this task | Empty, including hidden entries; confirmed with `Get-ChildItem -Force` |
| Git repository | None; `git status --short --branch` reported not a repository |
| Git executable | `2.55.0.windows.3` |
| Node.js | `v26.7.0` |
| npm | `11.19.0` |
| Existing application/configuration/secrets | No files existed in this directory |
| Applicable project instructions | No `AGENTS.md` found in workspace or checked ancestors through `D:\` |
| Existing files to preserve | None at inspection; preserve all five planning documents created by this task during scaffolding |

No dependencies were installed, repository initialized, database provisioned, credentials read, or external service configured. Availability of Docker, Supabase CLI, service accounts, billing, and outbound API connectivity has not been tested. No application tests can run before an application exists.

## MVP boundaries

- Student accounts retain email/password authentication, sign-out, verification and password recovery. Phase 1 also provides restricted administrator-membership authorization; no admin dashboard, management operations or real administrator provisioning is included.
- Languages: C and C++; one source file per submission and standard input/output.
- Subjects: Programming Fundamentals and Data Structures, with a deliberately limited initial syllabus.
- Proposed content budget: 8 short lessons, 12 curated exercise definitions with C/C++ starter variants, and 2 small coding assessments drawn from that bank. Assessment items should be distinct from the initial practice evidence set where possible.
- Programming Fundamentals: variables, expressions, conditionals, loops, functions, arrays, strings, and introductory pointers as prerequisites require.
- Data Structures: array traversal/search, stack and queue operations, and an introductory linked-list exercise. Advanced trees, graphs, and algorithm courses are deferred.
- Practice: Monaco editing, sample runs, evaluated submissions, compiler/runtime feedback, and test summaries.
- Assessments: fixed coding items, one active attempt per assessment per student, server-side grading; no proctoring claim. The existing Programming Fundamentals assessment (`fundamentals-baseline`) is the baseline; the other assessment covers Data Structures. Both use the same assessment flow.
- Competency: deterministic concept scores, evidence coverage, learning gaps, and curated recommendations.
- Analytics: lesson completion, solved exercises, assessment outcomes, activity days, and competency trends based on stored evidence.
- AI-assisted code analysis and contextual explanations are later implementation work, not part of this initialization task. Generated exercises remain a future extension outside the four-week committed MVP.

Content counts are planning estimates to review, not existing assets or promises of full curriculum coverage. Both languages need reviewed compiler variants and test coverage; supporting C++ does not add object-oriented programming to this MVP.

## Core learning cycle

1. Sign in and see honest empty states or a small baseline assessment.
2. Study a curated lesson and its examples.
3. Practice a mapped exercise; run samples before submitting for evaluation.
4. Receive verified execution results, followed optionally by AI explanations.
5. Recompute the competency profile from eligible evidence.
6. Recommend an unmet prerequisite or a weak concept's lesson/exercise, with a visible reason.

Lesson completion is participation, not proof of mastery. Activity and repeated mistakes inform context and remediation; they must not silently inflate or invent scores. AI-generated error labels are advisory and cannot directly change competency scores.

## MVP acceptance

- A student can complete the learning cycle locally at `http://localhost:3000` with configured development services.
- Two student accounts cannot read or change each other's private records.
- Hidden tests and all private API credentials stay out of browser responses and bundles.
- Student code runs only in the isolated execution provider, never on the Next.js host.
- The same finalized evidence and scoring version reproduce the same score; retries cannot count the same evidence twice.
- New accounts show no invented activity or statistics. Demonstration fixtures use clearly labeled separate demo accounts.
- Provider outages preserve work and explain unavailable actions without awarding fake results.
- The interface is keyboard usable, has readable editor/output regions, and supports a useful layout on smaller screens.

## Planning documents

- [Architecture](ARCHITECTURE.md): application boundaries, folder structure, learning data flow, scoring and recommendations.
- [Database design](DATABASE_DESIGN.md): entities, relationships, integrity and access controls.
- [Implementation roadmap](IMPLEMENTATION_ROADMAP.md): four-week sequence, acceptance gates, scope cuts and immediate next step.
- [Technical decisions](TECHNICAL_DECISIONS.md): stack choices, environment variables, services, risks and proposed setup commands.

The foundation, authentication, curriculum and Practice Lab have since been implemented. Phase 2 adds assessment workflow code and a proposed migration; database application and security integration tests remain pending review. Trusted assessment execution/grading is unavailable. Competency, analytics and AI remain outside this phase. See the current status in the roadmap.
