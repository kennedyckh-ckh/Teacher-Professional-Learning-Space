import { describe, it, expect, beforeAll } from "vitest";
import { run } from "@/lib/db";
import { Client, adminClient, newFacilitator, newSession, joinAs } from "./helpers";

let admin: Client;
beforeAll(async () => { admin = await adminClient(); });

type St = { id: string; title: string; kind: string; enabled: boolean; availability: string };

async function liveWithQa(template = "post_box") {
  const fac = await newFacilitator(admin);
  const s = await newSession(fac, { template, groupCount: 2 });
  await fac.post(`/sessions/${s.id}/start`);
  const st: St[] = (await fac.get(`/sessions/${s.id}/stages`)).body.stages;
  const qa = st.find((x) => x.kind === "qa")!;
  return { fac, s, st, qa };
}

describe("Q&A part (Part 4)", () => {
  it("every template ends with a Q&A part, switched on and locked; older clients sending three switches still work", async () => {
    const fac = await newFacilitator(admin);
    const tpl = (await fac.get("/templates")).body.templates as { key: string; stageTitles: string[]; stageKinds: string[] }[];
    for (const t of tpl) {
      expect(t.stageTitles[3], t.key).toBe("Part 4: Questions and answers");
      expect(t.stageKinds[3], t.key).toBe("qa");
    }
    const s = await newSession(fac, { enabledStages: [true, false, true] });
    const st: St[] = (await fac.get(`/sessions/${s.id}/stages`)).body.stages;
    expect(st.map((x) => [x.kind, x.enabled])).toEqual([["work", true], ["work", false], ["work", true], ["qa", true]]);
    const off = await newSession(fac, { enabledStages: [true, true, true, false] });
    expect(((await fac.get(`/sessions/${off.id}/stages`)).body.stages as St[])[3].enabled).toBe(false);
    // Q&A on its own is not enough
    expect((await fac.post("/sessions", { title: "x", enabledStages: [false, false, false, true] })).status).toBe(400);
    // starting opens Part 1, not the Q&A
    await fac.post(`/sessions/${s.id}/start`);
    expect(((await fac.get(`/sessions/${s.id}/stages`)).body.stages as St[]).map((x) => x.availability)).toEqual(["open", "locked", "locked", "locked"]);
  });

  it("opens at any time without waiting for submissions, and can be switched off even if it is the last one on", async () => {
    const { fac, s, qa, st } = await liveWithQa("discussion");
    await joinAs(s, "Ann", { group: 0 });
    expect((await fac.patch(`/stages/${qa.id}`, { availability: "open" })).status).toBe(200);
    // Part 2 still needs a reason because Part 1 is not submitted (the Q&A part does not count)
    expect((await fac.patch(`/stages/${st[1].id}`, { availability: "open" })).body.error.code).toBe("groups_not_submitted");
    expect((await fac.patch(`/stages/${qa.id}`, { enabled: false })).status).toBe(200);
  });

  it("participants ask, read without names, vote once, and withdraw their own; the projector shows the questions without names", async () => {
    const { fac, s, qa } = await liveWithQa();
    const a = await joinAs(s, "Ann", { group: 0 });
    const b = await joinAs(s, "Ben", { group: 1 });
    // locked: not found for participants
    expect((await a.c.get(`/stages/${qa.id}/qa`)).status).toBe(403);
    await fac.patch(`/stages/${qa.id}`, { availability: "open" });
    const asked = await a.c.post(`/stages/${qa.id}/qa`, { body: "Why does the enzyme stop working when it is hot?" });
    expect(asked.status).toBe(200);
    expect((await a.c.post(`/stages/${qa.id}/qa`, { body: "   " })).status).toBe(400);
    // entries and group submission are not used in a Q&A part
    expect((await a.c.post(`/stages/${qa.id}/entries`, { kind: "text", body: "x" })).body.error.code).toBe("qa_part");
    expect((await a.c.post(`/stages/${qa.id}/submit`, { confirm: true })).body.error.code).toBe("qa_part");

    const seen = (await b.c.get(`/stages/${qa.id}/qa`)).body;
    expect(seen.canAsk).toBe(true);
    expect(seen.questions).toHaveLength(1);
    expect(seen.questions[0].mine).toBe(false);
    expect(JSON.stringify(seen)).not.toContain("Ann");
    expect((await a.c.post(`/qa/${asked.body.id}/vote`, { voted: true })).body.error.code).toBe("own_question");
    expect((await b.c.post(`/qa/${asked.body.id}/vote`, { voted: true })).body.votes).toBe(1);
    expect((await b.c.post(`/qa/${asked.body.id}/vote`, { voted: true })).body.votes).toBe(1);

    const proj = (await fac.get(`/sessions/${s.id}/projector`)).body;
    const pq = proj.stages.find((x: { id: string }) => x.id === qa.id);
    expect(pq.kind).toBe("qa");
    expect(pq.qa).toHaveLength(1);
    expect(pq.qa[0].votes).toBe(1);
    expect(JSON.stringify(pq)).not.toContain("Ann");

    // the facilitator sees names, can mark answered and hide
    const list = (await fac.get(`/sessions/${s.id}/qa`)).body.parts[0].questions;
    expect(list[0].authorName).toBe("Ann");
    expect((await b.c.del(`/qa/${asked.body.id}`)).status).toBe(404);
    expect((await fac.patch(`/qa/${asked.body.id}`, { answered: true })).status).toBe(200);
    expect((await a.c.del(`/qa/${asked.body.id}`)).body.error.code).toBe("qa_answered");
    expect((await fac.patch(`/qa/${asked.body.id}`, { hidden: true })).status).toBe(200);
    expect((await b.c.get(`/stages/${qa.id}/qa`)).body.questions).toHaveLength(0);
    expect((await a.c.get(`/stages/${qa.id}/qa`)).body.questions[0].hidden).toBe(true);
    expect(((await fac.get(`/sessions/${s.id}/projector`)).body.stages.find((x: { id: string }) => x.id === qa.id)).qa).toHaveLength(0);

    const second = await b.c.post(`/stages/${qa.id}/qa`, { body: "Can we test other juices?" });
    expect((await b.c.del(`/qa/${second.body.id}`)).status).toBe(200);
    // closed: read only
    await fac.patch(`/stages/${qa.id}`, { availability: "closed" });
    expect((await a.c.get(`/stages/${qa.id}/qa`)).body.canAsk).toBe(false);
    expect((await a.c.post(`/stages/${qa.id}/qa`, { body: "late" })).status).toBe(403);
    // export carries the questions, with pseudonyms when de-identified
    const ex = await fac.get(`/sessions/${s.id}/export?format=json&identified=false`);
    const j = JSON.parse(ex.raw!.toString("utf8"));
    expect(j.participantContent.qaQuestions).toHaveLength(1);
    expect(j.participantContent.qaQuestions[0].authorName).toBeUndefined();
  });

  it("a session made without Q&A can add one, once; duplicates keep it", async () => {
    const fac = await newFacilitator(admin);
    const s = await newSession(fac);
    expect((await fac.post(`/sessions/${s.id}/qa-part`)).body.error.code).toBe("qa_exists");
    // a session made before Q&A existed: three ordinary parts only
    const old = await newSession(fac);
    run("DELETE FROM stages WHERE session_id=? AND kind='qa'", old.id);
    const added = await fac.post(`/sessions/${old.id}/qa-part`);
    expect(added.status).toBe(200);
    const st = (await fac.get(`/sessions/${old.id}/stages`)).body.stages as St[];
    expect(st.map((x) => [x.title, x.kind])).toEqual([["Part 1", "work"], ["Part 2", "work"], ["Part 3", "work"], ["Part 4: Questions and answers", "qa"]]);
    const dup = await fac.post(`/sessions/${s.id}/duplicate`);
    expect(((await fac.get(`/sessions/${dup.body.id}/stages`)).body.stages as St[]).map((x) => x.kind)).toEqual(["work", "work", "work", "qa"]);
  });
});
