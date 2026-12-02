"use client";
import { Field, TextField, inputCls } from "@/components/ui";

export type PromptPart = "notice" | "interpret" | "next";
export const PARTS: PromptPart[] = ["notice", "interpret", "next"];
export type VideoPromptPresets = Record<PromptPart, { title: string; prompts: string[]; defaults: string[] }>;

export interface VideoForm {
  /** The label of the video episode, applied to every part (it can be changed per part later). */
  episodeLabel: string;
  /** Suggested prompts that are ticked, per part. */
  selected: Record<PromptPart, string[]>;
  /** The facilitator's own prompts, one per line, per part. */
  custom: Record<PromptPart, string>;
}

export const MAX_PROMPTS = 8;

export const startingVideoForm = (presets: VideoPromptPresets | null): VideoForm => ({
  episodeLabel: "",
  selected: { notice: presets?.notice.defaults ?? [], interpret: presets?.interpret.defaults ?? [], next: presets?.next.defaults ?? [] },
  custom: { notice: "", interpret: "", next: "" },
});

const customLines = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);

/** Suggested prompts in their usual order, then the facilitator's own. */
export function promptsFor(f: VideoForm, presets: VideoPromptPresets, part: PromptPart): string[] {
  const picked = presets[part].prompts.filter((p) => f.selected[part].includes(p));
  return [...new Set([...picked, ...customLines(f.custom[part])])];
}

/** What the server expects for a Video Analysis session or task. */
export function videoPayload(f: VideoForm, presets: VideoPromptPresets) {
  return { episodeLabel: f.episodeLabel.trim(), prompts: Object.fromEntries(PARTS.map((p) => [p, promptsFor(f, presets, p)])) };
}

export const videoFormTooLong = (f: VideoForm, presets: VideoPromptPresets) => PARTS.some((p) => promptsFor(f, presets, p).length > MAX_PROMPTS);

/**
 * Video Analysis settings: label the video episode (shown on every part) and choose the noticing prompts for each part
 * from suggestions, or write your own. Nothing here is fixed: every part can be edited again in the Parts tab.
 */
export function VideoOptionsForm({ presets, value, onChange, idBase }: { presets: VideoPromptPresets; value: VideoForm; onChange: (v: VideoForm) => void; idBase: string }) {
  return (
    <fieldset className="mb-4 rounded-2xl border border-accent/30 bg-accent-soft/50 p-4 sm:p-5">
      <legend className="px-2 text-base font-semibold text-ink"><span aria-hidden="true">▶ </span>Video Analysis settings</legend>
      <TextField label="Video episode label" value={value.episodeLabel} onChange={(v) => onChange({ ...value, episodeLabel: v })} maxLength={120}
        hint="Shown on every part so everyone looks at the same clip, for example “Video Episode 1: Questioning in a Grade 5 maths lesson”. You can leave it empty now and add it later, or give each part its own label in the Parts tab." />
      <p className="mb-2 text-sm font-semibold text-ink">Noticing prompts for each part</p>
      <p className="mb-3 text-sm text-muted">Tick the prompts you want, and add your own (one per line). Up to {MAX_PROMPTS} per part.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {PARTS.map((part) => {
          const count = promptsFor(value, presets, part).length;
          return (
            <div key={part} className="min-w-0 rounded-xl border border-line bg-surface p-3">
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-[0.1em] text-accent">{presets[part].title}</h3>
              <div className="mb-2 space-y-1">
                {presets[part].prompts.map((p) => (
                  <label key={p} className="flex items-start gap-2 py-1 text-sm">
                    <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={value.selected[part].includes(p)} onChange={(e) => onChange({ ...value, selected: { ...value.selected, [part]: e.target.checked ? [...value.selected[part], p] : value.selected[part].filter((x) => x !== p) } })} />
                    <span>{p}</span>
                  </label>
                ))}
              </div>
              <Field label="Your own prompts (one per line)">
                {(id) => <textarea id={`${idBase}-${part}-${id}`} className={`${inputCls} min-h-20 text-sm`} maxLength={1500} value={value.custom[part]} onChange={(e) => onChange({ ...value, custom: { ...value.custom, [part]: e.target.value } })} />}
              </Field>
              <p className={`text-xs ${count > MAX_PROMPTS ? "font-semibold text-red-800" : "text-muted"}`}>{count} {count === 1 ? "prompt" : "prompts"} chosen{count > MAX_PROMPTS ? `: too many, the limit is ${MAX_PROMPTS}` : count === 0 ? ": this part will have no prompts" : ""}</p>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
