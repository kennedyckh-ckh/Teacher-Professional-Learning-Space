"use client";
import { useState } from "react";
import { ChoiceBadge, TableView } from "@/components/participant/entry-view";
import type { TableData } from "@/components/participant/types";

export interface WallCard { id: string; choice: string | null; kind: string; body: string; table: TableData | null; attachmentId: string | null; author: string | null; mine: boolean; submitted: boolean; updatedAt: number }
export interface WallView {
  question: { id: string; stageId: string; stageTitle: string; label: string; heading: string; text: string; options: string[]; wall: "off" | "group" | "class"; parentText: string | null };
  scope: "group" | "class";
  anonymous: boolean;
  showNames: boolean;
  columns: { key: string; label: string; cards: WallCard[] }[];
  counts: { label: string; count: number }[];
  other: number;
  total: number;
  drafts: number;
  stamp: string;
}

/** Colour of a card's top edge, following the option chosen (Agree green, Disagree rose, others teal / sand). */
function edge(choice: string | null, options: string[]): string {
  if (!choice) return "border-t-line-strong";
  const c = choice.toLowerCase();
  if (/^(agree|yes|true|confirmed)/.test(c)) return "border-t-emerald-600";
  if (/^(disagree|no|false)/.test(c)) return "border-t-rose-600";
  const i = options.indexOf(choice);
  return ["border-t-brand", "border-t-amber-500", "border-t-sky-600", "border-t-violet-600"][Math.max(0, i) % 4];
}

function Note({ c, options, big, showGroup }: { c: WallCard & { group?: string }; options: string[]; big: boolean; showGroup: boolean }) {
  return (
    <li className={`break-inside-avoid rounded-xl border border-line border-t-4 ${edge(c.choice, options)} bg-surface p-3.5 shadow-[0_1px_2px_rgba(15,29,36,0.05),0_6px_16px_-10px_rgba(15,29,36,0.18)] ${c.mine ? "ring-2 ring-brand/40" : ""}`}>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        {c.choice && <ChoiceBadge choice={c.choice} />}
        {!c.submitted && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-700/30">Draft</span>}
        {c.mine && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-strong">You</span>}
      </div>
      {c.body && <p className={`whitespace-pre-wrap break-words text-ink ${big ? "text-xl leading-relaxed" : "text-[0.95rem] leading-relaxed"}`}>{c.body}</p>}
      {c.table && <TableView table={c.table} />}
      {c.attachmentId && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/attachments/${c.attachmentId}`} alt="Picture added to this response" className="mt-2 max-h-60 max-w-full rounded-lg border border-line" />
      )}
      {(c.author || (showGroup && c.group)) && <p className="mt-2 text-xs font-semibold text-muted">{[c.author, showGroup ? c.group : null].filter(Boolean).join(" · ")}</p>}
    </li>
  );
}

/**
 * One statement's wall: the statement, exact counts per option, and every response as a note,
 * arranged by group (one column each) or by the option chosen.
 */
export function WallBoard({ w, big = false }: { w: WallView; big?: boolean }) {
  const hasOptions = w.question.options.length > 0;
  const [by, setBy] = useState<"group" | "answer">("group");
  const opts = w.question.options;
  const all = w.columns.flatMap((col) => col.cards.map((c) => ({ ...c, group: w.anonymous || w.scope === "group" ? undefined : col.label })));
  const answerCols = [...opts, ...(w.other ? ["__other"] : []), ...(all.some((c) => !c.choice) ? ["__none"] : [])].map((label) => ({
    key: label, label: label === "__other" ? "Other (renamed option)" : label === "__none" ? "No option chosen" : label,
    cards: all.filter((c) => (label === "__none" ? !c.choice : label === "__other" ? !!c.choice && !opts.includes(c.choice) : c.choice === label)),
  }));
  const cols = by === "answer" && hasOptions ? answerCols : w.columns.map((c) => ({ ...c, cards: c.cards.map((x) => ({ ...x })) }));
  const showGroupOnCard = by === "answer" && !w.anonymous && w.scope === "class";
  const colsCls = cols.length <= 1 ? "grid-cols-1" : cols.length === 2 ? "md:grid-cols-2" : cols.length === 3 ? "md:grid-cols-2 xl:grid-cols-3" : "md:grid-cols-2 xl:grid-cols-4";

  return (
    <div>
      <div className="mb-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{w.question.stageTitle}{w.question.label && !w.question.heading ? ` · ${w.question.parentText ? "Question" : "Statement"} ${w.question.label}` : ""}</p>
        {w.question.heading && <p className="mt-1 font-display text-lg font-semibold text-brand-strong">{w.question.heading}</p>}
        {w.question.parentText && <p className="mt-1 text-sm text-muted">{w.question.parentText}</p>}
        <h2 className={`mt-1 text-ink ${big ? "text-3xl sm:text-4xl" : "text-2xl"}`}>{w.question.text}</h2>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <span className="font-semibold text-ink">{w.total} {w.total === 1 ? "response" : "responses"}</span>
          {w.counts.map((c) => (
            <span key={c.label} className="flex items-center gap-2"><ChoiceBadge choice={c.label} /><strong className="tabular-nums text-ink">{c.count}</strong><span className="text-muted">({w.total ? Math.round((c.count / w.total) * 100) : 0}%)</span></span>
          ))}
          {w.other > 0 && <span className="text-muted">Other: {w.other}</span>}
        </div>
        {hasOptions && w.total > 0 && (
          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-[#e9ecf7]" aria-hidden="true">
            {w.counts.map((c, i) => <span key={c.label} className={["bg-emerald-600", "bg-rose-600", "bg-brand", "bg-amber-500", "bg-sky-600", "bg-violet-600"][/^disagree/i.test(c.label) ? 1 : /^agree/i.test(c.label) ? 0 : 2 + (i % 4)]} style={{ width: `${(c.count / w.total) * 100}%` }} />)}
          </div>
        )}
      </div>

      {hasOptions && (
        <div className="mb-4 inline-flex rounded-lg border border-line-strong bg-surface p-1" role="group" aria-label="Arrange the wall">
          {(["group", "answer"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={by === k} onClick={() => setBy(k)} className={`min-h-10 rounded-md px-4 text-sm font-semibold transition ${by === k ? "bg-brand-strong text-white" : "text-brand-strong hover:bg-brand-soft"}`}>
              {k === "group" ? (w.anonymous ? "All together" : w.scope === "group" ? "Our group" : "By group") : "By answer"}
            </button>
          ))}
        </div>
      )}

      {w.total === 0 && cols.every((c) => c.cards.length === 0) ? (
        <p className="rounded-2xl border border-dashed border-line-strong p-8 text-center text-muted">No responses on this wall yet. They appear here as {w.scope === "class" ? "answers are submitted" : "your group answers"}.</p>
      ) : (
        <div className={`grid gap-4 ${colsCls}`}>
          {cols.map((col) => (
            <section key={col.key} aria-label={col.label} className="min-w-0 rounded-2xl bg-surface-2 p-3 ring-1 ring-line">
              <h3 className="mb-3 flex items-center justify-between gap-2 px-1 font-display text-lg font-semibold text-ink">
                <span className="truncate">{col.label}</span>
                <span className="rounded-full bg-surface px-2.5 py-0.5 text-sm font-semibold text-muted ring-1 ring-line">{col.cards.length}</span>
              </h3>
              {col.cards.length === 0 ? <p className="px-1 pb-2 text-sm text-muted">No responses yet.</p> : (
                <ul className="space-y-3">{col.cards.map((c) => <Note key={c.id} c={c} options={opts} big={big} showGroup={showGroupOnCard} />)}</ul>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
