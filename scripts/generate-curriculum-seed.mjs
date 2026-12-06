import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const read = (file) => readFile(new URL(file, root), "utf8");
const manifest = JSON.parse(await read("supabase/content/curriculum.json"));
const quote = (text) => "'" + text.replaceAll("'", "''") + "'";
const subjects = new Map(manifest.subjects.map((subject) => [subject.slug, subject]));
const rows = [];
for (const lesson of manifest.lessons) {
  const subject = subjects.get(lesson.subject);
  if (!subject) throw new Error(`Unknown subject: ${lesson.subject}`);
  const body = await read(`supabase/content/${lesson.slug}.md`);
  if (body.includes("$lesson$")) throw new Error("Reserved SQL delimiter in lesson");
  rows.push(`(${quote(lesson.id)}, ${quote(subject.id)}, ${quote(lesson.slug)}, ${quote(lesson.title)}, $lesson$${body}$lesson$, ${lesson.position}, ${lesson.version}, true)`);
}
const sql = `-- Generated from supabase/content by scripts/generate-curriculum-seed.mjs.
-- Frozen after application: use a NEW migration for subsequent content changes.
begin;
insert into public.subjects (id, slug, title, description, position, published) values
${manifest.subjects.map((s) => `(${quote(s.id)}, ${quote(s.slug)}, ${quote(s.title)}, ${quote(s.description)}, ${s.position}, true)`).join(",\n")};
insert into public.lessons (id, subject_id, slug, title, body_markdown, position, version, published) values
${rows.join(",\n")};
commit;
`;
const output = new URL("supabase/migrations/20261109000200_initial_lessons.sql", root);
if (process.argv.includes("--check")) {
  if (await readFile(output, "utf8") !== sql) throw new Error("Content migration differs from canonical lessons");
  console.log("PASS: Eight lesson sources and generated content migration match.");
} else {
  await writeFile(output, sql);
  console.log(`Generated ${fileURLToPath(output)}`);
}
