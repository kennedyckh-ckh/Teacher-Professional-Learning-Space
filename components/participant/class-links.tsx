"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client/api";

interface WallLink { questionId: string; stageTitle: string; label: string; heading: string; text: string; scope: "group" | "class" }

const btn = "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-brand/40 bg-brand-soft px-3 text-sm font-semibold text-brand-strong transition hover:border-brand";

/**
 * Quick links from a part to the class-wide pages: the class board (items the facilitator has shared) and, when the
 * facilitator has opened any, the statement walls. Shown at the top of every part so participants do not have to go
 * back to their session page first.
 */
export function ClassLinks({ fromStageId }: { fromStageId: string }) {
  const [walls, setWalls] = useState<WallLink[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const load = () => api<{ walls: WallLink[] }>("GET", "/walls").then((r) => setWalls(r.walls)).catch(() => {});
    void load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const classWalls = walls.filter((w) => w.scope === "class");
  return (
    <div className="flex flex-wrap items-center gap-2" ref={box}>
      <Link href={`/session/board?from=${encodeURIComponent(fromStageId)}`} className={btn}><span aria-hidden="true">▤</span>Class board</Link>
      {walls.length === 1 && (
        <Link href={`/session/wall/${walls[0].questionId}`} className={btn}><span aria-hidden="true">▦</span>{walls[0].scope === "class" ? "Class wall" : "Our group's wall"}</Link>
      )}
      {walls.length > 1 && (
        <div className="relative">
          <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((x) => !x)} className={btn}>
            <span aria-hidden="true">▦</span>{classWalls.length ? "Class walls" : "Walls"} ({walls.length}) <span aria-hidden="true" className="text-xs">▾</span>
          </button>
          {open && (
            <ul className="fixed inset-x-4 z-20 mt-1 max-h-80 overflow-auto sm:absolute sm:inset-x-auto sm:right-0 sm:w-[22rem] rounded-xl border border-line bg-surface p-1.5 shadow-lg">
              {walls.map((w) => (
                <li key={w.questionId}>
                  <Link href={`/session/wall/${w.questionId}`} className="block rounded-lg px-3 py-2 hover:bg-brand-soft">
                    <span className="block text-xs font-semibold uppercase tracking-[0.1em] text-accent">{w.stageTitle} · {w.heading || `Statement ${w.label}`} · {w.scope === "class" ? "All groups" : "Our group"}</span>
                    <span className="line-clamp-2 text-sm text-ink">{w.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
