"use client";
import type { WallView } from "@/components/wall-board";

const PALETTE = ["#9fd0cb", "#e8b384", "#c3b6f2", "#f2a7b5", "#b7d98b", "#f3d2b3"];
const tone = (choice: string, options: string[]) => {
  if (/^(agree|yes|true|confirmed)/i.test(choice)) return "#9fd0cb";
  if (/^(disagree|no|false)/i.test(choice)) return "#f2a7b5";
  return PALETTE[(Math.max(0, options.indexOf(choice)) + 2) % PALETTE.length];
};

/**
 * Every response to one question, laid out for the room screen (from the facilitator's wall for that question).
 * Names are left out unless the facilitator switches them on; with anonymous sharing the groups are merged.
 */
export function ProjectorResponses({ w, imageSrc }: { w: WallView; imageSrc: (id: string) => string }) {
  const opts = w.question.options;
  const cols = w.columns.filter((c) => c.cards.length > 0 || w.columns.length <= 6);
  const n = Math.max(1, cols.length);
  const dense = w.total > 12;
  const gridCls = n === 1 ? "grid-cols-1" : n === 2 ? "lg:grid-cols-2" : n === 3 ? "lg:grid-cols-3" : "lg:grid-cols-3 2xl:grid-cols-4";
  return (
    <div className="mt-[2vh]">
      <div className="rounded-3xl bg-white/[0.07] p-[clamp(1rem,1.8vw,2rem)] ring-1 ring-white/10">
        <p className="text-[clamp(0.8rem,1vw,1.1rem)] font-semibold uppercase tracking-[0.18em] text-[#9fd0cb]">Responses{w.question.label ? ` · Question ${w.question.label}` : ""}</p>
        {w.question.heading && <p className="mt-1 text-[clamp(0.9rem,1.2vw,1.3rem)] font-semibold uppercase tracking-[0.16em] text-[#e8b384]">{w.question.heading}</p>}
        {w.question.parentText && <p className="mt-1 text-[clamp(1rem,1.3vw,1.4rem)] text-white/60">{w.question.parentText}</p>}
        <p className="mt-1 text-[clamp(1.4rem,2.4vw,2.6rem)] leading-tight text-white">{w.question.text}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[clamp(1rem,1.3vw,1.4rem)]">
          <span className="font-semibold text-white">{w.total} {w.total === 1 ? "response" : "responses"}</span>
          {w.counts.map((c) => (
            <span key={c.label} className="flex items-center gap-2">
              <span className="rounded-full px-3 py-0.5 font-semibold text-[#0c1a20]" style={{ background: tone(c.label, opts) }}>{c.label}</span>
              <strong className="tabular-nums">{c.count}</strong><span className="text-white/55">{w.total ? `${Math.round((c.count / w.total) * 100)}%` : "0%"}</span>
            </span>
          ))}
          {w.drafts > 0 && <span className="text-white/55">{w.drafts} not yet submitted</span>}
        </div>
      </div>

      {w.total === 0 ? (
        <p className="mt-[4vh] text-center text-[clamp(1.3rem,2vw,2rem)] text-white/55">No responses yet. They appear here as participants write them.</p>
      ) : (
        <div className={`mt-[2.4vh] grid gap-[1.4vw] ${gridCls}`}>
          {cols.map((col) => (
            <section key={col.key} aria-label={col.label} className="min-w-0 rounded-3xl bg-white/[0.04] p-[clamp(0.6rem,1vw,1.2rem)] ring-1 ring-white/10">
              <h3 className="mb-[1.2vh] flex items-center justify-between gap-2 px-1 font-display text-[clamp(1.1rem,1.6vw,1.8rem)] font-semibold text-[#f3d2b3]">
                <span className="truncate">{col.label}</span>
                <span className="rounded-full bg-white/10 px-3 py-0.5 text-[clamp(0.85rem,1vw,1.1rem)] text-white/70">{col.cards.length}</span>
              </h3>
              {col.cards.length === 0 ? <p className="px-1 text-[clamp(0.9rem,1.1vw,1.2rem)] text-white/40">No responses yet</p> : (
                <ul className="space-y-[1.2vh]">
                  {col.cards.map((c) => (
                    <li key={c.id} className="rounded-2xl bg-white/[0.09] p-[clamp(0.7rem,1vw,1.2rem)] ring-1 ring-white/10" style={c.choice ? { boxShadow: `inset 0 4px 0 ${tone(c.choice, opts)}` } : undefined}>
                      {(c.choice || !c.submitted) && (
                        <p className="mb-1.5 flex flex-wrap gap-2">
                          {c.choice && <span className="rounded-full px-3 py-0.5 text-[clamp(0.85rem,1vw,1.1rem)] font-semibold text-[#0c1a20]" style={{ background: tone(c.choice, opts) }}>{c.choice}</span>}
                          {!c.submitted && <span className="rounded-full bg-white/10 px-3 py-0.5 text-[clamp(0.8rem,0.95vw,1rem)] font-semibold text-white/70 ring-1 ring-white/20">Draft</span>}
                        </p>
                      )}
                      {c.body && <p className={`whitespace-pre-wrap break-words leading-snug text-white ${dense ? "text-[clamp(1rem,1.3vw,1.45rem)]" : "text-[clamp(1.15rem,1.7vw,1.9rem)]"}`}>{c.body}</p>}
                      {c.table && (
                        <div className="mt-2 overflow-x-auto">
                          <table className="min-w-full border-collapse text-[clamp(0.9rem,1.1vw,1.2rem)]">
                            <thead><tr>{c.table.columns.map((h, i) => <th key={i} scope="col" className="border border-white/25 bg-white/10 p-2 text-left">{h}</th>)}</tr></thead>
                            <tbody>{c.table.rows.map((r, ri) => <tr key={ri}>{r.map((x, ci) => <td key={ci} className="border border-white/20 p-2">{x}</td>)}</tr>)}</tbody>
                          </table>
                        </div>
                      )}
                      {c.attachmentId && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={imageSrc(c.attachmentId)} alt="Picture added to this response" className="mt-2 max-h-[40vh] max-w-full rounded-xl" />
                      )}
                      {c.author && <p className="mt-1.5 text-[clamp(0.8rem,0.95vw,1rem)] font-semibold text-white/55">{c.author}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
