import { all, get, num, str, type Row } from "./db";
import { sha256 } from "./crypto";

/**
 * Questions and answers (Q&A): a part whose kind is 'qa'. Participants raise questions; everyone in the session can
 * read them (without names) and add "I have this question too"; the facilitator can put them on the projector at once,
 * mark them answered, or hide them. Names are only ever shown to the facilitator in the session dashboard.
 */

export const QA_LIMITS = { body: 500, perPerson: 30 };

export interface QaItem {
  id: string;
  body: string;
  votes: number;
  answered: boolean;
  hidden: boolean;
  createdAt: number;
  updatedAt: number;
}

function votesFor(ids: string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    if (!chunk.length) continue;
    for (const r of all(`SELECT question_id, COUNT(*) AS c FROM qa_votes WHERE question_id IN (${chunk.map(() => "?").join(",")}) GROUP BY question_id`, ...chunk)) out.set(str(r.question_id), num(r.c));
  }
  return out;
}

function rows(stageId: string, opts: { includeHidden: boolean }): Row[] {
  return all(`SELECT * FROM qa_questions WHERE stage_id=? AND deleted_at IS NULL ${opts.includeHidden ? "" : "AND hidden_at IS NULL"} ORDER BY created_at, id`, stageId);
}

const base = (r: Row, votes: Map<string, number>): QaItem => ({
  id: str(r.id), body: str(r.body), votes: votes.get(str(r.id)) ?? 0, answered: !!r.answered_at, hidden: !!r.hidden_at, createdAt: num(r.created_at), updatedAt: num(r.updated_at),
});

/** What a participant sees: every visible question (no names), plus their own (also when hidden, so they know). */
export function participantQa(stageId: string, viewerId: string) {
  const list = all("SELECT * FROM qa_questions WHERE stage_id=? AND deleted_at IS NULL AND (hidden_at IS NULL OR author_id=?) ORDER BY created_at, id", stageId, viewerId);
  const votes = votesFor(list.map((r) => str(r.id)));
  const mine = new Set(all(`SELECT question_id FROM qa_votes WHERE participant_id=? AND question_id IN (SELECT id FROM qa_questions WHERE stage_id=?)`, viewerId, stageId).map((r) => str(r.question_id)));
  return list.map((r) => ({ ...base(r, votes), mine: r.author_id === viewerId, voted: mine.has(str(r.id)) }));
}

/** What the projector shows: visible questions only, never names or groups. */
export function projectorQa(stageId: string): QaItem[] {
  const list = rows(stageId, { includeHidden: false });
  const votes = votesFor(list.map((r) => str(r.id)));
  return list.map((r) => base(r, votes));
}

/** The facilitator's moderation list: everything that has not been removed, with names and groups. */
export function facilitatorQa(stageId: string) {
  const list = rows(stageId, { includeHidden: true });
  const votes = votesFor(list.map((r) => str(r.id)));
  const groups = new Map(all("SELECT g.id, g.name FROM groups g JOIN stages s ON s.session_id=g.session_id WHERE s.id=?", stageId).map((g) => [str(g.id), str(g.name)]));
  return list.map((r) => ({ ...base(r, votes), authorName: str(r.author_name), groupName: r.group_id ? groups.get(str(r.group_id)) ?? null : null }));
}

export function qaCounts(stageId: string): { questions: number; people: number; answered: number; hidden: number } {
  const r = get("SELECT COUNT(*) AS c, COUNT(DISTINCT author_id) AS p, SUM(CASE WHEN answered_at IS NOT NULL THEN 1 ELSE 0 END) AS a, SUM(CASE WHEN hidden_at IS NOT NULL THEN 1 ELSE 0 END) AS h FROM qa_questions WHERE stage_id=? AND deleted_at IS NULL", stageId)!;
  return { questions: num(r.c), people: num(r.p), answered: num(r.a ?? 0), hidden: num(r.h ?? 0) };
}

/** Cheap change detector for polling. */
export function qaStamp(items: { id: string; votes: number; answered: boolean; hidden: boolean; updatedAt: number }[], extra = ""): string {
  return sha256(items.map((i) => `${i.id}:${i.votes}:${i.answered}:${i.hidden}:${i.updatedAt}`).join("|") + `#${extra}`).slice(0, 16);
}

export const QA_PART = {
  title: "Part 4: Questions and answers",
  instructions: "Ask any question you still have about the activity. Everyone can read the questions without names, and you can press “I have this question too” on someone else's question. Your facilitator can show the questions on the screen and answer them.",
};
