"use client";
import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ParticipantTimer } from "@/components/timer";
import { api, errText, ApiError } from "@/lib/client/api";
import { Shell, Alert, LogoffButton } from "@/components/ui";
import { WallBoard, type WallView } from "@/components/wall-board";

interface WallLink { questionId: string; stageId: string; stageTitle: string; label: string; heading: string; text: string; scope: "group" | "class" }

/** A participant's wall for one statement: their own group's responses, or every group's, as the facilitator has set it. */
export default function ParticipantWallPage({ params }: { params: Promise<{ qid: string }> }) {
  const { qid } = use(params);
  const [w, setW] = useState<WallView | null>(null);
  const [walls, setWalls] = useState<WallLink[]>([]);
  const [err, setErr] = useState("");
  const stamp = useRef("");

  const load = useCallback(async (force = false) => {
    try {
      const r = await api<{ wall?: WallView; walls?: WallLink[]; unchanged?: boolean }>("GET", `/walls/${qid}${!force && stamp.current ? `?stamp=${stamp.current}` : ""}`);
      if (r.unchanged) return;
      stamp.current = r.wall!.stamp; setW(r.wall!); setWalls(r.walls ?? []); setErr("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) window.location.href = "/recover";
      else if (e instanceof ApiError && e.status === 404) { setW(null); setErr("This wall is not open at the moment. Your facilitator decides when walls are shared."); }
      else setErr(errText(e));
    }
  }, [qid]);
  useEffect(() => { stamp.current = ""; void load(true); const t = setInterval(() => void load(), 5000); return () => clearInterval(t); }, [load]);

  const at = walls.findIndex((x) => x.questionId === qid);
  const prev = at > 0 ? walls[at - 1] : null;
  const next = at >= 0 && at < walls.length - 1 ? walls[at + 1] : null;
  const name = (x: WallLink) => x.heading || `Statement ${x.label}`;

  return (
    <Shell wide right={<LogoffButton />} banner={<ParticipantTimer />}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <span className="flex flex-wrap gap-4">
          <Link href="/session" className="font-semibold text-muted hover:text-brand-strong">← My session</Link>
          {w && <Link href={`/session/stage/${w.question.stageId}`} className="font-semibold text-muted hover:text-brand-strong">Back to {w.question.stageTitle}</Link>}
        </span>
        <span className="flex gap-2">
          {prev && <Link className="rounded-lg border border-line-strong bg-surface px-3 py-2 font-semibold text-brand-strong hover:bg-brand-soft" href={`/session/wall/${prev.questionId}`}>← {name(prev)}</Link>}
          {next && <Link className="rounded-lg border border-line-strong bg-surface px-3 py-2 font-semibold text-brand-strong hover:bg-brand-soft" href={`/session/wall/${next.questionId}`}>{name(next)} →</Link>}
        </span>
      </div>
      <h1 className="mb-2 text-3xl text-ink sm:text-[2.1rem]">{w?.scope === "group" ? "Our group's wall" : "Class wall"}</h1>
      {w && <p className="mb-5 text-slate-800">{w.scope === "group" ? "Every response from your group to this statement, in one place." : `Every group's submitted responses to this statement. Personal names are not shown${w.anonymous ? ", and groups are not named" : ""}.`}</p>}
      {err && <Alert kind={w ? "error" : "info"}>{err}</Alert>}
      {w ? <WallBoard w={w} /> : !err && <p role="status">Loading…</p>}
    </Shell>
  );
}
