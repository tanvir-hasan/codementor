# CMS numeric wire contract — cm.cms.numeric.v1

**PREPARED — NOT APPLIED.** Applies only to CMS authoring document JSON inside `admin_cms_save`. Existing stored column types, student queries, permissions and execution suspension are unchanged. This replaces the former exact-decimal/JavaScript-number sizing claim. This is a restricted CMS schema profile, not universal JSON canonicalization.

## Existing domain and compatibility

`20261110000100_practice_lab.sql` defines CPU seconds as `double precision > 0 AND <= 2`, memory as integer 16384–131072 KiB. No approved decimal-scale restriction exists. The seed uses CPU 1 and memory 65536. The former UI step of 0.1 did not define the database domain; it is now `any` so other legitimate limits can be entered. Examples/private cases use positive positions; the CMS bounds them to 1–8. Assessment item positions and points already have database bounds 1–8 and 1–1000. Subject/lesson CMS positions remain 1–1000000.

All existing positive finite binary64 CPU values through 2 seconds remain representable, including subnormals. No millisecond/decimal-place limit is introduced. The not-yet-applied CMS save document changes its wire representation; old draft client payloads using JSON numbers must reload/use the updated editor. The RPC name/signature and stored values are unchanged. Trusted detail responses still contain stored numbers, explicitly converted into wire values by the administrator detail parser. Untrusted save input never uses this trusted conversion.

## Field-aware wire domain

| Fields | Range | Wire representation | Precision/scale |
| --- | --- | --- | --- |
| Subject/lesson `position` | 1–1000000 | Canonical decimal string | Integral, scale 0; at most 7 digits |
| Exercise `languages[].memory_limit` | 16384–131072 | Canonical decimal string | Integral, scale 0; at most 6 digits |
| Exercise `examples[].position`, `tests[].position` | 1–8 | Canonical decimal string | Integral, scale 0; 1 digit |
| Assessment `items[].position` | 1–8 | Canonical decimal string | Integral, scale 0; 1 digit |
| Assessment `items[].max_points` | 1–1000 | Canonical decimal string | Integral, scale 0; at most 4 digits |
| Exercise `languages[].cpu_time_limit` | Positive finite binary64 ≤2 seconds | Exactly 16 lowercase hex digits: eight big-endian IEEE-754 bytes | Binary64 precision, up to 53 significant binary bits; smallest value 2^-1074, no added decimal scale restriction |

Canonical integer strings have no sign, exponent, leading zeros, decimal point or whitespace. CPU hex must be in the lexicographic byte range `0000000000000001` through `4000000000000000`. Thus +0, negative zero, negatives, infinities and NaNs are excluded. Every JSON numeric token is rejected, including otherwise ordinary `1`, `1.0`, exponent notation and literals rounded differently by JSON parsers. Null is invalid for required numeric fields. No truncation, clamping or numeric rounding occurs in wire validation.

## Editor input and normalization

The editor retains numeric input as text until save. Integer decimal/exponent aliases normalize with exact digit/scale arithmetic, then pass the wire bounds. `1`, `1.0` and `1e0` become `"1"`; fractional `1000000.00000000001` remains fractional and is rejected. Negative zero normalizes to zero, then fails every positive field's range.

CPU input is finite positive decimal seconds, bounded by 2. Decimal aliases must normalize to the exact same decimal as the binary64 value's JavaScript shortest round-trip representation. Thus `1`, `1.0`, `1e0`, `0.1` and `1e-7` are accepted; `1.0000000000000001`, `0.10000000000000001`, overflow and underflow are rejected before serialization. This defines accepted decimal spellings of a binary64 value, not arbitrary-precision decimal storage. An alternative longer spelling can be rejected while its binary64 value remains enterable using the displayed shortest spelling. Input tokens are bounded to 2048 characters/exponent magnitude 2048 to bound work; every binary64 shortest spelling fits. Non-finite strings are invalid.

The accepted binary64 value is encoded using `DataView.setFloat64(..., false)`. SQL validates the hex range, reconstructs the significand and binary exponent using exact binary64 operations, and requires `encode(float8send(result),'hex')` to equal the supplied encoding before storage. No CPU decimal spelling is parsed by SQL. Decimal inputs such as 0.1 retain their existing binary64 meaning, not a claim of exact decimal arithmetic. PostgreSQL subnormal handling must still be validated in the authorized local runtime.

## Restricted canonical sizing

Validate the document field allowlists and numeric wire domain, normalize the title, then canonicalize the **wire document**, rather than the decoded storage values. Compact UTF-8 JSON uses lexically sorted ASCII schema keys, original array order, JSON string escaping and literal booleans/null. Numeric fields are strings and are counted with their JSON quotes: CPU hex always occupies 18 canonical bytes. Recursive canonicalization rejects any JSON number. Non-ASCII/unknown object keys are outside the allowed CMS schema. Source strings retain Unicode and escape semantics; there is no NFC conversion.

The budget remains **524288 bytes inclusive**; 524289 is rejected. The SQL save measures the original validated wire strings even though typed column assignments decode them; an over-budget exception rolls back every parent, child and audit operation. This is canonical wire size, not HTTP size, storage size or receipt signing. Numeric spelling cannot affect the size because the wire has one spelling per permitted integer/binary64 value.

## Shared vectors and evidence boundaries

`supabase/tests/fixtures/admin-cms-numeric-vectors.inc` is the single source of 76 vectors. Node extracts its dollar-quoted JSON objects; `admin-cms.test.sql` includes that same file using psql `\ir` inside BEGIN/ROLLBACK. The `.inc` extension keeps it outside ordinary `.sql` suite discovery. Use a UTF-8 client and preserve the fixture path when copying the suite. No runtime filesystem/database access is introduced in the application.

Vectors cover CPU bit bounds/subnormals/NaN/infinity/negative zero, invalid raw numeric precision/scale/exponents, every integer domain, Unicode/escaped strings, nested arrays/objects/null, canonical strings and byte lengths, and 524288/524289-byte bundles. Boundary padding uses shared independent base-byte expectations rather than each implementation's measured size. Existing lifecycle/security fixtures use an invoker-only transaction-local serialization adapter; permission/ownership assertions still call the guarded public RPC. Untrusted vector values never pass through that adapter. Existing RPC-level oversized-save rollback assertions remain.

TypeScript vector execution is evidence for TypeScript only. SQL vectors, native binary64 reconstruction, actual PostgreSQL canonical escaping/UTF-8 sizes, privileges and full migration behavior remain **NOT EXECUTED / REQUIRES VALIDATION**. No database parity execution or deployment approval is claimed. SQL vector execution requires separately authorized migration/application and pgTAP execution.
