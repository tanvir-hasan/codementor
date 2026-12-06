import { parseLesson } from "./markdown";

function Inline({ text }: { text: string }) {
  return text.split(/(`[^`]+`)/g).map((part, index) => part.startsWith("`") && part.endsWith("`") ? <code key={index} className="rounded bg-[#edf1e8] px-1.5 py-0.5 text-[0.9em] text-[#244b36]">{part.slice(1, -1)}</code> : part);
}

export function LessonContent({ markdown }: { markdown: string }) {
  return <div className="space-y-5 text-base leading-8 text-[#44554a]">{parseLesson(markdown).map((block, index) => {
    switch (block.type) {
      case "heading": return block.level < 3 ? <h2 key={index} className="mt-9 text-xl font-semibold tracking-tight text-[#20352f]"><Inline text={block.text} /></h2> : <h3 key={index} className="mt-7 text-lg font-semibold text-[#20352f]"><Inline text={block.text} /></h3>;
      case "paragraph": return <p key={index}><Inline text={block.text} /></p>;
      case "note": return <aside key={index} className="rounded-r-lg border-l-4 border-[#88a06b] bg-[#f1f5eb] px-5 py-3 text-sm"><span className="font-semibold">Note: </span><Inline text={block.text} /></aside>;
      case "list": { const List = block.ordered ? "ol" : "ul"; return <List key={index} className={`space-y-2 pl-6 ${block.ordered ? "list-decimal" : "list-disc"}`}>{block.items.map((item, i) => <li key={i}><Inline text={item} /></li>)}</List>; }
      case "code": return <figure key={index} className="min-w-0 overflow-hidden rounded-xl bg-[#172b2a] text-[#edf6e6]"><figcaption className="border-b border-white/15 px-5 py-2 text-xs font-semibold">{block.language === "cpp" ? "C++" : block.language === "c" ? "C" : "Example"}</figcaption><pre tabIndex={0} aria-label={`${block.language} code example`} className="overflow-x-auto p-5 text-sm leading-7"><code>{block.text}</code></pre></figure>;
    }
  })}</div>;
}
