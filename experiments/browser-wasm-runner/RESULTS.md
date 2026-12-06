# Observed experiment results

**Verdict: INCONCLUSIVE.** The control harness is implemented; a working C/C++ compiler/runtime is not installed. No arbitrary editor source was executed. Date: 2026-12-05 (local project session).

## Acquisition and investigation

- npm registry lookup: exit 1, ENOTCACHED (`only-if-cached`), runtime not available locally.
- Normal curl HTTPS registry check: exit 1, connection to existing proxy `127.0.0.1` failed. No bypass or repeated acquisition retries.
- Web research inspected official runtime/WASI docs and main-branch API source. These are documentary observations, not verification of installed package bytes.
- Candidate package exact version: `@runno/wasi` **0.10.3**. Installed dependencies: **none**. Acquired compiler/linker/sysroot assets: **none**.

## Actual automated tests

Command: `npm test`, working directory: this experiment only. Node **v26.7.0**. Final run exit **0**. **15 passed, 0 failed, 0 skipped**; reported duration **1127.9556 ms**. Earlier run also passed; the final run additionally verifies the loop-start acknowledgement before timeout/cancellation.

| Test | Actual result | Evidence boundary |
|---|---|---|
| Comparison newline/trailing whitespace, leading spaces, blank lines, Unicode | PASS | Pure function |
| UTF-8 source/input/expected limits | PASS | Pure request validation |
| Bounded stream append | PASS | Local buffer |
| Writable filesystem byte/count/path budget | PASS | **Fixture only**, not Runno |
| Seven harmless source examples and request shapes | PASS | Data validation only, not compilation |
| Source requests fail closed | PASS | Real Node worker, no source execution |
| Empty/multiline stdin echo | PASS | Protocol fixture, **not C stdin/EOF** |
| Fixed Wasm runtime trap | PASS | Real Node worker, Wasm trap observed |
| Synchronous Wasm infinite loop | PASS | Start acknowledged, parent timeout, actual worker exit observed; 257.3909 ms |
| Cancellation followed by another run | PASS | Loop start acknowledged, actual exit before next worker; 185.8216 ms |
| Output flood | PASS | Fixture bounded at 16 KiB before transfer; real worker exited |
| Overlap and termination-pending prevention | PASS | Controller + real Node worker |
| Ten repeated fresh runs | PASS | All ten workers exited |
| Stale-generation / post-cancel callbacks | PASS | Mock message scheduling test |
| Parent defense against oversized output message | PASS | Mock message test |

No tests ran from the root application. No root lint/build/typecheck was required or performed. No dependency installation succeeded or was required for these tests.

## Local server observations

`node server.mjs` started the isolated loopback server at `127.0.0.1:4179`. A Node HTTP inspection returned:

| Request | Status |
|---|---:|
| `/` | 200 |
| `/harness.html` | 200 |
| `/src/worker.mjs` | 200 |
| `/.env.local` | 404 |
| `/package.json` | 404 |
| `/../package.json` | 404 |

The initial HTTP check observed restrictive CSP and no-store. The final server source additionally permits only Wasm compilation via `wasm-unsafe-eval`; browser enforcement remains unverified. An initial inline Node HTTP-check command failed due to PowerShell quoting; a corrected stdin-fed command completed with exit 0. This was not a compiler/test failure.

The experiment-owned server was stopped after inspection. No other service was stopped. Executable/config/test source files total **26,131 bytes**, excluding README.md and this results document. This is a harness size only, not a Runno/compiler asset measurement.

## Browser observations and unverified tests

Browser-extension access returned `The browser access host is unavailable`. A native Chrome verification attempt was interrupted by active user input before the isolated harness page was verified. UI automation stopped. **No browser compatibility, browser test PASS, responsive rendering or browser worker termination is claimed.** The native attempt did not establish Chrome's version or complete the prototype checks.

| Required compiler/browser check | Result |
|---|---|
| C compilation/execution and C11 semantics | BLOCKED — dependencies/assets unavailable |
| C++ compilation/execution and C++17 semantics | BLOCKED |
| Compiled C stdin and EOF (including empty input) | BLOCKED |
| Actual compiler and linker error normalization | BLOCKED |
| Compiled program traps and nonzero exit | BLOCKED; separate fixed Wasm trap passed in Node |
| Browser loop timeout / cancellation / cleanup | NOT VERIFIED; Node equivalents passed |
| Compiler/program output limiting | NOT VERIFIED; buffer/worker fixtures passed |
| Runno filesystem and memory limits | NOT VERIFIED; fixture is not enforcement |
| Offline C/C++ after local assets load | NOT VERIFIED |
| Compiler asset sizes, expansion, cold/warm timings | UNKNOWN — no assets acquired |
| Chrome, Firefox, Edge, Safari compatibility | NOT VERIFIED |

## Scope and recommendation

Keep this experiment isolated and source execution disabled. The next useful step is successful authorized acquisition and inspection of pinned Runno/compiler assets, followed by lower-level enforcement qualification. Do not integrate this harness into Practice Lab or present it as a functioning compiler or secure arbitrary-code environment.

No Judge0 calls, database operations, Supabase access, hidden-test use, Docker/WSL changes, application execution-policy changes or production integration occurred. The before/after SHA-256 comparison of **140 existing non-ignored source/configuration/documentation files** found zero changes and zero new files outside the experiment. This inventory excluded .git, node_modules, environment files and ignored/generated files; it is not a claim to have hashed every byte of the user's filesystem. There are **18 new experiment files**. Worker/Wasm isolation is not OS-level protection.
