"use client";
import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, errText, ApiError } from "@/lib/client/api";
import { Shell, Alert, Button, SignOutButton } from "@/components/ui";
import { WallBoard, type WallView } from "@/components/wall-board";

interface Q { id: string; heading: string; text: string; parentId: string | null; options: string[]; wall: "off" | "group" | "class"; visible: boolean }
interface St { id: string; title: string; questions: Q[] }

const WALL_LABEL = { off: "Not shared", group: "Each group sees its own", class: "Everyone sees all groups" } as const;

/** The facilitator's wall for one statement: every group's responses on one page, ready for the projector. */
export default function FacilitatorWallPage({ params }: { params: Promise<{ id: string; qid: string }> }) {
  const { id, qid } = use(params);
  const [w, setW] = useState<WallView | null>(null);
  const [stages, setStages] = useState<St[]>([]);
  const [drafts, setDrafts] = useState(false);
  const [hideNames, setHideNames] = useState(false);
  const [big, setBig] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const stamp = useRef("");

  const load = useCallback(async (force = false) => {
    try {
      const q = new URLSearchParams();
      if (drafts) q.set("drafts", "1");
      if (hideNames) q.set("names", "0");
      if (!force && stamp.current) q.set("stamp", stamp.current);
      const r = await api<{ wall?: WallView; unchanged?: boolean; stamp?: string }>("GET", `/questions/${qid}/wall?${q}`);
      if (r.unchanged) return;
      stamp.current = r.wall!.stamp; setW(r.wall!); setErr("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) window.location.href = "/facilitator";
      else setErr(errText(e));
    }
  }, [qid, drafts, hideNames]);
  const loadStages = useCallback(() => api<{ stages: St[] }>("GET", `/sessions/${id}/stages`).then((r) => setStages(r.stages)).catch(() => {}), [id]);
  useEffect(() => { stamp.current = ""; void load(true); const t = setInterval(() => void load(), 4000); return () => clearInterval(t); }, [load]);
  useEffect(() => { void loadStages(); }, [loadStages]);
  useEffect(() => {
    const onFs = () => setBig(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // every question with response options (statements) in this part, for the previous / next buttons
  const stage = stages.find((s) => s.questions.some((q) => q.id === qid));
  const list = stage ? stage.questions.filter((q) => q.options.length > 0 || q.wall !== "off" || q.id === qid) : [];
  const at = list.findIndex((q) => q.id === qid);
  const prev = at > 0 ? list[at - 1] : null;
  const next = at >= 0 && at < list.length - 1 ? list[at + 1] : null;
  const mode = w?.question.wall ?? "off";

  async function setMode(m: "off" | "group" | "class") {
    setErr(""); setNote("");
    try {
      await api("PATCH", `/questions/${qid}`, { wall: m });
      setNote(m === "off" ? "Participants can no longer open this wall." : m === "group" ? "Each group can now open a wall of its own responses." : "Everyone can now open the wall with every group's submitted responses.");
      stamp.current = ""; await load(true); void loadStages();
    } catch (e) { setErr(errText(e)); }
  }

  async function clearWall() {
    const n = (w?.total ?? 0) + (drafts ? 0 : w?.drafts ?? 0);
    const typed = prompt(`Clear all ${n} ${n === 1 ? "response" : "responses"} to this statement, from every group (drafts included)?\n\nThey disappear from the walls, class results and group workspaces, and everyone can answer again. This cannot be undone from the app.\n\nType CLEAR to confirm.`);
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== "CLEAR") { setErr("Nothing was cleared. Type CLEAR to confirm."); return; }
    setErr(""); setNote("");
    try {
      const r = await api<{ cleared: number }>("POST", `/sessions/${id}/entries/clear`, { all: true, confirm: true, stageId: w!.question.stageId, questionId: qid });
      setNote(`Cleared ${r.cleared} ${r.cleared === 1 ? "response" : "responses"}.`); stamp.current = ""; await load(true);
    } catch (e) { setErr(errText(e)); }
  }

  const controls = (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <fieldset className="flex flex-wrap items-center gap-1 rounded-lg border border-line-strong bg-surface p-1">
        <legend className="sr-only">Who can open this wall</legend>
        {(["off", "group", "class"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => void setMode(m)} className={`min-h-10 rounded-md px-3 text-sm font-semibold transition ${mode === m ? "bg-brand-strong text-white" : "text-brand-strong hover:bg-brand-soft"}`}>{WALL_LABEL[m]}</button>
        ))}
      </fieldset>
      <label className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={drafts} onChange={(e) => setDrafts(e.target.checked)} /> Include drafts (only you see them)</label>
      <label className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={hideNames} onChange={(e) => setHideNames(e.target.checked)} /> Hide names (for the projector)</label>
      <Button variant="danger" disabled={!w || w.total + (drafts ? 0 : w.drafts) === 0} onClick={() => void clearWall()}>Clear responses to this statement</Button>
      <Button variant="secondary" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => setBig((b) => !b)); }}>{big ? "Exit full screen" : "Full screen"}</Button>
    </div>
  );

  return (
    <Shell wide right={<SignOutButton />}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link href={`/facilitator/sessions/${id}`} className="font-semibold text-muted hover:text-brand-strong">← Back to the session</Link>
        <span className="flex gap-2">
          {prev && <Link className="rounded-lg border border-line-strong bg-surface px-3 py-2 font-semibold text-brand-strong hover:bg-brand-soft" href={`/facilitator/sessions/${id}/wall/${prev.id}`}>← Previous{prev.heading ? `: ${prev.heading}` : ""}</Link>}
          {next && <Link className="rounded-lg border border-line-strong bg-surface px-3 py-2 font-semibold text-brand-strong hover:bg-brand-soft" href={`/facilitator/sessions/${id}/wall/${next.id}`}>Next{next.heading ? `: ${next.heading}` : ""} →</Link>}
        </span>
      </div>
      <h1 className="mb-3 text-3xl text-ink">Statement wall</h1>
      {!big && controls}
      {big && <div className="mb-3 flex justify-end"><Button variant="secondary" onClick={() => void document.exitFullscreen().catch(() => setBig(false))}>Exit full screen</Button></div>}
      {err && <Alert kind="error">{err}</Alert>}
      {note && <Alert kind="success">{note}</Alert>}
      {!big && w && (
        <p className="mb-4 text-sm text-muted">
          {w.drafts > 0 && !drafts ? `${w.drafts} ${w.drafts === 1 ? "answer is" : "answers are"} still a draft and not shown. ` : ""}
          Participants see {mode === "off" ? "nothing yet: choose who can open this wall above." : mode === "group" ? "only their own group's responses, with names." : "every group's submitted responses, without personal names."}
        </p>
      )}
      {!w ? <p role="status">Loading…</p> : <WallBoard w={w} big={big} />}
    </Shell>
  );
}
