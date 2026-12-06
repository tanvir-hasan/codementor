"use client";
import Editor, { loader } from "@monaco-editor/react";
import { useEffect, useState } from "react";
loader.config({ paths: { vs: "/monaco/vs" } });

export default function CodeEditor({ value, language, onChange }: { value: string; language: "c" | "cpp"; onChange: (value: string) => void }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { loader.init().catch(() => setFailed(true)); }, []);
  if (failed) return <div><p className="p-3 text-sm text-amber-900">The advanced editor could not load. Your code remains editable below.</p><textarea aria-label="Source code" value={value} onChange={(event) => onChange(event.target.value)} spellCheck={false} className="h-96 w-full rounded-lg border p-4 font-mono text-sm" /></div>;
  return <Editor height="420px" language={language} value={value} theme="vs-dark" onChange={(code) => onChange(code ?? "")} loading={<p role="status" className="p-4 text-sm">Loading the code editor…</p>} options={{ automaticLayout: true, minimap: { enabled: false }, fontSize: 14, wordWrap: "on", scrollBeyondLastLine: false, tabSize: 4, ariaLabel: `${language === "c" ? "C" : "C++"} source code`, accessibilitySupport: "on" }} />;
}
