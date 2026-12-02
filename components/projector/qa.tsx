"use client";

export interface ProjectorQaItem { id: string; body: string; votes: number; answered: boolean; createdAt: number }

/**
 * The room's questions on the projector, without names. One question can be brought to the front (spotlight);
 * otherwise they are shown as cards, open questions first, answered ones faded at the end.
 */
export function ProjectorQa({ items, focusId, onFocus, sort, hideAnswered }: { items: ProjectorQaItem[]; focusId: string | null; onFocus: (id: string | null) => void; sort: "top" | "new"; hideAnswered: boolean }) {
  const focus = focusId ? items.find((q) => q.id === focusId) ?? null : null;
  const ordered = [...items].sort((a, b) => Number(a.answered) - Number(b.answered) || (sort === "top" ? b.votes - a.votes || a.createdAt - b.createdAt : b.createdAt - a.createdAt));
  const list = hideAnswered ? ordered.filter((q) => !q.answered) : ordered;
  const open = items.filter((q) => !q.answered).length;

  if (focus) return (
    <div className="m-auto w-full max-w-[1400px] fade-up">
      <p className="text-[clamp(1rem,1.3vw,1.4rem)] font-semibold uppercase tracking-[0.2em] text-[#9fd0cb]">Question from the room{focus.answered ? " · answered" : ""}</p>
      <p className="mt-[3vh] whitespace-pre-wrap break-words font-display text-[clamp(2.2rem,4.6vw,5rem)] font-semibold leading-[1.1] text-white">{focus.body}</p>
      <p className="mt-[3vh] text-[clamp(1.1rem,1.6vw,1.7rem)] text-white/65"><span aria-hidden="true">✋ </span>{focus.votes} {focus.votes === 1 ? "other person has" : "other people have"} this question too</p>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1500px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[clamp(0.9rem,1.2vw,1.25rem)] font-semibold uppercase tracking-[0.2em] text-white/55">Questions and answers</p>
          <h1 className="mt-1 font-display text-[clamp(2rem,4vw,4.2rem)] font-semibold leading-[1.05]">Your questions</h1>
        </div>
        <p className="text-[clamp(1rem,1.4vw,1.5rem)] text-white/70"><strong className="text-white">{open}</strong> open · {items.length - open} answered</p>
      </div>
      {list.length === 0 ? (
        <p className="mt-[8vh] text-center text-[clamp(1.4rem,2.2vw,2.2rem)] text-white/55">{items.length ? "All questions have been answered." : "No questions yet. Questions appear here as soon as they are asked."}</p>
      ) : (
        <ul className={`mt-[3vh] grid gap-[1.4vw] ${list.length > 4 ? "lg:grid-cols-2" : ""} ${list.length > 10 ? "2xl:grid-cols-3" : ""}`}>
          {list.map((q) => (
            <li key={q.id}>
              <button type="button" onClick={() => onFocus(q.id)} title="Show this question large"
                className={`flex h-full w-full flex-col rounded-3xl p-[clamp(1rem,1.6vw,1.8rem)] text-left ring-1 transition hover:ring-[#9fd0cb] ${q.answered ? "bg-white/[0.03] text-white/45 ring-white/10" : "bg-white/[0.08] text-white ring-white/15"}`}>
                <span className={`whitespace-pre-wrap break-words leading-snug ${list.length > 6 ? "text-[clamp(1.1rem,1.6vw,1.8rem)]" : "text-[clamp(1.4rem,2.2vw,2.4rem)]"}`}>{q.body}</span>
                <span className="mt-auto flex flex-wrap items-center gap-3 pt-3 text-[clamp(0.9rem,1.1vw,1.2rem)]">
                  <span className={`rounded-full px-3 py-0.5 font-semibold ${q.votes ? "bg-[#e8b384] text-[#0c1a20]" : "bg-white/10 text-white/60"}`}><span aria-hidden="true">✋ </span>{q.votes}</span>
                  {q.answered && <span className="rounded-full bg-[#9fd0cb]/20 px-3 py-0.5 font-semibold text-[#9fd0cb]">Answered</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
