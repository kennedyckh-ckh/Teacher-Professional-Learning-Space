import { all, get, run, now, num, str, audit } from "../db";
import { route, forbidden, badRequest } from "../router";
import { requireParticipant, requireStaff, facilitatorSession } from "../authz";
import { obj, text, emailAddr, bool } from "../validate";
import { toCsv } from "./export";

/**
 * "Share my email": a participant can choose to give the facilitators of their session a name and email, so the
 * facilitator can send the files after the session. It is optional, one per person, changeable and removable by that
 * person, and it is kept apart from everything else: the AI layer never reads it and the session export never includes it.
 * Only the session's facilitators can list or download it, and every download is recorded in the History.
 */

const NOTE = "Your facilitator will see this name and email and can use them to send you the files from this session. Nothing else is shared, and you can change or remove it at any time.";

function contactOf(participantId: string) {
  const c = get("SELECT name, email, updated_at FROM participant_contacts WHERE participant_id=?", participantId);
  return c ? { name: str(c.name), email: str(c.email), updatedAt: num(c.updated_at) } : null;
}

/* ---------- the signed-in participant ---------- */

route("GET", "/me/contact", (ctx) => {
  const { participant, session } = requireParticipant(ctx, { allowArchived: true });
  return { enabled: !!num(session.collect_emails), contact: contactOf(str(participant.id)), suggestedName: str(participant.display_name), note: NOTE };
});

route("PUT", "/me/contact", (ctx) => {
  const { participant, session } = requireParticipant(ctx);
  if (!num(session.collect_emails)) throw forbidden("Your facilitator is not collecting emails in this session.", "emails_off");
  const b = obj(ctx.req.body);
  // The person must say they understand who will see it.
  if (b.agree !== true) throw badRequest("Please tick the box to confirm that you are happy for your facilitator to see your name and email.", "agreement_required");
  const name = text(b.name, "Name", { max: 80 });
  const email = emailAddr(b.email);
  const pid = str(participant.id);
  run(
    "INSERT INTO participant_contacts(participant_id,session_id,name,email,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(participant_id) DO UPDATE SET name=excluded.name, email=excluded.email, updated_at=excluded.updated_at",
    pid, str(session.id), name, email, now(), now()
  );
  return { contact: contactOf(pid) };
});

route("DELETE", "/me/contact", (ctx) => {
  const { participant } = requireParticipant(ctx, { allowArchived: true });
  run("DELETE FROM participant_contacts WHERE participant_id=?", str(participant.id));
  return { ok: true };
});

/* ---------- facilitators ---------- */

function listFor(sessionId: string) {
  return all(
    `SELECT c.participant_id, c.name, c.email, c.updated_at, p.display_name, g.name AS group_name
     FROM participant_contacts c JOIN participants p ON p.id=c.participant_id LEFT JOIN groups g ON g.id=p.group_id
     WHERE c.session_id=? AND p.status='active' ORDER BY lower(c.name), c.created_at`,
    sessionId
  ).map((r) => ({ participantId: str(r.participant_id), name: str(r.name), email: str(r.email), displayName: str(r.display_name), groupName: r.group_name ? str(r.group_name) : null, updatedAt: num(r.updated_at) }));
}

route("GET", "/sessions/:id/contacts", (ctx) => {
  const s = facilitatorSession(ctx, ctx.params.id);
  const sid = str(s.id);
  return {
    enabled: !!num(s.collect_emails),
    contacts: listFor(sid),
    participants: num(get("SELECT COUNT(*) AS c FROM participants WHERE session_id=? AND status='active'", sid)!.c),
  };
});

/** Name, email and group of everyone who shared an email, as a spreadsheet file (CSV, opens in Excel). */
route("GET", "/sessions/:id/contacts/export", (ctx) => {
  const u = requireStaff(ctx);
  const s = facilitatorSession(ctx, ctx.params.id);
  const rows = listFor(str(s.id)).map((c) => ({ Name: c.name, Email: c.email, "Name used in the session": c.displayName, Group: c.groupName ?? "" }));
  audit("facilitator", u.id, "contacts_exported", { sessionId: str(s.id), detail: { count: rows.length } });
  // An empty list still gives a file with the column names, so it opens cleanly.
  const body = rows.length ? toCsv(rows) : "﻿Name,Email,Name used in the session,Group\r\n";
  ctx.headersOut["content-type"] = "text/csv; charset=utf-8";
  ctx.headersOut["content-disposition"] = 'attachment; filename="participant-emails.csv"';
  ctx.headersOut["cache-control"] = "private, no-store";
  ctx.rawOut = Buffer.from(body, "utf8");
  return undefined;
});

/** Switch the "Share my email" button on or off for participants of this session. Emails already shared are kept. */
route("POST", "/sessions/:id/contacts/setting", (ctx) => {
  const u = requireStaff(ctx);
  const s = facilitatorSession(ctx, ctx.params.id);
  const enabled = bool(obj(ctx.req.body).enabled, "enabled");
  run("UPDATE sessions SET collect_emails=?, updated_at=? WHERE id=?", enabled ? 1 : 0, now(), str(s.id));
  audit("facilitator", u.id, enabled ? "email_collection_on" : "email_collection_off", { sessionId: str(s.id) });
  return { enabled };
});
