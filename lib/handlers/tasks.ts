import { all, get, run, tx, now, num, str, audit, type Row } from "../db";
import { newId } from "../crypto";
import { route, badRequest, notFound, conflict } from "../router";
import { requireStaff, requireEducator } from "../authz";
import { obj, text, bool } from "../validate";
import { parseJson } from "../content";
import { templateByKey } from "../templates";
import { parseNewSession, storableOptions, createSession } from "./sessions";

/**
 * Template tasks. A Teacher Educator prepares a ready-made session setup (a template with its parts, prompts and labels)
 * and shares it with chosen facilitators. A facilitator sees it under "Tasks from Teacher Educators" and starts their own
 * session from it, which they then run and own. The Teacher Educator sees who has started a session from the task, never
 * the session itself, its participants or their work.
 */

const MAX_RECIPIENTS = 500;

function ids(v: unknown, name: string): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > MAX_RECIPIENTS) throw badRequest(`${name} must be a list.`);
  return [...new Set(v.map((x) => text(x, name, { max: 60 })))];
}

/** Every id must be an active account, so a task is never sent to a disabled or unknown one. */
function activeFacilitators(list: string[]): string[] {
  for (const id of list) if (!get("SELECT 1 AS x FROM users WHERE id=? AND disabled_at IS NULL", id)) throw badRequest("One of the chosen people does not have an active account.", "no_such_user");
  return list;
}

function optionsView(t: Row) {
  const o = parseJson<Record<string, unknown>>(t.options_json, {});
  const tpl = templateByKey(str(t.template));
  return {
    template: str(t.template), templateLabel: tpl?.label ?? str(t.template), groupCount: o.groupCount ?? null,
    stageTitles: tpl ? tpl.stages.map((s, i) => ({ title: s.title, on: Array.isArray(o.enabledStages) ? o.enabledStages[i] === true : true, kind: s.kind ?? "work" })) : [],
    videoAnalysis: (o.videoAnalysis as { episodeLabel?: string; prompts?: Record<string, string[]> } | undefined) ?? null,
    groupSubmissionVisible: o.groupSubmissionVisible === true,
  };
}

function assignmentsOf(taskId: string) {
  const started = new Map(all("SELECT owner_id, COUNT(*) AS c, MAX(created_at) AS last FROM sessions WHERE task_id=? GROUP BY owner_id", taskId).map((r) => [str(r.owner_id), { c: num(r.c), last: num(r.last) }]));
  return all("SELECT a.facilitator_id, a.assigned_at, u.name, u.email FROM task_assignments a JOIN users u ON u.id=a.facilitator_id WHERE a.task_id=? ORDER BY u.name", taskId).map((a) => ({
    facilitatorId: str(a.facilitator_id), name: str(a.name), email: str(a.email), assignedAt: num(a.assigned_at),
    sessionsStarted: started.get(str(a.facilitator_id))?.c ?? 0, lastStartedAt: started.get(str(a.facilitator_id))?.last ?? null,
  }));
}

function educatorTask(t: Row) {
  return {
    id: str(t.id), title: str(t.title), message: str(t.message), createdAt: num(t.created_at), archived: !!t.archived_at,
    ...optionsView(t), assignments: assignmentsOf(str(t.id)),
  };
}

function ownTask(ctx: Parameters<typeof requireEducator>[0], id: string): Row {
  const u = requireEducator(ctx);
  const t = get("SELECT * FROM tasks WHERE id=? AND educator_id=?", id, u.id);
  if (!t) throw notFound("Task not found");
  return t;
}

/* ---------- Teacher Educator ---------- */

/** The people a task can be shared with: every active account. */
route("GET", "/educator/facilitators", (ctx) => {
  requireEducator(ctx);
  return { facilitators: all("SELECT id,name,email,is_educator FROM users WHERE disabled_at IS NULL ORDER BY name").map((u) => ({ id: u.id, name: u.name, email: u.email, isEducator: !!num(u.is_educator) })) };
});

route("GET", "/educator/tasks", (ctx) => {
  const u = requireEducator(ctx);
  return { tasks: all("SELECT * FROM tasks WHERE educator_id=? ORDER BY created_at DESC", u.id).map(educatorTask) };
});

/** Creates a task from the same settings as "New session" and shares it with the chosen facilitators. */
route("POST", "/educator/tasks", (ctx) => {
  const u = requireEducator(ctx);
  const b = obj(ctx.req.body);
  const parsed = parseNewSession(b); // the task title is also the default session title
  const message = text(b.message, "Message", { max: 1000, optional: true });
  const recipients = activeFacilitators(ids(b.facilitatorIds, "People"));
  const id = newId("tsk");
  tx(() => {
    run("INSERT INTO tasks(id,educator_id,title,message,template,options_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)", id, u.id, parsed.title, message, parsed.template, JSON.stringify(storableOptions(parsed)), now(), now());
    for (const f of recipients) run("INSERT INTO task_assignments(task_id,facilitator_id,assigned_at,assigned_by) VALUES(?,?,?,?)", id, f, now(), u.id);
    audit("facilitator", u.id, "task_created", { target: id, detail: { template: parsed.template, recipients: recipients.length } });
  });
  return { id };
});

/** Shares an existing task with more people. People who already have it are skipped. */
route("POST", "/educator/tasks/:id/assign", (ctx) => {
  const u = requireEducator(ctx);
  const t = ownTask(ctx, ctx.params.id);
  const list = activeFacilitators(ids(obj(ctx.req.body).facilitatorIds, "People"));
  if (!list.length) throw badRequest("Choose at least one person.");
  let added = 0;
  for (const f of list) added += run("INSERT OR IGNORE INTO task_assignments(task_id,facilitator_id,assigned_at,assigned_by) VALUES(?,?,?,?)", str(t.id), f, now(), u.id).changes;
  run("UPDATE tasks SET updated_at=? WHERE id=?", now(), str(t.id));
  audit("facilitator", u.id, "task_assigned", { target: str(t.id), detail: { added } });
  return { added };
});

/** Takes the task away from one facilitator. Sessions they already started from it stay theirs. */
route("DELETE", "/educator/tasks/:id/assignments/:facilitatorId", (ctx) => {
  const u = requireEducator(ctx);
  const t = ownTask(ctx, ctx.params.id);
  const r = run("DELETE FROM task_assignments WHERE task_id=? AND facilitator_id=?", str(t.id), ctx.params.facilitatorId);
  if (!r.changes) throw notFound("That person does not have this task.");
  audit("facilitator", u.id, "task_withdrawn", { target: str(t.id), detail: { facilitatorId: ctx.params.facilitatorId } });
  return { ok: true };
});

/** Archived tasks stay in the list but facilitators can no longer start new sessions from them. */
route("POST", "/educator/tasks/:id/archive", (ctx) => {
  const u = requireEducator(ctx);
  const t = ownTask(ctx, ctx.params.id);
  const archived = bool(obj(ctx.req.body).archived, "archived");
  run("UPDATE tasks SET archived_at=?, updated_at=? WHERE id=?", archived ? now() : null, now(), str(t.id));
  audit("facilitator", u.id, archived ? "task_archived" : "task_restored", { target: str(t.id) });
  return { ok: true };
});

/* ---------- Facilitators (and Teacher Educators, who can also facilitate) ---------- */

route("GET", "/tasks/mine", (ctx) => {
  const u = requireStaff(ctx);
  const rows = all(
    `SELECT t.*, a.assigned_at, e.name AS educator_name,
       (SELECT COUNT(*) FROM sessions s WHERE s.task_id=t.id AND s.owner_id=?) AS started
     FROM task_assignments a JOIN tasks t ON t.id=a.task_id JOIN users e ON e.id=t.educator_id
     WHERE a.facilitator_id=? AND t.archived_at IS NULL ORDER BY a.assigned_at DESC`,
    u.id, u.id
  );
  return { tasks: rows.map((t) => ({ id: str(t.id), title: str(t.title), message: str(t.message), educatorName: str(t.educator_name), assignedAt: num(t.assigned_at), sessionsStarted: num(t.started), ...optionsView(t) })) };
});

/** The facilitator's own session, built from the task's setup. They own it and can change everything in it. */
route("POST", "/tasks/:id/start", (ctx) => {
  const u = requireStaff(ctx);
  const t = get("SELECT t.* FROM tasks t JOIN task_assignments a ON a.task_id=t.id AND a.facilitator_id=? WHERE t.id=?", u.id, ctx.params.id);
  if (!t) throw notFound("Task not found");
  if (t.archived_at) throw conflict("This task has been archived by the Teacher Educator.", "task_archived");
  const b = obj(ctx.req.body);
  const stored = parseJson<Record<string, unknown>>(t.options_json, {});
  const parsed = parseNewSession({ ...stored, title: b.title === undefined ? t.title : b.title, ...(b.groupCount !== undefined ? { groupCount: b.groupCount, groupNames: [] } : {}) });
  const id = createSession(u.id, parsed, str(t.id));
  return { id };
});
