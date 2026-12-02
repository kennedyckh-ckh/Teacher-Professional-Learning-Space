"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, errText, ApiError } from "@/lib/client/api";
import { Shell, Card, Button, TextField, Field, Alert, Badge, inputCls, SignOutButton, linkButtonCls } from "@/components/ui";
import { VideoOptionsForm, startingVideoForm, videoPayload, videoFormTooLong, type VideoForm, type VideoPromptPresets } from "@/components/facilitator/video-options";

interface User { id: string; name: string; email: string; isAdmin: boolean; isEducator?: boolean; mustChangePassword: boolean }
interface SessionRow { id: string; title: string; status: string; joinCode: string; participantCount: number; groupCount: number; myRole: string }
interface Tpl { key: string; label: string; description: string; stageTitles?: string[]; stageKinds?: string[]; video?: boolean }
interface TaskRow { id: string; title: string; message: string; educatorName: string; templateLabel: string; groupCount: number | null; sessionsStarted: number; stageTitles: { title: string; on: boolean; kind: string }[]; videoAnalysis: { episodeLabel?: string } | null }

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Shell title="Facilitator and Teacher Educator sign in">
      <Card>
        {error && <Alert kind="error">{error}</Alert>}
        <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(""); try { await api("POST", "/auth/login", { email, password }); onDone(); } catch (err) { setError(errText(err)); } finally { setBusy(false); } }}>
          <TextField label="Email" type="email" value={email} onChange={setEmail} autoComplete="username" required />
          <TextField label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" required />
          <Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
        </form>
        <p className="mt-4 text-sm">Accounts are created by your administrator. Forgot your password? Ask them for a new temporary one. <Link href="/" className="underline">Back</Link></p>
      </Card>
    </Shell>
  );
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState("");
  return (
    <Shell title="Choose a new password">
      <Card>
        <Alert kind="info">Your account uses a temporary password. Choose your own (at least 10 characters) to continue.</Alert>
        {error && <Alert kind="error">{error}</Alert>}
        <form onSubmit={async (e) => { e.preventDefault(); setError(""); try { await api("POST", "/auth/change-password", { currentPassword: cur, newPassword: next }); onDone(); } catch (err) { setError(errText(err)); } }}>
          <TextField label="Temporary password" type="password" value={cur} onChange={setCur} autoComplete="current-password" required />
          <TextField label="New password" type="password" value={next} onChange={setNext} autoComplete="new-password" required />
          <Button type="submit">Save password</Button>
        </form>
      </Card>
    </Shell>
  );
}

function CreateSession({ onCreated }: { onCreated: (id: string) => void }) {
  const [title, setTitle] = useState("");
  const [templates, setTemplates] = useState<Tpl[]>([]);
  const [template, setTemplate] = useState("blank");
  const [groups, setGroups] = useState("4");
  const [stages, setStages] = useState([true, true, true, true]);
  const [useClass, setUseClass] = useState(false);
  const [showGroupSubmit, setShowGroupSubmit] = useState(false);
  const [presets, setPresets] = useState<VideoPromptPresets | null>(null);
  const [video, setVideo] = useState<VideoForm>(startingVideoForm(null));
  const [error, setError] = useState("");
  useEffect(() => { api<{ templates: Tpl[]; videoPrompts: VideoPromptPresets }>("GET", "/templates").then((r) => { setTemplates(r.templates); setPresets(r.videoPrompts); setVideo(startingVideoForm(r.videoPrompts)); }).catch(() => {}); }, []);
  const tpl = templates.find((t) => t.key === template);
  const kinds = tpl?.stageKinds ?? ["work", "work", "work", "qa"];
  // one switch per part of the chosen template (the last one is the optional Q&A page)
  useEffect(() => { setStages((cur) => (cur.length === kinds.length ? cur : kinds.map((_, i) => cur[i] ?? true))); }, [kinds.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const canCreate = stages.some((on, i) => on && kinds[i] !== "qa");
  return (
    <Card>
      <h2 className="mb-4 text-xl font-semibold">New session</h2>
      {error && <Alert kind="error">{error}</Alert>}
      <form onSubmit={async (e) => {
        e.preventDefault(); setError("");
        try {
          const r = await api<{ id: string }>("POST", "/sessions", { title, template, groupCount: Number(groups), enabledStages: stages, groupSubmissionVisible: showGroupSubmit, ...(tpl?.video && presets ? { videoAnalysis: videoPayload(video, presets) } : {}), participantFields: useClass ? [{ label: "Class", required: false }, { label: "Class Number", required: false }] : [] });
          onCreated(r.id);
        } catch (err) { setError(errText(err)); }
      }}>
        <TextField label="Session title" value={title} onChange={setTitle} maxLength={120} required />
        <Field label="Starting template" hint={templates.find((t) => t.key === template)?.description}>
          {(id, d) => <select id={id} aria-describedby={d} className={inputCls} value={template} onChange={(e) => setTemplate(e.target.value)}>{templates.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>}
        </Field>
        {tpl?.video && presets && <VideoOptionsForm presets={presets} value={video} onChange={setVideo} idBase="new" />}
        <TextField label="Number of groups" type="number" value={groups} onChange={setGroups} hint="You can rename, add and remove groups later." />
        <fieldset className="mb-4">
          <legend className="mb-1 text-sm font-semibold">Parts to use</legend>
          <div className="flex flex-wrap gap-4">
            {stages.map((on, i) => (
              <label key={i} className="flex min-h-11 items-center gap-2">
                <input type="checkbox" className="h-5 w-5" checked={on} onChange={(e) => setStages(stages.map((s, j) => (j === i ? e.target.checked : s)))} /> {kinds[i] === "qa" ? <>Part {i + 1}: Q&amp;A <span className="text-sm text-muted">(optional)</span></> : `Part ${i + 1}`}
              </label>
            ))}
          </div>
          <p className="mt-1 text-sm text-muted">The Q&amp;A page lets participants raise questions that you can show on the projector straight away. Untick it if you do not need it; you can switch it on or off later in the Parts tab.</p>
        </fieldset>
        <label className="mb-4 flex min-h-11 items-start gap-2 pt-2">
          <input type="checkbox" className="mt-0.5 h-5 w-5" checked={showGroupSubmit} onChange={(e) => setShowGroupSubmit(e.target.checked)} /> <span>Show the <strong>group submission</strong> to participants. Leave this off when people work individually: they will not see a group submit button or group response box. You can switch it on for any part later in the Parts tab.</span>
        </label>
        <label className="mb-4 flex min-h-11 items-center gap-2">
          <input type="checkbox" className="h-5 w-5" checked={useClass} onChange={(e) => setUseClass(e.target.checked)} /> Ask participants for Class and Class Number (optional fields)
        </label>
        <div><Button type="submit" disabled={!title.trim() || !canCreate || (!!tpl?.video && !!presets && videoFormTooLong(video, presets))}>Create session</Button></div>
      </form>
    </Card>
  );
}

/** Template tasks that Teacher Educators have shared with this account. Starting one makes the facilitator's own session. */
function TasksFromEducators({ tasks }: { tasks: TaskRow[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [groups, setGroups] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (tasks.length === 0) return null;
  return (
    <section aria-label="Tasks from Teacher Educators" className="mt-8">
      <h2 className="mb-1 text-xl font-semibold">Tasks from Teacher Educators</h2>
      <p className="mb-3 text-sm text-muted">Ready-made activities shared with you. Start one to get your own session with the parts and prompts already set up. It is yours to run and to change.</p>
      {error && <Alert kind="error">{error}</Alert>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {tasks.map((t) => (
          <li key={t.id}>
            <Card as="div" className="h-full border-accent/25">
              <div className="flex flex-wrap items-center gap-2"><Badge tone="blue">{t.templateLabel}</Badge>{t.sessionsStarted > 0 && <Badge tone="green">{t.sessionsStarted} started</Badge>}</div>
              <h3 className="mt-2 text-lg font-semibold">{t.title}</h3>
              <p className="text-sm text-muted">From {t.educatorName}</p>
              {t.videoAnalysis?.episodeLabel && <p className="mt-1 text-sm text-accent"><span aria-hidden="true">▶ </span>{t.videoAnalysis.episodeLabel}</p>}
              {t.message && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-sm">{t.message}</p>}
              <p className="mt-2 text-sm text-muted">{t.stageTitles.filter((s) => s.on && s.kind !== "qa").map((s) => s.title).join(" · ")}</p>
              {open === t.id ? (
                <form className="mt-3" onSubmit={async (e) => {
                  e.preventDefault(); setBusy(true); setError("");
                  try { const r = await api<{ id: string }>("POST", `/tasks/${t.id}/start`, { title, ...(groups.trim() ? { groupCount: Number(groups) } : {}) }); window.location.href = `/facilitator/sessions/${r.id}`; }
                  catch (err) { setError(errText(err)); setBusy(false); }
                }}>
                  <TextField label="Session title" value={title} onChange={setTitle} maxLength={120} required />
                  <TextField label="Number of groups (optional)" type="number" value={groups} onChange={setGroups} hint={t.groupCount ? `The task suggests ${t.groupCount}. You can change groups later.` : "You can change groups later."} />
                  <div className="flex gap-2"><Button type="submit" disabled={busy || !title.trim()}>{busy ? "Creating…" : "Create my session"}</Button><Button variant="ghost" onClick={() => setOpen(null)}>Cancel</Button></div>
                </form>
              ) : <div className="mt-3"><Button onClick={() => { setOpen(t.id); setTitle(t.title); setGroups(""); setError(""); }}>Start a session from this task</Button></div>}
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function FacilitatorHome() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  const loadUser = useCallback(async () => {
    try { setUser((await api<{ user: User }>("GET", "/auth/me")).user); } catch (e) { if (e instanceof ApiError && e.status === 401) setUser(null); else setError(errText(e)); }
  }, []);
  useEffect(() => { void loadUser(); }, [loadUser]);
  useEffect(() => {
    if (user && !user.mustChangePassword) api<{ sessions: SessionRow[] }>("GET", "/sessions").then((r) => setSessions(r.sessions)).catch((e) => setError(errText(e)));
    if (user && !user.mustChangePassword) api<{ tasks: TaskRow[] }>("GET", "/tasks/mine").then((r) => setTasks(r.tasks)).catch(() => {});
  }, [user]);

  if (user === undefined) return <Shell title="Loading…">{error ? <Alert kind="error">{error}</Alert> : <p role="status">Loading…</p>}</Shell>;
  if (user === null) return <Login onDone={loadUser} />;
  if (user.mustChangePassword) return <ChangePassword onDone={loadUser} />;

  return (
    <Shell wide title="Your sessions" right={<SignOutButton />}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p>Signed in as <strong>{user.name}</strong> ({user.email}) {user.isEducator && <Badge tone="blue">Teacher Educator</Badge>}</p>
        <div className="flex gap-2">
          <Link href="/facilitator/ai-usage" className="inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-brand-strong transition hover:border-brand hover:bg-brand-soft">AI usage</Link>
          {user.isEducator && <Link href="/facilitator/educator" className={linkButtonCls}>Teacher Educator space</Link>}
          {user.isAdmin && <Link href="/facilitator/admin" className="inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-brand-strong transition hover:border-brand hover:bg-brand-soft">Administration</Link>}
        </div>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {creating ? <CreateSession onCreated={(id) => { window.location.href = `/facilitator/sessions/${id}`; }} /> : <Button onClick={() => setCreating(true)}>Create a session</Button>}
      <TasksFromEducators tasks={tasks} />
      <h2 className="mb-3 mt-8 text-xl font-semibold">Sessions you facilitate</h2>
      {sessions.length === 0 ? (
        <Card><p>No sessions yet. Create one to get a join code for your participants.</p></Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {sessions.map((s) => (
            <li key={s.id}>
              <Card as="div">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-semibold"><Link href={`/facilitator/sessions/${s.id}`} className="underline">{s.title}</Link></h3>
                  <Badge tone={s.status === "live" ? "green" : s.status === "archived" ? "gray" : "amber"}>{s.status === "setup" ? "Setting up" : s.status === "live" ? "Live" : "Archived"}</Badge>
                </div>
                <p className="mt-1 text-sm">{s.participantCount} participants · {s.groupCount} groups · {s.myRole === "owner" ? "You own this" : "You co-facilitate"}</p>
                <p className="mt-1 text-sm">Join code: <span className="font-mono font-bold">{s.joinCode}</span></p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}
