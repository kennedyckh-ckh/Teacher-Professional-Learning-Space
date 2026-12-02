import { describe, it, expect, beforeAll } from "vitest";
import { Client, adminClient, newFacilitator, newSession, joinAs } from "./helpers";

let admin: Client;
beforeAll(async () => { admin = await adminClient(); });

type Q = { id: string; heading: string; text: string; options: string[]; parentId: string | null; wall: string };
type Card = { id: string; choice: string | null; body: string; author: string | null; mine: boolean; submitted: boolean };
type Col = { key: string; label: string; cards: Card[] };

async function postBox(groupCount = 2) {
  const fac = await newFacilitator(admin);
  const s = await newSession(fac, { template: "post_box", groupCount });
  await fac.post(`/sessions/${s.id}/start`);
  const stage = s.stages[0].id;
  const qs: Q[] = (await fac.get(`/sessions/${s.id}/stages`)).body.stages[0].questions;
  return { fac, s, stage, qs };
}

describe("Statement walls", () => {
  it("is off by default, and each group sees only its own responses when set to group", async () => {
    const { fac, s, stage, qs } = await postBox();
    const q1 = qs[0].id;
    expect(qs[0].wall).toBe("off");
    const a = await joinAs(s, "Ann", { group: 0 });
    const b = await joinAs(s, "Ben", { group: 0 });
    const c = await joinAs(s, "Cat", { group: 1 });
    await a.c.post(`/stages/${stage}/entries`, { kind: "text", body: "Ann's reason", questionId: q1, choice: "Agree", submit: true });
    await b.c.post(`/stages/${stage}/entries`, { kind: "text", body: "Ben's draft", questionId: q1, choice: "Disagree" });
    await c.c.post(`/stages/${stage}/entries`, { kind: "text", body: "Cat's reason", questionId: q1, choice: "Agree", submit: true });

    // off: participants cannot open it, and it is not listed
    expect((await a.c.get(`/walls/${q1}`)).status).toBe(404);
    expect((await a.c.get("/walls")).body.walls).toHaveLength(0);

    expect((await fac.patch(`/questions/${q1}`, { wall: "group" })).status).toBe(200);
    expect((await fac.patch(`/questions/${q1}`, { wall: "everyone" })).status).toBe(400);
    expect((await a.c.get("/walls")).body.walls.map((w: { questionId: string; scope: string }) => [w.questionId, w.scope])).toEqual([[q1, "group"]]);
    const wa = (await a.c.get(`/walls/${q1}`)).body.wall;
    expect(wa.scope).toBe("group");
    expect(wa.columns).toHaveLength(1);
    const cards: Card[] = wa.columns[0].cards;
    // own group only (Ann and Ben), with names, the draft included and marked as such
    expect(cards.map((x) => x.body).sort()).toEqual(["Ann's reason", "Ben's draft"]);
    expect(cards.find((x) => x.body === "Ann's reason")!.author).toBe("Ann");
    expect(cards.find((x) => x.body === "Ann's reason")!.mine).toBe(true);
    expect(cards.find((x) => x.body === "Ben's draft")!.submitted).toBe(false);
    const wc = (await c.c.get(`/walls/${q1}`)).body.wall;
    expect(wc.columns[0].cards.map((x: Card) => x.body)).toEqual(["Cat's reason"]);
  });

  it("class wall: every group's submitted responses, no personal names; anonymous sharing merges the groups", async () => {
    const { fac, s, stage, qs } = await postBox(3);
    const q1 = qs[0].id;
    const a = await joinAs(s, "Ann", { group: 0 });
    const b = await joinAs(s, "Ben", { group: 0 });
    const c = await joinAs(s, "Cat", { group: 1 });
    await a.c.post(`/stages/${stage}/entries`, { kind: "text", body: "A1", questionId: q1, choice: "Agree", submit: true });
    await b.c.post(`/stages/${stage}/entries`, { kind: "text", body: "B-draft", questionId: q1, choice: "Disagree" });
    await c.c.post(`/stages/${stage}/entries`, { kind: "text", body: "C1", questionId: q1, choice: "Disagree", submit: true });
    await fac.patch(`/questions/${q1}`, { wall: "class" });

    const w = (await b.c.get(`/walls/${q1}`)).body.wall;
    expect(w.scope).toBe("class");
    expect(w.anonymous).toBe(false);
    // groups with responses only; drafts never on a class wall
    expect(w.columns.map((x: Col) => [x.label, x.cards.map((k) => k.body)])).toEqual([[s.groups[0].name, ["A1"]], [s.groups[1].name, ["C1"]]]);
    expect(JSON.stringify(w)).not.toContain("Ann");
    expect(JSON.stringify(w)).not.toContain("Cat");
    expect(w.counts).toEqual([{ label: "Agree", count: 1 }, { label: "Disagree", count: 1 }]);
    expect(w.total).toBe(2);

    // the facilitator sees every group (also the empty one), with names, and drafts on request
    const f = (await fac.get(`/questions/${q1}/wall`)).body.wall;
    expect(f.columns).toHaveLength(3);
    expect(f.columns[0].cards[0].author).toBe("Ann");
    expect(f.drafts).toBe(1);
    const fd = (await fac.get(`/questions/${q1}/wall?drafts=1`)).body.wall;
    expect(fd.total).toBe(3);
    const fn = (await fac.get(`/questions/${q1}/wall?names=0`)).body.wall;
    expect(fn.columns[0].cards[0].author).toBeNull();
    // unchanged polling answers with the stamp only
    expect((await fac.get(`/questions/${q1}/wall?stamp=${f.stamp}`)).body.unchanged).toBe(true);

    // anonymous sharing: one unlabelled column, no group names
    await fac.post(`/sessions/${s.id}/label-mode`, { mode: "anonymous" });
    const an = (await a.c.get(`/walls/${q1}`)).body.wall;
    expect(an.anonymous).toBe(true);
    expect(an.columns).toHaveLength(1);
    expect(an.columns[0].label).toBe("All responses");
    expect(JSON.stringify(an)).not.toContain(s.groups[1].name);

    // a hidden question's wall is not reachable, even when switched on
    await fac.patch(`/questions/${q1}`, { visible: false });
    expect((await a.c.get(`/walls/${q1}`)).status).toBe(404);
    // another session's facilitator cannot read it
    const other = await newFacilitator(admin);
    expect((await other.get(`/questions/${q1}/wall`)).status).toBe(404);
  });

  it("a group part only puts work on the class wall once the group has submitted", async () => {
    const fac = await newFacilitator(admin);
    const s = await newSession(fac, { groupCount: 2 });
    await fac.post(`/sessions/${s.id}/start`);
    const stage = s.stages[0].id;
    const q = (await fac.post(`/stages/${stage}/questions`, { text: "Statement", options: ["Agree", "Disagree"], wall: "class" })).body;
    const qid = q.id ?? (await fac.get(`/sessions/${s.id}/stages`)).body.stages[0].questions[0].id;
    const a = await joinAs(s, "Ann", { group: 0 });
    const c = await joinAs(s, "Cat", { group: 1 });
    await a.c.post(`/stages/${stage}/entries`, { kind: "text", body: "Ours", questionId: qid, choice: "Agree" });
    expect((await c.c.get(`/walls/${qid}`)).body.wall.total).toBe(0);
    expect((await a.c.post(`/stages/${stage}/submit`, { confirm: true })).status).toBe(200);
    const w = (await c.c.get(`/walls/${qid}`)).body.wall;
    expect(w.total).toBe(1);
    expect(w.columns[0].cards[0].body).toBe("Ours");
  });

  it("new statements copy the wall setting, and duplicating a session keeps it", async () => {
    const { fac, s, stage, qs } = await postBox();
    await fac.patch(`/questions/${qs[0].id}`, { wall: "class" });
    expect((await fac.post(`/stages/${stage}/questions`, { text: "Five", options: ["Agree", "Disagree"], wall: "class" })).status).toBe(200);
    const dup = (await fac.post(`/sessions/${s.id}/duplicate`, { title: "Copy" })).body;
    const ds: Q[] = (await fac.get(`/sessions/${dup.id}/stages`)).body.stages[0].questions;
    expect(ds[0].wall).toBe("class");
    expect(ds[4].wall).toBe("class");
    expect(ds[1].wall).toBe("off");
  });
});

describe("Clearing responses", () => {
  it("clears selected responses; their authors can answer again", async () => {
    const { fac, s, stage, qs } = await postBox();
    const q1 = qs[0].id;
    const a = await joinAs(s, "Ann", { group: 0 });
    const b = await joinAs(s, "Ben", { group: 1 });
    const ea = (await a.c.post(`/stages/${stage}/entries`, { kind: "text", body: "Ann", questionId: q1, choice: "Agree", submit: true })).body.entry;
    await b.c.post(`/stages/${stage}/entries`, { kind: "text", body: "Ben", questionId: q1, choice: "Agree", submit: true });
    // shared copy of Ann's entry stops being shared when it is cleared
    await fac.post(`/sessions/${s.id}/publications`, { sourceType: "entry", sourceId: ea.id });
    expect((await a.c.get("/board")).body.items).toHaveLength(1);

    expect((await fac.post(`/sessions/${s.id}/entries/clear`, { entryIds: [ea.id] })).status).toBe(400); // needs confirm
    const r = await fac.post(`/sessions/${s.id}/entries/clear`, { entryIds: [ea.id], confirm: true });
    expect(r.status).toBe(200);
    expect(r.body.cleared).toBe(1);
    const left = (await fac.get(`/sessions/${s.id}/entries`)).body.entries;
    expect(left.map((e: { body: string }) => e.body)).toEqual(["Ben"]);
    expect((await a.c.get("/board")).body.items).toHaveLength(0);
    const t = (await fac.get(`/sessions/${s.id}/stages`)).body.stages[0].tallies.find((x: { questionId: string }) => x.questionId === q1);
    expect(t.total).toBe(1);
    // Ann can answer the statement again
    expect((await a.c.post(`/stages/${stage}/entries`, { kind: "text", body: "Again", questionId: q1, choice: "Disagree" })).status).toBe(200);
    // a participant cannot clear, and another facilitator cannot either
    expect((await a.c.post(`/sessions/${s.id}/entries/clear`, { all: true, confirm: true })).status).toBeGreaterThanOrEqual(401);
    const other = await newFacilitator(admin);
    expect((await other.post(`/sessions/${s.id}/entries/clear`, { all: true, confirm: true })).status).toBe(404);
  });

  it("clears all responses by filter (one statement, one part, or the whole session) and reopens group submissions", async () => {
    const fac = await newFacilitator(admin);
    const s = await newSession(fac, { template: "post_box", groupCount: 2 });
    await fac.post(`/sessions/${s.id}/start`);
    const st = (await fac.get(`/sessions/${s.id}/stages`)).body.stages;
    const [p1, , p3] = st;
    const a = await joinAs(s, "Ann", { group: 0 });
    await a.c.post(`/stages/${p1.id}/entries`, { kind: "text", body: "S1", questionId: p1.questions[0].id, choice: "Agree", submit: true });
    await a.c.post(`/stages/${p1.id}/entries`, { kind: "text", body: "S2", questionId: p1.questions[1].id, choice: "Agree", submit: true });
    // one statement only
    let r = await fac.post(`/sessions/${s.id}/entries/clear`, { all: true, confirm: true, stageId: p1.id, questionId: p1.questions[0].id });
    expect(r.body.cleared).toBe(1);
    expect((await fac.get(`/sessions/${s.id}/entries`)).body.entries.map((e: { body: string }) => e.body)).toEqual(["S2"]);

    // Part 3 is submitted by the group together: clearing it reopens the submission and clears the group response
    await fac.patch(`/stages/${p3.id}`, { availability: "open", proceedReason: "test" });
    await a.c.post(`/stages/${p3.id}/entries`, { kind: "text", body: "Open thought" });
    await a.c.put(`/stages/${p3.id}/synthesis`, { body: "Together", baseVersion: 0 });
    expect((await a.c.post(`/stages/${p3.id}/submit`, { confirm: true })).status).toBe(200);
    r = await fac.post(`/sessions/${s.id}/entries/clear`, { all: true, confirm: true, stageId: p3.id });
    expect(r.body.cleared).toBe(1);
    expect(r.body.reopened).toBe(1);
    expect(r.body.groupResponsesCleared).toBe(1);
    const sub = (await a.c.get(`/stages/${p3.id}/entries`)).body;
    expect(sub.submission.status).toBe("reopened");
    expect(sub.canWrite).toBe(true);
    expect(sub.synthesis.body).toBe("");

    // everything left in the session
    r = await fac.post(`/sessions/${s.id}/entries/clear`, { all: true, confirm: true });
    expect(r.body.cleared).toBe(1);
    expect((await fac.get(`/sessions/${s.id}/entries`)).body.entries).toHaveLength(0);
    const hist = (await fac.get(`/sessions/${s.id}/audit`)).body;
    expect(JSON.stringify(hist)).toContain("responses_cleared");
  });
});
