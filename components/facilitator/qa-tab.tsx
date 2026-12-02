"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errText } from "@/lib/client/api";
import { Card, Button, Alert, Badge } from "@/components/ui";
import type { Detail, Act } from "./types";

interface FQ { id: string; body: string; votes: number; answered: boolean; hidden: boolean; createdAt: number; authorName: string; groupName: string | null }
interface Part { stageId: string; title: string; enabled: boolean; visible: boolean; availability: string; questions: FQ[] }

/**
 * The facilitator's list of participants' questions, with names (participants and the projector never see them).
 * Mark questions answered, hide them from participants and the projector, or remove them.
 */
export function QaTab({ d, act }: { d: Detail; act: Act }) {
  const [parts, setParts] = useState<Part[] | null>(null);
  const [err, setErr] = useState("");
  const [sort, setSort] = useState<"top" | "new">("new");
  const archived = d.session.status === "archived";
  const load = useCallback(() => api<{ parts: Part[] }>("GET", `/sessions/${d.session.id}/qa`).then((r) => { setParts(r.parts); setErr(""); }).catch((e) => setErr(errText(e))), [d.session.id]);
  useEffect(() => { void load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);
  const run: Act = async (fn, ok) => { await act(fn, ok); await load(); };

  if (!parts) return err ? <Alert kind="error">{err}</Alert> : <p role="status">Loading…</p>;
  if (parts.length === 0) return <Card><p>This session has no Q&amp;A part. Add one in the Parts tab.</p></Card>;
  return (
    <div className="space-y-6">
      {err && <Alert kind="error">{err}</Alert>}
      <Alert kind="info">Participants and the projector see the questions without names. Names are shown only here. To put the questions on the room screen, open the projector view and choose Q&amp;A (key 7); click a question there to show it large.</Alert>
      {parts.map((p) => {
        const list = [...p.questions].sort((a, b) => Number(a.answered) - Number(b.answered) || (sort === "top" ? b.votes - a.votes || b.createdAt - a.createdAt : b.createdAt - a.createdAt));
        return (
          <Card key={p.stageId}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold">{p.title}</h2>
                <Badge tone={!p.enabled ? "gray" : p.availability === "open" ? "green" : p.availability === "closed" ? "amber" : "gray"}>{!p.enabled ? "Not used" : p.availability === "open" ? "Open: participants can ask" : p.availability === "closed" ? "Closed (read only)" : "Locked"}</Badge>
                <Badge>{p.questions.length} {p.questions.length === 1 ? "question" : "questions"}</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.enabled && p.availability !== "open" && <Button disabled={d.session.status !== "live"} onClick={() => void run(() => api("PATCH", `/stages/${p.stageId}`, { availability: "open" }), "Q&A opened. Participants can ask questions now.")}>Open for participants</Button>}
                {p.availability === "open" && <Button variant="secondary" onClick={() => void run(() => api("PATCH", `/stages/${p.stageId}`, { availability: "closed" }), "Q&A closed. Participants can still read the questions.")}>Close</Button>}
                <div role="group" aria-label="Order" className="flex gap-1 rounded-lg border border-line p-1">
                  {([["new", "Newest"], ["top", "Most asked"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSort(k)} className={`min-h-9 rounded-md px-3 text-sm font-semibold ${sort === k ? "bg-brand-strong text-white" : "text-muted hover:text-ink"}`}>{l}</button>)}
                </div>
              </div>
            </div>
            {list.length === 0 ? <p className="text-sm text-muted">No questions yet.</p> : (
              <ul className="space-y-2">
                {list.map((q) => (
                  <li key={q.id} className={`rounded-lg border p-3 ${q.hidden ? "border-dashed border-line-strong bg-transparent" : q.answered ? "border-line bg-surface-2" : "border-line bg-surface"}`}>
                    <div className="mb-1 flex flex-wrap items-center gap-2 text-sm">
                      <strong>{q.authorName}</strong>{q.groupName && <span className="text-muted">· {q.groupName}</span>}
                      <span className="text-muted">· {new Date(q.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      <Badge tone={q.votes ? "amber" : "gray"}>{q.votes} also {q.votes === 1 ? "has" : "have"} this question</Badge>
                      {q.answered && <Badge tone="green">Answered</Badge>}
                      {q.hidden && <Badge>Hidden</Badge>}
                    </div>
                    <p className={`whitespace-pre-wrap break-words ${q.hidden ? "text-muted" : "text-ink"}`}>{q.body}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button variant={q.answered ? "secondary" : "primary"} disabled={archived} onClick={() => void run(() => api("PATCH", `/qa/${q.id}`, { answered: !q.answered }), q.answered ? "Marked as not answered." : "Marked as answered.")}>{q.answered ? "Mark as not answered" : "Mark as answered"}</Button>
                      <Button variant="secondary" disabled={archived} onClick={() => void run(() => api("PATCH", `/qa/${q.id}`, { hidden: !q.hidden }), q.hidden ? "Shown again to participants and on the projector." : "Hidden from participants and the projector.")}>{q.hidden ? "Show again" : "Hide"}</Button>
                      <Button variant="danger" disabled={archived} onClick={() => { if (confirm("Remove this question for good? It disappears for everyone, including the person who asked it.")) void run(() => api("POST", `/qa/${q.id}/remove`, {}), "Question removed."); }}>Remove</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}
    </div>
  );
}
