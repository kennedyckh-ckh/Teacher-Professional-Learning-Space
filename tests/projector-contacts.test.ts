import { describe, it, expect, beforeAll } from "vitest";
import { Client, adminClient, newFacilitator, newSession, joinAs } from "./helpers";

let admin: Client;
beforeAll(async () => {
  admin = await adminClient();
});

async function live(extra: Record<string, unknown> = {}) {
  const fac = await newFacilitator(admin);
  const s = await newSession(fac, { template: "discussion", groupCount: 2, ...extra });
  await fac.post(`/sessions/${s.id}/start`);
  const stages = (await fac.get(`/sessions/${s.id}/stages`)).body.stages as { id: string; kind: string }[];
  return { fac, s, st: stages.filter((x) => x.kind === "work")[0].id };
}

describe("show chosen work on the projector in one step", () => {
  async function world() {
    const w = await live();
    const ann = await joinAs(w.s, "Ann", { group: 0 });
    const ben = await joinAs(w.s, "Ben", { group: 1 });
    const e1 = (await ann.c.post(`/stages/${w.st}/entries`, { kind: "text", body: "Ann's idea about questioning." })).body.entry.id as string;
    const e2 = (await ben.c.post(`/stages/${w.st}/entries`, { kind: "text", body: "Ben's idea about wait time." })).body.entry.id as string;
    return { ...w, ann, ben, e1, e2 };
  }
  const projectorItems = async (w: Awaited<ReturnType<typeof world>>) => (await w.fac.get(`/sessions/${w.s.id}/projector`)).body.items as { label: string; entries: { body: string }[] }[];

  it("puts the chosen responses on the projector without putting them on the participants' board", async () => {
    const w = await world();
    const r = await w.fac.post(`/sessions/${w.s.id}/projector/show`, { entryIds: [w.e1, w.e2] });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ shown: 2, skipped: 0 });
    const items = await projectorItems(w);
    expect(items.length).toBe(2);
    expect(items.flatMap((i) => i.entries.map((e) => e.body)).sort()).toEqual(["Ann's idea about questioning.", "Ben's idea about wait time."]);
    // nothing appears on any participant's board, and the labels follow the session setting (group names by default)
    expect(((await w.ann.c.get("/board")).body.items as unknown[]).length).toBe(0);
    expect(((await w.ben.c.get("/board")).body.items as unknown[]).length).toBe(0);
    const pubs = (await w.fac.get(`/sessions/${w.s.id}/publications`)).body.items as { projectorOnly: boolean; present: boolean; status: string }[];
    expect(pubs.every((p) => p.projectorOnly && p.present && p.status === "published")).toBe(true);
    // doing it again does not make duplicates
    expect((await w.fac.post(`/sessions/${w.s.id}/projector/show`, { entryIds: [w.e1] })).status).toBe(200);
    expect((await projectorItems(w)).length).toBe(2);
  });

  it("anonymous labels are used when the session shares anonymously", async () => {
    const w = await world();
    await w.fac.post(`/sessions/${w.s.id}/label-mode`, { mode: "anonymous" });
    await w.fac.post(`/sessions/${w.s.id}/projector/show`, { entryIds: [w.e1] });
    const items = await projectorItems(w);
    expect(items[0].label).toMatch(/^Sample Response \d+$/);
  });

  it("taking a projector-only item off the projector removes it; sharing it with the class puts it on the board", async () => {
    const w = await world();
    await w.fac.post(`/sessions/${w.s.id}/projector/show`, { entryIds: [w.e1, w.e2] });
    const pubs = (await w.fac.get(`/sessions/${w.s.id}/publications`)).body.items as { id: string; sourceId: string }[];
    const p1 = pubs.find((p) => p.sourceId === w.e1)!;
    // share e2 with the class as well: it now shows on the board and stays on the projector
    expect((await w.fac.post(`/sessions/${w.s.id}/publications`, { sourceType: "entry", sourceId: w.e2 })).status).toBe(200);
    expect(((await w.ann.c.get("/board")).body.items as unknown[]).length).toBe(1);
    // remove e1 from the projector: gone completely (it only existed for the projector)
    expect((await w.fac.post(`/publications/${p1.id}/present`, { present: false })).status).toBe(200);
    expect((await projectorItems(w)).length).toBe(1);
    const after = (await w.fac.get(`/sessions/${w.s.id}/publications`)).body.items as { sourceId: string; status: string }[];
    expect(after.find((p) => p.sourceId === w.e1)!.status).toBe("unpublished");
    expect(after.find((p) => p.sourceId === w.e2)!.status).toBe("published");
  });

  it("clear takes everything off the projector but leaves items shared with the class on the board", async () => {
    const w = await world();
    await w.fac.post(`/sessions/${w.s.id}/publications`, { sourceType: "entry", sourceId: w.e2 }); // class board
    await w.fac.post(`/sessions/${w.s.id}/projector/show`, { entryIds: [w.e1, w.e2] });
    expect((await projectorItems(w)).length).toBe(2);
    const c = await w.fac.post(`/sessions/${w.s.id}/projector/clear`, {});
    expect(c.body.removed).toBe(2);
    expect((await projectorItems(w)).length).toBe(0);
    expect(((await w.ann.c.get("/board")).body.items as unknown[]).length).toBe(1); // e2 is still shared with the class
    expect((await w.fac.post(`/sessions/${w.s.id}/projector/clear`, {})).body.removed).toBe(0);
  });

  it("checks what it is given, and only works for the session's own facilitators", async () => {
    const w = await world();
    expect((await w.fac.post(`/sessions/${w.s.id}/projector/show`, { entryIds: [] })).status).toBe(400);
    expect((await w.fac.post(`/sessions/${w.s.id}/projector/show`, { entryIds: Array(51).fill("x") })).status).toBe(400);
    expect((await w.fac.post(`/sessions/${w.s.id}/projector/show`, {})).status).toBe(400);
    const r = await w.fac.post(`/sessions/${w.s.id}/projector/show`, { entryIds: [w.e1, "ent_unknown"] });
    expect(r.body).toEqual({ shown: 1, skipped: 1 });
    const stranger = await newFacilitator(admin);
    expect((await stranger.post(`/sessions/${w.s.id}/projector/show`, { entryIds: [w.e1] })).status).toBe(404);
    expect((await stranger.post(`/sessions/${w.s.id}/projector/clear`, {})).status).toBe(404);
    expect((await w.ann.c.post(`/sessions/${w.s.id}/projector/show`, { entryIds: [w.e1] })).status).toBe(401);
    // a hidden entry cannot be put on the screen
    await w.fac.post(`/entries/${w.e2}/hide`, { hidden: true });
    expect((await w.fac.post(`/sessions/${w.s.id}/projector/show`, { entryIds: [w.e2] })).body.skipped).toBe(1);
  });
});

describe("participants can share their email so the facilitator can send the files", () => {
  const body = { name: "Tam Chan-Wai", email: "Tam@Example.org", agree: true };

  it("is on for new sessions; a participant can add, change and remove it; the facilitator lists and downloads it", async () => {
    const { fac, s } = await live();
    expect((await fac.get(`/sessions/${s.id}`)).body.session.collectEmails).toBe(true);
    const tam = await joinAs(s, "Tam", { group: 0 });
    const ann = await joinAs(s, "Ann", { group: 1 });

    const first = (await tam.c.get("/me/contact")).body;
    expect(first.enabled).toBe(true);
    expect(first.contact).toBeNull();
    expect(first.suggestedName).toBe("Tam");

    // needs the confirmation, a name and a real email
    expect((await tam.c.put("/me/contact", { name: "Tam", email: "tam@example.org" })).status).toBe(400);
    expect((await tam.c.put("/me/contact", { ...body, email: "not-an-email" })).status).toBe(400);
    expect((await tam.c.put("/me/contact", { ...body, name: "" })).status).toBe(400);
    const saved = await tam.c.put("/me/contact", body);
    expect(saved.status).toBe(200);
    expect(saved.body.contact).toMatchObject({ name: "Tam Chan-Wai", email: "tam@example.org" }); // emails are stored in lower case
    await ann.c.put("/me/contact", { name: "Ann Lee", email: "ann@example.org", agree: true });

    // the facilitator sees both, with groups, and how many of the people have shared one
    const list = (await fac.get(`/sessions/${s.id}/contacts`)).body;
    expect(list.contacts.map((c: { email: string }) => c.email)).toEqual(["ann@example.org", "tam@example.org"]);
    expect(list.contacts[1].groupName).toBe(s.groups[0].name);
    expect(list.participants).toBe(2);

    // changing it replaces it (still one per person)
    await tam.c.put("/me/contact", { ...body, email: "tam.new@example.org" });
    expect(((await fac.get(`/sessions/${s.id}/contacts`)).body.contacts as { email: string }[]).map((c) => c.email)).toContain("tam.new@example.org");
    expect((await fac.get(`/sessions/${s.id}/contacts`)).body.contacts.length).toBe(2);

    // a spreadsheet file: UTF-8 mark, column names, one row each
    const csv = await fac.get(`/sessions/${s.id}/contacts/export`);
    expect(csv.status).toBe(200);
    expect(csv.headers["content-type"]).toMatch(/text\/csv/);
    expect(csv.headers["content-disposition"]).toContain("participant-emails.csv");
    const text = csv.raw!.toString("utf8");
    expect(text.startsWith("﻿Name,Email,")).toBe(true);
    expect(text).toContain("Ann Lee,ann@example.org");
    expect(text).toContain("tam.new@example.org");
    expect(text.trim().split("\r\n").length).toBe(3);
    // the download is recorded
    const hist = (await fac.get(`/sessions/${s.id}/audit`)).body;
    expect(JSON.stringify(hist)).toContain("contacts_exported");

    // the participant can remove it again
    expect((await tam.c.del("/me/contact")).status).toBe(200);
    expect((await tam.c.get("/me/contact")).body.contact).toBeNull();
    expect((await fac.get(`/sessions/${s.id}/contacts`)).body.contacts.length).toBe(1);
  });

  it("is spreadsheet-safe, private to the session's facilitators, and kept out of exports and AI input", async () => {
    const { fac, s, st } = await live();
    const tam = await joinAs(s, "Tam", { group: 0 });
    await tam.c.put("/me/contact", { name: "=HYPERLINK(\"http://x\")", email: "tam.private@example.org", agree: true });
    await tam.c.post(`/stages/${st}/entries`, { kind: "text", body: "something written" });
    const csv = (await fac.get(`/sessions/${s.id}/contacts/export`)).raw!.toString("utf8");
    expect(csv).toContain("\"'=HYPERLINK(");
    // another facilitator sees nothing of it
    const other = await newFacilitator(admin);
    expect((await other.get(`/sessions/${s.id}/contacts`)).status).toBe(404);
    expect((await other.get(`/sessions/${s.id}/contacts/export`)).status).toBe(404);
    // a participant cannot reach the facilitator side
    expect((await tam.c.get(`/sessions/${s.id}/contacts`)).status).toBe(401);
    // the session export and the AI preview never contain it
    const exp = (await fac.get(`/sessions/${s.id}/export?format=json&identified=true`)).raw!.toString("utf8");
    expect(exp).not.toContain("tam.private@example.org");
    for (const table of ["participants", "entries"]) expect((await fac.get(`/sessions/${s.id}/export?format=csv&identified=true&table=${table}`)).raw!.toString("utf8")).not.toContain("tam.private@example.org");
    const pre = (await fac.post(`/sessions/${s.id}/ai/preview`, { kind: "group_summary", scope: { stageIds: [st], groupIds: [s.groups[0].id] } })).body;
    expect(pre.samplePrompt).not.toContain("tam.private@example.org");
  });

  it("the facilitator can switch it off (participants are refused, shared emails are kept); removed people are not listed; duplicates copy the setting", async () => {
    const { fac, s } = await live();
    const tam = await joinAs(s, "Tam", { group: 0 });
    await tam.c.put("/me/contact", body);
    const off = await fac.post(`/sessions/${s.id}/contacts/setting`, { enabled: false });
    expect(off.body.enabled).toBe(false);
    expect((await tam.c.get("/me/contact")).body.enabled).toBe(false);
    const refused = await tam.c.put("/me/contact", body);
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe("emails_off");
    expect((await fac.get(`/sessions/${s.id}/contacts`)).body.contacts.length).toBe(1); // already shared: kept
    expect((await fac.post(`/sessions/${s.id}/contacts/setting`, { enabled: "no" })).status).toBe(400);
    const dup = await fac.post(`/sessions/${s.id}/duplicate`, {});
    expect((await fac.get(`/sessions/${dup.body.id}`)).body.session.collectEmails).toBe(false);
    await fac.post(`/sessions/${s.id}/contacts/setting`, { enabled: true });
    const dup2 = await fac.post(`/sessions/${s.id}/duplicate`, {});
    expect((await fac.get(`/sessions/${dup2.body.id}`)).body.session.collectEmails).toBe(true);
    // a removed participant is not listed
    await fac.post(`/participants/${(await fac.get(`/sessions/${s.id}/participants`)).body.participants[0].id}/remove`, {});
    expect((await fac.get(`/sessions/${s.id}/contacts`)).body.contacts.length).toBe(0);
  });

  it("an empty list still downloads as a file with its column names", async () => {
    const { fac, s } = await live();
    const csv = (await fac.get(`/sessions/${s.id}/contacts/export`)).raw!.toString("utf8");
    expect(csv).toBe("﻿Name,Email,Name used in the session,Group\r\n");
  });
});
