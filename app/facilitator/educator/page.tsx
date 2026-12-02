"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, errText, ApiError } from "@/lib/client/api";
import { Shell, Card, Button, TextField, Field, Alert, Badge, inputCls, SignOutButton } from "@/components/ui";
import { VideoOptionsForm, startingVideoForm, videoPayload, videoFormTooLong, type VideoForm, type VideoPromptPresets } from "@/components/facilitator/video-options";

interface Me { id: string; name: string; email: string; isEducator?: boolean }
interface Tpl { key: string; label: string; description: string; stageTitles?: string[]; stageKinds?: string[]; video?: boolean }
interface Person { id: string; name: string; email: string; isEducator: boolean }
interface Assignment { facilitatorId: string; name: string; email: string; assignedAt: number; sessionsStarted: number; lastStartedAt: number | null }
interface Task {
  id: string; title: string; message: string; createdAt: number; archived: boolean; templateLabel: string; groupCount: number | null;
  stageTitles: { title: string; on: boolean; kind: string }[]; videoAnalysis: { episodeLabel?: string } | null; groupSubmissionVisible: boolean; assignments: Assignment[];
}

/** A list of people with tick boxes, a search box and "select all shown". */
function PeoplePicker({ people, chosen, onChange, label, exclude = [] }: { people: Person[]; chosen: string[]; onChange: (ids: string[]) => void; label: string; exclude?: string[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => people.filter((p) => !exclude.includes(p.id) && `${p.name} ${p.email}`.toLowerCase().includes(q.trim().toLowerCase())), [people, q, exclude]);
  const allShown = shown.length > 0 && shown.every((p) => chosen.includes(p.id));
  return (
    <fieldset className="mb-4">
      <legend className="mb-1 text-sm font-semibold">{label}</legend>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <input aria-label="Search people" className={`${inputCls} max-w-xs`} placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button variant="secondary" disabled={shown.length === 0} onClick={() => onChange(allShown ? chosen.filter((id) => !shown.some((p) => p.id === id)) : [...new Set([...chosen, ...shown.map((p) => p.id)])])}>{allShown ? "Clear shown" : "Select all shown"}</Button>
        <span className="text-sm text-muted">{chosen.length} selected</span>
      </div>
      <div className="max-h-56 overflow-auto rounded-xl border border-line bg-surface p-2">
        {shown.length === 0 ? <p className="p-2 text-sm text-muted">No one matches.</p> : shown.map((p) => (
          <label key={p.id} className="flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-surface-2">
            <input type="checkbox" className="h-5 w-5" checked={chosen.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...chosen, p.id] : chosen.filter((x) => x !== p.id))} />
            <span><strong>{p.name}</strong> <span className="text-sm text-muted">{p.email}</span> {p.isEducator && <Badge tone="blue">Teacher Educator</Badge>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NewTask({ people, onCreated }: { people: Person[]; onCreated: () => void }) {
  const [templates, setTemplates] = useState<Tpl[]>([]);
  const [presets, setPresets] = useState<VideoPromptPresets | null>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [template, setTemplate] = useState("video_analysis");
  const [groups, setGroups] = useState("4");
  const [stages, setStages] = useState<boolean[]>([true, true, true, true]);
  const [showGroupSubmit, setShowGroupSubmit] = useState(false);
  const [video, setVideo] = useState<VideoForm>(startingVideoForm(null));
  const [who, setWho] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<{ templates: Tpl[]; videoPrompts: VideoPromptPresets }>("GET", "/templates").then((r) => { setTemplates(r.templates); setPresets(r.videoPrompts); setVideo(startingVideoForm(r.videoPrompts)); }).catch(() => {}); }, []);
  const tpl = templates.find((t) => t.key === template);
  const kinds = tpl?.stageKinds ?? ["work", "work", "work", "qa"];
  useEffect(() => { setStages((cur) => (cur.length === kinds.length ? cur : kinds.map((_, i) => cur[i] ?? true))); }, [kinds.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const canCreate = title.trim() && stages.some((on, i) => on && kinds[i] !== "qa") && !(tpl?.video && presets && videoFormTooLong(video, presets));
  return (
    <Card className="mb-8">
      <h2 className="mb-1 text-xl font-semibold">Share a new task</h2>
      <p className="mb-4 text-sm text-muted">Set up an activity once and share it with the facilitators you choose. Each of them starts their own session from it, with your parts and prompts already in place.</p>
      {error && <Alert kind="error">{error}</Alert>}
      <form onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError("");
        try {
          await api("POST", "/educator/tasks", { title, message, template, groupCount: Number(groups), enabledStages: stages, groupSubmissionVisible: showGroupSubmit, ...(tpl?.video && presets ? { videoAnalysis: videoPayload(video, presets) } : {}), facilitatorIds: who });
          setTitle(""); setMessage(""); setWho([]); setVideo(startingVideoForm(presets)); onCreated();
        } catch (err) { setError(errText(err)); } finally { setBusy(false); }
      }}>
        <TextField label="Task title" value={title} onChange={setTitle} maxLength={120} required hint="Facilitators see this, and it becomes the default title of their session." />
        <Field label="Note for facilitators (optional)" hint="For example when to run it, or what to prepare, such as which video to have ready.">{(id, d) => <textarea id={id} aria-describedby={d} className={`${inputCls} min-h-24`} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />}</Field>
        <Field label="Template" hint={tpl?.description}>{(id, d) => <select id={id} aria-describedby={d} className={inputCls} value={template} onChange={(e) => setTemplate(e.target.value)}>{templates.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>}</Field>
        {tpl?.video && presets && <VideoOptionsForm presets={presets} value={video} onChange={setVideo} idBase="task" />}
        <TextField label="Suggested number of groups" type="number" value={groups} onChange={setGroups} hint="Facilitators can change this when they start their session." />
        <fieldset className="mb-4">
          <legend className="mb-1 text-sm font-semibold">Parts to use</legend>
          <div className="flex flex-wrap gap-4">
            {stages.map((on, i) => (
              <label key={i} className="flex min-h-11 items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={on} onChange={(e) => setStages(stages.map((s, j) => (j === i ? e.target.checked : s)))} /> {kinds[i] === "qa" ? <>Part {i + 1}: Q&amp;A <span className="text-sm text-muted">(optional)</span></> : tpl?.stageTitles?.[i] ?? `Part ${i + 1}`}</label>
            ))}
          </div>
        </fieldset>
        <label className="mb-4 flex min-h-11 items-start gap-2 pt-2"><input type="checkbox" className="mt-0.5 h-5 w-5" checked={showGroupSubmit} onChange={(e) => setShowGroupSubmit(e.target.checked)} /> <span>Show the group submission to participants. Leave off for individual work; facilitators can switch it on later.</span></label>
        <PeoplePicker people={people} chosen={who} onChange={setWho} label="Share with" />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy || !canCreate}>{busy ? "Sharing…" : who.length ? `Create and share with ${who.length} ${who.length === 1 ? "person" : "people"}` : "Create the task (share later)"}</Button>
        </div>
      </form>
    </Card>
  );
}

function TaskCard({ t, people, reload }: { t: Task; people: Person[]; reload: () => void }) {
  const [adding, setAdding] = useState(false);
  const [more, setMore] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const started = t.assignments.filter((a) => a.sessionsStarted > 0).length;
  const act = async (fn: () => Promise<unknown>, ok: string) => { setError(""); setMsg(""); try { await fn(); setMsg(ok); reload(); } catch (e) { setError(e instanceof ApiError ? e.message : errText(e)); } };
  return (
    <li>
      <Card as="div">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><Badge tone="blue">{t.templateLabel}</Badge>{t.archived && <Badge tone="gray">Archived</Badge>}{t.groupSubmissionVisible && <Badge>Group submission shown</Badge>}</div>
            <h3 className="mt-2 text-lg font-semibold">{t.title}</h3>
            <p className="text-sm text-muted">Created {new Date(t.createdAt).toLocaleDateString()} · shared with {t.assignments.length} · {started} started</p>
            {t.videoAnalysis?.episodeLabel && <p className="mt-1 text-sm text-accent"><span aria-hidden="true">▶ </span>{t.videoAnalysis.episodeLabel}</p>}
            <p className="mt-1 text-sm text-muted">{t.stageTitles.filter((s) => s.on && s.kind !== "qa").map((s) => s.title).join(" · ")}</p>
            {t.message && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-sm">{t.message}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={t.archived} onClick={() => { setAdding(!adding); setMore([]); }}>{adding ? "Close" : "Share with more people"}</Button>
            <Button variant="secondary" onClick={() => void act(() => api("POST", `/educator/tasks/${t.id}/archive`, { archived: !t.archived }), t.archived ? "Task restored. Facilitators can start sessions from it again." : "Task archived. Facilitators can no longer start new sessions from it; sessions already started are not affected.")}>{t.archived ? "Restore" : "Archive"}</Button>
          </div>
        </div>
        {error && <div className="mt-3"><Alert kind="error">{error}</Alert></div>}
        {msg && <div className="mt-3"><Alert kind="success">{msg}</Alert></div>}
        {adding && (
          <div className="mt-4 rounded-xl border border-line bg-surface-2 p-4">
            <PeoplePicker people={people} chosen={more} onChange={setMore} label="Share with" exclude={t.assignments.map((a) => a.facilitatorId)} />
            <Button disabled={more.length === 0} onClick={() => void act(async () => { await api("POST", `/educator/tasks/${t.id}/assign`, { facilitatorIds: more }); setAdding(false); setMore([]); }, "Shared.")}>Share with {more.length || ""} selected</Button>
          </div>
        )}
        {t.assignments.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Who has this task and whether they have started a session</caption>
              <thead><tr className="border-b border-line"><th scope="col" className="p-2">Facilitator</th><th scope="col" className="p-2">Status</th><th scope="col" className="p-2"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {t.assignments.map((a) => (
                  <tr key={a.facilitatorId} className="border-b border-line">
                    <th scope="row" className="p-2 font-normal"><strong>{a.name}</strong><br /><span className="text-muted">{a.email}</span></th>
                    <td className="p-2">{a.sessionsStarted > 0 ? <Badge tone="green">{a.sessionsStarted === 1 ? "Started a session" : `Started ${a.sessionsStarted} sessions`}</Badge> : <Badge>Not started</Badge>}{a.lastStartedAt && <span className="ml-2 text-xs text-muted">{new Date(a.lastStartedAt).toLocaleDateString()}</span>}</td>
                    <td className="p-2 text-right"><Button variant="ghost" aria-label={`Take this task away from ${a.name}`} onClick={() => { if (confirm(`Take this task away from ${a.name}? A session they already started stays theirs.`)) void act(() => api("DELETE", `/educator/tasks/${t.id}/assignments/${a.facilitatorId}`), `${a.name} no longer has this task.`); }}>Withdraw</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">You can see who has started a session, never the session itself, its participants or their work.</p>
          </div>
        ) : <p className="mt-3 text-sm text-muted">Not shared with anyone yet.</p>}
      </Card>
    </li>
  );
}

export default function EducatorPage() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { api<{ user: Me }>("GET", "/auth/me").then((r) => setMe(r.user)).catch(() => setMe(null)); }, []);
  const load = useCallback(async () => {
    try {
      const [t, p] = await Promise.all([api<{ tasks: Task[] }>("GET", "/educator/tasks"), api<{ facilitators: Person[] }>("GET", "/educator/facilitators")]);
      setTasks(t.tasks); setPeople(p.facilitators); setError("");
    } catch (e) { setError(errText(e)); }
  }, []);
  useEffect(() => { if (me?.isEducator) void load(); }, [me, load]);

  if (me === undefined) return <Shell title="Loading…"><p role="status">Loading…</p></Shell>;
  if (me === null) return <Shell title="Teacher Educator space"><Alert kind="info">Please sign in first.</Alert><Link href="/facilitator" className="font-semibold underline">Go to sign in</Link></Shell>;
  if (!me.isEducator) return <Shell title="Teacher Educator space"><Alert kind="warning">This space is for Teacher Educator accounts. Ask your administrator if you need one.</Alert><Link href="/facilitator" className="font-semibold underline">Back to your sessions</Link></Shell>;
  return (
    <Shell wide title="Teacher Educator space" right={<SignOutButton />}>
      <p className="mb-4 text-sm"><Link href="/facilitator" className="font-semibold text-muted hover:text-brand-strong">← Your sessions</Link></p>
      {error && <Alert kind="error">{error}</Alert>}
      <NewTask people={people} onCreated={() => void load()} />
      <h2 className="mb-3 text-xl font-semibold">Tasks you have shared</h2>
      {tasks.length === 0 ? <Card><p>No tasks yet. Share your first one above.</p></Card> : <ul className="space-y-4">{tasks.map((t) => <TaskCard key={t.id + t.assignments.length + String(t.archived)} t={t} people={people} reload={() => void load()} />)}</ul>}
    </Shell>
  );
}
