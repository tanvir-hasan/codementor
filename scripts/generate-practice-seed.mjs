import fs from "node:fs/promises";
const root = new URL("../", import.meta.url);
const content = JSON.parse(await fs.readFile(new URL("supabase/content/practice.json", root), "utf8"));
const quote = (value) => "'" + value.replaceAll("'", "''") + "'";
const uuid = (prefix, index) => `${prefix}000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
const concepts = new Map();
const statements = ["-- Generated initial Practice Lab content. Freeze after application; use a new migration for revisions.", "begin;"];
for (const [index, e] of content.exercises.entries()) {
  const subject = uuid("10", e.subject);
  const conceptKey = `${e.subject}:${e.concept}`;
  if (!concepts.has(conceptKey)) {
    const id = uuid("60", concepts.size + 1); concepts.set(conceptKey, id);
    statements.push(`insert into public.concepts(id,subject_id,slug,title,position) values(${quote(id)},${quote(subject)},${quote(e.concept)},${quote(e.conceptTitle)},${concepts.size});`);
  }
  const id = uuid("70", index + 1);
  const statement = `## Instructions\n${e.task}\n\n## Input\n${e.input}\n\n## Output\n${e.output}\n\n## Constraints\n${e.constraints}\n\n## Evaluation\nRun samples checks the published examples only. Submit evaluates a fixed suite of equally weighted tests using Judge0's expected-output comparison. Print only the requested output. Hidden inputs and outputs are never shown.`;
  statements.push(`insert into public.exercises(id,family_id,version,slug,subject_id,primary_concept_id,title,statement,difficulty,published) values(${quote(id)},${quote(id)},1,${quote(e.slug)},${quote(subject)},${quote(concepts.get(conceptKey))},${quote(e.title)},${quote(statement)},${quote(e.difficulty)},true);`);
  for (const language of ["c", "cpp"]) {
    const starter = language === "c" ? "#include <stdio.h>\n\nint main(void) {\n    // Read input, solve the task, and print the requested output.\n    return 0;\n}\n" : "#include <iostream>\n\nint main() {\n    // Read input, solve the task, and print the requested output.\n    return 0;\n}\n";
    statements.push(`insert into public.exercise_languages(exercise_id,language,starter_code,compile_standard,cpu_time_limit,memory_limit) values(${quote(id)},${quote(language)},${quote(starter)},${quote(language === "c" ? "C11" : "C++17")},1,65536);`);
  }
  e.examples.forEach(([input, output, explanation], i) => statements.push(`insert into public.exercise_examples(exercise_id,position,input,expected_output,explanation) values(${quote(id)},${i + 1},${quote(input)},${quote(output)},${quote(explanation)});`));
  e.tests.forEach(([input, output], i) => statements.push(`insert into private.exercise_test_cases(exercise_id,position,stdin,expected_stdout) values(${quote(id)},${i + 1},${quote(input)},${quote(output)});`));
}
statements.push("commit;\n");
const sql = statements.join("\n");
const target = new URL("supabase/migrations/20261110000200_practice_exercises.sql", root);
if (process.argv.includes("--check")) {
  if (await fs.readFile(target, "utf8") !== sql) throw new Error("Practice seed drift detected");
  console.log("PASS: Practice seed matches its eight canonical exercises.");
} else { await fs.writeFile(target, sql); console.log("Generated initial eight-exercise migration."); }
