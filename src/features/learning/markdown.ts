export type LessonBlock =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph" | "note"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "code"; language: string; text: string };

/** Deliberately small Markdown subset. Raw HTML and URLs are plain text. */
export function parseLesson(markdown: string): LessonBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: LessonBlock[] = [];
  let i = 0;
  const special = (line: string) => /^(#{1,3} |```|> |[-*] |\d+\. )/.test(line);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.startsWith("```")) {
      const language = line.slice(3).trim();
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++]);
      if (i < lines.length) i++;
      blocks.push({ type: "code", language, text: code.join("\n") });
    } else if (/^#{1,3} /.test(line)) {
      const heading = /^(#{1,3}) (.*)$/.exec(line)!;
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2] }); i++;
    } else if (/^([-*] |\d+\. )/.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const pattern = ordered ? /^\d+\. / : /^[-*] /;
      const items: string[] = [];
      while (i < lines.length && pattern.test(lines[i])) items.push(lines[i++].replace(pattern, ""));
      blocks.push({ type: "list", ordered, items });
    } else if (line.startsWith("> ")) {
      const note: string[] = [];
      while (i < lines.length && lines[i].startsWith("> ")) note.push(lines[i++].slice(2));
      blocks.push({ type: "note", text: note.join(" ") });
    } else {
      const paragraph = [lines[i++]];
      while (i < lines.length && lines[i].trim() && !special(lines[i])) paragraph.push(lines[i++]);
      blocks.push({ type: "paragraph", text: paragraph.join(" ") });
    }
  }
  return blocks;
}
