# Workflow states and permitted transitions

Four things are kept apart so that one can never change another by accident: **stage release**, **group submission**, **publication**, and **AI output status**.

## Session

`setup` → `live` → `archived` → back to `live` (if it had been started) or `setup` (if not).

- **setup**: the facilitator configures. Participants cannot join unless “Let participants join before I start” is on. No stage can be opened.
- **live**: starting opens the first *enabled* stage only; the others stay locked.
- **archived**: read-only for everyone. Nobody can join, write, submit or share. Participants can still read their own group's work and the shared board. Restore returns it to where it was.
- **Delete (permanent)**: owner only, from any state, after typing the exact title. See “Deletion” below.
- Joining has its own switch (open/closed) and the join code can be replaced at any time. Neither affects people who already joined.

## Stage (four separate controls)

| Control | Values | Meaning |
|---|---|---|
| Enabled | on / off | Whether the stage is used at all. At least one stage must stay enabled. Three stages are created by default; disable one or two to use fewer. |
| Visible | yes / hidden | Whether participants can see it exists. A hidden or disabled stage answers “not found” to every direct request. |
| Availability | locked → open ⇄ closed | Whether participants can add work. A locked stage shows its title only: no instructions or questions are sent. Closed is read-only. |
| Per-group setting | “same as the part”, open, closed, locked, and “excluded” | One group can be opened or closed alone. An excluded group does not take part and never blocks progress. A group's setting wins over the stage's. |

Permitted availability moves: `locked → open`, `open → closed`, `closed → open`, `open → locked` and `closed → locked` **only if the stage has no entries at all**. Anything else is refused. Opening and closing need the session to be live.

Guarantees (each is tested): opening a stage does not touch earlier stages or entries; opening a stage publishes nothing; submitting does not open the next stage; “closed” beats a reopened submission (the group can read but not write until the stage is opened again).

Opening a later stage while expected groups have not submitted the previous one is refused until the facilitator types a reason; the reason, the person and the missing groups are recorded (“proceed override”). Groups with no members, and groups left out of that stage, are not “expected”.

## Q&A part (kind 'qa')

- Every template ends with "Part 4: Questions and answers". It uses the same enabled / visible / locked-open-closed controls and per-group settings as any part.
- Opening it never needs a reason, and it is skipped when deciding whether the previous part was submitted. It has no entries, group response, uploads or submission.
- Open: participants ask questions, press "I have this question too" on others' questions, and withdraw their own unanswered questions. Closed: read only. Locked: not available.
- The facilitator marks questions answered (or not), hides them (gone for other participants and the projector; the author still sees theirs as hidden) or removes them. Names are shown only in the facilitator's Q&A tab and the identified export.

## Group work, per group and per stage

`draft` → `submitted` → `reopened` → `submitted` (version 2) → …

- **draft**: members add and edit their own entries.
- **submitted**: the submission is atomic. The snapshot is read inside the same write transaction that records it, so every entry the server had acknowledged as saved is in it, and nothing can be added afterwards. It records who submitted and when. Everything becomes read-only for the group. Required guiding questions must have a response, a confirmation is needed, and the same request key (or a second click) cannot create a second version.
- **reopened**: only that group's latest version is reopened by the facilitator. The earlier version is kept unchanged. Other groups and other stages are untouched.
- Resubmitting creates a new version. All versions and the reopen notes are visible to facilitators.

## Publication (selected content only)

`private` → `shared` → (source changes) `shared, flagged “differs from source”` → `updated` or `stopped`.

- Sharing copies a frozen snapshot. Edits to the source stay private until the facilitator updates the shared copy.
- Each shared item has a label mode: **group** (shows the group name only, never the author) or **anonymous** (“Sample Response N”). A bulk switch changes every shared item. A republished item keeps its number.
- Public views are built from an explicit list of fields, so an anonymous item has no name, group, person id or source id anywhere in it.
- Stopping sharing removes access through the application at once. It cannot retract screenshots or anything already downloaded.
- Approval for the projector is a second, separate switch per item.

## AI output (optional)

`draft` → `edited` → `reviewed` → `published` (summaries and comparisons) — or, for discussion questions, `reviewed` → each question revealed or hidden individually.

- Generating always produces a private draft. The model's original is kept untouched; the facilitator's edit is stored separately.
- Edits are checked like the original: only sources from the selected work, and the rules for that output type.
- A draft must be marked reviewed before it can be shared or any question revealed. Sources are validated again at the moment of publishing.
- A draft is “potentially outdated” when the work it used has changed (edited, hidden, deleted, newly added). Publishing never silently replaces earlier shared copies.
- A demo (simulated) draft can be shared only after an explicit acknowledgement, and it stays labelled “Demo: simulated, not real AI.” everywhere, including exports.

## Deletion: what is removed

Permanent deletion of a session removes, in one transaction, every database record of the session: groups, participants and their sign-ins, entries and all their versions, group responses, submissions, shared items, reactions, peer responses, resources, projector settings, AI drafts, and its audit history. The uploaded files (pictures, PDFs) are then deleted from disk. One line is kept in the audit log (who, when, which id, counts; no content).
**Backups made earlier still contain the data** until they are deleted or expire. Duplicated sessions have their own copies of files, so deleting the original does not break a copy.
Removing a participant, hiding an entry or discarding an AI draft is a different, smaller action and is described in the interface where it happens.

## Group submission visibility (per part)

A part where the group submits together has a switch, **group submission shown to participants**. New sessions start with it **off**; parts that existed before this version keep it **on**.

- **Off:** participants see no group submission panel and no group response box, and the server refuses a group submission. No group is expected to submit, so progress shows “Group submission is hidden” instead of a count, and opening the next part does not ask for a reason. Entries are still saved, can be shared one by one, appear on the facilitator's walls and projector (drafts on request), and are used by the AI as drafts. A *class* wall for a group part fills only when group submission is on; for individual work choose “each person submits each answer on its own” (Video Analysis Parts 1 and 2 and Post-box already do).
- **On:** exactly the behaviour described above for group submission (confirmation, snapshot, reopening, versions).
- Switching it on later is allowed at any time. Switching it off hides the panel again; versions already submitted are kept.

## Template tasks

A Teacher Educator creates a task (settings identical to “New session”, plus a note). The task is shared with chosen facilitators. A facilitator presses “Start a session from this task” and gets a normal session they own, built from the task's setup. Withdrawing or archiving a task never touches sessions already started from it.

## AI analysis with incomplete work

By default the analysis uses the work that exists: submitted work where a group (or person) has submitted, and current drafts where not. The facilitator can untick this to analyse submitted work only. The request tells the model the work may be incomplete and lists how many entries each group contributed (as Group A, B…, never real names). A request is refused only when the selection contains no written entries at all.

## Showing work on the projector

In the Contributions tab the facilitator ticks responses (optionally after choosing a part and a question) and presses **Show selected on projector**, or **Show on projector** on one response, or **Show all shown on projector**. Each becomes a frozen copy labelled like shared work (group names or “Sample Response N”) and appears in the projector's Shared view (key 4). These copies are **projector only**: they are not on the participants' class board. In the Sharing tab they are marked “Projector only”, and **Also share with the class** puts one on the board. **Remove from projector** on a projector-only item removes it completely; on an item that is also shared with the class it only takes it off the screen. **Take everything off the projector** does this for all items at once. Entries the facilitator has hidden from the group are skipped.

## Participant emails

New sessions show participants a **Share my email** card on their session page (sessions made before this version have it off). A participant types a name and email, ticks that they understand who will see it, and can change or remove it later. The facilitator sees the list in the People tab, can copy all addresses, download them as a spreadsheet (UTF-8 CSV, formula-safe) and switch the button on or off (emails already shared are kept). Removed participants are not listed. Deleting a session deletes its emails with it. The list is kept apart from session data: never in exports, AI input, the projector or the class board.

## Drafts and submitting (individual parts)

In a part where each person submits each answer, **Save draft** keeps an answer (visible to the person's own group, not counted in class results, walls or AI “submitted only” selections). It can be edited as often as the person likes while the part is open. **Submit this answer**, the **Submit** button beside a draft, and **Submit all my drafts** each ask for confirmation first, because a submitted answer is locked until the facilitator returns it. Parts where the group submits together keep their own flow: saved entries are drafts for the group until the group submits (when the facilitator has shown group submission).

## Formatting in instructions

A part's instructions are stored as plain text with simple marks: `**bold**`, `*italic*`, `__underline__`, `***bold and italic***`, lines starting with `- ` (bullets) or `1. ` (numbers). The Parts tab has a button bar (and Ctrl or Cmd with B, I, U), a Clear button and a live preview. Participants see the formatted text. The text is never used as HTML (everything is escaped), so no one can add scripts or links through it; marks that do not match stay as typed, and ordinary uses of `*` or `_` (for example `2 * 3 * 4`, `snake_case`) are left alone. Existing instructions, exports and AI input are unaffected.
