"use client";
import { useRef } from "react";
import { parseBlocks, wrapSelection, toggleList, clearFormatting, type Inline, type Edit } from "@/lib/rich-text";
import { Field, inputCls } from "@/components/ui";

function renderInline(nodes: Inline[]): React.ReactNode[] {
  return nodes.map((n, i) => {
    if (n.t === "text") return n.v;
    if (n.t === "b") return <strong key={i}>{renderInline(n.c)}</strong>;
    if (n.t === "i") return <em key={i}>{renderInline(n.c)}</em>;
    return <u key={i}>{renderInline(n.c)}</u>;
  });
}

/** Shows instructions with their formatting. The text is never used as HTML: every character is escaped by React. */
export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks = parseBlocks(text);
  if (!blocks.length) return null;
  return (
    <div className={`space-y-2 ${className}`}>
      {blocks.map((b, i) =>
        b.t === "p" ? <p key={i} className="whitespace-pre-wrap">{renderInline(b.c)}</p>
          : b.t === "ul" ? <ul key={i} className="list-disc space-y-1 pl-6">{b.items.map((it, k) => <li key={k}>{renderInline(it)}</li>)}</ul>
            : <ol key={i} className="list-decimal space-y-1 pl-6">{b.items.map((it, k) => <li key={k}>{renderInline(it)}</li>)}</ol>
      )}
    </div>
  );
}

const btn = "inline-flex h-10 min-w-10 items-center justify-center rounded-lg border border-line-strong bg-surface px-2.5 text-sm font-semibold text-brand-strong transition hover:border-brand hover:bg-brand-soft focus-visible:z-10";

/**
 * A text box with a small formatting bar: bold, italic, underline, bullets and numbers (also Ctrl or Cmd with B, I and U).
 * Select some text and press a button. A live preview shows what participants will see.
 */
export function RichTextField({ label, value, onChange, maxLength = 4000, hint, minHeight = "min-h-32" }: { label: string; value: string; onChange: (v: string) => void; maxLength?: number; hint?: string; minHeight?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const apply = (fn: (v: string, s: number, e: number) => Edit) => {
    const el = ref.current;
    if (!el) return;
    const r = fn(el.value, el.selectionStart, el.selectionEnd);
    if (r.value.length > maxLength) return;
    onChange(r.value);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.start, r.end); });
  };
  const bold = () => apply((v, s, e) => wrapSelection(v, s, e, "**"));
  const italic = () => apply((v, s, e) => wrapSelection(v, s, e, "*"));
  const underline = () => apply((v, s, e) => wrapSelection(v, s, e, "__"));
  return (
    <Field label={label} hint={hint}>
      {(id, d) => (
        <div>
          <div role="toolbar" aria-label={`Formatting for ${label}`} className="mb-1.5 flex flex-wrap gap-1.5">
            <button type="button" className={btn} onClick={bold} aria-label="Bold" title="Bold (Ctrl+B)"><strong>B</strong></button>
            <button type="button" className={btn} onClick={italic} aria-label="Italic" title="Italic (Ctrl+I)"><em className="font-serif">I</em></button>
            <button type="button" className={btn} onClick={underline} aria-label="Underline" title="Underline (Ctrl+U)"><u>U</u></button>
            <button type="button" className={btn} onClick={() => apply((v, s, e) => toggleList(v, s, e, "ul"))} aria-label="Bulleted list" title="Bulleted list"><span aria-hidden="true">• List</span></button>
            <button type="button" className={btn} onClick={() => apply((v, s, e) => toggleList(v, s, e, "ol"))} aria-label="Numbered list" title="Numbered list"><span aria-hidden="true">1. List</span></button>
            <button type="button" className={`${btn} font-normal`} onClick={() => apply((v, s, e) => clearFormatting(v, s, e))} aria-label="Clear formatting" title="Clear formatting from the selection (or everything if nothing is selected)">Clear</button>
          </div>
          <textarea
            id={id} ref={ref} aria-describedby={d} className={`${inputCls} ${minHeight}`} value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
              const k = e.key.toLowerCase();
              if (k === "b") { e.preventDefault(); bold(); } else if (k === "i") { e.preventDefault(); italic(); } else if (k === "u") { e.preventDefault(); underline(); }
            }}
          />
          <p className="mt-1.5 text-sm text-muted">Select some text, then press a button. Marks look like <code className="rounded bg-surface-2 px-1">**bold**</code>, <code className="rounded bg-surface-2 px-1">*italic*</code>, <code className="rounded bg-surface-2 px-1">__underline__</code>; a line starting with <code className="rounded bg-surface-2 px-1">- </code> is a bullet.</p>
          {value.trim() && (
            <div className="mt-2 rounded-xl border border-line bg-surface-2 p-3" aria-label="Preview of what participants will see">
              <p className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-accent">Preview: what participants see</p>
              <RichText text={value} />
            </div>
          )}
        </div>
      )}
    </Field>
  );
}
