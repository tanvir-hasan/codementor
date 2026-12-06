# CodeMentor — Technical Decisions and Dependencies

Status: proposals for review, not implemented. Verified references consulted on 2026-11-09. Installed dependency versions will be selected and locked during the approved scaffold; no package compatibility has yet been demonstrated by a build.

## Stack decisions

| Decision | Rationale / limit |
| --- | --- |
| One Next.js App Router application | Server-rendered learning pages and a small authenticated backend in one deployable project |
| TypeScript with strict checks | Make domain inputs and provider contracts explicit; still validate external data at runtime |
| React, Tailwind, shadcn/ui | Consistent education-platform UI with locally owned components; add components only as needed |
| Supabase PostgreSQL and Auth | Relational learning evidence and managed student identity; SQL migrations and RLS are required |
| Supabase JS client and SSR helper | Cookie-session integration; use the supported patterns for installed versions and test refresh behavior |
| Monaco via `@monaco-editor/react` | Small React integration for the requested editor; this wrapper is a library, not a new framework; verify compatibility during week 2 |
| Judge0 through server-side HTTP | Remote isolated execution; no local student-code execution or public provider credentials |
| One AI provider, selected later | OpenAI or Anthropic for advisory analysis; no dual-provider routing abstraction or AI implementation now |
| Recharts | A few real-data analytics views; no analytics service or warehouse |
| Zod | Validate form/actions, environment, and external API responses |
| npm and Git | Use existing tooling and one committed lockfile; no monorepo or additional package manager |
| Feature-local services and SQL | Avoid a separate backend framework, ORM, generic repositories and premature infrastructure |

The installed Node `26.7.0` exceeds the documented Next.js minimum of `20.9`; this establishes a minimum-version check, not proven package compatibility. Verify the installed release's patch/support status against the [Node release schedule](https://github.com/nodejs/Release#release-schedule), then pin a supported patched runtime when scaffolding. Do not silently replace the user's runtime. [Next.js installation requirements](https://nextjs.org/docs/app/getting-started/installation).

For dependency versions, choose mutually compatible stable releases at setup, inspect generated configuration, and commit `package-lock.json`. Future clean installs should use `npm ci`. Do not blindly upgrade the stack during the four-week build. The [Supabase SSR documentation](https://supabase.com/docs/guides/auth/server-side) recommends its SSR helper and notes API instability, making version pinning and session tests necessary.

## External services and local development

| Service | Required capability | When needed |
| --- | --- | --- |
| Supabase development project | PostgreSQL, Auth, project URL and publishable key, SQL/migration access | Week 1 after foundation |
| Auth email delivery | Verification and recovery messages; test delivery and redirects | Week 1 |
| Hosted Judge0-compatible endpoint | Isolated C/C++ compilers, submission tokens, configurable limits, adequate quota | Week 2; feasibility earlier |
| OpenAI **or** Anthropic API account | One chosen model with suitable structured output, budget and code-handling policy | Week 4 |
| Optional Git remote | Backup/collaboration; no account or push required for a local repository | At user's discretion |

The Next.js app runs on `http://localhost:3000`. Hosted development Supabase and remote execution/analysis are the recommended four-week path; local app development does not imply fully offline services. Supabase local development is an alternative requiring its CLI and Docker and is not assumed installed. No Docker installation, self-hosted Judge0 or deployment platform is proposed for the initial scaffold.

Configure Supabase Site URL and allowed verification/recovery redirect URLs for localhost when Auth is implemented. Email delivery limits and hosted provider pricing/retention must be checked against the actual account; no quota or free service is guaranteed. No external accounts or resources have been created by this task.

## Proposed environment contract

Names below are application conventions unless identified as provider keys. Keep actual values in ignored `.env.local`; later create a tracked `.env.example` containing empty placeholders only. Variables for deferred integrations must be optional until that feature is enabled, so the foundation can start without AI/Judge0 credentials.

| Variable | Visibility | Required when / purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Public | App origin; local value `http://localhost:3000` |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project endpoint, once Auth/data is enabled |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Project publishable key; authorization still relies on Auth, RLS and grants |
| `SUPABASE_SECRET_KEY` | Server only | Later narrowly privileged grading/private-data operations; unnecessary for initial shell or ordinary session-scoped reads |
| `SUPABASE_DB_URL` | Local tooling only | Optional migration/direct SQL connection; never browser/runtime config unless a specific need is established |
| `SUPABASE_ACCESS_TOKEN` | Local tooling only | Only if using authenticated Supabase CLI workflow; not needed in browser/app |
| `SUPABASE_PROJECT_ID` | Local tooling only | Optional CLI project link identifier; not a secret itself |
| `JUDGE0_API_URL` | Server only | Later selected provider base URL; never client-controlled |
| `JUDGE0_AUTH_TOKEN` | Server only, conditional | Direct-instance authentication if the chosen instance requires it |
| `RAPIDAPI_KEY` / `RAPIDAPI_HOST` | Server only, conditional | Only if the selected Judge0 host is accessed through RapidAPI; do not require both hosting modes |
| `JUDGE0_C_LANGUAGE_ID` / `JUDGE0_CPP_LANGUAGE_ID` | Server only | Later mappings verified against the chosen instance's language list |
| `AI_ENABLED` | Server only | Proposed default `false`; enable only after verified configuration |
| `AI_PROVIDER` | Server only | Later allowlisted `openai` or `anthropic`, selecting one |
| `AI_MODEL` | Server only | Exact provider model ID selected later after quality/cost checks |
| `OPENAI_API_KEY` | Server only, conditional | Only if OpenAI is chosen |
| `ANTHROPIC_API_KEY` | Server only, conditional | Only if Anthropic is chosen; not required alongside OpenAI |

`SUPABASE_SECRET_KEY` is the proposed name for a new project's privileged key. If a project uses a legacy service-role key, use a documented server-only `SUPABASE_SERVICE_ROLE_KEY` alternative rather than silently mixing key types. Public keys identify the app; privileged keys bypass RLS and require strict isolation. [Supabase API key guidance](https://supabase.com/docs/guides/getting-started/api-keys).

OpenAI credentials must stay in server-side environment/secret storage, as described in the [official OpenAI documentation](https://developers.openai.com/api/docs/guides/api-keys). No specific model, SDK or provider contract is selected now. If Anthropic is selected instead, verify its official integration documentation before implementing it.

Never prefix a privileged key with `NEXT_PUBLIC_`. Do not request that the user paste secrets into chat, print environment files, or commit credentials. Validate only presence/format and redact logs. Keep unrelated integrations optional rather than requiring all secrets at startup. Auth SMTP settings belong in Supabase/provider configuration, not automatically in the Next.js environment.

## Execution integration decisions deferred until week 2

Use asynchronous Judge0 submissions and status polling. The [Judge0 API documentation](https://ce.judge0.com/docs) describes token-based retrieval and cautions against relying on synchronous `wait=true`. Authentication, compiler IDs, limits and queue behavior depend on the chosen instance. No endpoint has been configured or tested here.

Use server-defined execution limits, a restricted language allowlist, no student-supplied compiler flags, single-file source and disabled program network access where supported. Verify the host's isolation and restrictions rather than assuming the API provides them automatically. Self-hosting would add security and operational scope and requires a separate justification.

## Proposed setup commands — not executed

The directory was empty before this task, but now contains `docs/`. Use a temporary child scaffold to avoid any generator conflict with the planning files. Run the following only after review, from the workspace root. Inspect CLI help at execution time if options have changed.

```powershell
npx create-next-app@latest codementor-scaffold --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
```

Choose ordinary stable defaults, without optional experimental features. Inspect generated files and any generated `AGENTS.md`. The scaffold uses a temporary package name; change the final package name to `codementor` and update lockfile metadata during foundation work. Preserve all generated dotfiles/configuration. Before relocating the scaffold contents, check all root target paths for collisions and exclude its `node_modules` and nested `.git`; retain `docs/` exactly. Stop and resolve any conflict without overwriting files. Only move files within the verified workspace. Remove the temporary scaffold only after the final app is verified.

After the reviewed scaffold files are in the workspace root:

```powershell
npm install
npx shadcn@latest init
npx shadcn@latest add button card input label
git init -b main
npm run dev -- --port 3000
```

Run `git init` only if no root repository exists at that point. The shadcn commands follow its [Next.js installation workflow](https://ui.shadcn.com/docs/installation/next). Add only foundational UI components at this stage. Ensure `.gitignore` covers `.env*` except `.env.example`, `node_modules`, `.next`, build artifacts and temporary scaffold contents before staging files. Inspect `git status` and staged paths before the first local commit. Do not push or create a remote automatically.

Before foundation acceptance, add explicit `lint` and `typecheck` scripts if the generator does not provide them, then run:

```powershell
npm run lint
npm run typecheck
npm run build
```

Use `eslint .` and `tsc --noEmit` as the corresponding script bodies. Observe the starter page at localhost. These are future commands, not evidence of completed checks.

Install feature dependencies at their milestones, not all in the first scaffold:

```powershell
# Week 1, when implementing Auth/data and input validation:
npm install @supabase/supabase-js @supabase/ssr zod
# Week 2, when adding the editor:
npm install @monaco-editor/react monaco-editor
# Week 3, when adding analytics:
npm install recharts
```

Do not install an AI SDK, configure Judge0, apply SQL, create credentials, or implement integrations as part of this initialization task. A test runner may be selected when deterministic engine tests are introduced; prefer existing tooling and justify any added development dependency.

## Risk register

| Risk | Impact | Mitigation / decision point |
| --- | --- | --- |
| Four-week breadth | Ten modules can exceed one student's capacity | Thin coherent versions, fixed content budget, weekly gates and explicit scope cuts |
| Incorrect tests/content | Misleading scores and unfair grades | Review sample/reference solutions and adversarial cases in both languages before publication |
| Sparse evidence / invalid mastery claims | Attractive but unsupported competency profile | Nullable scores, provisional labels, coverage counts, documented heuristics and supervisor review |
| Repeated-item inflation / retries | Fake improvement or duplicate charge/evidence | Per-item replacement, immutable provenance, idempotency and transactional finalization |
| Assessment/practice overlap | Inflated apparent independent evidence | Deduplicate by exercise family, separate context and freeze assessment results; no proctoring claim |
| Provider outage / quotas / latency | Broken practice or analysis | Bounded polling, reconciliation, clear unavailable state, budgets; never award invented results |
| Hidden-test leakage | Grading compromised | Private schema, sanitized summaries and diagnostics; never return hidden output or privileged payloads |
| Secret leakage / RLS mistakes | Cross-student disclosure or tampering | Least-privilege grants, no browser writes to grades, two-account tests, server-only credentials |
| Untrusted student code | Host compromise or resource abuse | Remote isolated provider, strict limits, language allowlist; no app-host execution |
| AI hallucination / prompt injection | Wrong guidance or unauthorized actions | Advisory typed output, source treated as data, no tools, allowlisted content IDs, no score writes |
| API costs and code privacy | Unexpected spend or inappropriate disclosure | Single provider, explicit feature budget, minimal payloads, retention review, clear student notice |
| Runtime / SSR / editor compatibility | Setup or session failures | Supported patched runtime, lockfile, early build/session checks, browser-only Monaco boundary |
| Content scope expansion | C++ or Data Structures becomes a second large project | Shared procedural exercises, limited introductory structures; no OOP/advanced graphs in MVP |
| Local development relies on internet | Demo failure without provider access | Preflight connectivity and labeled saved demo data; do not claim offline live execution |

## Review points

Review the content budget, proposed scoring/coverage heuristics, hosted development-service approach, and available weekly capacity. The plan uses one primary scored concept per exercise and defers generated exercises to keep attribution and validation manageable. None of these proposals requires credentials during review.

Phase 2 assessment clarification: ordinary assessment operations use authenticated user-session RPCs, not privileged application clients. Legacy Judge0 comparison is not a trusted assessment grader and receives no assessment jobs. Future grading must validate M2 comparison and independent closure evidence before persisting private evidence; no ingestion service or writer grant is supplied in this phase. The new assessment migration requires separate review/application and isolated database tests. No execution infrastructure changes are authorized.
