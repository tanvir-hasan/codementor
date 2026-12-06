# CodeMentor — Grading Trust and Recovery Specification

**STAGE 3C.2 — PROPOSED — NOT IMPLEMENTED. NOT ARCHITECTURE OR DEPLOYMENT APPROVAL.**

Stage 3C.3 documentation refinement addresses F01–F04 only. It adds no implementation, permission, execution or deployment authorization and does not resolve owner decisions.

This document specifies a candidate contract and recovery design for future assessment grading. It creates no executable API, database object, role, grant, job or runtime. Practice Lab execution remains suspended. Assessment submissions must not enter Judge0 or the legacy Practice dispatcher. No implementation, migration, validation, infrastructure or deployment authorization is granted.

## Evidence and decision vocabulary

- **VERIFIED IN SOURCE:** directly visible in the referenced local implementation; not a deployed-state guarantee.
- **USER-REPORTED VALIDATION:** historical outputs supplied by the owner, not independently captured or reproduced here.
- **PROPOSED — NOT IMPLEMENTED:** every contract, record label, state, role and future control introduced below.
- **OWNER DECISION REQUIRED:** an unresolved approval or academic policy; this document does not decide for the owner.
- **REQUIRES VALIDATION:** database, cryptographic-library, concurrency, provider, browser or runtime behavior not established by this design.

Stage 3C.1 findings were supplied in the conversation. No Stage 3C.1 report file is assumed to exist. References below identify actual repository files. Proposed record/field labels are conceptual contracts, not existing SQL definitions or function signatures. Source line numbers refer to the inspected baseline and may move in later changes.

## A. Current-state baseline

### A.1 Source-visible implementation

**VERIFIED IN SOURCE** — primary source: [assessment migration](../supabase/migrations/20261201000100_assessments.sql).

| Area | Existing behavior and source |
| --- | --- |
| Publication/versioning | `assessments` and `assessment_items`; exact seed mappings at lines 382–420. `private.assessment_content_guard`, lines 116–152, validates publication readiness and freezes published versions/items and referenced exercise content. There is no inspected application authoring workflow. |
| Attempt ownership | `assessment_start_attempt`, lines 208–238, derives `auth.uid()`, checks profile/publication/language, locks records, numbers attempts and creates response slots. `assessment_one_active`, line 50, covers both in-progress and submitted attempts. |
| Snapshot/revision | `assessment_save_response`, lines 240–273, locks the owned attempt, checks editor revision, validates assigned item/source, reuses unchanged/reselected sources and bounds new snapshots. Contextual composite foreign keys bind owner/attempt/item/exercise/language, lines 54–83. |
| Submission/locking | `assessment_submit_attempt`, lines 299–313, verifies ownership/revision, locks answers by changing status, and calls the private finalizer. Repeated submission returns the existing status; it is not an asynchronous grading retry. |
| Finalization | `private.assessment_finalize`, lines 277–297, checks response integrity, private evidence presence and suite counts, derives weighted marks, then completes the attempt. It does not authenticate receipt references. |
| Private evidence | `private.assessment_grade_evidence`, lines 91–101, has one row per submission, passed/total constraints and nonempty comparison/closure reference strings. No implemented verifier or ingestion writer was found. |
| Historical integrity | `private.assessment_history_guard`, lines 165–206, protects submitted answers, completed results and contextual source snapshots; evidence updates/deletes are blocked. |
| Public results | `assessment_attempt_details`, lines 315–328, checks the database caller's ownership and omits private evidence. The [results page](../src/app/(student)/assessments/attempts/[attemptId]/results/page.tsx), lines 9–20, displays marks for completed attempts and an unavailable state otherwise. |
| Server entry points | [actions](../src/features/assessments/actions.ts), `beginAssessment`, `persistAnswer`, `finishAssessment`, independently require a verified session; [data](../src/features/assessments/data.ts) invokes user-session RPCs. Client contracts reject ownership/mark fields. |
| RPC permissions | Migration lines 100–112 and 378–380 revoke student evidence writes/private finalizer access, grant authenticated public RPC execution and SELECT-only catalog/owned reads. SECURITY DEFINER functions use an empty search path and explicit identity/ownership predicates. Effective inherited/default privileges are not established by source alone. |
| Execution separation | `private.assessment_no_legacy_job`, lines 155–163, rejects contextual answers entering `private.execution_jobs`. Assessment saves create no execution jobs; snapshots use legacy `evaluation_error` only to represent unavailable infrastructure, not academic failure. |
| Practice suspension | [service policy](../src/features/practice/service.ts), lines 8–17, fixes availability false and returns before claiming. [Migration 20261204000100](../supabase/migrations/20261204000100_suspend_practice_execution.sql) revokes admission/claim EXECUTE for PUBLIC, anon, authenticated and service_role; recorder/detail permissions are not changed. Source presence is not deployment evidence. |

The current attempt states are `in_progress → submitted → completed`, with coupled grading states `not_requested`, `unavailable`, `completed`. Included answers cannot finish through the ordinary application without future trusted evidence. A submitted attempt blocks a retake. Explicit all-unanswered submission can complete at zero without execution. These are current behaviors, not approvals of future academic policy.

### A.2 Previously reported validation

**USER-REPORTED VALIDATION:** Stage 3B reported 185 passing assertions: curriculum 31, assessments 58, Practice 41, assessment-remediation 27, suspension 28. The reported target was project `codementor-assessment-validation`, endpoint `127.0.0.1:55461`, CLI 3.1.0, with all six migration versions through `20261204000100` present. Two initial failures concerned missing pgTAP `unlike(...)`; the two affected suites were reportedly corrected to `doesnt_match()` and rerun.

No database, sibling workspace or execution transcript was accessed to prepare this specification. These reports are not execution attestations, hosted deployment validation, grading verification or proof of source-byte-to-execution binding. No closeout file is assumed to have been created. Stage 2's reported closure remains **CLOSED — ISOLATED VALIDATION PASS (USER-REPORTED)** within that limited scope.

### A.3 Existing limitations

**DOCUMENTED BUT NOT IMPLEMENTED:** [Architecture](ARCHITECTURE.md), especially the Phase 2 grading seam and proposed competency model, and [database design](DATABASE_DESIGN.md) explicitly defer receipt authentication, trusted ingestion, independent closure and competency evidence. Synthetic evidence in [assessment SQL tests](../supabase/tests/assessments.test.sql), lines 83–89, verifies arithmetic/idempotency, not receipt authenticity. [Suspension tests](../supabase/tests/practice-execution-suspension.test.sql), lines 67–73, report service-role assessment privileges diagnostically, without a trusted before/after baseline.

**REQUIRES VALIDATION:** live owners/grants/inheritance; source and manifest hashing across transport; actual provider acceptance/cancellation; closure observation; PostgREST projections; concurrent ingestion/finalization; cryptographic implementation; crash recovery. None is established by the reported 185 assertions.

## B. Trusted grading receipt contract

**PROPOSED — NOT IMPLEMENTED.** Use an issuer-authenticated item receipt plus an immutable submitted-attempt manifest listing every assigned item, designated snapshot and unanswered decision. An attempt-wide envelope is an alternative only if it provides equivalent per-item bindings/completeness. Do not substitute aggregate counts for identified evidence.

The candidate wire envelope has exactly `payload`, `payload_sha256` and `signature`. The payload contains the complete signed claims below. They are proposed protocol fields, not columns in today's tables.

| Proposed payload field/group | Required meaning |
| --- | --- |
| `schema_version` | Exact constant `cm.assessment-grade.v1`; unknown versions rejected. |
| `audience` | Exact CodeMentor deployment/environment identifier; local/test evidence cannot be accepted for another audience. |
| `issuer_id`, `key_id`, `signature_algorithm` | Registered issuer, authorized verification key and exact allowed algorithm; key scope must permit this assessment/policy. |
| `receipt_id` | Unique issuer-scoped identifier, never reused for different payloads. |
| `student_id` | Trusted subject identifier bound to the stored attempt, not a browser-selected owner or email address. |
| `assessment_id`, `assessment_version` | Exact immutable assessment version. |
| `attempt_id`, `attempt_number` | Exact academic attempt; a retake gets a distinct attempt identity. Number alone is insufficient. |
| `submitted_attempt_revision`, `attempt_manifest_sha256` | Frozen post-submission attempt revision and complete submitted-manifest digest. Later grading retries do not alter this manifest. |
| `submission_id`, `submission_revision` | Exact immutable designated source snapshot. Candidate v1 uses revision `1` for each immutable snapshot ID; changing source requires another ID. This is a proposed manifest field, not an existing submission revision column. |
| `grading_operation_id`, `generation` | Durable technical grading operation and current fencing generation; distinct from editor revision and academic retake number. |
| `assessment_item_id`, `exercise_id`, `exercise_version` | Exact item/exercise binding and approved test definition. |
| `source_sha256`, `source_encoding`, `source_canonicalization` | Digest of authoritative source bytes; encoding `UTF-8`, canonicalization `none` as defined in section C. |
| `test_suite_version`, `test_suite_manifest_sha256` | Approved private suite identity/digest, not merely the number of tests. |
| `grading_policy_id`, `grading_policy_version`, `grading_policy_sha256` | Frozen interpretation, point weights, academic outcomes and rounding rules. |
| `compiler_provenance_sha256`, `runtime_provenance_sha256`, `execution_policy_sha256` | Digests of approved provenance manifests identifying compiler/runtime artifacts, versions/configuration and enforced execution policy. No technology/image is selected here. |
| `environment_id`, `environment_creation_generation` | Stable execution environment identity and creation generation, bound to the operation. |
| `collection_evidence_sha256`, `comparison_evidence_sha256` | References to protected evidence bundles binding bounded captured output, suite case identities and comparison outcomes to this execution. |
| `terminal_outcome` | One of `COMPLETED`, `COMPILE_ERROR`, `RUNTIME_ERROR`, `TIME_LIMIT`, `RESOURCE_LIMIT`, `INFRASTRUCTURE_FAILURE`. Exact academic interpretations require approved policy. |
| `passed_tests`, `total_tests` | Counts for verified academic outcomes; unknown infrastructure results use null, not invented zero counts. Validate suite membership/completeness and counts against the manifest. |
| `claimed_max_points`, `claimed_awarded_points` | Signed claims only, using section C's exact decimal format; unknown awards are null. Trusted finalization derives authoritative points and rejects inconsistent claims. |
| `completed_at`, `issued_at`, `expires_at` | Issuer-claimed times; expiry is nullable under an explicit policy. An issue time is not independently trusted proof of when signing occurred. |
| `supersedes_receipt_id`, `revocation_reference`, `correction_reason_code` | Present but nullable references; non-null values require authorized correction/revocation semantics. No free-form academic override. |

`received_at` is assigned by CodeMentor at authenticated intake and stored in the verification/audit record; an issuer cannot authoritatively choose it. It is not part of the issuer payload or its digest. Record verification time separately.

All non-receipt manifest digests referenced above use the typed artifact profile in C.1. For scalar digest fields, the approved receipt schema and frozen manifest registry must supply the expected artifact type/schema/profile tuple; the receiver must not guess it from stored bytes or accept a caller-selected interpretation. `source_sha256` remains the raw source-byte digest defined in C; it is not a manifest digest. Collection/comparison root references must resolve through H.1 and authenticate their respective producer; a signed root reference alone does not establish availability, completeness or producer independence.

An authenticated issuer's claims remain distinct from independently established facts: CodeMentor resolves ownership, designated source, policy and current generation from its records; a qualified independent observer establishes closure. Cryptography authenticates claims, not their truth. Compromise of the approved collector/comparator can still fabricate authentic evidence and must be addressed in the grading TCB review.

Hidden expected outputs remain outside compilers, students, generic workers and execution guests. The separately protected intended M2 comparator receives bounded, authenticated collection evidence and protected expected-output references. Neither receipts nor student-visible projections may contain hidden inputs/outputs, credentials, private diagnostics or provider tokens. Signed data is readable data, not encryption. Only a separately approved public projection may reach students.

## C. Canonical representation and cryptographic integrity

**PROPOSED — NOT IMPLEMENTED.** Candidate canonical profile C1 is deliberately restrictive. It requires published conformance vectors before implementation approval; no serializer/library is qualified by this document.

1. Use strict UTF-8 without BOM. Reject invalid encoding, duplicate object keys, unknown fields, unsupported versions, excessive nesting/size and malformed JSON before trusted processing. Bounds must be specified before implementation; no unbounded parser path is permitted.
2. All v1 payload strings are restricted ASCII protocol identifiers, enums, timestamps, digests or numeric strings. UUIDs use lowercase canonical hyphenated form. Digests use exactly 64 lowercase hexadecimal characters. Other identifiers use a documented case-sensitive registry grammar; no case folding or silent rewriting occurs. Human names, arbitrary Unicode and free-form diagnostics stay outside the payload.
3. Receipt Unicode normalization is therefore unnecessary and forbidden as a repair step. Source may contain Unicode: hash the exact validated immutable source text encoded as UTF-8, not raw JSON transport bytes, rendered editor text or normalized text. Preserve BOM if present in source, CR/LF distinctions, spaces, tabs and terminal newlines. The compiler's delivered source artifact must match that digest. Reject unsupported source encoding rather than guessing.
4. Every schema field is present. Optional values use explicit JSON null; omission is invalid. Arrays retain schema-defined order; manifest item/case arrays use stable IDs/positions and reject duplicates. Object keys are serialized recursively in ascending ASCII order. Emit no insignificant whitespace and no trailing newline. Use minimal JSON escaping: quotation mark/backslash when needed, with no alternate Unicode escapes for printable ASCII.
5. JSON numbers are nonnegative decimal integers in schema-specific ranges within the exact-integer range `0..9007199254740991`; reject exponent notation, signs, negative zero, fractional values and leading zeros. Counts/generations additionally satisfy approved manifest bounds. Marks are decimal strings with exactly four fractional digits and canonical nonnegative integer parts, matching the current grade precision; they are never binary floating-point authority. A future precision change requires a new contract/policy version.
6. Times use exactly `YYYY-MM-DDTHH:mm:ssZ`, validated UTC Gregorian dates, no offsets/fractions/leap-second representation. Issuers produce this precision under the contract; receivers reject other spellings rather than normalizing them. Nullable time fields remain explicit null.
7. Serialize the parsed payload with these rules and require exact byte equality with its received payload representation. The entire envelope also uses canonical key ordering/encoding and exact field set. Reject alternative whitespace, key orders, escapes or numeric spellings; never accept them and then silently issue another hash.
8. Compute SHA-256 of canonical payload bytes. `payload_sha256` is its lowercase hexadecimal encoding. The digest field and signature are outside the hashed payload, avoiding self-reference. They are not independent trusted claims.
9. Candidate signing profile S1 is Ed25519 only, subject to explicit cryptographic review. Sign the bytes `ASCII("CodeMentor.AssessmentGrade.v1\n") || raw_32_byte_payload_digest`. Encode the signature in canonical unpadded base64url. Domain separation, audience, issuer, key and algorithm bindings prevent cross-protocol/environment substitution. The issuer/key/algorithm fields are inside the signed payload.
10. The verifier uses its trusted registry to authorize issuer/key/algorithm, recomputes the digest, verifies the signature, and validates all semantic bindings and policy epochs. Reject `none`, unexpected algorithms, unknown key IDs, noncanonical encodings and algorithm/key mismatch. Never fetch keys from receipt-supplied URLs or trust an arbitrary embedded public key.

Hashes alone do not prove origin or completeness. Authenticated transport protects the delivery channel but does not replace message authentication. Canonicalization plus strict rejection makes each accepted v1 payload have one byte representation; issuer/receipt identity constraints additionally prevent alternate receipts for a duplicate semantic event from becoming duplicate grades.

Backward compatibility is explicit: each supported version has a frozen verifier/profile and acceptance window. Unknown versions fail closed. Do not coerce older receipts into v1 or downgrade on verification failure. Cross-version semantic replay detection must use the trusted operation identity, not payload digest alone.

### C.1 F01 — Canonical non-receipt artifacts

**PROPOSED — NOT IMPLEMENTED.** Candidate profile `cm.artifact-canonical.v1` applies to each artifact type below, not just the grading receipt. A canonical artifact is an object with exactly `artifact_type`, `schema_version`, `canonicalization_profile` and `payload`. The type-specific schema fixes the complete payload field set and reference types; those schemas and conformance vectors require approval before implementation. Do not hash arbitrary JSON and infer its meaning from a filename.

| Exact `artifact_type` tag | Required identity/content and deterministic array rules |
| --- | --- |
| `assessment-manifest` | Immutable assessment/version, item identities/points and exercise/suite bindings; items sorted by numeric position then canonical item ID; duplicate IDs or positions rejected |
| `attempt-manifest` | Student/attempt, submitted revision and every assigned item, explicit unanswered decisions and exact designated snapshots/source digests; items in the assessment's declared order, rejecting duplicates/missing items |
| `test-suite-manifest` | Suite/version, case identities, input/expected-output object references and grading semantics; cases sorted by numeric position then case ID, rejecting duplicate IDs/positions; restricted to authorized grading authorities |
| `grading-policy` | Versioned weights, academic outcome rules, bounds and rounding; set-valued lists sorted by canonical ID with duplicates rejected; semantically ordered rule sequences preserve declared order |
| `execution-policy` | Versioned limits and execution/transfer rules; resource records sorted by resource kind; ordered arguments/actions retain their exact order; duplicate named resources rejected |
| `compiler-provenance` | Compiler artifact identities/digests, version and configuration/build references; artifact entries sorted by logical role then ID; ordered compiler arguments preserved |
| `runtime-provenance` | Runtime artifact identities/digests, version and configuration references; artifact entries sorted by logical role then ID; ordered startup arguments preserved |
| `collection-evidence-manifest` | Attempt/operation/environment generations, suite/source bindings and bounded case/stream objects; cases sorted by suite position then case ID, streams by canonical stream kind; duplicate case/stream identities rejected |
| `comparison-evidence-manifest` | Approved comparator/policy, exact collection and suite roots, case outcomes and aggregate claims; cases in suite order; duplicate, missing or foreign case IDs rejected |
| `closure-evidence-manifest` | Independent observer, exact operation/environment generations, observation epoch and host/resource/storage facts; environment/resource entries sorted by kind then stable identity/generation; duplicates rejected |

All ten types use the following exact rules:

1. `canonicalization_profile` is exactly `cm.artifact-canonical.v1`; `schema_version` is the registered type-specific version. Both are part of canonical bytes. Unknown type/profile/schema combinations are rejected; there is no automatic fallback or conversion under the same digest.
2. Use strict UTF-8 JSON without BOM or terminal newline, recursive ascending ASCII object-key order, minimal escaping and no insignificant whitespace. Reject duplicate/unknown keys. Every declared field is present; optional values are explicit null. Apply C's canonical UUID/digest, unsigned exact-integer, four-decimal mark-string and UTC whole-second timestamp rules wherever those types occur.
3. Metadata strings use schema-restricted, case-sensitive ASCII identifiers/enums, with no normalization or repair. Human Unicode content, source, test data and outputs are referenced as typed leaf objects of exact bytes, not normalized metadata text. No NFC/NFD conversion, whitespace trimming, newline conversion or case folding is permitted for those objects. A future schema allowing Unicode metadata must define a new reviewed normalization/serialization profile.
4. Sorting applies only to arrays declared set-like in the table/schema; it does not reorder commands, rules or other semantic sequences. Reject duplicates before serialization. Preserve an explicit empty array rather than replacing it with null. Two artifacts with different ordered sequences, blob bytes, omitted fields or versions are not equivalent. Even when two artifacts appear logically similar, only their defined schema/profile can establish accepted equivalence.
5. Let `B` be the exact canonical UTF-8 bytes of the four-field artifact object. Its digest is `lowercase_hex(SHA-256(ASCII("CodeMentor.Artifact.v1\n") || ASCII(artifact_type) || 0x00 || B))`. Here `\n` denotes one LF byte and `0x00` one delimiter byte; type tags cannot contain NUL. Binding the type both in the domain and canonical object prevents cross-type substitution. No digest or signature of an artifact is included in its own hashed object.
6. Raw leaf objects use `lowercase_hex(SHA-256(exact_leaf_bytes))`; their signed/hashed descriptor identifies object kind, byte length, encoding/media type and digest. These raw hashes and upstream artifact/image hashes are distinct from the domain-separated manifest digest. External provenance digests retain their declared algorithm/format; never silently reinterpret them as this profile. A reference is a typed tuple `(artifact_type, schema_version, canonicalization_profile, digest)`, not an untyped hash.
7. An independent verifier obtains the expected tuple from an approved manifest or authenticated claim, retrieves the exact object, parses with the declared bounded schema, reproduces array/field/number/time rules, requires byte equality to the canonical encoding, and independently recomputes the domain-separated digest. It then validates reference bindings and producer authority; accepting a producer-supplied digest without recomputation is insufficient.

Artifact identity is not artifact authenticity. An assessment/policy/provenance root needs approved maintainer/control-plane authorization; collection roots need the protected collector's authenticated attestation; comparison roots need the approved comparator's; closure roots need the independent observer's. One producer cannot self-authorize another role's facts.

For a candidate independent artifact attestation, use a C1-canonical payload with exact fields `schema_version` (`cm.artifact-attestation.v1`), `audience`, `issuer_id`, `key_id`, `signature_algorithm`, `attestation_id`, `artifact_type`, `artifact_schema_version`, `canonicalization_profile`, `artifact_digest`, `attempt_manifest_sha256`, `grading_operation_id`, `generation`, `environment_id`, `environment_creation_generation`, `observation_epoch`, `issued_at` and `expires_at`. The type-specific attestation schema requires explicit null for inapplicable bindings. Sign `ASCII("CodeMentor.ArtifactAttestation.v1\n") || raw_32_byte_SHA-256(canonical_attestation_payload)`, with an envelope/digest/signature using C's C1/S1 rules. This is a separate signature domain from receipt S1; all other D key/issuer lifecycle rules apply. Exact schemas, nullability and vectors remain **REQUIRES VALIDATION** and require GTR-D03 review, not an implemented signature capability.

## D. Issuer and signing-key lifecycle

**PROPOSED — NOT IMPLEMENTED.**

| Responsibility | Grading issuer/provider | CodeMentor trusted control plane |
| --- | --- | --- |
| Registration | Supply verified organizational/service identity, intended scope and provenance | Approve issuer, environment/audience, assessments, policies and algorithms; record approval authority |
| Key creation/storage | Generate approved keys in protected signing infrastructure; prevent access by students, guests and generic execution workers | Receive/verify public-key ownership and fingerprint out of band; keep trust registry protected; never require provider private keys |
| Signing | Sign only complete, policy-authorized comparison evidence | Independently validate scope, bindings and current authorization; reject otherwise |
| Rotation | Publish authenticated replacement-key evidence and retirement schedule | Authorize activation/retirement windows, preserve historical public keys and policy versions |
| Revocation | Promptly notify suspected compromise through an authenticated independent channel | Freeze/quarantine affected intake, record effective cutoff/scope/reason and trigger review |
| Audit | Retain signing-access and evidence-production history | Retain registry approvals, key fingerprints, verification decisions and investigation outcomes |

Retirement after routine rotation differs from compromise revocation. Historical verification must retain the exact key, verifier policy and trust decision used. A revoked key's newly received receipt is rejected/quarantined by default, even if its claimed `issued_at` predates revocation: a stolen key can backdate signatures. Accepting pre-cutoff evidence requires separately approved independent time/receipt anchoring, not issuer time alone.

Compromise handling must identify affected receipts/grades, preserve evidence, restrict release, notify the authorized reviewer and append correction/dispute decisions. Do not erase old grades or automatically assign zero. Whether previously released grades remain authoritative pending review is an owner decision.

Expiry/skew/maximum-age values require owner/security approval and validated clocks; no durations are invented here. If expiry is used, delayed authentic evidence may require authenticated reissuance or manual review, not silent acceptance. Ordinary expiry after a valid finalized decision does not retroactively remove that historical grade. Every key-policy change has actor, reason, effective time, authorization reference and monotonically advancing policy epoch.

## E. Attempt and submission binding

**PROPOSED — NOT IMPLEMENTED.** At academic submission, freeze a complete manifest from database-authorized records: student, assessment/version, items, unanswered decisions, designated snapshot IDs/revisions/hashes, suite/policy/artifact digests and submitted revision. This is distinct from today's snapshot IDs and editor revision; no existing manifest is claimed.

| Situation | Required disposition |
| --- | --- |
| Identical issuer/receipt ID and identical canonical payload | Return the previously recorded disposition; create no second grade/event |
| Same issuer/receipt ID, different payload/digest | Integrity incident; quarantine, audit and reject conflicting delivery |
| New receipt ID repeating an already accepted operation/item result | Semantic deduplication; do not create another authoritative outcome |
| Different student/attempt/assessment version/item/source | Reject binding; do not attach to a superficially matching exercise |
| Receipt for old/superseded generation | Record stale delivery separately; reject/quarantine for finalization |
| Two valid conflicting outcomes for one current grading unit | Quarantine both/conflict; authorized review, not arrival-order selection |
| Delayed valid receipt for still-current operation | Process through normal verification, expiry, completeness and closure checks |
| Receipt after a retake | Resolve its original attempt only; it cannot finalize the new attempt |

Conceptual constraints include unique `(issuer_id, receipt_id)`, receipt-to-manifest foreign-key relationships, unique accepted result per operation/generation/item, unique grade revision per attempt and unique downstream event identity. Preserve receipt history separately from whichever result is accepted. The present one-row-per-submission evidence table is not a replay-resistant ingestion ledger or correction model.

Separate bounded unauthenticated staging from accepted evidence. Expensive signature checks may occur outside the database transaction, but only a dedicated verifier can record an accepted decision. Required artifact retrieval, producer authentication and completeness verification follow C.1/H.1; missing or corrupt bundles cannot produce accepted grading evidence. At commit, lock the operation/attempt and recheck generation, manifest digest, authorization/key-policy epoch and prior disposition. If policy changed while verification ran, reverify; never trust a caller-supplied `verified=true` flag. Receipts can arrive in parallel; only one conditional accepted outcome/grade revision may commit.

Freeze operations before dispatch; carry generation/fencing tokens through durable dispatch, collection, receipts and finalization. Expired workers cannot update newer generations. Editor revisions, lease expiry timestamps and provider status are not substitutes for fencing.

## F. Independent closure verification

**PROPOSED — NOT IMPLEMENTED.**

| Milestone | What it establishes | What it does not establish |
| --- | --- | --- |
| Execution completion | Claimed terminal program outcome | Environment destruction, safe resource release or valid grade |
| Receipt authenticity | Approved issuer signed the bound payload | Correct execution/comparison or independent closure |
| Evidence completeness | All required identified item/case evidence is present | Safe termination or final academic authority |
| Grading finalization | Trusted policy derived an auditable grade | Permission to release if closure remains unresolved |
| Independent closure | Qualified outside observations establish environment/resource closure | Comparison correctness or an academic verdict |

Closure requires an observer independent of both guest and execution worker, stable environment identity/creation generation, and observations obtained outside the guest. It must establish termination, host resource reconciliation and temporary storage/artifact inaccessibility with protection against residual-data reuse. Bind the closure decision to the same operation, manifest, environment generation and observation epoch. Candidate v1's receipt payload does not contain closure proof; resolve the separate closure manifest/attestation through the trusted operation registry and C.1/H.1. A comparison signature cannot substitute for the independent observer. Retained protected audit evidence outside the disposable environment is distinct from execution-resident temporary data; closure must not delete required evidence bundles or leave them accessible to another execution guest.

Guest exit, worker disappearance, provider status, HTTP timeout or lease expiration alone is insufficient. Unknown environments remain quarantined; reservations remain charged. No successor grading generation can start until G.3's closure-or-never-accepted/nonallocated gate passes, even if spare capacity exists. Do not schedule reuse or replacement execution that exceeds reserved capacity. Release capacity only once after independently supported closure and resource-record reconciliation. Storage failure or observer failure blocks closure and public release, even if grading is mathematically complete.

Observer technology, hypervisor/guest qualification, storage-sanitization mechanism and evidence freshness remain **REQUIRES VALIDATION** and/or **OWNER DECISION REQUIRED**. No runtime is selected or declared safe. If no execution environment was ever created (for example an approved all-unanswered completion), record a trusted no-dispatch/no-allocation decision; do not fabricate a termination receipt.

## G. Recovery architecture

**PROPOSED — NOT IMPLEMENTED.** Recovery states belong to separate durable grading-operation records; they are not additions silently supported by today's attempt CHECK constraints. Academic attempts remain frozen during technical recovery.

| Proposed state | Meaning and allowed progression |
| --- | --- |
| `PENDING_DISPATCH` | Manifest/policy and capacity reservation committed; durable dispatch event exists. A successor generation may enter this state only after G.3 passes, and may enter `DISPATCHING` only through rechecked authorized admission. |
| `DISPATCHING` | Current fenced worker is attempting the approved provider operation. Definitive acceptance leads to `AWAITING_EVIDENCE`; uncertain acceptance leads to `ACCEPTANCE_UNKNOWN`. |
| `AWAITING_EVIDENCE` | Provider accepted or evidence is expected; verified complete comparison evidence leads to `VERIFIED`. Missing data stays pending; invalid data goes to rejection/review. |
| `VERIFIED` | Required grading evidence verified for the current generation; finalization waits for release/closure prerequisites. This is not student-visible completion. |
| `FINALIZED` | Atomic grade/audit/release decision committed after all required checks; downstream delivery may replay idempotently. |
| `ACCEPTANCE_UNKNOWN` | Acceptance may have occurred; no blind redispatch. Enter `RECONCILIATION_REQUIRED`. |
| `RECONCILIATION_REQUIRED` | Independently reconcile operation/environment identities and provider acceptance; recover waiting state or require review. A negative/unreachable provider response alone does not prove no environment exists. |
| `RETRY_WAIT` | G.3's independently supported closure-or-nonacceptance/nonallocation decision recorded; bounded backoff before a new generation, with the gate rechecked atomically at generation creation and dispatch. Time/backoff alone never grants retry authority. |
| `REJECTED_EVIDENCE` | Invalid/stale/expired evidence retained with reason; cannot finalize. Authenticated replacement evidence or authorized review is required. |
| `REVIEW_REQUIRED` | Retry exhaustion, conflicting receipts, key incident, closure/storage failure or unreconciled work requires an authorized decision. |
| `FAILED_TERMINAL` | Technical grading cannot finish under approved policy. No academic score is invented; closure/quarantine obligations can remain open. |

The state table is a proposed transition contract, not a command to dispatch work. Maintain a separate closure state (`NOT_ALLOCATED`, `OPEN`, `CLOSURE_PENDING`, `CLOSED`, `QUARANTINED`) so a terminal technical error cannot falsely imply closure.

### G.1 Durable dispatch and leases

Commit manifest, operation generation, reservation and uniquely keyed outbox event atomically. An independently authorized execution dispatcher/worker (K.1), distinct from the coordinator and grader, claims only approved events with leases and fencing generations. Creating a successor generation or dispatchable outbox event requires G.3; a dispatcher cannot approve its own retry. Use stable provider idempotency keys bound to the operation. Do not infer exactly-once execution from a local transaction: the external acceptance boundary remains uncertain after a crash.

If the provider lacks trustworthy idempotent acceptance/lookup, automatic redispatch after uncertainty is disallowed. A callback-before-acknowledgment can reconcile acceptance only after authentication and exact operation binding. Workers write only with the current fencing generation. Expiring a lease revokes worker authority, not the underlying environment's existence.

### G.2 Failure handling

| Failure | Recovery requirement |
| --- | --- |
| Provider timeout/lost response | Persist `ACCEPTANCE_UNKNOWN`; preserve reservation and correlate externally; no new academic attempt or automatic duplicate execution |
| Crash before network send | Require G.3's trusted proof of both nonacceptance and no allocation before a successor; an absent local send/token record is insufficient |
| Crash after acceptance/before recording token | Reconcile with stable operation identity; never rely on an absent local token as proof of rejection |
| Duplicate callback | Return recorded disposition under receipt/semantic unique keys; no duplicate finalization |
| Delayed receipt | Validate current eligibility, generation, key/expiry policy and manifest; stale evidence cannot promote older work |
| Invalid/expired receipt | Preserve rejected artifact and reason, keep marks null; review or approved reissuance |
| Retryable confirmed infrastructure error | Enter `RETRY_WAIT` only after G.3; bounded exponential backoff/jitter and budgets do not waive independently verified closure or nonallocation; values require explicit policy approval |
| Retry exhaustion/permanent failure | `REVIEW_REQUIRED` or `FAILED_TERMINAL`; show technical unavailability, not zero |
| Finalization crash | Replay conditional transaction; either grade/audit/release/outbox committed once or no grade committed |
| Observer/storage failure | Quarantine and keep reservations; do not treat technical grading termination as safe closure |

Manual resolution records reviewer identity, authority, reason, evidence, prior/new state and generation. It cannot bypass authenticity or closure by toggling a boolean. An exceptional academic correction is a distinct audited policy path, not a forged grading receipt. Technical retries use the same frozen source/attempt; a student retake creates a new academic attempt under section I.

Recovery must not call `reconcileSubmission`, `practice_begin_submission`, `practice_claim_jobs`, the retained Judge0 client, or `private.execution_jobs`. Any future assessment execution integration requires separate authorization and boundary qualification; this design does not enable one.

### G.3 F04 — Closure gate before any successor generation

**PROPOSED — NOT IMPLEMENTED.** Before creating/activating a successor grading generation or issuing its dispatchable outbox event, require one of exactly two trusted dispositions for the previous generation:

1. **Independently verified closure:** C.1/H.1-verified observer evidence establishes closure of every environment/resource allocation for that operation/generation, temporary-storage inaccessibility/non-reuse, and resource-record reconciliation; or
2. **Never accepted and never allocated:** authenticated, independently checked control/provider-allocation records establish both that the previous operation was never accepted and that no execution environment was allocated. A provider error/not-found response, guest claim, absent local token or missing worker acknowledgment alone does not establish this.

Both dispositions must cover outstanding dispatch/creation requests: revoke old dispatch authority and establish that no delayed request can allocate a new environment for the closed/nonallocated generation. Closing one known VM is insufficient if acceptance or additional allocations remain unknown. If the provider/control-plane protocol cannot establish this, the generation remains unresolved; do not infer safety from idempotency claims or extra capacity.

The coordinator requests admission but does not certify closure. A trusted admission transaction locks the previous/current generation and reservation records, verifies current observer/nonallocation decisions and their artifact availability/policy epochs, and records the qualifying evidence before allocating the next generation and its reservation/outbox event. Concurrent coordinators cannot issue two successors. The dispatcher rechecks the committed authorization/fence before sending; changed/revoked gate evidence blocks dispatch and requires review. Old resources are released only once under the existing closure/reconciliation rule, never because a retry was requested.

| Event | Interaction with the gate |
| --- | --- |
| Acceptance uncertainty or crash after send | Keep `ACCEPTANCE_UNKNOWN`/`RECONCILIATION_REQUIRED`, quarantine and reservations; only observation/reconciliation may proceed, not redispatch |
| Worker crash or expired lease | Revoke stale worker authority; neither proves termination/nonallocation or permits a new generation |
| Delayed callback | Authenticate and bind it to its original generation; comparison evidence alone cannot close that generation or authorize a successor |
| Duplicate callback/closure delivery | Idempotent record of the same evidence; no extra retry permit, reservation release or generation |
| Stale generation | Cannot mutate/finalize a newer operation; qualified observer evidence can still resolve its own old generation through the trusted closure path |
| Backoff/deadline elapsed | No permission change: begin a successor only if the gate still passes and admission budgets allow it |
| Retry exhaustion or failed closure | `REVIEW_REQUIRED`/`FAILED_TERMINAL` as appropriate; unresolved execution remains quarantined/reserved, marks unavailable |
| Evidence retrieval/verification retry | Re-reading the same immutable bundle or reprocessing the same callback is not a new execution generation and grants no dispatch authority |

An administrator may obtain/review qualifying evidence or resolve the academic disposition under approved policy; administrative approval alone cannot waive this gate or assert unsupported closure. Uncertainty never becomes academic failure/zero. Student retakes remain the separate unresolved GTR-D06 policy: they cannot be used to disguise a technical retry, release old reservations or reuse unresolved resources; any permitted new academic attempt needs its own admission and isolation.

## H. Evidence, grade and audit history

**PROPOSED — NOT IMPLEMENTED.** Record labels below are conceptual and require separately reviewed schema/permission design.

| Record responsibility | Immutable content / conceptual uniqueness |
| --- | --- |
| Original receipt | Exact envelope bytes/digest, authenticated transport principal, issuer/receipt ID and server receive time; unique issuer/receipt ID, with conflicting delivery recorded separately |
| Verification decision | Accepted/rejected reason codes, signature/key fingerprint, policy versions/epoch, binding checks, verifier identity and time; decisions append, never erase original receipt |
| Closure decision | Independent observer evidence references, environment/generation, resource/storage observations and decision epoch; superseding observations retain previous decisions |
| Operation history | Manifest, academic attempt, operation/generation, lease/fence events, reservation and dispatch/recovery transitions |
| Finalized grade | Attempt/item grade revision, frozen policy, derived marks, accepted evidence/closure IDs, finalizer identity/time and audit event |
| Correction/supersession | New grade revision referencing the old grade, reason and approval; unique revision ordering under attempt lock |
| Competency delivery | Durable event keyed by grade revision/purpose; separate eligibility/scoring versions and delivery status |

Retain private originals and bounded rejection evidence under an approved retention/access policy. Protect audit stores against ordinary application/worker mutation; database-owner/host compromise remains a TCB risk, not solved by a hash chain or immutability trigger alone. Logs must redact keys, tokens, source and hidden test material; record protected references and reason codes instead.

Finalization requires an owned frozen attempt, complete accepted evidence for designated answers, approved unanswered decisions, current generation/policy, derived consistent marks, and independent closure/no-allocation evidence. Every required bundle must have been retrieved and verified under H.1 and remain pinned/retrievable under its approved evidence hold; cached receipt validity cannot waive a missing/corrupt bundle. Commit the grade revision, audit trail, authorized release selection and downstream event atomically. A database rollback must not publish an event or public grade. Later delivery failures replay the outbox, not grade calculation.

The public result projection must check explicit release eligibility and current authorized grade selection, not merely an issuer status or today's `completed` flag. Original receipts, hidden diagnostics and internal errors stay private. If comparison is complete but closure uncertain, hold public grading results, quarantine the environment and retain capacity.

Today's completed rows cannot be updated by the existing history guard. A future correction must append a separate grade revision/selection history and preserve original attempt/item marks as historical records, with a reviewed projection strategy. Do not weaken completed-history triggers to make regrading convenient.

### H.1 F02 — Protected evidence bundle storage and retrieval

**PROPOSED — NOT IMPLEMENTED.** No evidence store, object-storage product, retrieval API or durability guarantee is implemented or selected. Candidate design uses protected content-addressed objects, or an equivalently immutable version-bound store. Knowing a digest is never authorization to retrieve an object.

**Organization and publication:** Each collection/comparison/closure bundle has a C.1 canonical root manifest. It enumerates required case/environment/resource records and typed child descriptors containing digest, exact byte length, encoding/media type and logical purpose. Case evidence is keyed to approved suite case IDs/order, never inferred from a total count. Leaves contain exact bounded output/diagnostic/observation bytes. Manifests record truncation, collection failures and explicitly unexecuted cases; an approved terminal-outcome policy must account for each case. Truncated/absent output must not masquerade as a complete passing comparison.

Publish objects append-only: write to bounded untrusted staging, validate object bytes, seal the complete manifest/leaf set at immutable digest/version keys, then issue producer attestations and authorized references. Changed bytes produce a new identity and attestation; never overwrite an old reference. A mutable lookup index may locate an object but cannot replace its expected type/profile/digest/version. Physical encryption/re-encryption may change storage ciphertext; verification hashes the exact defined plaintext artifact/leaf bytes, not an unspecified encrypted representation.

**Authentication and access:** Collection roots require the independently protected collector's attestation; comparison roots require the approved comparator's; closure roots require the independent observer's. Use C.1 artifact-attestation binding and D issuer/key policy, plus expected operation/source/suite/environment bindings. A grading receipt signing a collection digest does not authenticate the collector, and a comparator signing a closure digest does not establish observer independence. Registered identities may access only their assigned attempt/cases and purposes (K.1). Retrieval resolves trusted store namespaces, not arbitrary receipt-supplied URLs, paths or credentials; transport authentication does not replace object verification.

The verifier must:

1. Derive the required typed reference from a verified receipt/attestation or approved immutable manifest; authorize the requesting identity, attempt, generation and purpose.
2. Retrieve the complete root at an immutable object version; enforce size/depth/byte budgets, C.1 encoding and domain-separated digest reproduction.
3. Authenticate the correct producer and authorization epoch; independently retrieve comparison and closure evidence rather than trusting another producer's assertion that it exists.
4. Walk every required child descriptor, retrieve exact bytes, verify lengths/raw digests or typed child-manifest digests, and reject malformed, duplicate, unexpected, cross-case/cross-generation or missing required entries. Require equality to the frozen manifest's case/resource inventory and approved terminal-outcome rules, not merely matching counts.
5. Check source/suite/policy/provenance and environment-generation bindings, evidence freshness and producer independence. Pin the exact object versions and retention hold used by the verification/finalization decision; recheck authorization/generation/policy epochs at commit.
6. Append a verification/access audit recording principal, purpose, operation, typed digests/versions, outcome, reason codes, policy epoch and trusted time. Do not log hidden bytes, source, tokens, keys or public download links.

**Failure behavior:** Unavailable, corrupt, noncanonical, unauthenticated, incomplete or unauthorized evidence cannot qualify for verification/finalization/public release or competency eligibility. Record a technical/rejected-evidence reason, retain authentic receipt and available evidence, retry bounded retrieval where appropriate or enter reconciliation/review. Never substitute another bundle, claim closure from a missing object, redispatch execution to repair availability without G.3, or award zero. A digest alone proves neither existence, completeness nor authenticity.

**Retention/deletion:** GTR-D10 must approve retention duration, redundancy/recoverability, encryption/access, incident response and legal/audit holds before implementation. Hold required evidence through finalization and the approved correction/appeal window; reject new finalization/regrading if required evidence is no longer available. Deletion is separately authorized, recorded with tombstones/reasons, and must not silently remove live references or evidence under hold. Temporary execution-storage destruction is separate from retention of protected audit bundles outside the execution environment. Post-finalization loss/corruption is a provenance incident requiring review; preserve the grade/history and prior verification decision, disclose re-verification limits, and do not silently rewrite a score or assert continued retrievability.

**Student boundary:** Students see only the approved released grade/progress projection. Raw bundles, signed private receipts, hidden expected outputs/test data, provider tokens and internal diagnostics are not student downloads. Guest/worker access to an input needed for execution is not permission to read the protected suite/expected-output manifests. Independent closure/comparison retrieval and restricted evidence access require separate workload identities and auditable authorization, not a shared public object namespace.

## I. Academic result policy

**OWNER DECISION REQUIRED** for the policies below. Recommended directions are proposals, not approval.

| Situation | Current fact or proposed safe treatment | Unresolved decision |
| --- | --- | --- |
| All-unanswered submission | Current RPC completes at zero without execution. Future design records explicit nonparticipation and trusted no-allocation evidence. | Retain this academic rule? Is it eligible competency evidence? |
| Included answer awaiting evidence | Current marks remain null. Preserve pending/technical-unavailable display. | Student-facing wait/review policy and notification expectations |
| Infrastructure failure | Never convert unknown/failed grading into academic zero. | Retry budget, escalation and administrative disposition |
| Invalid/conflicting receipt | No release; quarantine evidence and audit conflict. | Review authority and resolution/appeal process |
| Retake while grading unresolved | Current submitted attempt blocks a retake. Do not reopen frozen answers. | Whether/how to permit a new attempt while old work remains quarantined/reserved |
| Technical retry | Same academic attempt/source, new fenced operation as necessary. | Allowed triggers, cost/admission limits and cancellation semantics |
| Completed-result correction | Append a grade revision and audit; never erase original result. | Authorized reviewer(s), approval requirements and student notification |
| Regrading under a new policy | New explicit grade revision with new policy/provenance. | Which policy applies and which revision controls public results/competency |
| New published assessment version | Existing attempts retain original item/source/test/policy manifest. | Retake availability across versions and best-score presentation |
| Compromised key/issuer | Preserve history and flag affected evidence; no automatic zero or deletion. | Whether release is suspended and how affected grades are resolved |

An authenticated terminal academic error (for example a compile failure) can receive the approved rubric outcome only after its provenance is verified; transport/storage/provider failures are not that outcome. Point precision/rounding and partial-credit rules must be versioned and approved. A score supplied by a provider is never the final authority.

## J. Competency evidence eligibility

**PROPOSED — NOT IMPLEMENTED.** Existing lesson progress and assessment percentages are not a competency engine. The proposed [architecture model](ARCHITECTURE.md#deterministic-competency-model-v1-proposed) remains a proposal; this document adds trust prerequisites, not new scoring weights or scientific validity claims.

| Evidence class | Candidate eligibility rule |
| --- | --- |
| Authenticated assessment result | May qualify only after exact binding, accepted verification, complete finalized grade, independent closure and authorized release |
| Unverified/invalid/conflicting receipt | Ineligible, regardless of plausible marks or nonempty reference |
| Pending/infrastructure-failed attempt | Ineligible; absence is not zero or demonstrated concept failure |
| Legacy Practice Lab result | Ineligible by default until separately qualified; `completed`/provider verdict alone is insufficient |
| Ungraded Practice submission/sample | Ineligible |
| Lesson completion | Participation/recommendation context, not demonstrated programming competency |
| Manual correction | Requires explicit correction authority, linked prior grade/evidence and approved eligibility policy; no untracked override |
| Unanswered zero | Requires explicit owner policy before treating it as concept-performance evidence |
| Insufficient evidence | Preserve null/insufficient or explicitly provisional state without mastery claims |

Persist independent versions for (1) receipt verification, (2) evidence eligibility and (3) competency scoring. Same inputs/versions must reproduce the same selected evidence and scores. Record the selected grade revision and provenance, not just a numeric percentage.

Deduplicate repeated callbacks and grade events by stable identity. Across retakes/repeated exercises, preserve the documented proposed one-selected-item-per-student/exercise-family/language rule unless explicitly revised. Select only after eligibility filtering using immutable acceptance/version identifiers, not callback arrival time. Corrections supersede the eligible grade revision for the original source; they do not create extra exercise coverage or a newer academic attempt.

Append new competency snapshots with full input references and versioned selection/rounding rules; preserve earlier snapshots and academic grades. Recalculation after correction or key incident is an auditable revision, not silent historical rewriting. New eligibility/scoring versions need explicit rollout and recalculation policy.

The existing proposed coverage threshold includes both Practice and assessment evidence. Excluding unqualified Practice results may make that threshold unattainable initially. **OWNER DECISION REQUIRED:** retain an insufficient-evidence state or explicitly revise the coverage policy. Never silently count legacy results or replace the missing channel with zero.

## K. Permission and trust boundaries

**PROPOSED — NOT IMPLEMENTED.** These logical authorities are not actual grants. Do not assume `service_role` is an appropriate grading identity or restore Practice privileges.

| Identity | Permitted responsibility | Minimum information/access | Authoritative record authority and prohibitions |
| --- | --- | --- | --- |
| Anonymous user | No private assessment/grading operations | Public information only | No record creation, modification, verification, grading, recovery or release authority |
| Authenticated student | Own assessment start/save/submit/read through validated RPCs; sanitized released results | Own permitted answers/catalog/history | Requests validated academic submission creation; no direct ownership/marks/evidence writes, verification, recovery, correction or Practice dispatch |
| Execution dispatcher/worker | Send only approved fenced operations; perform the scoped execution task; report bounded operational/collection claims | One operation's source/input artifacts, command/limits, IDs/fence and opaque suite/policy binding digests; no protected expected outputs or full secret-bearing suite manifest | Only scoped operational acknowledgments/staging through narrow interfaces; no accepted evidence, verification decision, marks, finalization, independent closure, public release or competency writes |
| Independently protected result collector | Obtain bounded execution output and bind collection evidence to the authorized attempt/environment | Assigned output streams, source/suite binding digests and execution identity; no expected-output store or comparator/observer private keys | Originate collection manifests/attestations only; cannot approve its own evidence, determine academic marks, finalize, certify closure or release results |
| Grading provider/issuer (approved comparator authority) | Produce scoped signed grading/comparison claims | Approved bounded collection evidence, policy and comparator-authorized expected outputs for assigned cases | Can originate its signed claims/attestations, not accept them on CodeMentor's behalf; no direct academic writes, finalization, independent closure certification, recovery override or release |
| Receipt ingestion service | Authenticate delivery identity, bound/parse intake, deduplicate raw deliveries and append audit | Raw envelope, transport identity and protected routing metadata; no expected-output store or signing private key | Append untrusted receipt/staging metadata only; cannot mark evidence verified, finalize, dispatch, alter grades/closure or generate competency evidence |
| Receipt verifier | Independently authenticate receipt/artifact producers, retrieve/verify H.1 evidence and check bindings | Protected receipts, registry public keys, approved manifests and required restricted bundle access for assigned attempts; no issuer private key | Append verification decisions through narrow fenced operations; no self-issued grading claims, frozen-answer changes, dispatch, arbitrary marks or public release |
| Recovery coordinator | Request scoped operation/outbox/lease/fence/reservation transitions and reconciliation under G.3 | Operation/manifest digests, admission/reservation metadata and verified closure/nonallocation decision references; no expected-output or private signing access | May append authorized operational history; cannot certify its own closure, approve receipts/marks, waive G.3, modify frozen source or finalize grades |
| Independent closure observer | Obtain outside observations and append authenticated closure/nonallocation evidence within its authorized scope | Environment/allocation/resource/storage identities and observation context; no academic rubric/expected outputs or issuer signing key | Originate observer attestations/observations only; no comparison verdict, marks, academic finalization, ownership changes, competency edits or public release |
| Trusted finalizer | Derive grade and authorized release selection atomically from verified evidence, policy and closure | Frozen weights/manifest, verified case aggregates, accepted verification/closure IDs and current generation; no issuer private key or unrestricted expected-output store | Narrow authority to append finalized grade/audit/release decisions; cannot forge source/evidence, alter original history, accept provider scores as authority or bypass missing bundles/closure |
| Public result-release component | Serve only the finalizer-authorized sanitized projection | Released grade selection and permitted student ownership context | No grading/evidence verification or mutation; cannot publish unreleased marks or expose private bundles |
| Administrative reviewer | Audited recovery/correction proposals within approved scope | Redacted case/history and explicitly approved additional evidence access as necessary | May append authorized review/correction decisions through reviewed policy; no silent edits, fabricated receipts, unsupported closure overrides or direct removal of immutable history |
| Competency snapshot generator | Derive versioned append-only snapshots from explicitly eligible released grade revisions | Eligible grade/evidence references, language/family mappings and approved versions; no source/hidden tests/signing keys | Append competency snapshots only; cannot change academic grades, invent evidence or include unqualified/unreleased results |
| Database owner/superuser | Necessary maintenance under operational controls | Privileged operational access subject to separate governance | Not technically confined by ordinary grants/RLS; compromise remains a system-wide TCB risk, not an independent grading approval identity |

Separate submission creation, receipt intake, verification, finalization, recovery, correction and competency authority even if a future deployment co-locates some processes. Reviewed identities and grants must enforce those distinctions. Control/collector/comparator/observer compromise must be analyzed independently; VM isolation alone does not prove grading correctness.

### K.1 F03 — Dispatcher independence and scoped credentials

**PROPOSED — NOT IMPLEMENTED.** The execution dispatcher/worker is explicitly separate from the grading provider/issuer, ingestion service, verifier, recovery coordinator, independent observer, finalizer, reviewer and competency generator. It must never authenticate or approve its own grading receipt, directly write marks, finalize an academic attempt, certify independent closure, release student-visible results or modify competency evidence/snapshots. Authenticating its own operational transport does not elevate its operational claims to trusted grading/closure facts.

Dispatch authorization is a scoped, generation-bound control-plane decision; the worker consumes it but cannot mint/rewrite it or choose a newer generation. Operational observations and any raw output it supplies remain untrusted until the separately protected collection/verification path qualifies them. The worker cannot read protected expected-output manifests, comparator secrets, verifier decisions as write targets or independent-observer credentials. Provider execution access is constrained to the approved operation; no browser-controlled override or legacy Practice authority is introduced.

`service_role`, another broad database key, or a process name is not an independent trust identity. Sharing an unrestricted credential across worker/verifier/observer makes their nominal separation ineffective. Require separately authenticated workload principals, restricted credential scopes/rotation, reviewed storage/database/network interfaces and denial tests so a compromised worker cannot impersonate those authorities. Co-location requires a separately justified isolation model; separate code modules alone are insufficient. No actual roles, credentials, grants or infrastructure are created or changed by this matrix.

**REQUIRES VALIDATION:** effective grants including PUBLIC/inheritance/default ACLs, service-role table mutation privileges, private schema exposure, SECURITY DEFINER owners/search paths, and all entry points. Require a trusted pre/post baseline before claiming permission preservation. Student ownership derives from verified session plus database identity, never client-supplied IDs. No permission changes are made here.

## L. Threat model and failure scenarios

**PROPOSED — NOT IMPLEMENTED.** Controls require separate implementation and adversarial validation.

| Threat/failure | Required control | Residual risk / evidence required |
| --- | --- | --- |
| Forged receipt | Approved issuer/key/algorithm, canonical signature and semantic verification | Compromised authorized issuer can still lie; TCB qualification required |
| Replayed receipt | Issuer/receipt uniqueness plus operation/item/generation deduplication | Cross-version semantic replay must also be tested |
| Cross-student receipt | Compare signed subject to trusted attempt ownership and manifest | Privileged record/identity compromise remains outside signature protection |
| Cross-attempt/retake receipt | Exact attempt/version/operation binding, never exercise-only lookup | Administrative reassignment bugs require negative tests |
| Modified source bytes | Hash exact frozen/delivered artifact and reject mismatch | Collector/compiler could process other bytes unless provenance is qualified |
| Modified test manifest | Approved suite digest/version, complete case identities and comparator scope | Approved but incorrect test content remains a curation risk |
| Compromised signing key | Revocation/quarantine, retained verification epochs, affected-grade review | Backdating cannot be resolved from issuer timestamps alone |
| Duplicate callbacks | Atomic unique constraints and idempotent disposition | External execution duplication is a separate provider/admission problem |
| Conflicting valid receipts | Conflict quarantine and authorized resolution; no arrival-order winner | Review abuse/error requires audit and approval policy |
| Stale worker | Generation checks on claims, writes and finalization | Provider may continue old work; closure/reservations remain independent |
| Worker crash | Durable outbox/state, replay-safe transactions and reconciliation | Crash across network boundary can leave unknown acceptance |
| Unknown provider acceptance | Stable operation identity, qualified lookup/idempotency; no blind retry | Unreconciled work may exhaust quarantined capacity |
| Incomplete closure | Independent observer evidence, storage/resource reconciliation, release hold | Observer/host compromise can falsify observations; separate trust review |
| Incorrect administrative correction | Append-only revisions, reason/evidence, authorization and optional dual approval | Human collusion remains; exact approval policy is unresolved |
| Premature result release | Explicit release gate checked by every public projection/export/event | Stale caches/background routes require end-to-end negative tests |
| Duplicate competency evidence | Grade-revision/event keys and deterministic family/language selection | Eligibility-policy errors can distort scores despite deduplication |
| Malformed receipt/parser abuse | Bounded strict parsing, canonical encoding and allowlisted key registry | Parser/library behavior needs conformance/fuzz validation |
| Hidden-output leakage | Private expected-output store and receipts/evidence; sanitized public whitelist | Untrusted output can encode secrets if execution/network boundaries fail |

## M. Implementation and validation roadmap

**PROPOSED — NOT IMPLEMENTED.** Each stage requires its own authorization. Entry/exit criteria are future acceptance requirements, not satisfied claims. No step may silently enable Practice or route assessments to Judge0.

| Stage | Entry conditions | Deliverables | Objective exit criteria |
| --- | --- | --- | --- |
| 1. Product-owner policy | This proposal reviewed; decisions below assigned | Signed/recorded acceptance, rejection or deferral for academic/recovery/release policies | No implementation-critical academic rule is silently assumed |
| 2. Receipt/key contract | Approved trust authorities and protocol review authorization | Frozen schema, C1/S1 decision, issuer registry/key lifecycle, canonical/rejection vectors | Independent review confirms no ambiguous accepted encoding, self-referential digest or unbound critical fields |
| 3. Permission/evidence model | Approved contract and separately authorized schema-design work | Reviewed migrations/rollback strategy, narrow authority matrix, append-only records and baseline plan | No generic worker/student can write authoritative evidence/marks; original history and suspension preserved by design |
| 4. Intake/verification | Approved model and implementation authorization | Bounded authenticated intake, verifier, immutable decisions and idempotency | Prepared cases reject forgery, wrong audience/source/attempt, conflicting IDs and unapproved keys without grade changes |
| 5. Fenced recovery | Provider contract/acceptance semantics established | Durable outbox, generations, bounded retries, unknown-work reconciliation and audit | Design/test cases show stale workers cannot update new generations and uncertainty cannot cause blind duplicate dispatch/release |
| 6. Independent closure | Separately qualified observation/execution-boundary proposal | Observer identity/protocol, environment generations, storage/resource proof and quarantine | Required outside observations establish closure; guest/provider status alone cannot pass |
| 7. Finalization/release | Verified evidence, closure and approved academic policy | Atomic grade revisions, release projection, correction audit and downstream outbox | Incomplete evidence/closure cannot release; duplicate finalization cannot produce a second grade/event |
| 8. Competency eligibility/scoring | Approved eligibility/coverage policy and qualified grade inputs | Separate policy versions, deterministic selection and append-only snapshots | Same inputs/versions reproduce results; insufficient evidence stays explicit; corrections/replays do not inflate coverage |
| 9. Isolated adversarial/concurrency validation | Explicit database/runtime authorization and proven isolated target | Reproducible transcripts, exact artifact hashes, effective privilege baselines, crash/race/negative tests | All required contract, ownership, revocation, concurrency, recovery and release criteria have actual evidence; unresolved failures block qualification |
| 10. Separate deployment approval | Independent review of completed evidence and operational readiness | Approved release/activation scope, monitoring, rollback/recovery and responsibility records | Owner separately authorizes deployment/activation; an isolated PASS alone is insufficient |

Stage ordering describes future design/development work, not permission to dispatch before closure exists. Stage 5 recovery implementation cannot activate a successor generation until stage 6's qualified closure/nonallocation evidence and G.3 gate are available. Stages 2–4 additionally require approved C.1 type-specific schemas/attestation vectors, H.1 retrieval/retention contracts and K.1 identity boundaries. Missing/corrupt bundle, worker-impersonation and unresolved-closure retry cases must fail before finalization/release or competency eligibility. These refinements fall within existing GTR-D03, GTR-D05, GTR-D09 and GTR-D10 decisions; their approval is not implied.

### M.1 Owner decision register

All rows are **OWNER DECISION REQUIRED** for this specification. Existing owner directions remain constraints; this document does not reopen or override them.

| ID | Required decision |
| --- | --- |
| GTR-D01 | Exact grading TCB identities: issuer, protected collector/comparator, verifier, finalizer and observer |
| GTR-D02 | Item receipt versus equivalent attempt envelope; manifest ownership and grading-unit completeness |
| GTR-D03 | Approval or revision of C1/S1, key custody, trust distribution and cryptographic implementation review |
| GTR-D04 | Key compromise/revocation cutoffs, expiry/skew/age and late-receipt policies |
| GTR-D05 | Technical retry limits/backoff/deadlines, unknown-work reconciliation and reservation/quarantine policy |
| GTR-D06 | Retakes while grading/closure remains unresolved; cross-version/best-result presentation |
| GTR-D07 | Unanswered-zero semantics and eligibility; verified academic errors versus infrastructure outcomes |
| GTR-D08 | Grade correction/regrading authority, approval requirements, appeals, notification and public grade selection |
| GTR-D09 | Independent closure evidence/freshness, storage non-reuse and no-allocation proof |
| GTR-D10 | Evidence/audit retention, access, incident response and monitoring ownership |
| GTR-D11 | Eligibility, coverage and scoring versions, especially when legacy Practice is excluded |
| GTR-D12 | Explicit implementation, isolated validation and deployment gates with separate authorization |

### M.2 Consistency issues and missing evidence

- The old proposed lifecycle in existing documentation includes Judge0 dispatch and page-driven reconciliation. It is historical, not this assessment recovery design; suspension remains controlling.
- Current CHECK constraints/public result rendering do not implement proposed operation/release states. Future changes need reviewed migrations and application projections, not informal reinterpretation of `completed`.
- Existing evidence's single row per submission and immutable completed rows cannot represent corrections/revocations as proposed. Append-only revision design is required; no existing objects are changed here.
- Current documentation reports earlier validation as pending; the conversation subsequently reports Stage 3B isolated success. These are historical statements with different provenance, not proof of current original/hosted state. Existing documents are intentionally not rewritten by this task.
- Service-role assessment observations remain diagnostic, without trusted before/after preservation evidence. Runtime owners and inherited grants must not be inferred from this specification.
- No exact receipt issuer/key registry, approved cryptographic implementation, provider acceptance contract, independent closure observer, graded-artifact provenance or measured capacity profile was available in inspected source.
- The documented competency coverage rule expects a qualified Practice channel, while this design excludes unqualified legacy results. GTR-D11 must resolve this without fabricating evidence or silently weakening thresholds.

### M.3 Final authorization boundary

**PROPOSED — NOT IMPLEMENTED. Deployment remains NO-GO.** This specification is not an external mandate, independent reviewer appointment, security certification or activation approval. Documentary NO-GO is not proof of technical execution disablement.

Stage 3C.2 authorized creation of this Markdown document; Stage 3C.3 authorizes refinement of this document only. No other files, application behavior, database permissions, migrations or infrastructure are changed. No tests, lint/type checks, builds, SQL, database connections, Supabase/Docker/Judge0 operations, execution jobs or deployments are performed for this design. Implementation, isolated adversarial/concurrency validation, grading activation, infrastructure work and deployment remain separately unauthorized. Practice suspension and assessment-to-Judge0 separation must remain in force.
