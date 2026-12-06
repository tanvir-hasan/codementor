# CodeMentor

**F06 numeric contract update (prepared, not applied):** CMS save documents now use canonical decimal integer strings and lossless binary64 CPU hex strings. JSON numeric tokens are rejected at both boundaries; the editor preserves decimal text until validation and rejects precision loss. The 524288-byte limit measures this restricted wire representation. See [CMS_NUMERIC_CONTRACT](docs/CMS_NUMERIC_CONTRACT.md) for domains, compatibility, shared vectors and unexecuted SQL validation. This supersedes earlier CMS numeric canonicalization descriptions below.

F06 verification (2026-12-06): **109 focused CMS tests and 279 full-suite application tests passed**, with zero failures; the focused tests are included in the full count. TypeScript, ESLint, production build and both seed consistency checks passed. The 76 shared vectors ran in TypeScript; their pgTAP consumer remains prepared and unexecuted. An initial test-only BigInt-literal target mismatch was corrected without changing configuration. No database was contacted or migration applied. These results supersede the earlier application totals for the current source, not historical test-run evidence.

### CMS review remediation — F02, F05, F06, F07 (prepared only)

The pending CMS migration now permits exercise retirement when every assessment reference is permanently archived and has no attempts. Active/draft/published references and student activity still block retirement; references are retained. Admin-only authoring options include non-archived draft subjects and exercises. Publication still requires published parents and ready, published exercises; student visibility is unchanged.

CMS titles use ECMAScript edge trimming and 1–200 Unicode scalar values (no interior normalization). Subject/lesson positions are integers from 1 to 1,000,000. The 512-KiB bundle budget uses compact canonical UTF-8 JSON at both validation boundaries, including JSON escaping. Exercise/assessment editor responses require valid sticky publication metadata; published records also freeze defensively in the UI.

Application regressions are offline/mocked. Added pgTAP regressions remain **prepared, not executed**. The migration has **not been applied**; concurrency, PostgreSQL behavior and browser acceptance require separate authorized validation. These notes supersede earlier CMS option/validation descriptions below, not earlier recorded validation results.

Remediation verification (2026-12-06): the full application suite passed **200 tests, zero failures**, including **30 CMS tests** (12 new regressions). Both seed checks, TypeScript, ESLint and the production build passed. These are offline/static/build results; no SQL or database validation was performed. The existing Node module-type warning remains.

## Admin CMS — Gate 3 prepared, migration NOT APPLIED

Content Management now has `/admin/subjects`, `/admin/lessons`, `/admin/exercises`, `/admin/assessments`, each with filtered/paginated lists, new/edit forms, publication controls and confirmed archival. These are source implementations awaiting the reviewed `20261206000100_admin_content_management.sql` migration; missing RPCs produce unavailable/error states, never fabricated success. No database was contacted or migrated during this implementation.

Every loader/action independently requires active administrator membership; five guarded, session-scoped RPCs provide bounded editor/list/option reads, atomic saves and lifecycle changes. Students retain their existing RLS/publication rules. Hidden test cases are available only through the dedicated guarded admin editor, not student pages or list projections. Registered Users remains read-only. No service-role application client, concept editor, scheduling, hard deletion, execution or grading was added.

New content starts unpublished. Subject IDs/slugs and existing parent relationships are protected. Lessons retain old title/Markdown revisions privately and increment their version on title/body edits; completion records are not rewritten. Published exercise content stays frozen forever (`family_id`, next version and new slug on copy). Assessments retain their existing `(slug,version)` family convention and permanent item/content freezing. Visibility changes do not remove the freeze. Archive/unpublish is refused where student progress, drafts, submissions, attempts or required child content would be stranded. Archived records cannot be restored through this first CMS.

`npm run test:admin-cms` runs offline contracts/mocks/static checks. `supabase/tests/admin-cms.test.sql` is prepared rollback-only pgTAP coverage, NOT EXECUTED. Database syntax, trigger behavior, concurrency, migration compatibility and real CMS browser acceptance require separately authorized local validation after SQL review. Existing canonical SQL suites assume the original seed baseline; runtime-authored content can change their global-count assumptions. Do not reset a database to satisfy them.

Gate 3 checks (2026-12-06): the final full application run passed 188 tests with zero failures, including 18 CMS tests and all existing auth/admin/recovery/learning/Practice/draft/assessment/Analytics/Competency tests. Both seed consistency checks, TypeScript, ESLint and production build passed. Initial new-page lint/render-boundary and test typing errors were corrected before the final checks. The existing Node module-type warning remains. No pgTAP, migration application or real CMS browser mutation was performed.

## Admin experience improvements — Gate 1

Successful password sign-in now checks `current_user_is_admin()` through the authenticated session: only an error-free boolean `true` selects `/admin`; students and failed/malformed membership checks retain `/dashboard`. This is navigation, not an authorization grant: existing `requireAdmin()` guards remain authoritative. Client `next`, return URLs, email addresses and role flags cannot select the destination. Signup, email confirmation, recovery and sign-out keep their existing fixed destinations. Visiting `/` while authenticated still follows its existing `/dashboard` behavior.

`tests/auth-redirects.test.ts` adds offline action/proxy regressions to `test:auth`. These mocked checks do not establish live login/browser acceptance. No migration or permission change is needed. CMS remains at Gate 2 design review; no content-management writes or CMS migration are implemented by Gate 1.

Gate 1 verification (2026-12-06): focused authentication 14/14 and the full application suite 170/170 passed, together with both seed consistency checks, TypeScript, ESLint and production build. The initial lint run identified a reserved test-harness variable; after renaming it, lint and the focused tests passed again. The full-suite run preceded that variable-only test-harness correction. The existing Node module-type warning remains. Real role-aware login/browser acceptance has not been performed for this change.

## Stage 3A.2 - Practice execution suspension (source synchronization only)

Application-level suspension is implemented in `src/features/practice/service.ts`: the fixed policy disables availability regardless of credentials, and reconciliation exits before configuration/client creation, claims or provider calls. Creation and reconciliation POST routes return unavailable after their existing validation/authentication/ownership checks. Browsing, Monaco editing, examples and owned GET/history remain available; history selection does not initiate reconciliation.

`supabase/migrations/20261204000100_suspend_practice_execution.sql` follows `20261201000100_assessments.sql`. It revokes EXECUTE on exactly `practice_begin_submission(uuid,text,text,text,uuid)` and `practice_claim_jobs(uuid,uuid)` from PUBLIC, anon, authenticated and service_role. It does not change function bodies, assessment behavior, RLS or records. Existing `practice_record_job(uuid,uuid,uuid,text,jsonb,boolean)` and `practice_submission_details(uuid)` privileges are preserved. Owners/superusers, inherited privileges and external dispatchers require their own effective-access review; existing provider-accepted work is not cancelled.

**Source synchronization is not database deployment.** Stage 3A.1 copied the migration with SHA-256 `6561A488794BC38FAA66A207EA3F3EA18029D224C7E1CE2307F9AB51221AE253`. Prior isolated validation is owner-reported historical evidence, not a run reproduced here and not proof of any original/local/hosted database's current state. Stage 3A.2 changes tests/documentation only: no SQL, migrations, tests, builds, services or databases were run/contacted. New/rewritten SQL assertions are PREPARED, NOT EXECUTED. No deployment or permission change is authorized by these notes.

Current default SQL discovery under `supabase/tests/` contains five suites: curriculum, assessments, assessment-remediation, practice and practice-execution-suspension. Practice now checks denied admission/claiming plus owned reads and preserved recorder access using synthetic job-free historical rows. Assessment remediation retains all assessment-only checks; enabled-policy Practice quota/idempotency checks are historical rather than claimed current-schema coverage. The new suspension suite prepares 28 assertions using effective named-role privileges and PUBLIC ACL expansion, including NULL/default ACL handling. Assessment authenticated/anon/PUBLIC grants are checked; service_role assessment access is diagnostic only because a pre-change effective baseline has not been supplied. It is not counted as proof of unchanged privileges.

Complete former suites are preserved verbatim with source hashes in the [historical SQL archive](docs/DATABASE_DESIGN.md#historical-enabled-practice-tests). They are Markdown code blocks, not executable files in default SQL discovery; npm's explicit TypeScript test scripts do not execute them either. Never restore suspended privileges to make current tests pass. Historical suites require the former enabled schema/policy and separate isolated-fixture authorization; do not execute them against the suspended schema or a live provider. Their old setup comments/commands are archival, not current instructions. The unchanged `tests/practice-suspension.test.ts` remains offline application-level coverage, not database-permission evidence.

Future acceptance requires separately authorized isolated migration/test execution, effective/inherited privilege checks, catalog comparisons where unchanged permissions/policies are claimed, and browser/PostgREST verification. The revised Practice/remediation suites prepare transactional Auth and submission/assessment fixtures, but no execution jobs; fixtures roll back. Assessment trusted grading, receipt authentication, closure and competency scoring remain unavailable/deferred. Historical test counts below are not results for these revised suites.


Historical milestone/setup sections below are not authorization to start services, apply migrations, configure Judge0 or run enabled-execution acceptance. Current Practice execution remains suspended.
Adaptive programming learning platform for university students, with Supabase authentication, eight structured lessons and a C/C++ Practice Lab. Phase 2 adds the assessment workflow described below. Assessment database application and trusted grading remain pending; no AI functionality is implemented.

## Persistent Practice drafts — migration pending

Practice now has **Save Draft** and **Delete saved draft**, separate from Run/Submit and submission history. One private draft is stored per authenticated student, exercise and language (C/C++), including exact source text up to 32 KiB, creation/update timestamps and revision. Reopening restores saved code; switching languages retains each editor buffer. Empty drafts are allowed. Deleting removes only the saved copy and keeps editor text as unsaved edits. Save before leaving; reload/close and ordinary link-navigation warnings are best-effort browser safeguards, not autosave.

`supabase/migrations/20261205000100_practice_drafts.sql` is a new, **unapplied** seventh migration. It adds owned RLS reads and narrow authenticated save/delete RPCs; students cannot directly write ownership/timestamps or another student's draft. Draft identity plus revision checks reject stale tabs, including delete/recreate races. No submissions, execution jobs, assessment changes or execution re-enablement are involved. If draft storage is missing/unavailable, browsing/history/editor remain available, draft controls show an error and storage must not be represented as working.

Review and separately authorize migration application and database validation before relying on persistence. No local/hosted database is changed by source implementation. `npm run test:practice-drafts` runs offline draft and existing suspension regressions and is included in `npm test`; these mocks/static checks do not establish deployed RLS. `supabase/tests/practice-drafts.test.sql` prepares real ownership, mutation, conflict and no-execution checks but has not been executed. Authenticated browser and concurrent database validation remain pending. Historical setup/test milestones below retain their original context.

## Student Analytics

`/analytics` is an authenticated, read-only dashboard. It reuses current-version lesson progress and shows overall/subject completion, recorded Practice requests by mode/status, assessment lifecycle counts, up to 15 recent dated events, and optional current draft counts/latest update. Assessment snapshots and drafts never count as Practice submissions. Evaluation infrastructure errors are shown as unavailable, not academic failure. No source code, private grading evidence, competency score, study-time estimate or invented trend is displayed.

Analytics uses explicit student filters and existing RLS with public session credentials. Metadata reads use exact counts and pagination, including servers with a lower row cap; known count changes/duplicate or incomplete pages cause an error rather than partial totals. Existing curriculum helpers are reused and checked for truncation, with complete metadata fallback only within Analytics. Records are read across requests, not a transactionally frozen historical snapshot. Recent activity reflects retained timestamps, not a complete event log. Optional draft storage failure does not block the rest of the page; required table failures are not converted to zero.

No migration, RPC change, execution or competency implementation is required. `npm run test:analytics` covers offline query/aggregation/rendering contracts and is included in `npm test`; live browser, PostgREST and effective RLS verification remain separate. Historical milestone statements below retain their original context.

## Competency Profile — coverage, not scoring

`/competency` is an authenticated, read-only profile of published subjects/topics, related published exercise families/versions, and current-version subject lesson participation. It uses actual `concepts.subject_id` and `exercises.primary_concept_id` relationships; there is no inferred lesson-to-topic mapping or separate language mastery. Each topic is labelled **Insufficient verified evidence** because no qualified grading-evidence path is implemented. Lessons, saved drafts, sample runs, legacy verdicts and pending assessment results do not become competency scores. No mastery percentages, rankings, charts or recommendations are generated.

The page reuses unchanged curriculum/progress and completeness helpers. Catalog metadata is paginated with exact-count/duplicate checks; existing RLS and explicit authenticated ownership checks protect participation. No sources, test cases or grading receipts are retrieved. `npm run test:competency` adds offline query, ownership, grouping, participation, empty/error and rendering tests to `npm test`; actual browser/PostgREST/RLS validation remains separate. No migration, grading or execution change is required. Analytics implementation is unchanged; its navigation regression expectation is updated only to recognize the newly enabled Competency link. Historical milestone descriptions below retain their original context.

## Local development

Use Node.js 26.x and npm. The setup environment uses Node.js 26.7.0 and npm 11.19.0. Dependency versions are recorded in `package-lock.json`.

```sh
npm ci
npm run dev -- --port 3000
```

Open [http://localhost:3000](http://localhost:3000). `/` redirects to `/dashboard`; signed-out visitors are redirected to `/sign-in`. Without valid Supabase configuration, access stays denied and the auth forms display a setup message.

## Supabase setup (performed by the project owner)

1. Create a development project in the [Supabase dashboard](https://supabase.com/dashboard), or reuse the already configured project. This application does not provision projects. Apply the curriculum migrations separately as described below.
2. In the project's Connect dialog/settings, copy the project URL and **publishable** key. An older project's **anon** key also works in the same variable below. Never use a secret or service-role key.
3. Copy `.env.example` to `.env.local` and set:

   ```dotenv
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   NEXT_PUBLIC_SUPABASE_URL=https://htqofnbusbeyvrjgveta.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_kl56ZQJbLgkZyCaC5Nu5fg_ESogLkFg
   ```

   `.env.local` and other `.env*` files are ignored; only `.env.example` is tracked. No privileged database key is needed. `NEXT_PUBLIC_APP_URL` is retained as the local-origin example; confirmation links use the Supabase Site URL setting.
4. Under Authentication, enable email/password sign-up and keep email confirmation enabled. Set the Site URL to `http://localhost:3000` and allow `http://localhost:3000/auth/confirm` in Redirect URLs.
5. In Authentication's **Confirm sign up** email template, replace the confirmation link with:

   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Confirm your email</a>
   ```

   The `/auth/confirm` handler exchanges the one-time hash for a cookie session and redirects only to `/dashboard`. A valid confirmation can work in another browser; the template does not rely on a PKCE verifier from the original browser. Email delivery must support the address you test with.
6. Restart the development server after editing `.env.local`. For production-mode testing, rebuild before `npm run start`, since public environment variables may be embedded at build time.

The implementation follows Supabase's [SSR client guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client) and [Next.js confirmation flow](https://supabase.com/docs/guides/getting-started/tutorials/with-nextjs). Next.js 16 uses `src/proxy.ts` with `getAll`/`setAll` cookie handling. The proxy verifies claims and forwards refreshed cookies to both the request and response, preserving anti-cache headers. The dashboard also calls `getUser()` server-side. No server authorization relies on an unverified cookie or `getSession()` result.

## Test the authentication flow

### Password recovery

Password recovery is implemented at `/forgot-password` and `/reset-password`, using the existing Supabase SSR cookie client (supabase-js 2.117.2 / SSR 0.12.4). The login form links to the request page. Requests use `resetPasswordForEmail`; the existing `/auth/confirm` handler verifies `type=recovery` with `verifyOtp` and redirects to the fixed reset page. Signup `type=email` still redirects to `/dashboard`. Arbitrary `next`/redirect destinations are ignored.

**Owner configuration required; no Supabase settings were changed by this implementation:**

1. Ensure the existing `NEXT_PUBLIC_APP_URL` is the exact application origin, for example `http://localhost:3000`. Use that same origin in the browser. The request action rejects a mismatched Origin, URL credentials, non-loopback plain HTTP and app URLs containing paths/query strings. No new secret or privileged key is needed.
2. Set Supabase Auth's Site URL to that origin and include the exact callback URL, e.g. `http://localhost:3000/auth/confirm`, in allowed Redirect URLs. Preserve the existing signup confirmation template and redirects.
3. Configure Auth's **Reset password** email template to use the same server-side token-hash exchange pattern as signup:

   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Reset your password</a>
   ```

   This template intentionally uses the configured Site URL rather than client-supplied destinations or a browser URL fragment. Do not use the default implicit/hash-fragment link with this SSR-only handler. Site URL must match the requested application origin. The link can be opened in another browser without the original browser's PKCE verifier. Real delivery/template behavior remains to be tested.

The reset page **and** Server Action require `getUser()` validation plus SDK-verified JWT claims with a matching subject, authenticated role, session ID, unexpired token and a `recovery` AMR timestamp less than 15 minutes old. Normal password sessions, editable user metadata and browser flags cannot unlock recovery. Auth servers/custom token hooks that omit the signed recovery AMR fail closed; qualify this against the configured Auth instance. The application recovery window is in addition to Supabase's email-token expiry; keep server clocks accurate. See [Supabase JWT claims](https://supabase.com/docs/guides/auth/jwt-fields) and [password recovery](https://supabase.com/docs/guides/auth/passwords).

New passwords follow the existing 8–128-character policy and confirmation matching, preserving password whitespace; Supabase additionally enforces its configured policy. A confirmed update removes the form, reports success and attempts local sign-out. A sign-out failure is explicitly reported without falsely claiming the password update failed. Supabase controls other-device session invalidation and JWT lifetime; this feature does not claim immediate global token revocation or an application-level transaction against concurrent direct Auth API calls.

No application recovery-token storage, new database object, service-role operation or custom credential mechanism is introduced. Callback URLs inherently contain a one-time hash: do not copy full links into logs/screenshots, and configure any external access logger/analytics to redact callback queries. `next.config.ts` excludes `/auth/confirm` from development request logging and disables development Server Function argument logging to avoid recording passwords. Application code does not log tokens/passwords/provider error bodies; the callback sends no-store and no-referrer headers and redirects to a clean URL. Mail scanners that consume one-time links can cause an expired-link response; request a fresh link in that case.

`npm run test:recovery` runs offline validation, mocked actual Server Actions/callbacks and UI wiring checks; it sends no mail or password updates to a real service. Manual acceptance remains required: real and unknown-address requests, valid/expired/reused links, cross-browser recovery, ordinary-login denial, password change followed by login with the new password, old-password rejection, local sign-out, mobile/keyboard operation and unchanged signup confirmation. No user accounts were created or changed during automated verification.

### Existing authentication acceptance checks

1. Open `/dashboard` in a private browser session: it must redirect to `/sign-in` without displaying dashboard content.
2. Open `/sign-up`, use an email inbox you control, and choose a password with 8–128 characters (also meeting the Supabase project's policy). Mismatched passwords must be rejected. A successful request displays confirmation instructions, not a claim that the email is verified.
3. Follow the confirmation email. The dashboard must display your actual account email. Then sign out and confirm that a direct dashboard visit is blocked again.
4. Sign in with your email/password. Check a wrong password, unconfirmed email, and sign-out error handling. Passwords are never returned in action state or logged.
5. Reload while signed in, then revisit after the access token expires to check session refresh. After sign-out, use Back and reload: protected server content must remain inaccessible. Sign-out ends the current browser's session (`scope: local`).
6. Test an expired/reused confirmation link. It must return to sign-in with an understandable message, without including the token in the redirect URL. Redirect query parameters are not accepted.

Live sign-up, email delivery/confirmation, successful sign-in/out, authenticated email rendering, and token refresh require the owner's configured project. During the initial Milestone 1 implementation these live checks were unavailable. No demo users or passwords are provisioned.

Milestone 2 update: the project owner reports that live authentication testing has passed. The public Supabase configuration is now present locally. This session did not repeat authenticated login tests or obtain either student's password/session token.

## Curriculum setup — Milestone 2

“Courses” in the UI are the planned `subjects`: Programming Fundamentals and Data Structures. C and C++ are taught alongside each other within the same eight lessons, not as duplicate courses. Completion is shared lesson participation, not a language competency score.

Apply these versioned migrations to the existing development project, in order:

1. `supabase/migrations/20261109000100_curriculum.sql` creates `profiles`, `subjects`, `lessons` and `lesson_progress`, RLS, an Auth profile trigger/backfill, and the narrow `complete_lesson` function.
2. `supabase/migrations/20261109000200_initial_lessons.sql` seeds two subjects and eight published version-1 lessons. It contains no student accounts, passwords or fabricated progress.

Use your established Supabase migration workflow. For this project without a linked CLI checkout, the project owner can run each complete file in the development project's SQL Editor. Inspect existing tables and migration history first; these files deliberately fail on conflicting names rather than silently treating a different schema as compatible. Do not rerun them on an already migrated project, and do not combine SQL Editor application with an untracked second CLI push of the same migrations. Reconcile migration history when adopting the CLI later.

No database/admin credentials belong in the app environment. The existing public URL/key and authenticated user session are sufficient at runtime. Before migrations, the connected Data API returned `PGRST205` for all four tables; pages display a recoverable error rather than fabricated curriculum/progress. The migrations have not been applied from this session: no database connection was configured, Docker was stopped, and the installed Supabase CLI failed while writing its user-level telemetry file under the session's filesystem restrictions.

Canonical content is in `supabase/content/curriculum.json` and eight matching Markdown files:

| Course | Lessons in order |
| --- | --- |
| Programming Fundamentals | Values/types/input; decisions/loops; functions/scope; arrays/strings; pointers/lifetime |
| Data Structures | Array search; stacks/queues; singly linked lists |

Each lesson has objectives, explanations, complete C11/C++17 examples, important notes, takeaways and a reasoning question. The renderer supports headings, paragraphs, flat lists, blockquote notes, inline code and fenced code. It escapes text through React; raw HTML, images and link syntax are not interpreted. No CMS, executable code blocks or Markdown HTML plugin is used.

`node scripts/generate-curriculum-seed.mjs` generates the initial content migration before first application; `npm run check:content` detects drift. Once applied, freeze that migration. Later content edits require a new migration and a lesson-version increment; do not regenerate an applied migration in place.

## Learning verification and database security

After migration, sign in and open `/learn`, then `/learn/programming-fundamentals`, then a lesson such as `/learn/programming-fundamentals/first-program-and-values`. Mark it complete, reload, and revisit the course/overview: its current-version completion must persist. Repeat completion without creating another row, review the lesson again, and follow previous/next links. A nonexistent course/lesson should show the unavailable state. Use narrow and wide layouts and keyboard navigation.

Students receive SELECT only on published subjects/lessons and their own profile/progress. They have no direct curriculum or progress write grants. The completion RPC uses `auth.uid()`, rejects drafts/hidden parents and stale versions, and preserves the original completion timestamp on retries. Its fixed search path and restricted EXECUTE grant prevent a generic privileged write path. Server pages and actions independently require authentication; `/learn` routes also participate in SSR session refresh. Progress uses current published lesson versions; an older completion is labeled updated and does not count toward the current total. No lesson-open time is invented.

Run `supabase/tests/curriculum.test.sql` against a development Supabase database after both migrations (with pgTAP available, using SQL Editor or your Supabase database test workflow). It uses two transaction-local Auth user fixtures and unpublished-content fixtures, then rolls everything back. It exercises real RLS/grants, cross-student isolation, unauthorized access, published retrieval, completion, duplicate completion, timestamp preservation and version rejection. No permanent test accounts are created. **This database suite has not been run here; RLS and live persistence are not yet verified.**

Local checks: `npm run test:learning` uses the real client with a mocked HTTP transport to check query contracts, completion parameters, progress calculations, content structure and the safe parser. Those tests do not prove database security. All sixteen curated reference programs were separately compiled with warnings treated as errors and run against their documented examples; this is authoring QA, not an application code-execution feature.

Milestone 2 executed checks: lint, TypeScript, production build, four auth tests, seven learning tests and seed/source consistency passed. Unauthenticated GETs to all three learning route levels and a direct completion POST were denied before content/action dispatch. These HTTP checks ran on port 3001 because port 3000 was already in use; the existing listener was left untouched. Authenticated reading/completion, responsive browser QA and the pgTAP security suite still require migration/application and owner-session testing.

The setup environment restricts registry access. An ignored `.npm-cache/` contains locally copied cached packages used for installation; it is temporary tooling, not part of the application. Normal `npm ci` requires registry access or a populated npm cache. No machine-specific cache path is committed to project configuration.

Installation here used `--ignore-scripts` because package lifecycle subprocesses were blocked. The environment also blocks `next dev` from launching its child process (`spawn EPERM`); the standard dev script is retained for an unrestricted local terminal. Production-mode local checks can use `npm run build` followed by `npm run start -- --port 3000`. Visual desktop/mobile verification remains pending.

## Verification

```sh
npm run lint
npm run typecheck
npm run build
npm run test:auth
npm run test:learning
npm run test:practice
npm run check:content
npm run check:practice
```

Type checking generates Next.js route types before running `tsc --noEmit`, including on a clean checkout. `test:auth` uses Node's built-in TypeScript support/test runner on Node 26 and checks server input validation and public configuration rejection; it does not contact Supabase or establish a real session. To run the production build locally:

```sh
npm run build
npm run start -- --port 3000
```

Stop the development server before starting production on the same port. The shell uses system fonts and local assets, so rendering and building do not need a font CDN.

`next.config.ts` uses Next's experimental worker-thread settings (two workers) and TypeScript API checking to build within this environment's child-process restriction. Type checking remains enabled. Reassess these build settings when running outside this restriction. npm also reports that the cached, compatible ESLint 9 release is no longer supported upstream; a tooling upgrade requires a separate compatibility check when registry access is available.

## Project structure

- `src/app/`: Auth pages, protected student dashboard, confirmation route, layout, styles and icon.
- `src/components/`: Minimal platform navigation and shell icons.
- `src/features/auth/`: Server Actions, forms, validation and server-side user guard.
- `src/features/learning/`: Curriculum queries, completion action, progress calculations and safe lesson rendering.
- `src/types/database.ts`: Initial migration schema contract; regenerate from the database after applying migrations.
- `supabase/migrations/`: Versioned curriculum schema and initial content.
- `supabase/content/`: Editable curriculum manifest and lesson Markdown sources.
- `supabase/tests/`: Transactional database/RLS tests (not yet executed).
- `src/lib/supabase/`: Browser/server clients, public configuration and session-refresh adapter.
- `src/proxy.ts`: Next.js 16 session refresh entry point.
- `tests/`: Focused authentication validation tests.
- `docs/`: The five approved project planning documents.
- `public/`: Local static assets, if required later.

Use the [project overview](docs/PROJECT_OVERVIEW.md) to navigate the architecture, database design, four-week roadmap and technical decisions. The assessment workflow is implemented in code, with migration application and trusted grading pending. Competency and AI remain future work. Existing build-worker workarounds are unchanged. No Git remote or deployment is configured.

The foundation commit requested for this milestone could not be created in this session: `.git/index.lock` creation was denied. The repository remains on `main`, with the clean foundation and authentication changes uncommitted. Review and create the foundation commit from a terminal with Git write access before committing authentication separately; do not label all authentication changes as the foundation commit.

## Milestone 3: Practice Lab (historical enabled-policy description)

Authenticated students can open `/practice` and `/practice/sum-two-integers`, choose C11 or C++17, edit source, run public samples, submit for graded evaluation, and reopen their latest 20 saved submissions per exercise. Eight curated exercises cover arithmetic, conditions, loops, arrays, strings, linear search, stacks and queues. Public examples and graded tests are separate. Each graded case has equal weight; this milestone records verified case counts and verdicts, without competency scoring.

Monaco loads on practice and assessment workspaces. `predev` and `prebuild` copy its pinned local runtime into ignored `public/monaco/`; no editor CDN is needed. Do not put hand-authored files in this generated directory. Practice offers a simple textarea and a load-failure fallback. Unsaved edits stay in page memory; explicitly saved Practice drafts persist only after the new draft migration is applied. Drafts remain separate from submission history.

### Development database setup

Two new additive migrations follow the existing curriculum migrations:

- `20261110000100_practice_lab.sql`: practice content, submissions, private jobs/results, RLS and restricted submission/worker functions.
- `20261110000200_practice_exercises.sql`: eight exercises, sixteen public examples, both language starters and thirty-two graded cases.

**The existing project link is production. Do not run `db push`, `db reset --linked`, or `test db --remote` from this checkout.** No hosted database was changed for this milestone. Keep the existing linked metadata. The following is the historical local setup sequence, NOT an instruction or authorization to run it during source synchronization:

```powershell
npx --no-install supabase start
npx --no-install supabase migration up --local
npx --no-install supabase test db
```

The preserved config uses local database port **54330**, API **54421**, project/container namespace `codementor-test`. The CLI test target defaults to local. These commands apply all pending migrations to that local stack and run both transactional pgTAP suites. They never require relinking. Do not reset a database that contains data you need. For a hosted development project, use a separate checkout/workdir linked only to that development project, verify its reference first, then apply migrations/test there; never repurpose this checkout's production link.

`supabase/content/practice.json` is maintainer-only canonical content, including private test fixtures; never serve it as an asset or import it into browser code. `npm run check:practice` detects seed/source drift. Freeze applied content; revisions require a new version/migration. Assessment fields are supplied by the pending assessment migration. Trusted grading ingestion and competency/evidence processing remain deferred.

### Historical execution configuration - not activation instructions

The settings below describe the retained legacy client only. Credentials cannot override the current source suspension, and these notes do not authorize provider access.

Point `.env.local` at the **development** Supabase instance and set its public URL/publishable key. Add the same instance's server-only `SUPABASE_SECRET_KEY` (or the legacy `SUPABASE_SERVICE_ROLE_KEY` alternative). Never prefix worker credentials with `NEXT_PUBLIC_`. A worker credential can bypass RLS: keep it in this server environment, never in student clients, source control, screenshots or logs.

For local self-hosted Judge0 CE, set `JUDGE0_API_URL=http://127.0.0.1:2358` in `.env.local` and run `npm run dev`. HTTP is allowed only when `NODE_ENV` is not `production` and the endpoint explicitly uses `127.0.0.1` or `[::1]` (for example `http://[::1]:2358`). The hostname `localhost`, alternate IP spellings, private-network HTTP addresses and `host.docker.internal` are rejected. Publish the Judge0 API only on loopback for this setup. All other endpoints require HTTPS. `npm run build`/`npm run start` use production mode: execution with a local HTTP URL is unavailable, though the build can succeed. Production requires HTTPS with a certificate trusted by Node; TLS verification remains enabled.

Obtain the actual C and C++ IDs from the running instance's `/languages` endpoint, then set `JUDGE0_C_LANGUAGE_ID` and `JUDGE0_CPP_LANGUAGE_ID`. Common CE GCC 9.2 mappings are C `50` and C++ `54`; verify them instead of assuming. The compilers must support `-std=c11` and `-std=c++17`. If CE authentication is enabled, set the server-only `JUDGE0_AUTH_TOKEN` to match its `X-Auth-Token` configuration. Leave `RAPIDAPI_KEY` and `RAPIDAPI_HOST` unset; RapidAPI is not used. URL credentials, query strings and fragments are rejected. No containers, accounts or credentials are created automatically.

The chosen provider must enforce the requested sandbox limits and disable network access. Requests use asynchronous Judge0 execution, 1-second CPU/64-MiB memory for the initial exercises, 5-second wall time, 64-KiB file limit, eight processes/threads and one run. The server caps CPU at 2 seconds and memory at 128 MiB. Each provider HTTP request times out after eight seconds and rejects redirects/oversized responses. Student source is sent only to Judge0; the Next.js server never compiles or executes it.

Without valid configuration, source remains editable and execution is explicitly unavailable; no fake result or submission is created. HTTP/provider failures after acceptance produce a persisted `evaluation_error` with null verdict/counts. An uncertain job creation is never automatically dispatched again. Review the saved source and explicitly submit again after resolving the outage.

### Security and lifecycle

The submission-acceptance, quota/idempotency, worker-claiming/finalization and simulated-outcome coverage described in this historical section belongs to the [archived former enabled-policy Practice suite](docs/DATABASE_DESIGN.md#historical-enabled-practice-tests), not the current `supabase/tests/practice.test.sql`. The archive is historical, outside default SQL test discovery, and is not claimed to pass against the suspended schema.

Student reads use the authenticated session and RLS. The database derives ownership from `auth.uid()`, forbids direct student writes to submissions/results, and serializes acceptance per student. Requests are limited to 32-KiB UTF-8 source, ten new submissions per ten minutes, two active submissions and at most eight jobs per submission. Reusing the same idempotency key/input returns the saved submission; changing the payload with that key is rejected.

Only server-only worker functions can claim private inputs or record authoritative provider outcomes. Both functions require the matching student/submission pair. The API verifies session and ownership before invoking them. Private schema access and worker EXECUTE permissions are revoked from students/anonymous users. Hidden-case stdout and diagnostics are discarded, not returned; graded feedback exposes only verdict and counts. Sample output/diagnostics are bounded and rendered as escaped text. Source history is visible only to its owner.

`POST /api/submissions` accepts validated input and begins execution. `GET /api/submissions/[id]` reads owned status without provider side effects. Same-origin `POST /api/submissions/[id]` reconciles outstanding work. Polling backs off and stops after forty checks; reopen history or use Check status to resume. Database claims throttle reconciliation to two seconds and lease jobs for thirty seconds. Abandoned work expires after ten minutes. Finalization is transactional and idempotent. Closing the page pauses reconciliation until reopening a saved submission; no background worker is required.

### Verification and manual acceptance

`npm test` runs the existing auth/learning tests, new Practice Lab tests and both seed-consistency checks. Practice tests use mocked provider/SDK transports to exercise payload limits, statuses, failures, safe response projections, retrieval/ownership query contracts and deterministic content authoring references. These tests do not establish real Judge0 execution or database RLS correctness.

The historical version of `supabase/tests/practice.test.sql`, preserved in the [SQL archive](docs/DATABASE_DESIGN.md#historical-enabled-practice-tests), covered two student identities, grants/RLS, direct-write denial, private-test/worker isolation, submission acceptance, idempotency, quotas, worker claiming/finalization and infrastructure failures with simulated worker responses. It required the former enabled-execution policy and is not part of default current-schema SQL test discovery. Its historical connection attempt used `supabase test db --local` at `127.0.0.1:54330` and timed out before connecting; neither suite executed during that attempt. This is not a claim that historical enabled-execution tests currently pass.

The current `supabase/tests/practice.test.sql` instead prepares checks for the suspended execution policy, permitted read-only history behavior, two-student ownership protections, direct-write/private-data denial, and preserved recorder permissions, wrong-owner rejection and completed-submission no-op behavior. It uses synthetic job-free history rows; it does not exercise live recording/finalization or create/claim execution jobs. Fixtures roll back, reserved-user collisions are rejected, and no usable Auth login accounts are created. Future execution requires separate authorization on isolated development data after all six migrations. CLI extension setup may occur outside the test transaction. This revised suite has not been run during source/documentation synchronization.

After applying migrations/configuration, sign in with two real development accounts. Verify the exercise list/detail on desktop and narrow screens, keyboard/editor controls, C and C++ sample and full-suite submissions, compilation/runtime/timeout/wrong-answer outcomes, reopening history, and sign-out protection. Confirm the second account cannot fetch the first account's submission ID and cannot query private tests or invoke grader functions. Disable Judge0 temporarily and confirm unavailable feedback without a grade. Recheck `/dashboard`, lesson navigation and persisted lesson completion. Real authenticated browser flows and live Judge0 execution still require this manual acceptance; they were not tested here.

Executed milestone checks: ESLint, TypeScript and the production build passed; all 21 tests (4 auth, 7 learning, 10 practice) and both seed checks passed. Production HTTP smoke checks on port 3002 served sign-in/sign-up and Monaco assets, redirected all protected dashboard/learn/practice route levels to sign-in, returned 401 for unauthenticated submission reads/writes, and returned 403 for a foreign-origin submission POST. The existing port-3000 listener was left untouched. Node emits the existing module-type warning for native TypeScript tests; tests still pass. Server credential names/private table names were absent from generated browser JavaScript in a static scan. This does not replace the pending database and live-provider tests.

## Phase 2 — Assessments

The assessment catalog, history, C/C++ attempt creation, durable drafts, Monaco answers, review/confirmation, locked submission and result views are implemented. Routes are `/assessments`, `/assessments/attempts/[attemptId]` and `/assessments/attempts/[attemptId]/results`. Select the language before starting; it is fixed for the attempt. Save and include an answer to designate it for grading, or save draft / leave unanswered. Question navigation preserves unsaved edits in the current tab; save before leaving/reloading. Revision conflicts require reloading, not silently overwriting another tab.

### Database setup requires review

Review `supabase/migrations/20261201000100_assessments.sql` before separately authorizing its application to a development database with the four prior migrations. **It has not been applied by this task.** Do not reset a database. Until application, assessment pages show a service/setup error rather than fabricated content. Existing practice queries remain compatible with the earlier schema.

The migration adds four public assessment tables, complete contextual foreign keys on submissions, own-row RLS, student read-only grants, four authenticated RPCs and private future-grading seams. It seeds a four-question Fundamentals baseline and a three-question Data Structures checkpoint using existing exercises. An exact temporary manifest validates exercise IDs, slugs, subject relationships and version 1 before insertion/publication; missing or drifted content aborts the migration. Only the two intended assessment IDs are published. This is a once-only migration: replay fails rather than overwriting existing objects. Published versions and referenced exercise content are immutable. These are familiar practice exercises, not a validated diagnostic or secure exam bank.

### Assessment storage limits and practice separation

Pending database policy: five new attempts per student/assessment in a rolling 24 hours and 50 captured included-answer sources per item/attempt. Five starts allow an initial attempt plus several same-day retakes, with no lifetime ban; continuation of an active attempt does not consume a start. Fifty snapshots allow substantial manual revision while bounding source storage (at most 400 snapshots / 12.5 MiB of source per eight-item attempt, plus bounded response drafts and row overhead). These are MVP abuse-control limits, not measured global execution capacity.

Start counting/insertion shares the existing profile lock; snapshot counting/insertion shares the existing attempt lock. Unchanged saves and re-selecting an already captured source allocate no snapshot. Draft-only saves overwrite the existing response and remain available at the snapshot cap. A rejected capture preserves the saved answer; final submission remains allowed. Superseded snapshots are retained, count toward the cap and are not silently deleted. No retention system or history cleanup is introduced.

The pending migration provides a compatible `CREATE OR REPLACE practice_begin_submission(...)`: assessment rows do not count toward practice quotas/expiration, and assessment idempotency keys are rejected rather than returned through practice acceptance. Existing practice quotas and idempotent retries are preserved. History queries exclude assessment context before sorting/limiting. For the earlier schema, fallback is permitted only on the exact PostgreSQL `42703` missing-assessment-column response; cache/permission/transport errors never trigger an unfiltered fallback. The old schema cannot store contextual assessment rows.

SQL included-answer validation uses the exact ECMAScript trim whitespace set, including tabs/newlines, Unicode spaces and BOM. Attempt constraints enforce start ≤ submission ≤ completion when those timestamps exist. Submission/completion timestamps use the clock after row-lock acquisition so transaction-start time does not backdate a transition after a lock wait.

### Grading is intentionally unavailable

No assessment code is sent to Judge0. Saving an included answer creates an immutable evaluate-mode source snapshot, no execution jobs, and null grades. The snapshot's legacy `evaluation_error` means unavailable infrastructure; assessment state remains `submitted/unavailable`, not academically failed. The legacy queue rejects assessment jobs. Practice history excludes these snapshots.

Answered attempts cannot complete or be retaken until trusted grading becomes available. Unanswered items stay ungraded while any included answer lacks evidence. An explicitly submitted all-unanswered attempt may complete at zero without executing code. Completed results are immutable and later practice/retakes cannot change them.

The private evidence table has **no application ingestion path or service-role writer grant**. The private owner-only finalizer is a future seam, not a working grader. Future separately reviewed work must validate authenticated M2 comparison receipts and independent closure evidence before insertion, then invoke finalization through an approved narrow service. Merely storing receipt references does not authenticate them. No new environment variables or credentials are required for this workflow.

The earlier Practice Lab execution instructions describe the legacy integration; they are not approval for hostile-code execution. That integration sends expected outputs to the provider and must not be reused for assessment grading. No infrastructure, source acquisition or live execution work is authorized by this module.

### Verification and pending acceptance

`npm test` currently includes 51 declared application tests: 4 authentication, 7 learning, 16 Practice contracts, 7 application-suspension regressions and 17 assessments, plus the two seed consistency checks. This is a source inventory, not a test run during Stage 3A.2. Assessment regressions include 30 recent contextual snapshots alongside real practice history, old-schema fallback/failure handling, exact whitespace-set equivalence and static practice-replacement/seed contracts. Tests use mocked Supabase transport and static checks; they do not verify actual database permissions or execute SQL. Lint, TypeScript and production build are separate checks. Existing build-worker settings remain unchanged.

`supabase/tests/assessments.test.sql` is prepared for pgTAP on an **isolated development database after reviewed migration application**. It covers publication/version identity, content immutability, two-student isolation, denied direct writes, correct item/exercise/language relationships, sample/foreign rejection, revision conflicts, one active attempt, retakes, unavailable grading, synthetic evidence finalization and historical immutability. It creates only transactional Auth fixtures, not login accounts; synthetic comparison/closure references are not runtime evidence. It has not been executed. After separate setup authorization, run `npx --no-install supabase test db` only against that isolated local database. No CLI, database or provider tests were run during implementation.

Authenticated browser acceptance remains pending: two accounts, start/continue in both languages, draft restore, question navigation, review/unanswered confirmation, locked pending result, direct foreign-attempt URLs, stale tabs and sign-out protection; then recheck dashboard, lessons and practice history. Actual concurrent database requests, RLS, trusted grading, receipt authentication and closure are not established by the unit tests or production build.

The current prepared `supabase/tests/assessment-remediation.test.sql` retains 50/51 snapshot boundaries, draft/reselection at the cap, rolling retake budgets, timestamp ordering and exact seed mappings. Enabled-policy Practice quota/idempotency and cross-context acceptance checks are preserved in the historical SQL archive; current admission is denied before those function bodies run. The original assessment suite now uses a correct receipt-key regex and injected-key negative control. Both suites roll back their synthetic fixtures. They have not been run. Concurrent-connection validation and migration failure injection (missing/drifted seed exercises) still require a separately authorized disposable environment; sequential assertions and static source checks do not prove those behaviors.
