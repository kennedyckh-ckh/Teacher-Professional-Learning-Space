import { describe, it, expect, beforeAll } from "vitest";
import { Client, adminClient, newFacilitator, newSession, joinAs } from "./helpers";

let admin: Client;
beforeAll(async () => {
  admin = await adminClient();
});

let n = 0;
/** A Teacher Educator account, created by the administrator, signed in and ready. */
async function newEducator(name = "Educator") {
  const email = `edu${++n}-${Date.now()}@example.org`;
  const r = await admin.post("/admin/users", { email, name: `${name} ${n}`, role: "teacher_educator" });
  expect(r.status).toBe(200);
  expect(r.body.user.isEducator).toBe(true);
  const c = new Client(`10.7.0.${n}`);
  expect((await c.post("/auth/login", { email, password: r.body.temporaryPassword })).status).toBe(200);
  expect((await c.post("/auth/change-password", { currentPassword: r.body.temporaryPassword, newPassword: "educator-pass-1" })).status).toBe(200);
  return { c, id: r.body.user.id as string, email };
}
const idOf = async (c: Client) => (await c.get("/auth/me")).body.user.id as string;

const VIDEO = {
  template: "video_analysis",
  videoAnalysis: {
    episodeLabel: "Video Episode 1: Questioning in a Grade 5 maths lesson",
    prompts: {
      notice: ["What did you notice?", "What did students say or do?"],
      interpret: ["Interpret your evidence.", "Which evidence best supports your interpretation?"],
      next: ["Write your own: what would you try next lesson?"],
    },
  },
};

describe("Teacher Educator accounts", () => {
  it("an administrator can create several, and switch the role on or off; facilitators and the admin role do not have it", async () => {
    const a = await newEducator("Ada");
    const b = await newEducator("Bo");
    expect((await a.c.get("/auth/me")).body.user.isEducator).toBe(true);
    expect((await b.c.get("/auth/me")).body.user.isEducator).toBe(true);
    const fac = await newFacilitator(admin);
    expect((await fac.get("/auth/me")).body.user.isEducator).toBe(false);
    const list = (await admin.get("/admin/users")).body.users as { id: string; isEducator: boolean }[];
    expect(list.filter((u) => u.isEducator).length).toBeGreaterThanOrEqual(2);

    // an ordinary facilitator cannot use educator routes or change roles
    expect((await fac.get("/educator/tasks")).status).toBe(403);
    expect((await fac.post("/educator/tasks", {})).status).toBe(403);
    expect((await fac.post(`/admin/users/${a.id}/educator`, { educator: false })).status).toBe(403);
    // the administrator account itself is not an educator unless the role is switched on
    expect((await admin.get("/educator/tasks")).status).toBe(403);

    // switching the role on for a facilitator, and off again
    const fid = await idOf(fac);
    expect((await admin.post(`/admin/users/${fid}/educator`, { educator: true })).status).toBe(200);
    expect((await fac.get("/educator/tasks")).status).toBe(200);
    expect((await admin.post(`/admin/users/${fid}/educator`, { educator: false })).status).toBe(200);
    expect((await fac.get("/educator/tasks")).status).toBe(403);
    expect((await admin.post("/admin/users/nobody/educator", { educator: true })).status).toBe(404);
    expect((await admin.post("/admin/users", { email: "x@example.org", name: "X", role: "boss" })).status).toBe(400);
  });
});

describe("template tasks from a Teacher Educator", () => {
  it("shares a Video Analysis task; the facilitator starts their own session from it; the educator sees only that it was started", async () => {
    const edu = await newEducator();
    const fac = await newFacilitator(admin, "Recipient");
    const other = await newFacilitator(admin, "NotChosen");
    const fid = await idOf(fac);

    const who = (await edu.c.get("/educator/facilitators")).body.facilitators as { id: string }[];
    expect(who.some((x) => x.id === fid)).toBe(true);

    const made = await edu.c.post("/educator/tasks", { title: "Notice and interpret: Episode 1", message: "Please run this with your team before Friday.", groupCount: 3, ...VIDEO, facilitatorIds: [fid] });
    expect(made.status).toBe(200);
    const taskId = made.body.id as string;

    // only the chosen facilitator sees it
    const mine = (await fac.get("/tasks/mine")).body.tasks as { id: string; title: string; message: string; educatorName: string; templateLabel: string; videoAnalysis: { episodeLabel: string } | null; sessionsStarted: number }[];
    expect(mine.map((t) => t.id)).toEqual([taskId]);
    expect(mine[0].message).toMatch(/before Friday/);
    expect(mine[0].templateLabel).toBe("Video Analysis");
    expect(mine[0].videoAnalysis?.episodeLabel).toBe(VIDEO.videoAnalysis.episodeLabel);
    expect(mine[0].sessionsStarted).toBe(0);
    expect(((await other.get("/tasks/mine")).body.tasks as unknown[]).length).toBe(0);
    expect((await other.post(`/tasks/${taskId}/start`, {})).status).toBe(404);

    // starting makes a normal session owned by the facilitator, with the task's setup in it
    const started = await fac.post(`/tasks/${taskId}/start`, { title: "My class: Episode 1" });
    expect(started.status).toBe(200);
    const sid = started.body.id as string;
    const detail = (await fac.get(`/sessions/${sid}`)).body;
    expect(detail.session.title).toBe("My class: Episode 1");
    expect(detail.session.myRole).toBe("owner");
    expect(detail.groups.length).toBe(3);
    const stages = (await fac.get(`/sessions/${sid}/stages`)).body.stages as { title: string; episodeLabel: string; kind: string; questions: { text: string }[]; submitMode: string }[];
    const work = stages.filter((s) => s.kind === "work");
    expect(work.map((s) => s.episodeLabel)).toEqual(Array(3).fill(VIDEO.videoAnalysis.episodeLabel));
    expect(work[0].questions.map((q) => q.text)).toEqual(VIDEO.videoAnalysis.prompts.notice);
    expect(work[1].questions.map((q) => q.text)).toEqual(VIDEO.videoAnalysis.prompts.interpret);
    expect(work[2].questions.map((q) => q.text)).toEqual(VIDEO.videoAnalysis.prompts.next);
    expect(work.map((s) => s.title)).toEqual(["Part 1: Notice", "Part 2: Interpret", "Part 3: Next steps"]);
    expect(work.slice(0, 2).every((s) => s.submitMode === "individual")).toBe(true);

    // the educator sees who started a session, never the session itself
    const tasks = (await edu.c.get("/educator/tasks")).body.tasks as { id: string; assignments: { facilitatorId: string; sessionsStarted: number }[] }[];
    expect(tasks[0].assignments).toEqual([expect.objectContaining({ facilitatorId: fid, sessionsStarted: 1 })]);
    expect((await edu.c.get(`/sessions/${sid}`)).status).toBe(404);
    expect((await edu.c.get(`/sessions/${sid}/stages`)).status).toBe(404);

    // another educator cannot see or change this task
    const edu2 = await newEducator("Second");
    expect(((await edu2.c.get("/educator/tasks")).body.tasks as unknown[]).length).toBe(0);
    expect((await edu2.c.post(`/educator/tasks/${taskId}/assign`, { facilitatorIds: [fid] })).status).toBe(404);
    expect((await edu2.c.post(`/educator/tasks/${taskId}/archive`, { archived: true })).status).toBe(404);
  });

  it("can be shared later, withdrawn, and archived; archived tasks cannot start new sessions; sessions already started stay", async () => {
    const edu = await newEducator();
    const f1 = await newFacilitator(admin);
    const f2 = await newFacilitator(admin);
    const [id1, id2] = [await idOf(f1), await idOf(f2)];
    const taskId = (await edu.c.post("/educator/tasks", { title: "Case task", template: "case_analysis", groupCount: 2, facilitatorIds: [id1] })).body.id as string;

    expect((await edu.c.post(`/educator/tasks/${taskId}/assign`, { facilitatorIds: [id1, id2] })).body.added).toBe(1); // id1 already had it
    expect((await edu.c.post(`/educator/tasks/${taskId}/assign`, { facilitatorIds: [] })).status).toBe(400);
    expect((await edu.c.post(`/educator/tasks/${taskId}/assign`, { facilitatorIds: ["usr_nobody"] })).status).toBe(400);
    const s2 = (await f2.post(`/tasks/${taskId}/start`, {})).body.id as string;

    expect((await edu.c.del(`/educator/tasks/${taskId}/assignments/${id2}`)).status).toBe(200);
    expect(((await f2.get("/tasks/mine")).body.tasks as unknown[]).length).toBe(0);
    expect((await f2.post(`/tasks/${taskId}/start`, {})).status).toBe(404);
    expect((await f2.get(`/sessions/${s2}`)).status).toBe(200); // the session they started is theirs

    expect((await edu.c.post(`/educator/tasks/${taskId}/archive`, { archived: true })).status).toBe(200);
    expect(((await f1.get("/tasks/mine")).body.tasks as unknown[]).length).toBe(0);
    expect((await f1.post(`/tasks/${taskId}/start`, {})).status).toBe(409);
    expect((await edu.c.post(`/educator/tasks/${taskId}/archive`, { archived: false })).status).toBe(200);
    expect((await f1.post(`/tasks/${taskId}/start`, { groupCount: 5 })).status).toBe(200);
  });

  it("checks the task's settings when it is created", async () => {
    const edu = await newEducator();
    expect((await edu.c.post("/educator/tasks", { template: "blank", facilitatorIds: [] })).status).toBe(400); // no title
    expect((await edu.c.post("/educator/tasks", { title: "T", template: "nope", facilitatorIds: [] })).status).toBe(400);
    expect((await edu.c.post("/educator/tasks", { title: "T", template: "video_analysis", videoAnalysis: { prompts: { notice: Array(9).fill("x") } }, facilitatorIds: [] })).status).toBe(400);
    expect((await edu.c.post("/educator/tasks", { title: "T", template: "blank", facilitatorIds: ["usr_nobody"] })).status).toBe(400);
    expect((await edu.c.post("/educator/tasks", { title: "T", template: "blank", facilitatorIds: [] })).status).toBe(200); // a task can be created first and shared afterwards
  });
});

describe("Video Analysis template", () => {
  it("labels the video episode on every part, uses the chosen prompts, and the label can be changed per part", async () => {
    const fac = await newFacilitator(admin);
    const tpl = (await fac.get("/templates")).body;
    expect(tpl.templates.find((t: { key: string }) => t.key === "video_analysis").video).toBe(true);
    expect(tpl.videoPrompts.notice.prompts).toContain("What did you notice?");
    expect(tpl.videoPrompts.interpret.prompts).toContain("Interpret your evidence.");

    // defaults when nothing is chosen: one default prompt per part, no label
    const d = await newSession(fac, { template: "video_analysis" });
    const dflt = (await fac.get(`/sessions/${d.id}/stages`)).body.stages as { episodeLabel: string; kind: string; questions: { text: string }[] }[];
    expect(dflt.filter((s) => s.kind === "work").map((s) => s.questions.map((q) => q.text))).toEqual([["What did you notice?"], ["Interpret your evidence."], ["What would you do next if this were your classroom?"]]);
    expect(dflt.every((s) => s.episodeLabel === "")).toBe(true);

    const s = await newSession(fac, VIDEO);
    await fac.post(`/sessions/${s.id}/start`);
    const stages = (await fac.get(`/sessions/${s.id}/stages`)).body.stages as { id: string; episodeLabel: string; kind: string }[];
    const p = await joinAs(s, "Teacher Tam", { group: 0 });
    for (const st of stages.filter((x) => x.kind === "work")) {
      await fac.patch(`/stages/${st.id}`, { availability: "open", proceedReason: "test" });
      const detail = (await p.c.get(`/stages/${st.id}`)).body;
      expect(detail.stage.episodeLabel).toBe(VIDEO.videoAnalysis.episodeLabel);
    }
    // the part list a participant sees carries the label too
    const me = (await p.c.get("/me")).body;
    expect(me.stages.filter((x: { kind: string }) => x.kind !== "qa").every((x: { episodeLabel: string }) => x.episodeLabel === VIDEO.videoAnalysis.episodeLabel)).toBe(true);

    // change one part's label, then remove it
    const first = stages[0].id;
    expect((await fac.patch(`/stages/${first}`, { episodeLabel: "Video Episode 2: Group talk" })).status).toBe(200);
    expect((await p.c.get(`/stages/${first}`)).body.stage.episodeLabel).toBe("Video Episode 2: Group talk");
    expect((await fac.patch(`/stages/${first}`, { episodeLabel: "" })).status).toBe(200);
    expect((await p.c.get(`/stages/${first}`)).body.stage.episodeLabel).toBe("");
    expect((await fac.patch(`/stages/${first}`, { episodeLabel: "x".repeat(121) })).status).toBe(400);
  });
});

describe("group submission is hidden until the facilitator shows it", () => {
  async function liveSession(extra: Record<string, unknown> = {}) {
    const fac = await newFacilitator(admin);
    // created without saying anything about group submission: it must start hidden
    const r = await fac.post("/sessions", { title: "Hidden by default", groupCount: 2, template: "discussion", ...extra });
    expect(r.status).toBe(200);
    const d = (await fac.get(`/sessions/${r.body.id}`)).body;
    const s = { id: r.body.id as string, code: d.session.joinCode as string, groups: d.groups as { id: string }[] };
    await fac.post(`/sessions/${s.id}/start`);
    const stages = (await fac.get(`/sessions/${s.id}/stages`)).body.stages as { id: string; kind: string; groupSubmissionVisible: boolean }[];
    return { fac, s, stages: stages.filter((x) => x.kind === "work") };
  }

  it("new sessions start with it hidden: no group submission for participants, and nothing waits for it", async () => {
    const { fac, s, stages } = await liveSession();
    expect(stages.every((x) => x.groupSubmissionVisible === false)).toBe(true);
    const p = await joinAs(s, "Pat", { group: 0 });
    const st = stages[0].id;
    expect((await p.c.get(`/stages/${st}`)).body.stage.groupSubmissionVisible).toBe(false);
    await p.c.post(`/stages/${st}/entries`, { kind: "text", body: "my own idea" });
    // the server refuses it as well, so a hidden button cannot be bypassed
    const sub = await p.c.post(`/stages/${st}/submit`, { confirm: true });
    expect(sub.status).toBe(403);
    expect(sub.body.error.code).toBe("group_submission_hidden");
    expect((await p.c.get(`/stages/${st}/submission`)).status).toBe(403);
    // progress does not expect any group to submit, so the next part opens without a reason
    const ov = (await fac.get(`/sessions/${s.id}/overview`)).body;
    const cell = ov.stages.find((x: { id: string }) => x.id === st);
    expect(cell.groupSubmissionVisible).toBe(false);
    expect(cell.expected).toBe(0);
    expect(cell.missing).toEqual([]);
    expect((await fac.patch(`/stages/${stages[1].id}`, { availability: "open" })).status).toBe(200);
    const proj = (await fac.get(`/sessions/${s.id}/projector`)).body.stages.find((x: { id: string }) => x.id === st);
    expect(proj.groupSubmissionVisible).toBe(false);
    expect(proj.expected).toBe(0);
  });

  it("the facilitator can show it, and then groups can submit and progress counts them; hiding it again removes it", async () => {
    const { fac, s, stages } = await liveSession();
    const st = stages[0].id;
    const p = await joinAs(s, "Pat", { group: 0 });
    const q = ((await fac.get(`/sessions/${s.id}/stages`)).body.stages as { id: string; questions: { id: string }[] }[]).find((x) => x.id === st)!.questions[0].id; // the template's question is required
    await p.c.post(`/stages/${st}/entries`, { kind: "text", body: "idea", questionId: q });
    expect((await fac.patch(`/stages/${st}`, { groupSubmissionVisible: true })).status).toBe(200);
    expect((await p.c.get(`/stages/${st}`)).body.stage.groupSubmissionVisible).toBe(true);
    expect((await p.c.get(`/stages/${st}/submission`)).status).toBe(200);
    expect((await fac.get(`/sessions/${s.id}/overview`)).body.stages.find((x: { id: string }) => x.id === st).expected).toBe(1);
    // opening the next part now needs a reason, as it always did when groups are expected to submit
    expect((await fac.patch(`/stages/${stages[1].id}`, { availability: "open" })).status).toBe(409);
    expect((await p.c.post(`/stages/${st}/submit`, { confirm: true })).status).toBe(200);
    expect((await fac.patch(`/stages/${stages[1].id}`, { availability: "open" })).status).toBe(200);
    expect((await fac.patch(`/stages/${st}`, { groupSubmissionVisible: false })).status).toBe(200);
    expect((await p.c.get(`/stages/${st}/submission`)).status).toBe(403);
    expect((await fac.patch(`/stages/${st}`, { groupSubmissionVisible: "yes" })).status).toBe(400);
  });

  it("can be switched on when the session is created, and survives duplicating the session", async () => {
    const { fac, s, stages } = await liveSession({ groupSubmissionVisible: true });
    expect(stages.every((x) => x.groupSubmissionVisible)).toBe(true);
    const dup = await fac.post(`/sessions/${s.id}/duplicate`, {});
    expect(dup.status).toBe(200);
    const copy = (await fac.get(`/sessions/${dup.body.id}/stages`)).body.stages as { groupSubmissionVisible: boolean }[];
    expect(copy.every((x) => x.groupSubmissionVisible)).toBe(true);
    // and the other way round
    const hidden = await liveSession();
    const dup2 = await hidden.fac.post(`/sessions/${hidden.s.id}/duplicate`, {});
    expect(((await hidden.fac.get(`/sessions/${dup2.body.id}/stages`)).body.stages as { groupSubmissionVisible: boolean }[]).every((x) => !x.groupSubmissionVisible)).toBe(true);
  });
});

describe("AI analysis with incomplete entries", () => {
  it("makes a draft from whatever has been written, says nothing needs to be complete, and only refuses when nothing at all is written", async () => {
    const fac = await newFacilitator(admin);
    const s = await newSession(fac, { template: "discussion", groupCount: 3, groupSubmissionVisible: false });
    await fac.post(`/sessions/${s.id}/start`);
    const stages = (await fac.get(`/sessions/${s.id}/stages`)).body.stages as { id: string; kind: string }[];
    const st = stages.filter((x) => x.kind === "work")[0].id;
    const a = await joinAs(s, "Ann", { group: 0 });
    await a.c.post(`/stages/${st}/entries`, { kind: "text", body: "Only one short, unfinished thought.", tags: ["Claim"] });
    const scope = (groupIdx: number[], extra: Record<string, unknown> = {}) => ({ kind: "group_summary", scope: { stageIds: [st], groupIds: groupIdx.map((i) => s.groups[i].id), ...extra } });

    // group 1 wrote something but never submitted (and could not: submission is hidden) -> still analysed
    const ok = await fac.post(`/sessions/${s.id}/ai/generate`, scope([0]));
    expect(ok.status).toBe(200);
    expect(ok.body.output.content.points.length).toBeGreaterThan(0);
    // a group that wrote nothing is the only reason to refuse, with a plain message
    const none = await fac.post(`/sessions/${s.id}/ai/generate`, scope([2]));
    expect(none.status).toBe(400);
    expect(none.body.error.code).toBe("nothing_to_analyse");
    expect(none.body.error.message).toMatch(/Nothing has been written yet/);
    // a comparison works when only some of the chosen groups have written anything
    const cmp = await fac.post(`/sessions/${s.id}/ai/generate`, { kind: "cross_group", scope: { stageIds: [st], groupIds: [s.groups[0].id, s.groups[2].id] } });
    expect(cmp.status).toBe(200);
    const pre = (await fac.post(`/sessions/${s.id}/ai/preview`, { kind: "cross_group", scope: { stageIds: [st], groupIds: [s.groups[0].id, s.groups[2].id] } })).body;
    expect(pre.coverage).toEqual([{ group: "Group A", entries: 1 }, { group: "Group B", entries: 0 }]);
    expect(pre.draftEntries).toBe(1);
  });
});
