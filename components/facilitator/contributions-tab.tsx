"use client";
import { ChoiceBadge } from "@/components/participant/entry-view";
import { useCallback, useEffect, useState } from "react";
import { api, errText } from "@/lib/client/api";
import { Card, Button, Alert, Badge, Field, inputCls } from "@/components/ui";
import { TableView, timeText } from "@/components/participant/entry-view";
import type { Detail, Act } from "./types";
import type { TableData } from "@/components/participant/types";

interface E { reactions?: { total: number; byType: Record<string, number> }; id: string; groupId: string; stageId: string; questionId: string | null; choice?: string | null; authorId: string; authorName: string; kind: "text" | "table"; body: string; tags: string[]; table: TableData | null; attachmentId: string | null; version: number; updatedAt: number; hidden: boolean; submittedAt?: number | null }

export function ContributionsTab({ d, act }: { d: Detail; act: Act }) {
  const [stageId, setStageId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [sort, setSort] = useState("");
  const [questionId, setQuestionId] = useState("");
  const [questions, setQuestions] = useState<{ id: string; label: string }[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [entries, setEntries] = useState<E[] | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    const q = new URLSearchParams();
    if (stageId) q.set("stageId", stageId);
    if (groupId) q.set("groupId", groupId);
    if (sort) q.set("sort", sort);
    if (stageId && questionId) q.set("questionId", questionId);
    return api<{ entries: E[] }>("GET", `/sessions/${d.session.id}/entries?${q}`).then((r) => { setEntries(r.entries); setErr(""); }).catch((e) => setErr(errText(e)));
  }, [d.session.id, stageId, groupId, sort, questionId]);
  useEffect(() => { void load(); const t = setInterval(load, 6000); return () => clearInterval(t); }, [load]);
  const gname = (id: string) => d.groups.find((g) => g.id === id)?.name ?? "?";
  const sname = (id: string) => d.stages.find((s) => s.id === id)?.title ?? "?";
  // statements / questions of the chosen part, for the filter
  useEffect(() => {
    setQuestionId("");
    if (!stageId) { setQuestions([]); return; }
    void api<{ stages: { id: string; questions: { id: string; heading: string; text: string; parentId: string | null }[] }[] }>("GET", `/sessions/${d.session.id}/stages`).then((r) => {
      const qs = r.stages.find((x) => x.id === stageId)?.questions ?? [];
      let n = 0; let k = 0;
      setQuestions(qs.map((q) => { if (!q.parentId) { n++; k = 0; } else k++; const num = q.parentId ? `${n}${String.fromCharCode(96 + k)}` : `${n}`; return { id: q.id, label: `${num}. ${q.heading ? `${q.heading}: ` : ""}${q.text}`.slice(0, 90) }; }));
    }).catch(() => {});
  }, [stageId, d.session.id]);
  // keep the selection to entries still on screen
  useEffect(() => { if (entries) setSel((cur) => new Set([...cur].filter((id) => entries.some((e) => e.id === id)))); }, [entries]);
  const toggle = (id: string, on: boolean) => setSel((cur) => { const n = new Set(cur); if (on) n.add(id); else n.delete(id); return n; });
  const archived = d.session.status === "archived";
  const scopeText = [stageId ? sname(stageId) : "every part", groupId ? gname(groupId) : "every group", stageId && questionId ? "the chosen question" : null].filter(Boolean).join(", ");
  const clearSelected = () => {
    if (!sel.size) return;
    if (!confirm(`Clear ${sel.size} selected ${sel.size === 1 ? "response" : "responses"}?\n\nThey disappear from the group workspace, walls, class results, sharing and exports, and their authors can answer again. This cannot be undone from the app.`)) return;
    void act(async () => { const r = await api<{ cleared: number }>("POST", `/sessions/${d.session.id}/entries/clear`, { entryIds: [...sel], confirm: true }); setSel(new Set()); return r; }, `Cleared ${sel.size} ${sel.size === 1 ? "response" : "responses"}.`).then(load);
  };
  const clearAll = () => {
    const typed = prompt(`Clear ALL participant responses in: ${scopeText}?\n\nThis removes ${entries?.length ?? 0} ${entries?.length === 1 ? "response" : "responses"} shown here${!questionId ? " and the groups' jointly written group responses" : ""}, reopens any group submissions they belong to, and lets everyone answer again. It cannot be undone from the app.\n\nType CLEAR to confirm.`);
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== "CLEAR") { alert("Nothing was cleared. Type CLEAR to confirm."); return; }
    void act(async () => { await api("POST", `/sessions/${d.session.id}/entries/clear`, { all: true, confirm: true, stageId: stageId || undefined, groupId: groupId || undefined, questionId: stageId && questionId ? questionId : undefined }); setSel(new Set()); }, `All responses in ${scopeText} cleared.`).then(load);
  };
  const individualStage = (id: string) => d.stages.find((s) => s.id === id)?.submitMode === "individual";
  // One step to the projector: each chosen response becomes a copy that only the projector shows (see the Sharing tab to also share it with the class).
  // The confirmation is shown right beside the buttons, because the page may be scrolled down a long list.
  const [pmsg, setPmsg] = useState("");
  const [onScreen, setOnScreen] = useState<Set<string>>(new Set());
  const showOnProjector = async (ids: string[]) => {
    const chosen = ids.slice(0, 50);
    if (!chosen.length) return;
    setPmsg(""); 
    try {
      const r = await api<{ shown: number; skipped: number }>("POST", `/sessions/${d.session.id}/projector/show`, { entryIds: chosen });
      setOnScreen((cur) => new Set([...cur, ...chosen]));
      setPmsg(`${r.shown} ${r.shown === 1 ? "response is" : "responses are"} now on the projector${ids.length > 50 ? " (the first 50 of the ones you chose)" : ""}${r.skipped ? `; ${r.skipped} could not be shown` : ""}. In the projector view choose “Shared” (key 4) and use the arrow keys to step through them.`);
    } catch (e) { setErr(errText(e)); }
  };
  const clearProjector = async () => {
    if (!confirm("Take everything off the projector? Responses that were only on the projector are removed. Anything you shared with the class stays on the class board.")) return;
    setPmsg("");
    try { await api("POST", `/sessions/${d.session.id}/projector/clear`, {}); setOnScreen(new Set()); setPmsg("The projector is clear."); } catch (e) { setErr(errText(e)); }
  };

  return (
    <div>
      <Card className="mb-4">
        <div className="grid gap-x-4 sm:grid-cols-3">
          <Field label="Order">{(id) => <select id={id} className={inputCls} value={sort} onChange={(e) => setSort(e.target.value)}><option value="">Oldest first</option><option value="reactions">Most reactions (engagement, not correctness)</option>{d.session.reactionConfig.types.map((t) => <option key={t.key} value={`type:${t.key}`}>Most “{t.label}”</option>)}</select>}</Field>
          <Field label="Part">{(id) => <select id={id} className={inputCls} value={stageId} onChange={(e) => setStageId(e.target.value)}><option value="">All parts</option>{d.stages.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>}</Field>
          <Field label="Group">{(id) => <select id={id} className={inputCls} value={groupId} onChange={(e) => setGroupId(e.target.value)}><option value="">All groups</option>{d.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}</Field>
        </div>
        {stageId && questions.length > 0 && (
          <Field label="Statement or question">{(id) => <select id={id} className={inputCls} value={questionId} onChange={(e) => setQuestionId(e.target.value)}><option value="">All statements and questions in this part</option>{questions.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}</select>}</Field>
        )}
        <p className="text-sm text-slate-700">You see every group's entries with the author's name. Participants only ever see their own group's entries until you share something.</p>
      </Card>
      {entries && entries.length > 0 && (
        <Card className="mb-4" label="Choose responses">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" checked={sel.size > 0 && sel.size === entries.length} ref={(el) => { if (el) el.indeterminate = sel.size > 0 && sel.size < entries.length; }} onChange={(e) => setSel(e.target.checked ? new Set(entries.map((x) => x.id)) : new Set())} /> Select all shown ({entries.length})</label>
            <span className="text-sm text-muted">{sel.size} selected. Tick the responses you want, then choose what to do with them.</span>
          </div>
          <div className="mt-3 rounded-xl border border-accent/30 bg-accent-soft/50 p-3 sm:p-4">
            <p className="mb-2 font-semibold text-ink"><span aria-hidden="true">▶ </span>Show on the projector</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={archived || sel.size === 0} onClick={() => void showOnProjector([...sel])}>Show selected on projector{sel.size ? ` (${sel.size})` : ""}</Button>
              <Button variant="secondary" disabled={archived || entries.every((x) => x.hidden)} onClick={() => void showOnProjector(entries.filter((x) => !x.hidden).map((x) => x.id))}>Show all shown on projector</Button>
              <Button variant="secondary" disabled={archived} onClick={() => void clearProjector()}>Take everything off the projector</Button>
              <a href={`/facilitator/sessions/${d.session.id}/projector`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-brand-strong underline">Open projector view <span className="sr-only">(opens in a new window)</span></a>
            </div>
            {pmsg && <div className="mt-3"><Alert kind="success">{pmsg}</Alert></div>}
            <p className="mt-2 text-sm text-muted">Pick a part (and a question) above to narrow the list first. The projector shows each response as a copy, labelled the way you share work with the class (group names or “Sample Response 3”). Participants do not see these on their own devices unless you also share them with the class.</p>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3">
            <span className="text-sm font-semibold text-ink">Clear responses</span>
            <span className="ml-auto flex flex-wrap gap-2">
              <Button variant="secondary" disabled={archived || sel.size === 0} onClick={clearSelected}>Clear selected{sel.size ? ` (${sel.size})` : ""}</Button>
              <Button variant="danger" disabled={archived} onClick={clearAll}>Clear all responses{stageId || groupId ? " shown" : ""}</Button>
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">Clearing removes responses for everyone, including from walls and class results, so the activity can run again. “Clear all” follows the filters above: now {scopeText}.</p>
        </Card>
      )}
      {err && <Alert kind="error">{err}</Alert>}
      {!entries ? <p role="status">Loading…</p> : entries.length === 0 ? <Card><p>No contributions yet.</p></Card> : (
        <ul className="space-y-3">
          {entries.map((e) => (
            <li key={e.id}>
              <Card as="div" className={sel.has(e.id) ? "border-red-300 bg-red-50/30" : ""}>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="flex flex-wrap items-center gap-x-1"><input type="checkbox" className="mr-2 h-5 w-5" aria-label={`Select the response by ${e.authorName} from ${timeText(e.updatedAt)}`} checked={sel.has(e.id)} onChange={(ev) => toggle(e.id, ev.target.checked)} /><strong>{e.authorName}</strong> · {gname(e.groupId)} · {sname(e.stageId)} · {timeText(e.updatedAt)} · version {e.version} {e.reactions && e.reactions.total > 0 && <Badge>{e.reactions.total} reactions</Badge>} {e.hidden && <Badge tone="red">Hidden from group</Badge>} {individualStage(e.stageId) && (e.submittedAt ? <Badge tone="green">Submitted</Badge> : <Badge tone="amber">Draft, not submitted</Badge>)}</span>
                  <span className="flex flex-wrap gap-2">
                    <Button disabled={d.session.status === "archived" || e.hidden} aria-label={`Show the response by ${e.authorName} on the projector`} onClick={() => void showOnProjector([e.id])}>{onScreen.has(e.id) ? "✓ On the projector" : "Show on projector"}</Button>
                    <Button variant="secondary" disabled={d.session.status === "archived" || e.hidden} onClick={() => { if (confirm("Share this entry with the whole class? It becomes a frozen copy. Check the text for anything that could identify someone.")) void act(() => api("POST", `/sessions/${d.session.id}/publications`, { sourceType: "entry", sourceId: e.id, labelMode: d.session.anonymiseDefault ? "anonymous" : "group" }), "Shared with the class. Manage it on the Sharing tab."); }}>Share with class</Button>
                    {individualStage(e.stageId) && e.submittedAt && <Button variant="secondary" disabled={d.session.status === "archived"} onClick={() => { if (confirm(`Return this answer to ${e.authorName} so they can change it? It stops counting in the class results until they submit it again.`)) void act(() => api("POST", `/entries/${e.id}/return`, {}), "Answer returned. The participant can change it and submit again.").then(load); }}>Return to participant</Button>}
                    <Button variant="secondary" disabled={d.session.status === "archived"} onClick={() => void act(() => api("POST", `/entries/${e.id}/hide`, { hidden: !e.hidden }), e.hidden ? "Entry is visible to the group again." : "Entry hidden from the group.").then(load)}>{e.hidden ? "Show to group again" : "Hide from group"}</Button>
                  </span>
                </div>
                {e.choice && <p className="mb-1"><ChoiceBadge choice={e.choice} /></p>}
                {e.body && <p className="whitespace-pre-wrap break-words">{e.body}</p>}
                {e.table && <TableView table={e.table} />}
                {e.attachmentId && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/attachments/${e.attachmentId}`} alt={`Picture by ${e.authorName}`} className="mt-2 max-h-60 rounded border border-line" />
                )}
                {e.tags.length > 0 && <p className="mt-2 flex flex-wrap gap-1">{e.tags.map((t) => <Badge key={t} tone="blue">{t}</Badge>)}</p>}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
