import { str, get } from "../db";
import { route, notFound } from "../router";
import { requireParticipant, requireStaff, facilitatorSession } from "../authz";
import { facilitatorWall, participantWall, participantWallList } from "../wall";

/* ===================== statement walls ===================== */

/** Facilitator: the wall for one question, every group. ?drafts=1 includes answers not yet submitted; ?names=0 hides names. */
route("GET", "/questions/:qid/wall", (ctx) => {
  requireStaff(ctx); // sign-in is checked before anything is looked up
  const q = get("SELECT s.session_id FROM stage_questions q JOIN stages s ON s.id=q.stage_id WHERE q.id=? AND q.deleted_at IS NULL", ctx.params.qid);
  if (!q) throw notFound("Wall not found");
  const session = facilitatorSession(ctx, str(q.session_id));
  const wall = facilitatorWall(ctx.params.qid, { session, includeDrafts: ctx.req.query.drafts === "1", hideNames: ctx.req.query.names === "0" });
  if (ctx.req.query.stamp && ctx.req.query.stamp === wall.stamp) return { unchanged: true, stamp: wall.stamp };
  return { wall };
});

/** Participant: the walls they can open now. */
route("GET", "/walls", (ctx) => {
  const pc = requireParticipant(ctx, { allowArchived: true });
  return { walls: participantWallList(pc) };
});

/** Participant: one wall, as the facilitator has set it (own group, or all groups). */
route("GET", "/walls/:qid", (ctx) => {
  const pc = requireParticipant(ctx, { allowArchived: true });
  const wall = participantWall(pc, ctx.params.qid);
  if (ctx.req.query.stamp && ctx.req.query.stamp === wall.stamp) return { unchanged: true, stamp: wall.stamp };
  return { wall, walls: participantWallList(pc) };
});
