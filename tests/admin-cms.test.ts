import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Script } from "node:vm";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as contracts from "../src/features/admin/cms-contracts.ts";
import * as numeric from "../src/features/admin/cms-numeric.ts";

function dbDocument(doc: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(doc), (key, value) => key === "cpu_time_limit" ? numeric.cpuFromWire(value) : ["position", "memory_limit", "max_points"].includes(key) ? Number(value) : value);
}
const require = createRequire(import.meta.url);
const id = "99000000-0000-4000-8000-000000000001";
const subject = { title: "Subject", slug: "subject", description: "Description", position: "3" };
const exercise = { title: "Exercise", slug: "exercise", subject_id: id, primary_concept_id: id, statement: "Problem", difficulty: "beginner", languages: [{ language: "c", compile_standard: "C11", starter_code: "", cpu_time_limit: numeric.cpuToWire(1), memory_limit: "65536" }], examples: [{ position: "1", input: "", expected_output: "", explanation: "" }], tests: [{ position: "1", stdin: "SECRET TEST", expected_stdout: "SECRET EXPECTED" }] };
const assessment = { title: "Assessment", slug: "assessment", subject_id: id, description: "Test", is_baseline: false, items: [{ exercise_id: id, position: "1", max_points: "25" }] };
type Options = { role?: string; data?: unknown; code?: string; fail?: boolean };
function fixture(options: Options = {}) {
  let role = options.role ?? "admin";
  const calls: { name: string; args: unknown }[] = [], revalidated: string[] = [];
  let authCalls = 0;
  const mocks: Record<string, unknown> = {
    "server-only": {},
    "./authorization": { requireAdmin: async () => { authCalls++; if (role !== "admin") throw new Error("Access denied"); } },
    "./cms-contracts": contracts,
    "./cms-numeric": numeric,
    "@/lib/supabase/server": { createClient: async () => ({ rpc: async (name: string, args: unknown) => { calls.push({ name, args }); if (options.fail) throw new Error("private failure"); return { data: options.data ?? id, error: options.code ? { code: options.code, message: "private SQL details SECRET EXPECTED" } : null }; } }) },
    "next/cache": { revalidatePath: (path: string) => revalidated.push(path) },
    "next/link": { __esModule: true, default: ({ prefetch, ...props }: Record<string, unknown>) => { void prefetch; return createElement("a", props); } },
    "next/navigation": { useRouter: () => ({ refresh: () => {}, replace: () => {} }), usePathname: () => "/admin/exercises/new" },
    "@/components/icon": { Icon: () => null },
  };
  function load(file: string): Record<string, unknown> {
    const code = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
    const loaded = { exports: {} as Record<string, unknown> };
    new Script(`(function(require,module,exports){${code}\n})`, { filename: file }).runInThisContext()((name: string) => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (["react", "react/jsx-runtime", "zod"].includes(name)) return require(name);
      if (name === "./contracts") return load("src/features/admin/contracts.ts");
      if (name === "./cms-data") return load("src/features/admin/cms-data.ts");
      if (name === "./cms-actions") return load("src/features/admin/cms-actions.ts");
      throw new Error(`Unmocked import ${name}`);
    }, loaded, loaded.exports);
    return loaded.exports;
  }
  return { calls, revalidated, load, setRole: (next: string) => { role = next; }, authCalls: () => authCalls };
}
type Actions = { saveCmsContent(raw: unknown): Promise<{ id?: string; error?: string }>; changeCmsLifecycle(raw: unknown): Promise<{ success?: boolean; error?: string }>; lookupCmsOptions(raw: unknown): Promise<unknown> };
type Data = { getCmsList(kind: unknown, raw: unknown): Promise<unknown>; getCmsEditor(kind: unknown, id?: string): Promise<unknown>; getCmsOptions(raw: unknown): Promise<unknown> };
// All tests below are offline contracts/mocks/static inspection, never database execution.
for (const role of ["anonymous", "student", "revoked"]) test(`mocked ${role} cannot read or mutate CMS through direct entry points`, async () => {
  const f = fixture({ role }), actions = f.load("src/features/admin/cms-actions.ts") as Actions, data = f.load("src/features/admin/cms-data.ts") as Data;
  for (const operation of [() => actions.saveCmsContent({}), () => actions.changeCmsLifecycle({}), () => actions.lookupCmsOptions({}), () => data.getCmsList("subjects", {}), () => data.getCmsEditor("exercises", id), () => data.getCmsOptions({})]) await assert.rejects(operation(), /Access denied/);
  assert.equal(f.calls.length, 0);
});
test("admin save uses only scoped CMS RPC with revision and no supplied actor", async () => {
  const f = fixture(), actions = f.load("src/features/admin/cms-actions.ts") as Actions;
  assert.equal((await actions.saveCmsContent({ kind: "subjects", id: null, revision: 0, copyFrom: null, document: subject })).id, id);
  assert.deepEqual(f.calls, [{ name: "admin_cms_save", args: { p_kind: "subjects", p_id: null, p_revision: 0, p_copy_from: null, p_document: subject } }]);
  assert.ok(f.revalidated.includes("/admin"));
});
test("optimistic conflicts, dependencies and SQL failures return safe errors", async () => {
  for (const code of ["40001", "55000", "23505", "42501", "XX000"]) {
    const f = fixture({ code }), actions = f.load("src/features/admin/cms-actions.ts") as Actions;
    const result = await actions.saveCmsContent({ kind: "subjects", id, revision: 1, copyFrom: null, document: subject });
    assert.ok(result.error); assert.doesNotMatch(result.error!, /private|SECRET|SQL details/); assert.equal(f.revalidated.length, 0);
  }
});
test("content payloads reject forged publication, ownership, lifecycle and child fields", async () => {
  for (const patch of [{ published: true }, { actor_id: id }, { cms_revision: 99 }, { archived_at: null }]) assert.throws(() => contracts.parseSave({ kind: "subjects", id: null, revision: 0, copyFrom: null, document: { ...subject, ...patch } }));
  assert.equal(contracts.documents.exercises.safeParse({ ...exercise, tests: [{ ...exercise.tests[0], provider_token: "forged" }] }).success, false);
  const f = fixture(), a = f.load("src/features/admin/cms-actions.ts") as Actions;
  assert.ok((await a.saveCmsContent({ kind: "subjects", id: null, revision: 0, copyFrom: null, document: { ...subject, published: true } })).error); assert.equal(f.calls.length, 0);
});
test("exercise bundle validates languages, positions and UTF-8 limits as one document", () => {
  assert.equal(contracts.documents.exercises.safeParse(exercise).success, true);
  for (const patch of [{ languages: [...exercise.languages, ...exercise.languages] }, { languages: [{ ...exercise.languages[0], compile_standard: "C++17" }] }, { examples: [...exercise.examples, ...exercise.examples] }, { tests: [...exercise.tests, ...exercise.tests] }, { tests: [{ ...exercise.tests[0], stdin: "é".repeat(4001) }] }]) assert.equal(contracts.documents.exercises.safeParse({ ...exercise, ...patch }).success, false);
});
test("assessment items require distinct assigned exercises, ordering and bounded marks", () => {
  assert.equal(contracts.documents.assessments.safeParse(assessment).success, true);
  for (const items of [[], [...assessment.items, ...assessment.items], [{ ...assessment.items[0], position: 9 }], [{ ...assessment.items[0], max_points: 0 }]]) assert.equal(contracts.documents.assessments.safeParse({ ...assessment, items }).success, false);
});
test("lifecycle is separate from content save and cannot request hard deletion", async () => {
  const f = fixture(), a = f.load("src/features/admin/cms-actions.ts") as Actions;
  assert.equal((await a.changeCmsLifecycle({ kind: "lessons", id, revision: 2, operation: "archive" })).success, true);
  assert.equal(f.calls[0].name, "admin_cms_lifecycle");
  assert.ok((await a.changeCmsLifecycle({ kind: "lessons", id, revision: 2, operation: "delete" })).error); assert.equal(f.calls.length, 1);
});
test("every new data request reauthorizes after membership changes", async () => {
  const f = fixture({ data: { total: 0, rows: [] } }), data = f.load("src/features/admin/cms-data.ts") as Data;
  await data.getCmsList("subjects", {}); f.setRole("revoked"); await assert.rejects(data.getCmsList("subjects", {})); assert.equal(f.calls.length, 1); assert.equal(f.authCalls(), 2);
});
test("lists validate filters and bounded offsets, and cannot return private tests", async () => {
  const f = fixture({ data: { total: 0, rows: [] } }), data = f.load("src/features/admin/cms-data.ts") as Data;
  await data.getCmsList("exercises", { search: "sum", state: "draft", offset: "25" });
  assert.deepEqual(f.calls[0], { name: "admin_cms_list", args: { p_kind: "exercises", p_search: "sum", p_state: "draft", p_offset: 25 } });
  for (const raw of [{ offset: "-1" }, { state: "deleted" }, { actor: id }, { offset: "100001" }]) await assert.rejects(data.getCmsList("subjects", raw));
  assert.equal(f.calls.length, 1);
  assert.throws(() => contracts.listResult.parse({ total: 0, rows: [], tests: exercise.tests }));
});
test("private exercise details are available only through guarded editor loader", async () => {
  const f = fixture({ data: { ...dbDocument(exercise), id, cms_revision: 1, published: false, archived_at: null, published_once: false, version: 1 } }), data = f.load("src/features/admin/cms-data.ts") as Data;
  const result = await data.getCmsEditor("exercises", id) as { detail: { document: { tests: unknown } } };
  assert.deepEqual(result.detail.document.tests, exercise.tests); assert.equal(f.calls[0].name, "admin_cms_detail");
  f.setRole("student"); await assert.rejects(data.getCmsEditor("exercises", id)); assert.equal(f.calls.length, 1);
});
test("missing migration and malformed CMS results are errors rather than empty success", async () => {
  for (const options of [{ code: "42883" }, { data: { total: null, rows: [] } }, { fail: true }]) {
    const f = fixture(options), data = f.load("src/features/admin/cms-data.ts") as Data; await assert.rejects(data.getCmsList("subjects", {}));
  }
});
test("CMS rejects private list fields, mismatched types and incomplete counted pages", async () => {
  const row = { kind: "subjects", id, title: "Subject", slug: "subject", published: true, archived_at: null, cms_revision: 1, subject_id: null, version: null };
  for (const page of [{ total: 1, rows: [{ ...row, tests: exercise.tests }] }, { total: 1, rows: [{ ...row, kind: "exercises" }] }, { total: 1, rows: [] }, { total: 1, rows: [row, row] }, { total: 1, rows: Array(26).fill(row) }]) {
    const f = fixture({ data: page }), data = f.load("src/features/admin/cms-data.ts") as Data;
    await assert.rejects(data.getCmsList("subjects", {}));
  }
});
test("frozen editor is disabled and offers explicit version creation without grading", () => {
  const f = fixture(), Editor = f.load("src/features/admin/cms-editor.tsx").CmsEditor as import("react").ComponentType<{ kind: string; detail: unknown }>;
  const html = renderToStaticMarkup(createElement(Editor, { kind: "exercises", detail: { record: { id, cms_revision: 2, published: false, archived_at: null, published_once: true, version: 1 }, document: exercise } }));
  assert.match(html, /fieldset disabled/); assert.match(html, /permanently frozen/); assert.match(html, /Create new version/); assert.match(html, /Private test cases/); assert.match(html, /No code execution or automatic grading/);
});
test("new lesson editor uses existing Markdown and labels version/progress effects", () => {
  const f = fixture(), Editor = f.load("src/features/admin/cms-editor.tsx").CmsEditor as import("react").ComponentType<{ kind: string; detail: unknown }>;
  const html = renderToStaticMarkup(createElement(Editor, { kind: "lessons", detail: null }));
  assert.match(html, /Lesson Markdown/); assert.match(html, /earlier completion becomes outdated/); assert.doesNotMatch(html, /Private test cases/);
});
test("CMS navigation groups four management destinations and marks nested exercise route active", () => {
  const f = fixture(), Navigation = f.load("src/components/admin/admin-navigation.tsx").AdminNavigation as import("react").ComponentType;
  const html = renderToStaticMarkup(createElement(Navigation));
  assert.match(html, /Content Management/);
  for (const kind of contracts.contentKinds) assert.match(html, new RegExp(`href="/admin/${kind}"`));
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /\/admin\/memberships|\/admin\/settings/);
});
test("student modules have no CMS dependency and migration grants no execution admission", () => {
  const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  for (const file of ["src/features/practice/data.ts", "src/features/assessments/data.ts", "src/features/learning/data.ts", "src/features/analytics/data.ts", "src/features/competency/data.ts"]) assert.doesNotMatch(read(file), /admin_cms|cms-detail|cms-editor/);
  assert.match(read("src/features/practice/service.ts"), /enabled: false/);
  const sql = read("supabase/migrations/20261206000100_admin_content_management.sql");
  assert.doesNotMatch(sql, /create policy|grant .* on (?:table )?public\.|practice_claim_jobs\(|practice_begin_submission\(|disable trigger|disable row level|execute format/i);
  assert.match(sql, /auth\.uid\(\),p_kind/); assert.match(sql, /cms_revision.*p_revision/);
  assert.match(sql, /assessment_content_guard/); assert.match(sql, /published_once/); assert.match(sql, /Dependent content or student records prevent retirement/);
});

test("titles use ECMAScript edge trimming and Unicode scalar length without interior normalization", () => {
  assert.equal(contracts.cmsTitle.parse("\t\u00a0\ufeffTitle  text\u3000\n"), "Title  text");
  assert.equal(contracts.cmsTitle.parse("😀".repeat(200)), "😀".repeat(200));
  for (const title of ["\t\u00a0\ufeff", "a".repeat(201), "😀".repeat(201), "bad\0text", "\ud800", "\udc00"]) assert.equal(contracts.cmsTitle.safeParse(title).success, false);
});

test("subject and lesson positions accept exactly integers from 1 through 1000000", () => {
  for (const position of ["1", "3", "1000000"]) {
    assert.equal(contracts.documents.subjects.safeParse({ ...subject, position }).success, true);
    assert.equal(contracts.documents.lessons.safeParse({ title: "Lesson", slug: "lesson", subject_id: id, body_markdown: "# Text", position }).success, true);
  }
  for (const position of ["0", "-1", "1.1", "1000001", Infinity, 1, "01", "1e0"]) {
    assert.equal(contracts.documents.subjects.safeParse({ ...subject, position }).success, false);
    assert.equal(contracts.documents.lessons.safeParse({ title: "Lesson", slug: "lesson", subject_id: id, body_markdown: "# Text", position }).success, false);
  }
});

test("SQL title trim character set exactly matches ECMAScript trim (offline source contract)", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261206000100_admin_content_management.sql", import.meta.url), "utf8");
  const literal = sql.match(/btrim\(p_document->>'title',U&'([^']+)'\)/)?.[1];
  assert.ok(literal);
  const sqlCodes = [...literal.matchAll(/\\([0-9A-F]{4})/g)].map(match => parseInt(match[1], 16));
  const jsCodes = Array.from({ length: 65536 }, (_, code) => code).filter(code => String.fromCharCode(code).trim() === "");
  assert.deepEqual(sqlCodes, jsCodes);
});

test("canonical bundle representation preserves strings, nesting and null and rejects JSON numbers", () => {
  assert.equal(contracts.canonicalCmsJson({ z: ["1", null], a: "\u0001\n" }), '{"a":"\\u0001\\n","z":["1",null]}');
  assert.equal(contracts.canonicalCmsJson({ b: "1", a: true }), contracts.canonicalCmsJson({ a: true, b: "1" }));
  for (const value of [1, 1e-7, NaN, Infinity, -0]) assert.throws(() => contracts.canonicalCmsJson({ a: value }));
});

function boundaryExercise() {
  const doc = { ...exercise, statement: "\u0001".repeat(65536), examples: [{ position: "1", input: "\u0001".repeat(8000), expected_output: "\u0001".repeat(8000), explanation: "" }], tests: [{ position: "1", stdin: "\u0001".repeat(5000), expected_stdout: "" }] };
  const padding = contracts.cmsBundleLimit - new TextEncoder().encode(contracts.canonicalCmsJson(doc)).length;
  assert.ok(padding >= 0 && padding < 8000);
  doc.tests[0].expected_stdout = "x".repeat(padding);
  return doc;
}

test("valid exercise at exactly 512 KiB canonical JSON is accepted; one byte over is rejected", () => {
  const doc = boundaryExercise(), envelope = { kind: "exercises", id: null, revision: 0, copyFrom: null, document: doc };
  assert.equal(new TextEncoder().encode(contracts.canonicalCmsJson(doc)).length, 524288);
  assert.doesNotThrow(() => contracts.parseSave(envelope));
  assert.equal(contracts.documents.exercises.safeParse({ ...doc, tests: [{ ...doc.tests[0], expected_stdout: doc.tests[0].expected_stdout + "x" }] }).success, true);
  assert.throws(() => contracts.parseSave({ ...envelope, document: { ...doc, tests: [{ ...doc.tests[0], expected_stdout: doc.tests[0].expected_stdout + "x" }] } }), /too large/);
});

test("normalization precedes bundle measurement and normalized titles reach the RPC", async () => {
  const f = fixture(), a = f.load("src/features/admin/cms-actions.ts") as Actions;
  await a.saveCmsContent({ kind: "subjects", id: null, revision: 0, copyFrom: null, document: { ...subject, title: "\t Subject\u00a0" } });
  assert.deepEqual((f.calls[0].args as { p_document: unknown }).p_document, subject);
  const doc = boundaryExercise();
  assert.doesNotThrow(() => contracts.parseSave({ kind: "exercises", id: null, revision: 0, copyFrom: null, document: { ...doc, title: `  ${doc.title}  ` } }));
});

test("oversized bundles never reach a write RPC", async () => {
  const f = fixture(), a = f.load("src/features/admin/cms-actions.ts") as Actions, doc = boundaryExercise();
  doc.tests[0].expected_stdout += "x";
  assert.ok((await a.saveCmsContent({ kind: "exercises", id: null, revision: 0, copyFrom: null, document: doc })).error);
  assert.equal(f.calls.length, 0);
});

for (const kind of ["exercises", "assessments"] as const) {
  test(`${kind} detail requires complete, consistent freezing metadata`, async () => {
    const doc = dbDocument(kind === "exercises" ? exercise : assessment);
    const base = { ...doc, id, cms_revision: 1, published: false, archived_at: null, version: 1 };
    for (const patch of [{}, { published_once: null }, { published_once: "false" }, { published_once: false, published: true }, { published_once: true, version: undefined }]) {
      assert.throws(() => contracts.parseDetail(kind, { ...base, ...patch }));
      const f = fixture({ data: { ...base, ...patch } }), data = f.load("src/features/admin/cms-data.ts") as Data;
      await assert.rejects(data.getCmsEditor(kind, id));
    }
    assert.doesNotThrow(() => contracts.parseDetail(kind, { ...base, published_once: false }));
    assert.doesNotThrow(() => contracts.parseDetail(kind, { ...base, published: true, published_once: true }));
  });
  test(`${kind} editor defensively freezes published records even with inconsistent props`, () => {
    const f = fixture(), Editor = f.load("src/features/admin/cms-editor.tsx").CmsEditor as import("react").ComponentType<{ kind: string; detail: unknown }>;
    for (const published_once of [false, undefined, true]) {
      const html = renderToStaticMarkup(createElement(Editor, { kind, detail: { record: { id, cms_revision: 1, published: true, published_once, archived_at: null }, document: kind === "exercises" ? exercise : assessment } }));
      assert.match(html, /fieldset disabled/);
      assert.match(html, /permanently frozen/);
    }
  });
}

test("admin options retain draft subjects and exercises without publication filters in the client", async () => {
  const f = fixture({ data: { total: 1, rows: [{ id, title: "Draft subject", subject_id: null }] } }), data = f.load("src/features/admin/cms-data.ts") as Data;
  const result = await data.getCmsOptions({ kind: "subjects", search: "Draft", offset: 0 });
  assert.deepEqual(result, { total: 1, rows: [{ id, title: "Draft subject", subject_id: null }] });
  assert.deepEqual(f.calls[0], { name: "admin_cms_options", args: { p_kind: "subjects", p_search: "Draft", p_offset: 0 } });
});

type NumericVector = { name: string; category: string; json: string; valid: boolean; min?: number; max?: number; canonical?: string; bytes?: number; base?: Record<string, unknown>; baseBytes?: number; target?: number };
const vectorSource = readFileSync(new URL("../supabase/tests/fixtures/admin-cms-numeric-vectors.inc", import.meta.url), "utf8");
const numericVectors: NumericVector[] = [...vectorSource.matchAll(/\$cmsvector\$([\s\S]*?)\$cmsvector\$/g)].map(match => JSON.parse(match[1]));
for (const v of numericVectors) test(`shared numeric vector: ${v.name} (offline; SQL prepared separately)`, () => {
  if (v.category === "bundle") {
    const doc = structuredClone(v.base!) as typeof exercise;
    doc.statement = "\u0001".repeat(65536); doc.examples[0].input = "\u0001".repeat(8000); doc.examples[0].expected_output = "\u0001".repeat(8000); doc.tests[0].stdin = "\u0001".repeat(5000);
    assert.equal(Buffer.byteLength(contracts.canonicalCmsJson(doc)), v.baseBytes);
    doc.tests[0].expected_stdout = "x".repeat(v.target! - v.baseBytes!);
    assert.equal(Buffer.byteLength(contracts.canonicalCmsJson(doc)), v.target);
    assert.equal(contracts.documents.exercises.safeParse(doc).success, true);
    const save = () => contracts.parseSave({ kind: "exercises", id: null, revision: 0, copyFrom: null, document: doc });
    if (v.valid) assert.doesNotThrow(save); else assert.throws(save, /too large/);
    return;
  }
  const input: unknown = JSON.parse(v.json);
  const valid = v.category === "cpu" ? numeric.cmsCpu.safeParse(input).success : v.category === "integer" ? numeric.cmsInteger(v.min!, v.max!).safeParse(input).success : true;
  assert.equal(valid, v.valid);
  if (v.category === "cpu") assert.equal(contracts.documents.exercises.safeParse({ ...exercise, languages: [{ ...exercise.languages[0], cpu_time_limit: input }] }).success, v.valid);
  if (v.category === "integer") {
    const parsed = v.name.startsWith("memory-") ? contracts.documents.exercises.safeParse({ ...exercise, languages: [{ ...exercise.languages[0], memory_limit: input }] })
      : v.name.startsWith("case-") ? contracts.documents.exercises.safeParse({ ...exercise, examples: [{ ...exercise.examples[0], position: input }] })
        : v.name.startsWith("points-") ? contracts.documents.assessments.safeParse({ ...assessment, items: [{ ...assessment.items[0], max_points: input }] })
          : contracts.documents.subjects.safeParse({ ...subject, position: input });
    assert.equal(parsed.success, v.valid);
  }
  if (valid) {
    assert.equal(contracts.canonicalCmsJson(input), v.canonical);
    assert.equal(Buffer.byteLength(contracts.canonicalCmsJson(input)), v.bytes);
    if (v.category === "cpu") assert.equal(numeric.cpuToWire(numeric.cpuFromWire(input as string)), input);
  }
});

test("editor decimal aliases normalize exactly, rejecting precision loss and underflow before JSON serialization", () => {
  for (const text of ["1", "1.0", "1.000", "1e0", "10e-1"]) assert.equal(numeric.cpuEditorToWire(text), numeric.cpuToWire(1));
  for (const text of ["0.1", "1e-7", "5e-324", "2.2250738585072014e-308", "1.9999999999999998", "2"]) assert.equal(numeric.cpuEditorToWire(text), numeric.cpuToWire(Number(text)));
  for (const text of ["1.0000000000000001", "0.10000000000000001", "1e-1000", "1e1000", "0", "-0", "-0.0", "-1", "NaN", "Infinity", "2.0000000000000001"]) assert.throws(() => numeric.cpuEditorToWire(text));
  assert.equal(numeric.normalizeEditorDecimal("1.0e0"), "1");
  assert.equal(numeric.normalizeEditorDecimal("1000000.00000000001"), "1000000.00000000001");
  assert.equal(contracts.documents.subjects.safeParse(numeric.editorToWireDocument("subjects", { ...subject, position: "1000000.00000000001" })).success, false);
});

test("trusted details, editable text and wire documents round trip without changing numeric values", () => {
  const wire = numeric.detailNumbersToWire("exercises", dbDocument(exercise));
  assert.deepEqual(wire, exercise);
  assert.deepEqual(numeric.editorToWireDocument("exercises", numeric.wireToEditorDocument(wire)), exercise);
  for (let bits = 1; bits < 120; bits++) {
    const hex = bits.toString(16).padStart(16, "0");
    assert.equal(numeric.cpuEditorToWire(String(numeric.cpuFromWire(hex))), hex);
  }
});

test("SQL uses the same shared source and validates wire numbers before mutation locking", () => {
  assert.equal(numericVectors.length, 76);
  const suite = readFileSync(new URL("../supabase/tests/admin-cms.test.sql", import.meta.url), "utf8");
  assert.match(suite, /\\ir fixtures\/admin-cms-numeric-vectors\.inc/);
  const sql = readFileSync(new URL("../supabase/migrations/20261206000100_admin_content_management.sql", import.meta.url), "utf8");
  const save = sql.slice(sql.indexOf("create function public.admin_cms_save"));
  assert.ok(save.indexOf("perform private.admin_cms_validate_numbers") < save.indexOf("pg_advisory_xact_lock"));
  assert.match(sql, /when 'number' then raise exception/);
  const editor = readFileSync(new URL("../src/features/admin/cms-editor.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(editor, /Number\(e\.target\.value\)/);
  assert.match(editor, /editorToWireDocument\(kind, document\)/);
});
