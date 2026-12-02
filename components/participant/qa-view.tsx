"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, errText, ApiError } from "@/lib/client/api";
import { Card, Button, Alert, Badge, inputCls } from "@/components/ui";
import { timeText } from "@/components/participant/entry-view";
import { RichText } from "@/components/rich-text";

interface QaQ { id: string; body: string; votes: number; voted: boolean; mine: boolean; answered: boolean; hidden: boolean; createdAt: number }
interface QaFeed { stage: { id: string; title: string; instructions: string; availability: string }; canAsk: boolean; blockedReason: { code: string; message: string } | null; questions: QaQ[]; stamp: string; limit: { body: number }; unchanged?: boolean }

/**
 * A Q&A part as participants see it: ask a question, read everyone's questions (never with names), and press
 * "I have this question too". The facilitator can put the questions on the projector at any moment.
 */
export function QaView({ stageId }: { stageId: string }) {
  const [f, setF] = useState<QaFeed | null>(null);
  const [err, setErr] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [sort, setSort] = useState<"new" | "top">("new");
  const stamp = useRef("");

  const load = useCallback(async (force = false) => {
    try {
      const r = await api<QaFeed>("GET", `/stages/${stageId}/qa${!force && stamp.current ? `?stamp=${stamp.current}` : ""}`);
      if (r.unchanged) return;
      stamp.current = r.stamp; setF(r); setErr("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) window.location.href = "/recover";
      else setErr(errText(e));
    }
  }, [stageId]);
  useEffect(() => { void load(true); const t = setInterval(() => void load(), 4000); return () => clearInterval(t); }, [load]);

  async function ask() {
    if (!text.trim() || busy) return;
    setBusy(true); setMsg(""); setErr("");
    try { await api("POST", `/stages/${stageId}/qa`, { body: text.trim() }); setText(""); setMsg("Your question has been added."); await load(true); }
    catch (e) { setErr(errText(e)); }
    finally { setBusy(false); }
  }
  const act = async (fn: () => Promise<unknown>) => { setErr(""); try { await fn(); await load(true); } catch (e) { setErr(errText(e)); } };

  if (!f) return err ? <Alert kind="error">{err}</Alert> : <p role="status">Loading…</p>;
  const list = [...f.questions].sort((a, b) => (sort === "top" ? b.votes - a.votes || b.createdAt - a.createdAt : b.createdAt - a.createdAt));
  const open = list.filter((q) => !q.answered);
  const answered = list.filter((q) => q.answered);

  const Item = ({ q }: { q: QaQ }) => (
    <li className={`rounded-xl border p-4 ${q.mine ? "border-brand" : "border-line"} ${q.answered ? "bg-surface-2" : "bg-surface"}`}>
      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-sm">
        {q.mine && <Badge tone="blue">You asked this</Badge>}
        {q.answered && <Badge tone="green">Answered</Badge>}
        {q.hidden && <Badge tone="amber">Hidden by your facilitator</Badge>}
        <span className="text-muted">{timeText(q.createdAt)}</span>
      </div>
      <p className="whitespace-pre-wrap break-words text-lg text-ink">{q.body}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {!q.mine && !q.hidden && (
          <button type="button" aria-pressed={q.voted} disabled={!f.canAsk} onClick={() => void act(() => api("POST", `/qa/${q.id}/vote`, { voted: !q.voted }))}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition disabled:opacity-50 ${q.voted ? "border-brand-strong bg-brand-strong text-white" : "border-line-strong bg-surface text-brand-strong hover:border-brand hover:bg-brand-soft"}`}>
            <span aria-hidden="true">✋</span>{q.voted ? "You have this question too" : "I have this question too"}
          </button>
        )}
        <span className="text-sm text-muted">{q.votes} {q.votes === 1 ? "person has" : "people have"} this question too</span>
        {q.mine && !q.answered && f.canAsk && <Button variant="ghost" onClick={() => { if (confirm("Withdraw this question?")) void act(() => api("DELETE", `/qa/${q.id}`)); }}>Withdraw</Button>}
      </div>
    </li>
  );

  return (
    <div className="space-y-6">
      {err && <Alert kind="error">{err}</Alert>}
      {msg && <Alert kind="success">{msg}</Alert>}
      <Card>
        {f.stage.instructions && <RichText text={f.stage.instructions} className="mb-3" />}
        {f.canAsk ? (
          <form onSubmit={(e) => { e.preventDefault(); void ask(); }}>
            <label htmlFor="qa-ask" className="mb-1 block text-lg font-semibold text-ink">Ask a question</label>
            <textarea id="qa-ask" className={`${inputCls} min-h-24`} maxLength={f.limit.body} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your question here" />
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={busy || !text.trim()}>{busy ? "Sending…" : "Send my question"}</Button>
              <span className="text-sm text-muted">{text.length} / {f.limit.body}. Other participants and the projector do not see your name.</span>
            </div>
          </form>
        ) : <Alert kind="info">{f.blockedReason?.code === "stage_closed" ? "This Q&A is closed. You can still read the questions." : f.blockedReason?.message ?? "You cannot ask questions at the moment."}</Alert>}
      </Card>

      <section aria-label="Questions from the class">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Questions from the class <Badge>{f.questions.length}</Badge></h2>
          <div role="group" aria-label="Order" className="flex gap-1 rounded-lg border border-line p-1">
            {([["new", "Newest"], ["top", "Most asked"]] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSort(k)} className={`min-h-9 rounded-md px-3 text-sm font-semibold ${sort === k ? "bg-brand-strong text-white" : "text-muted hover:text-ink"}`}>{l}</button>
            ))}
          </div>
        </div>
        {f.questions.length === 0 ? <Card><p>No questions yet. Be the first to ask one.</p></Card> : (
          <>
            <ul className="space-y-3">{open.map((q) => <Item key={q.id} q={q} />)}</ul>
            {answered.length > 0 && (
              <>
                <h3 className="mb-2 mt-6 text-lg font-semibold text-muted">Answered</h3>
                <ul className="space-y-3">{answered.map((q) => <Item key={q.id} q={q} />)}</ul>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
