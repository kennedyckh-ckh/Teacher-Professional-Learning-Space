import { all, get, num, str, type Row } from "./db";
import { notFound } from "./router";
import { parseJson } from "./content";
import { sha256 } from "./crypto";
import { submissionState } from "./submissions";
import { allQuestions, shownQuestions, questionLabels, WALL_MODES, type WallMode } from "./questions";
import { stageAccess } from "./stages";
import type { ParticipantCtx } from "./authz";

/**
 * Statement walls: every response to ONE statement (or guiding question) on one page, arranged by group.
 *
 *  - wall "group": each group sees a wall of its own members' responses (with names, as in the group workspace);
 *  - wall "class": everyone sees the responses of every group (never with personal names; group names follow the
 *    session's sharing setting, and with anonymous sharing the groups are merged into one unlabelled column);
 *  - the facilitator always sees every group, with names, and can hide names for the projector.
 *
 * Only submitted answers go on a class wall: in a part where each person submits each answer, the answer must be
 * submitted; in a part the group submits together, the group's part must be submitted (not reopened). Hidden and
 * deleted (cleared) entries never appear.
 */

export interface WallCard {
  id: string;
  choice: string | null;
  kind: string;
  body: string;
  table: unknown;
  attachmentId: string | null;
  author: string | null;
  mine: boolean;
  submitted: boolean;
  updatedAt: number;
}
export interface WallColumn { key: string; label: string; cards: WallCard[] }
export interface WallView {
  question: { id: string; stageId: string; stageTitle: string; label: string; heading: string; text: string; options: string[]; wall: WallMode; parentText: string | null };
  scope: "group" | "class";
  anonymous: boolean;
  showNames: boolean;
  columns: WallColumn[];
  counts: { label: string; count: number }[];
  other: number;
  total: number;
  drafts: number;
  stamp: string;
}

export const wallModeOf = (q: Row): WallMode => ((WALL_MODES as readonly string[]).includes(str(q.wall)) ? (str(q.wall) as WallMode) : "off");

function questionRow(questionId: string): Row {
  const q = get("SELECT q.*, s.session_id, s.title AS stage_title, s.submit_mode FROM stage_questions q JOIN stages s ON s.id=q.stage_id WHERE q.id=? AND q.deleted_at IS NULL", questionId);
  if (!q) throw notFound("Wall not found");
  return q;
}

/** Stable but meaningless order for anonymous walls, so the position of a card does not reveal its group. */
const shuffleKey = (id: string) => sha256(`wall:${id}`).slice(0, 12);

function build(q: Row, o: { scope: "group" | "class"; groupId: string | null; viewerId: string | null; facilitator: boolean; includeDrafts: boolean; showNames: boolean; anonymous: boolean }): WallView {
  const stageId = str(q.stage_id);
  const sessionId = str(q.session_id);
  const individual = str(q.submit_mode) === "individual";
  // numbering as the viewer sees it: participants count only the questions shown to them
  const qs = o.facilitator ? allQuestions(stageId) : shownQuestions(stageId);
  const labels = questionLabels(qs);
  const parent = q.parent_id ? qs.find((x) => x.id === str(q.parent_id)) : undefined;
  const options = parseJson<string[]>(q.options_json, []);

  const rows = all(
    `SELECT * FROM entries WHERE question_id=? AND stage_id=? AND deleted_at IS NULL AND hidden_at IS NULL ${o.groupId ? "AND group_id=?" : ""} ORDER BY created_at, id`,
    ...(o.groupId ? [str(q.id), stageId, o.groupId] : [str(q.id), stageId])
  );
  const groupDone = new Map<string, boolean>();
  const isSubmitted = (e: Row) => {
    if (individual) return !!e.submitted_at;
    const g = str(e.group_id);
    if (!groupDone.has(g)) groupDone.set(g, submissionState(g, stageId).status === "submitted");
    return groupDone.get(g)!;
  };
  let drafts = 0;
  const kept: { e: Row; submitted: boolean }[] = [];
  for (const e of rows) {
    const submitted = isSubmitted(e);
    if (!submitted) drafts++;
    // A class wall shows submitted work only. A group's own wall shows what the group already sees in its workspace.
    const include = o.scope === "group" && !o.facilitator ? true : submitted || o.includeDrafts;
    if (include) kept.push({ e, submitted });
  }

  const card = ({ e, submitted }: { e: Row; submitted: boolean }): WallCard => ({
    id: str(e.id), choice: e.choice ? str(e.choice) : null, kind: str(e.kind), body: str(e.body),
    table: e.table_json ? parseJson(e.table_json, null) : null, attachmentId: e.attachment_id ? str(e.attachment_id) : null,
    author: o.showNames ? str(e.author_name) : null, mine: !!o.viewerId && e.author_id === o.viewerId, submitted, updatedAt: num(e.updated_at),
  });

  let columns: WallColumn[];
  if (o.anonymous) {
    columns = [{ key: "all", label: "All responses", cards: [...kept].sort((a, b) => shuffleKey(str(a.e.id)).localeCompare(shuffleKey(str(b.e.id)))).map(card) }];
  } else {
    const groups = all("SELECT id, name FROM groups WHERE session_id=? ORDER BY position", sessionId).filter((g) => !o.groupId || str(g.id) === o.groupId);
    columns = groups
      .map((g) => ({ key: str(g.id), label: str(g.name), cards: kept.filter((k) => k.e.group_id === g.id).map(card) }))
      // the facilitator sees every group (empty ones too, so it is clear who has not answered); participants see groups with responses
      .filter((c) => o.facilitator || o.groupId || c.cards.length > 0);
  }

  const counts = options.map((label) => ({ label, count: kept.filter((k) => k.e.choice === label).length }));
  const other = options.length ? kept.filter((k) => k.e.choice && !options.includes(str(k.e.choice))).length : 0;
  const stamp = sha256(JSON.stringify([str(q.text), str(q.heading), options, wallModeOf(q), o.anonymous, kept.map((k) => `${k.e.id}:${k.e.version}:${k.submitted}`)])).slice(0, 16);
  return {
    question: { id: str(q.id), stageId, stageTitle: str(q.stage_title), label: labels.get(str(q.id)) ?? "", heading: parent ? parent.heading : str(q.heading ?? ""), text: str(q.text), options, wall: wallModeOf(q), parentText: parent ? parent.text : null },
    scope: o.scope, anonymous: o.anonymous, showNames: o.showNames, columns, counts, other, total: kept.length, drafts, stamp,
  };
}

/** The facilitator's wall: every group, with names unless hidden for the projector. Drafts on request. */
export function facilitatorWall(questionId: string, opts: { includeDrafts: boolean; hideNames: boolean; session: Row }): WallView {
  const q = questionRow(questionId);
  if (str(q.session_id) !== str(opts.session.id)) throw notFound("Wall not found");
  return build(q, { scope: "class", groupId: null, viewerId: null, facilitator: true, includeDrafts: opts.includeDrafts, showNames: !opts.hideNames, anonymous: opts.hideNames && !!num(opts.session.anonymise_default) });
}

/** A participant's wall, as the facilitator has set it for this question. Anything not switched on answers 404. */
export function participantWall(pc: ParticipantCtx, questionId: string): WallView {
  const q = questionRow(questionId);
  if (str(q.session_id) !== str(pc.session.id)) throw notFound("Wall not found");
  const mode = wallModeOf(q);
  if (mode === "off") throw notFound("Wall not found");
  stageAccess(pc, str(q.stage_id)); // the part must be visible and not locked for this group
  if (!shownQuestions(str(q.stage_id)).some((x) => x.id === str(q.id))) throw notFound("Wall not found");
  const me = str(pc.participant.id);
  if (mode === "group") return build(q, { scope: "group", groupId: str(pc.group!.id), viewerId: me, facilitator: false, includeDrafts: true, showNames: true, anonymous: false });
  return build(q, { scope: "class", groupId: null, viewerId: me, facilitator: false, includeDrafts: false, showNames: false, anonymous: !!num(pc.session.anonymise_default) });
}

/** Walls this participant can open now, in part and question order. */
export function participantWallList(pc: ParticipantCtx): { questionId: string; stageId: string; stageTitle: string; label: string; heading: string; text: string; scope: "group" | "class" }[] {
  if (!pc.group) return [];
  const out: ReturnType<typeof participantWallList> = [];
  for (const st of all("SELECT * FROM stages WHERE session_id=? AND enabled=1 AND visible=1 ORDER BY position", str(pc.session.id))) {
    try { stageAccess(pc, str(st.id)); } catch { continue; }
    const shown = shownQuestions(str(st.id));
    const labels = questionLabels(shown);
    for (const q of shown) {
      if (q.wall === "off") continue;
      const parent = q.parentId ? shown.find((x) => x.id === q.parentId) : undefined;
      out.push({ questionId: q.id, stageId: str(st.id), stageTitle: str(st.title), label: labels.get(q.id) ?? "", heading: parent ? parent.heading : q.heading, text: q.text, scope: q.wall });
    }
  }
  return out;
}

/** True when this attachment is on a card of a class wall the participant can open (served with a generic name). */
export function attachmentOnClassWall(pc: ParticipantCtx, attachmentId: string): boolean {
  const e = get("SELECT question_id FROM entries WHERE attachment_id=? AND deleted_at IS NULL AND hidden_at IS NULL AND question_id IS NOT NULL", attachmentId);
  if (!e) return false;
  try {
    const w = participantWall(pc, str(e.question_id));
    return w.scope === "class" && w.columns.some((c) => c.cards.some((k) => k.attachmentId === attachmentId));
  } catch { return false; }
}
