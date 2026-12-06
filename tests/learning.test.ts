import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { retrieveCurriculum, retrieveLesson, persistCompletion } from "../src/features/learning/data.ts";
import { courseProgress, lessonStatus } from "../src/features/learning/progress.ts";
import { parseLesson } from "../src/features/learning/markdown.ts";
import type { Database, LessonSummary, LessonProgress } from "../src/types/database.ts";

const lesson: LessonSummary = { id: "20000000-0000-4000-8000-000000000001", subject_id: "10000000-0000-4000-8000-000000000001", slug: "first-program-and-values", title: "First program", position: 1, version: 2 };
const progress: LessonProgress = { id: "30000000-0000-4000-8000-000000000001", student_id: "40000000-0000-4000-8000-000000000001", lesson_id: lesson.id, lesson_version: 2, opened_at: null, completed_at: "2026-11-09T00:00:00Z", updated_at: "2026-11-09T00:00:00Z" };

function mockClient(handler: (url: URL, options: RequestInit | undefined) => unknown) {
  return createClient<Database>("https://example.supabase.co", "public-test-placeholder", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, options) => new Response(JSON.stringify(handler(new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url), options)), { status: 200, headers: { "content-type": "application/json" } }) },
  });
}

test("curriculum query requests published content in stable order and filters progress to the verified caller", async () => {
  const requests: URL[] = [];
  const client = mockClient((url) => { requests.push(url); return url.pathname.endsWith("lesson_progress") ? [progress] : url.pathname.endsWith("lessons") ? [lesson] : [{ id: lesson.subject_id, slug: "programming-fundamentals" }]; });
  const data = await retrieveCurriculum(client, progress.student_id);
  assert.equal(data.lessons.length, 1);
  for (const url of requests.filter((url) => !url.pathname.endsWith("lesson_progress"))) {
    assert.equal(url.searchParams.get("published"), "eq.true");
    assert.equal(url.searchParams.get("order"), "position.asc,id.asc");
  }
  assert.equal(requests.find((url) => url.pathname.endsWith("lesson_progress"))?.searchParams.get("student_id"), "eq." + progress.student_id);
});

test("lesson query is bound to course, exact slug and publication; missing lessons return null", async () => {
  const client = mockClient((url) => {
    assert.equal(url.searchParams.get("subject_id"), "eq." + lesson.subject_id);
    assert.equal(url.searchParams.get("published"), "eq.true");
    return url.searchParams.get("slug") === "eq." + lesson.slug ? [{ ...lesson, body_markdown: "## Objectives" }] : [];
  });
  assert.equal((await retrieveLesson(client, lesson.subject_id, lesson.slug))?.id, lesson.id);
  assert.equal(await retrieveLesson(client, lesson.subject_id, "missing"), null);
});

test("database failures are surfaced rather than converted into empty curriculum", async () => {
  const client = createClient<Database>("https://example.supabase.co", "public-test-placeholder", { auth: { persistSession: false }, global: { fetch: async () => new Response(JSON.stringify({ code: "PGRST205", message: "table missing" }), { status: 404 }) } });
  await assert.rejects(retrieveCurriculum(client, progress.student_id), /could not be loaded/);
});

test("completion sends only the lesson/version to the database, never a client-selected student or timestamp", async () => {
  const client = mockClient((url, options) => {
    assert.ok(url.pathname.endsWith("/rpc/complete_lesson"));
    assert.equal(options?.method, "POST");
    assert.deepEqual(JSON.parse(options?.body as string), { p_lesson_id: lesson.id, p_lesson_version: 2 });
    return progress;
  });
  assert.equal((await persistCompletion(client, lesson.id, 2)).error, null);
});

test("completion counts distinct current-version lessons, ignores other courses and does not claim progress for empty courses", () => {
  assert.deepEqual(courseProgress([lesson, lesson], [progress, progress]), { completed: 1, total: 1, percent: 100 });
  assert.deepEqual(courseProgress([], [progress]), { completed: 0, total: 0, percent: null });
  const old = { ...progress, lesson_version: 1 };
  assert.equal(lessonStatus(lesson, [old]), "updated");
  assert.equal(courseProgress([lesson], [old]).completed, 0);
  assert.equal(courseProgress([lesson], [{ ...progress, lesson_id: "another-lesson" }]).completed, 0);
});

test("safe Markdown parser handles supported blocks, preserves code literally and terminates on an unclosed fence", () => {
  const blocks = parseLesson("## Objectives\n- Read\n- Trace\n\n> Check bounds.\n\n```c\nif (a < b) {}\n```\n\n<script>alert(1)</script>\n\n1. First\n2. Second");
  assert.equal(blocks[0].type, "heading");
  assert.deepEqual(blocks.find((block) => block.type === "code"), { type: "code", language: "c", text: "if (a < b) {}" });
  assert.ok(blocks.some((block) => block.type === "paragraph" && block.text === "<script>alert(1)</script>"));
  assert.ok(blocks.some((block) => block.type === "list" && block.ordered));
  assert.equal(parseLesson("```cpp\nremaining text")[0].type, "code");
});

test("the eight canonical lessons contain objectives, explanations, both language examples and takeaways with unique curriculum positions", () => {
  const root = new URL("../supabase/content/", import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL("curriculum.json", root), "utf8"));
  assert.equal(manifest.subjects.length, 2);
  assert.equal(manifest.lessons.length, 8);
  const positions = new Set();
  const ids = new Set();
  for (const entry of manifest.lessons) {
    const key = `${entry.subject}:${entry.position}`;
    assert.ok(!positions.has(key)); positions.add(key);
    assert.ok(!ids.has(entry.id)); ids.add(entry.id);
    const blocks = parseLesson(readFileSync(new URL(entry.slug + ".md", root), "utf8"));
    assert.ok(blocks.some((block) => block.type === "heading" && block.text === "Learning objectives"));
    assert.ok(blocks.some((block) => block.type === "heading" && block.text === "Key takeaways"));
    for (const language of ["c", "cpp"]) assert.ok(blocks.some((block) => block.type === "code" && block.language === language));
  }
});
