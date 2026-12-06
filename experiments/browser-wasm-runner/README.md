# Isolated browser Wasm runner experiment

**Recommendation: INCONCLUSIVE. Runtime acquisition blocked. This is a runnable safety-control harness and UI, not a completed C/C++ execution prototype.**

All files belong to this experiment. It imports no CodeMentor application module, reads no environment files, and has no database, Judge0, submission, grading or competency integration. Root packages/configuration are untouched. No source execution is enabled.

## Run locally

Requires Node >=22; observed Node **26.7.0**. No dependency installation is needed for the harness.

```powershell
cd 'D:\Islamic University\Final Project\CodeMentor\experiments\browser-wasm-runner'
npm start
# Open http://127.0.0.1:4179
# Explicit fixed-probe checks: http://127.0.0.1:4179/harness.html
# Stop only this terminal's server with Ctrl+C.
```

Run the experiment tests separately:

```powershell
npm test
```

Do not run these commands from the main application directory. This server binds only loopback, serves a fixed allowlist, and never serves the parent workspace. If port 4179 is busy, it fails instead of stopping any other service. The experiment is independently removable; no cleanup operation was performed by this task.

## What exists

- Responsive textarea-based editor with C/C++ selection, seven hardcoded demonstrations, editable public stdin and expected output, diagnostic/output areas, and explicitly disabled source Run/Cancel controls.
- Fixed-probe page with actual worker start/cancel, timeout and output-limit observations. Its probes do **not** consume editor source.
- Parent-owned controller: one worker per run, parent deadline, actual `terminate()`, cancellation, cleanup before another run, and stale-generation rejection. No `Promise.race()` timeout.
- UTF-8 source/input/expected-output validation and bounded stdout/stderr buffers in both worker and parent.
- A budget filesystem **contract fixture**, not a Runno filesystem adapter.
- Tests using real Node workers and fixed Wasm loop/trap modules. No invented compiler responses or sample grades.

The UI deliberately has no active C/C++ Run handler. A direct controller call without a probe returns `Runtime error` with an explicit unavailable diagnostic; it never claims compilation or execution happened. Harness check PASS labels refer to harness checks, never academic outcomes or runtime qualification.

## Runtime investigation and exact-version status

Candidate: **Runno `@runno/wasi` 0.10.3**. The npm page and upstream package metadata identify this version. `candidate.json` records the exact candidate; it is **not installed**. No external dependencies are declared or installed. The lockfile describes this dependency-free harness only, not a completed Runno installation.

Acquisition observations:

1. `npm view @runno/wasi version dist.tarball --json` exited 1: `ENOTCACHED`, cache mode `only-if-cached`, no cached response available. npm also reported it could not write its cache log.
2. One normal HTTPS check with `curl.exe -I --max-time 20 https://registry.npmjs.org/@runno/wasi` exited 1: `curl: (7) Failed to connect to registry.npmjs.org:443 over proxy 127.0.0.1 after 1 ms: Could not connect to server`.

No proxy changes, direct-network bypass, package-source substitution or repeated download attempts were made. Web research could read upstream documentation, but that is not acquisition/integrity verification of executable assets.

### API observations — documentary source only

| Source | Observation | Consequence |
|---|---|---|
| [npm package](https://www.npmjs.com/package/@runno/wasi) and [package metadata](https://github.com/taybenlor/runno/blob/main/packages/wasi/package.json) | Candidate version 0.10.3; package exports a browser WASI implementation | Downloaded distribution, dependency tree and integrity still require inspection |
| [Runtime documentation](https://runno.dev/docs/runtime/) | `headlessRunCode` / `headlessRunFS`; documented worker stdin uses SharedArrayBuffer and COOP/COEP | Do not assume high-level helper provides resource control |
| [Headless implementation](https://github.com/taybenlor/runno/blob/main/packages/runtime/lib/headless.ts) | Separate preparation/execution workers; output appended to strings; stdin/EOF calls conditional on nonempty stdin | Helper does not expose a parent-owned whole-run budget; empty-input EOF needs qualification |
| [Worker host](https://github.com/taybenlor/runno/blob/main/packages/wasi/lib/worker/wasi-host.ts) | `start()`, `pushStdin()`, `pushEOF()`, `kill()`; kill calls worker termination | A lower-level cancellation mechanism exists in inspected main source; not yet tested in installed 0.10.3 |
| [WASI implementation](https://github.com/taybenlor/runno/blob/main/packages/wasi/lib/wasi/wasi.ts) | `new WASI(context)`, `getImportObject()`, custom instantiation and instance `start()` | Possible future synchronous WASI inside one owned worker, avoiding hidden worker nesting; unimplemented |
| [Command definitions](https://github.com/taybenlor/runno/blob/main/packages/runtime/lib/commands.ts) | C `clang`, C++ `clangpp`; compilation, object linking and program execution are distinct stages | Compiler/linker/sysroot must be acquired and pinned separately |
| [WASI documentation](https://runno.dev/docs/wasi/) | Emulated filesystem; supplied files are accessible to guest without WASI rights enforcement | Do not place secrets/hidden data in any guest filesystem |

These GitHub `main` links are moving documentary references, not immutable executable pins. Exact npm package bytes, commit association and runtime asset provenance remain unverified. Some raw-source/registry web fetches were unavailable; no missing source was reconstructed as inspected implementation.

**C11 and C++17: NOT CONFIRMED.** Generic C/C++ command support is documented; this does not establish full standards/library coverage. A future adapter must explicitly request `-std=c11` / `-std=c++17` and pass representative compile/runtime tests. No language standard was inferred from the demo names. Runno's command source references Clang 8.0.1 header paths; that is not verification of the compiler binary version.

### Assets and hosting

| Required candidate asset | Acquisition | Exact version/hash | Compressed/expanded size | Load observation |
|---|---|---|---|---|
| `@runno/wasi` distribution | Blocked | Candidate 0.10.3; integrity unknown | Unknown | Not loaded |
| `clang.wasm` | Not acquired | Unknown | Unknown | Not loaded |
| `wasm-ld.wasm` | Not acquired | Unknown | Unknown | Not loaded |
| `clang-fs.tar.gz` / sysroot | Not acquired | Unknown | Unknown | Not loaded |

Names come from the inspected command definitions; they do not constitute pins. No remote runtime URL is embedded in executable prototype code. `candidate.json` intentionally has an empty assets list and no fabricated hashes. A future asset manifest must record immutable upstream identity, license, SHA-256, exact byte size, expanded-size budget and allowed local path for every artifact. Reject missing/mismatched assets; never fall back to an unpinned CDN. Third-party source/assets were not vendored, so their licenses are not represented as acquired.

Local hosting appears architecturally possible with WASI bytes plus a sysroot; offline C/C++ execution after loading is **unverified**. Current harness uses only local modules and fixed byte arrays, with no external runtime service. Compiler asset transfer size, cold/warm load times, browser memory and cache behavior could not be measured. The local harness source-file byte total is recorded in RESULTS.md; it is not a compiler bundle measurement.

## Safeguards and limits

Values below are **experiment settings**, not approved production limits.

| Control | Present | Limitation |
|---|---|---|
| Dedicated worker / fresh state | Yes, fixed probes; never shared across runs | C/C++ adapter absent; no nested runtime workers |
| Parent wall deadline | Default 5 seconds including startup; Node loop test uses 250 ms | Browser scheduling/background throttling/main-thread stalls can delay timer; not CPU metering |
| Cancellation / timeout | Actual worker termination, not a status-only update | Browser worker termination not exercised; Node worker exit observed |
| One run / stale callbacks | Controller blocks while running or terminating; monotonically increasing IDs | Same-origin malicious JavaScript is outside this boundary |
| Output | 16 KiB UTF-8 per stdout/stderr; reject before retaining excess | Bounds captured fixture output, not compiler internals or arbitrary transient allocations |
| Source / stdin | 32 KiB / 8 KiB UTF-8; expected output 16 KiB | No real C stdin/EOF verified |
| Virtual files | Fixture allows 1 MiB / 64 writable files | **Not connected to Runno**; cannot claim runtime write bounds |
| Wasm/JS memory | No arbitrary guest instantiated | No enforceable compiler/program memory profile yet; JS heap/browser process remain outside a hard quota |
| Network | Harness has no fetch/imported network capability; CSP `connect-src 'none'` | No acquired WASI import allowlist audited; a worker itself is not a network/security boundary |
| Server isolation | Loopback, explicit file allowlist, no app imports, no env loading | Browser extensions, browser vulnerabilities and shared browser resources remain outside control |
| Host calls | Fixed Wasm probes have **zero imports** | Future adapter must allow only reviewed WASI preview1 functions, no WASIX sockets/JS evaluation/dynamic host imports |

The experimental writable FS fixture cannot qualify Runno. Every create/write/truncate/rename/link/directory mutation, allocation and compiler temporary file path needs enforcement **before allocation**, with toolchain files separated from writable program files. Post-run size inspection is insufficient. Fresh program filesystem must exclude sysroot/compiler files unless explicitly needed, and must never contain application credentials or hidden tests.

A Worker or Wasm instance is **not complete OS isolation**. Browser OOM, process failure, engine exploits, compiler attacks, timer throttling, messaging pressure and resource interference remain possible. Parent output checks alone are insufficient against an uncontrolled producer; a future runtime must bound output before host buffering/message allocation. This harness is not safe approval for arbitrary student code.

### Headers

The harness uses no SharedArrayBuffer and sets no COOP/COEP headers. Its isolated server sends restrictive CSP, including `script-src 'self' 'wasm-unsafe-eval'` for Wasm compilation (not general JavaScript eval), and `worker-src 'self'`. That policy has not been qualified in a browser here.

Runno's documented worker-stdin API requires `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. These can affect popup/opener authentication flows and cross-origin workers, Monaco assets, fonts and other resources lacking CORS/CORP. These are integration risks, not observed CodeMentor regressions. No Next.js configuration or headers were changed. A synchronous lower-level worker with prebuffered stdin might avoid SharedArrayBuffer; that option remains unimplemented and unverified.

## Public comparison contract

Policy v1:

1. Normalize CRLF and standalone CR to LF.
2. Strip trailing ASCII spaces/tabs at each line end.
3. Ignore at most one final LF.
4. Preserve leading whitespace, internal whitespace, extra blank lines and Unicode representation.

Comparison uses stdout only after a successful execution. Compiler failure, nonzero program exit, runtime trap, output overflow, timeout or cancellation must not become a match. Only the six user-specified feedback labels exist in `LABELS`; output overflow is a `Runtime error` with an additional output-limit indicator. The C/C++ stage-to-outcome adapter is not implemented, so compilation diagnostics are explicitly unavailable rather than fabricated. Harness echo comparison is not a C execution test and has no grading authority.

## Required next evidence before enabling C/C++ even in this prototype

1. Authorized normal package/asset acquisition must succeed under existing network policy. Resolve immutable versions, hashes and licenses in this directory only; install no root dependency.
2. Inspect the actual pinned package and compiler/linker imports. Implement one parent-owned worker per run with no descendant workers; prebuffer stdin with an explicit EOF, including empty input.
3. Enforce write/memory/output budgets through reviewed lower-level hooks; reject the runtime if required enforcement is unavailable. Do not patch around missing controls with UI-only limits.
4. Compile and link with explicit standard flags, bounded diagnostics, fresh FS and fixed compiler/runtime policy. Normalize compile errors, nonzero exits, traps and transport/asset failures honestly.
5. Test all seven source demos in a named browser; test UTF-8/EOF, compile/link errors, repeated cancellation, worker closure, file flooding and memory exhaustion. Inspect network behavior and measure all asset sizes/timing.
6. Evaluate headers locally without changing CodeMentor. Browser compatibility requires actual tests in each claimed browser/OS.

No production integration, policy override, dependency acquisition bypass, Practice Lab enablement or further implementation stage is authorized by this report.

## Files

`package.json`, `package-lock.json`, `.gitignore`, `candidate.json`, `server.mjs`, `index.html`, `harness.html`, `style.css`, `README.md`, `RESULTS.md`; `src/{policy,controller,worker,examples,ui,harness}.mjs`; `tests/{runner.test,node-worker}.mjs`.
