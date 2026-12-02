/**
 * Light formatting for a part's instructions, written by facilitators and shown to participants.
 *
 *   **bold**      *italic*      __underline__      ***bold and italic***
 *   - bullet      1. numbered item
 *
 * It is stored as plain text with these marks, so older instructions, exports and the AI layer keep working, and the
 * text is never treated as HTML: it is turned into React elements, which escape everything. Unmatched marks stay as typed.
 */

export type Inline = { t: "text"; v: string } | { t: "b" | "i" | "u"; c: Inline[] };
export type Block = { t: "p"; c: Inline[] } | { t: "ul" | "ol"; items: Inline[][] };

const BULLET = /^\s*(?:-|•)\s+(.*)$/;
const NUMBER = /^\s*\d{1,3}[.)]\s+(.*)$/;

// Order matters: bold+italic first, then bold, underline, italic. A mark never opens or closes next to a space, so
// "2 * 3 * 4" stays as typed.
const MARKS: { re: RegExp; wrap: ("b" | "i" | "u")[] }[] = [
  { re: /\*\*\*(?!\s)([\s\S]+?)(?<!\s)\*\*\*/, wrap: ["b", "i"] },
  { re: /\*\*(?!\s)([\s\S]+?)(?<!\s)\*\*/, wrap: ["b"] },
  { re: /__(?!\s)([\s\S]+?)(?<!\s)__/, wrap: ["u"] },
  { re: /\*(?![\s*])([^*\n]+?)(?<![\s*])\*/, wrap: ["i"] },
];

export function parseInline(s: string, depth = 0): Inline[] {
  if (!s) return [];
  if (depth > 6) return [{ t: "text", v: s }];
  let best: { index: number; len: number; inner: string; wrap: ("b" | "i" | "u")[] } | null = null;
  for (const m of MARKS) {
    const r = m.re.exec(s);
    if (r && (best === null || r.index < best.index)) best = { index: r.index, len: r[0].length, inner: r[1], wrap: m.wrap };
  }
  if (!best) return [{ t: "text", v: s }];
  const out: Inline[] = [];
  if (best.index > 0) out.push({ t: "text", v: s.slice(0, best.index) });
  const node: Inline = best.wrap.length === 2 ? { t: "b", c: [{ t: "i", c: parseInline(best.inner, depth + 1) }] } : { t: best.wrap[0], c: parseInline(best.inner, depth + 1) };
  out.push(node);
  out.push(...parseInline(s.slice(best.index + best.len), depth));
  return out;
}

/** Lines starting with "- " or "1. " become lists; other lines stay together as paragraphs, with their line breaks. */
export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: "p", c: parseInline(para.join("\n")) });
    para = [];
  };
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const b = BULLET.exec(line);
    const n = b ? null : NUMBER.exec(line);
    if (b || n) {
      flush();
      const kind = b ? "ul" : "ol";
      const last = blocks[blocks.length - 1];
      const item = parseInline((b ?? n)![1]);
      if (last && last.t === kind) last.items.push(item);
      else blocks.push({ t: kind, items: [item] });
    } else if (line.trim() === "") flush();
    else para.push(line);
  }
  flush();
  return blocks;
}

/** What the text says without any marks, for places that need plain words. */
export function stripMarks(text: string): string {
  const plain = (nodes: Inline[]): string => nodes.map((n) => (n.t === "text" ? n.v : plain(n.c))).join("");
  return parseBlocks(text).map((b) => (b.t === "p" ? plain(b.c) : b.items.map((i) => plain(i)).join("\n"))).join("\n\n");
}

/* ---------- editing helpers for the toolbar (pure: text and selection in, text and selection out) ---------- */

export interface Edit { value: string; start: number; end: number }

/** Puts the mark around the selection. With nothing selected, inserts the marks around the word "text", selected, ready to overtype. */
export function wrapSelection(value: string, start: number, end: number, mark: "**" | "*" | "__"): Edit {
  const sel = value.slice(start, end);
  if (!sel) {
    const word = "text";
    return { value: value.slice(0, start) + mark + word + mark + value.slice(end), start: start + mark.length, end: start + mark.length + word.length };
  }
  // Several lines: mark each line on its own (after any bullet or number), so lists and paragraphs all show it.
  if (sel.includes("\n")) {
    const lines = sel.split("\n").map((line) => {
      if (!line.trim()) return line;
      const prefix = /^\s*(?:-|•|\d{1,3}[.)])\s+/.exec(line)?.[0] ?? "";
      const body = line.slice(prefix.length);
      const core = body.trim();
      if (!core) return line;
      const lead = body.length - body.trimStart().length;
      const trail = body.length - body.trimEnd().length;
      return prefix + body.slice(0, lead) + mark + core + mark + body.slice(body.length - trail);
    });
    const joined = lines.join("\n");
    return { value: value.slice(0, start) + joined + value.slice(end), start, end: start + joined.length };
  }
  // keep spaces outside the marks, so the mark stays valid
  const lead = sel.length - sel.trimStart().length;
  const trail = sel.length - sel.trimEnd().length;
  const core = sel.slice(lead, sel.length - trail);
  if (!core) return { value, start, end };
  const s = start + lead;
  return { value: value.slice(0, s) + mark + core + mark + value.slice(end - trail), start: s + mark.length, end: s + mark.length + core.length };
}

function lineRange(value: string, start: number, end: number): [number, number] {
  const a = value.lastIndexOf("\n", start - 1) + 1;
  const nl = value.indexOf("\n", end);
  return [a, nl === -1 ? value.length : nl];
}

/** Makes the selected lines (or the current line) a bulleted or numbered list. Pressing it again on a list of that kind takes the marks off. */
export function toggleList(value: string, start: number, end: number, kind: "ul" | "ol"): Edit {
  const [a, b] = lineRange(value, start, end);
  const lines = value.slice(a, b).split("\n");
  const re = kind === "ul" ? BULLET : NUMBER;
  const all = lines.filter((l) => l.trim()).every((l) => re.test(l));
  const out = lines.map((l, i) => {
    if (!l.trim()) return l;
    const stripped = BULLET.exec(l)?.[1] ?? NUMBER.exec(l)?.[1] ?? l.trimStart();
    if (all) return stripped;
    return kind === "ul" ? `- ${stripped}` : `${i + 1}. ${stripped}`;
  });
  // number only the non-empty lines in order
  if (kind === "ol" && !all) { let n = 0; for (let i = 0; i < out.length; i++) if (lines[i].trim()) out[i] = `${++n}. ${out[i].replace(/^\d+\.\s/, "")}`; }
  const joined = out.join("\n");
  return { value: value.slice(0, a) + joined + value.slice(b), start: a, end: a + joined.length };
}

/** Removes bold, italic, underline and list marks from the selection (or from everything when nothing is selected). */
export function clearFormatting(value: string, start: number, end: number): Edit {
  const whole = start === end;
  const a = whole ? 0 : start;
  const b = whole ? value.length : end;
  const cleaned = stripMarksKeepingLines(value.slice(a, b));
  return { value: value.slice(0, a) + cleaned + value.slice(b), start: a, end: a + cleaned.length };
}

function stripMarksKeepingLines(s: string): string {
  return s.split("\n").map((line) => {
    const l = BULLET.exec(line)?.[1] ?? NUMBER.exec(line)?.[1] ?? line;
    const plain = (nodes: Inline[]): string => nodes.map((n) => (n.t === "text" ? n.v : plain(n.c))).join("");
    return plain(parseInline(l));
  }).join("\n");
}
