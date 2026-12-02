import { all, get, run, tx, now, num, str, audit } from "../db";
import { newId } from "../crypto";
import { route, badRequest, conflict, forbidden, notFound, type Ctx } from "../router";
import { requireParticipant, requireStaff, facilitatorSession, mustBeEditable, type ParticipantCtx } from "../authz";
import { stageAccess } from "../stages";
import { obj, text, bool } from "../validate";
import { hit } from "../throttle";
import { participantQa, facilitatorQa, qaStamp, QA_LIMITS, QA_PART } from "../qa";

/* ===================== questions and answers ===================== */

/** A Q&A part this participant may open. Hidden, disabled and locked parts answer exactly as elsewhere. */
function qaAccess(pc: ParticipantCtx, stageId: string) {
  const a = stageAccess(pc, stageId);
  if (str(a.stage.kind) !== "qa") throw notFound("Part not found");
  return a;
}
function assertCanAsk(a: ReturnType<typeof qaAccess>) {
  if (a.blocked) throw forbidden(a.blocked.code === "stage_closed" ? "This Q&A is closed. You can read the questions but not add to them." : a.blocked.message, a.blocked.code);
}

/** Participant: the class's questions (no names), their own marked, with "I have this question too" counts. */
route("GET", "/stages/:sid/qa", (ctx) => {
  const pc = requireParticipant(ctx, { allowArchived: true });
  const a = qaAccess(pc, ctx.params.sid);
  const me = str(pc.participant.id);
  const questions = participantQa(str(a.stage.id), me);
  const canAsk = a.blocked === null;
  const stamp = qaStamp(questions, `${a.availability}:${canAsk}:${questions.filter((q) => q.voted).map((q) => q.id).join(",")}`);
  if (ctx.req.query.stamp && ctx.req.query.stamp === stamp) return { unchanged: true, stamp };
  return {
    stage: { id: a.stage.id, title: a.stage.title, instructions: a.stage.instructions, availability: a.availability },
    canAsk, blockedReason: a.blocked, questions, stamp, limit: QA_LIMITS,
  };
});

route("POST", "/stages/:sid/qa", (ctx) => {
  const pc = requireParticipant(ctx);
  const a = qaAccess(pc, ctx.params.sid);
  assertCanAsk(a);
  hit(`qa:${pc.participant.id}`, 20, 60_000);
  const body = text(obj(ctx.req.body).body, "Question", { max: QA_LIMITS.body }).trim();
  if (!body) throw badRequest("Write your question first.");
  const pid = str(pc.participant.id);
  return tx(() => {
    if (num(get("SELECT COUNT(*) AS c FROM qa_questions WHERE author_id=? AND stage_id=? AND deleted_at IS NULL", pid, str(a.stage.id))!.c) >= QA_LIMITS.perPerson) throw badRequest(`You can ask at most ${QA_LIMITS.perPerson} questions here.`);
    const id = newId("qaq");
    run("INSERT INTO qa_questions(id,session_id,stage_id,group_id,author_id,author_name,body,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)", id, str(pc.session.id), str(a.stage.id), pc.group ? str(pc.group.id) : null, pid, str(pc.participant.display_name), body, now(), now());
    audit("participant", pid, "qa_question_asked", { sessionId: str(pc.session.id), target: id });
    return { id };
  });
});

function qaRow(id: string) {
  const q = get("SELECT * FROM qa_questions WHERE id=? AND deleted_at IS NULL", id);
  if (!q) throw notFound("Question not found");
  return q;
}

/** Participant: withdraw one of your own questions, as long as it has not been answered. */
route("DELETE", "/qa/:id", (ctx) => {
  const pc = requireParticipant(ctx);
  const q = qaRow(ctx.params.id);
  if (q.author_id !== pc.participant.id || q.session_id !== pc.session.id) throw notFound("Question not found");
  assertCanAsk(qaAccess(pc, str(q.stage_id)));
  if (q.answered_at) throw conflict("This question has been answered, so it stays on the list.", "qa_answered");
  run("UPDATE qa_questions SET deleted_at=?, updated_at=? WHERE id=?", now(), now(), str(q.id));
  audit("participant", str(pc.participant.id), "qa_question_withdrawn", { sessionId: str(pc.session.id), target: str(q.id) });
  return { ok: true };
});

/** Participant: "I have this question too" (once per person; repeating is harmless; not on your own question). */
route("POST", "/qa/:id/vote", (ctx) => {
  const pc = requireParticipant(ctx);
  const q = qaRow(ctx.params.id);
  if (q.session_id !== pc.session.id || q.hidden_at) throw notFound("Question not found");
  assertCanAsk(qaAccess(pc, str(q.stage_id)));
  if (q.author_id === pc.participant.id) throw badRequest("This is your own question.", "own_question");
  const voted = bool(obj(ctx.req.body).voted, "voted");
  const pid = str(pc.participant.id);
  if (voted) run("INSERT OR IGNORE INTO qa_votes(question_id,participant_id,created_at) VALUES(?,?,?)", str(q.id), pid, now());
  else run("DELETE FROM qa_votes WHERE question_id=? AND participant_id=?", str(q.id), pid);
  const votes = num(get("SELECT COUNT(*) AS c FROM qa_votes WHERE question_id=?", str(q.id))!.c);
  return { voted, votes };
});

/* ----- facilitator ----- */

/** Every Q&A part of the session with its questions, names and groups (the dashboard's moderation list). */
route("GET", "/sessions/:id/qa", (ctx) => {
  const s = facilitatorSession(ctx, ctx.params.id);
  const parts = all("SELECT * FROM stages WHERE session_id=? AND kind='qa' ORDER BY position", str(s.id)).map((st) => ({
    stageId: str(st.id), title: str(st.title), enabled: !!num(st.enabled), visible: !!num(st.visible), availability: str(st.availability), questions: facilitatorQa(str(st.id)),
  }));
  return { parts };
});

function qaForFacilitator(ctx: Ctx, id: string) {
  requireStaff(ctx);
  const q = qaRow(id);
  const session = facilitatorSession(ctx, str(q.session_id));
  mustBeEditable(session);
  return { q, session };
}

/** Mark a question answered (or not), or hide it from participants and the projector (or show it again). */
route("PATCH", "/qa/:id", (ctx) => {
  const u = requireStaff(ctx);
  const { q, session } = qaForFacilitator(ctx, ctx.params.id);
  const b = obj(ctx.req.body);
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (b.answered !== undefined) { sets.push("answered_at=?"); vals.push(bool(b.answered, "answered") ? now() : null); }
  if (b.hidden !== undefined) { sets.push("hidden_at=?"); vals.push(bool(b.hidden, "hidden") ? now() : null); }
  if (!sets.length) throw badRequest("Nothing to change.");
  sets.push("updated_at=?"); vals.push(now(), str(q.id));
  run(`UPDATE qa_questions SET ${sets.join(",")} WHERE id=?`, ...vals);
  audit("facilitator", u.id, b.hidden !== undefined ? (b.hidden ? "qa_question_hidden" : "qa_question_shown") : b.answered ? "qa_question_answered" : "qa_question_unanswered", { sessionId: str(session.id), target: str(q.id) });
  return { ok: true };
});

/** Remove a question for good (for example something inappropriate). */
route("POST", "/qa/:id/remove", (ctx) => {
  const u = requireStaff(ctx);
  const { q, session } = qaForFacilitator(ctx, ctx.params.id);
  run("UPDATE qa_questions SET deleted_at=?, updated_at=? WHERE id=?", now(), now(), str(q.id));
  audit("facilitator", u.id, "qa_question_removed", { sessionId: str(session.id), target: str(q.id) });
  return { ok: true };
});

/** Add a Q&A part to a session that does not have one yet (for example a session made before Q&A existed). */
route("POST", "/sessions/:id/qa-part", (ctx) => {
  const u = requireStaff(ctx);
  const s = facilitatorSession(ctx, ctx.params.id);
  mustBeEditable(s);
  if (get("SELECT 1 AS x FROM stages WHERE session_id=? AND kind='qa'", str(s.id))) throw conflict("This session already has a Q&A part.", "qa_exists");
  const id = newId("stg");
  const pos = num(get("SELECT COALESCE(MAX(position),0)+1 AS p FROM stages WHERE session_id=?", str(s.id))!.p);
  const title = pos === 4 ? QA_PART.title : `Part ${pos}: Questions and answers`;
  run("INSERT INTO stages(id,session_id,position,title,enabled,visible,availability,instructions,tags_json,contribution_types_json,kind) VALUES(?,?,?,?,1,1,'locked',?,'[]','[\"text\"]','qa')", id, str(s.id), pos, title, QA_PART.instructions);
  audit("facilitator", u.id, "qa_part_added", { sessionId: str(s.id), target: id });
  return { id };
});
