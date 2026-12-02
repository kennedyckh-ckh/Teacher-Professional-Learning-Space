/**
 * Versioned, additive migrations. Each one runs once, inside a transaction, in id order.
 * Never edit a migration that has shipped: add a new one. Before any pending migration is applied to a
 * database that already holds data, db.ts copies the file to `backups/` (see lib/db.ts).
 */
export interface Migration {
  id: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    id: "001_foundations",
    sql: `
CREATE TABLE users(
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  disabled_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE auth_sessions(
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('staff','participant')),
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  participant_id TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX idx_auth_participant ON auth_sessions(participant_id);
CREATE INDEX idx_auth_user ON auth_sessions(user_id);

CREATE TABLE rate_limits(
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL,
  locked_until INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE sessions(
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  join_code TEXT NOT NULL UNIQUE,
  joining_open INTEGER NOT NULL DEFAULT 1,
  early_join INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'setup' CHECK(status IN ('setup','live','archived')),
  owner_id TEXT NOT NULL REFERENCES users(id),
  group_join_mode TEXT NOT NULL DEFAULT 'choose' CHECK(group_join_mode IN ('choose','assigned')),
  submit_policy TEXT NOT NULL DEFAULT 'any' CHECK(submit_policy IN ('any','representative')),
  participant_fields_json TEXT NOT NULL DEFAULT '[]',
  anonymise_default INTEGER NOT NULL DEFAULT 0,
  template TEXT NOT NULL DEFAULT 'blank',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  started_at INTEGER,
  archived_at INTEGER
);

CREATE TABLE session_facilitators(
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('owner','co')),
  added_by TEXT,
  added_at INTEGER NOT NULL,
  PRIMARY KEY(session_id, user_id)
);
CREATE INDEX idx_sf_user ON session_facilitators(user_id);

CREATE TABLE stages(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  visible INTEGER NOT NULL DEFAULT 1,
  availability TEXT NOT NULL DEFAULT 'locked' CHECK(availability IN ('locked','open','closed')),
  instructions TEXT NOT NULL DEFAULT '',
  contribution_types_json TEXT NOT NULL DEFAULT '["text","table","image"]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  UNIQUE(session_id, position)
);

CREATE TABLE stage_questions(
  id TEXT PRIMARY KEY,
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  text TEXT NOT NULL,
  required INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE groups(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  pin_hash TEXT,
  seat_cap INTEGER CHECK(seat_cap IS NULL OR seat_cap > 0),
  representative_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_groups_session ON groups(session_id);

CREATE TABLE participants(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  group_id TEXT REFERENCES groups(id),
  display_name TEXT NOT NULL,
  extra_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','removed')),
  recovery_lookup TEXT UNIQUE, -- sha256 of the 16-character private recovery code (80 bits of entropy); the code itself is never stored
  last_seen INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  removed_at INTEGER
);
CREATE INDEX idx_participants_session ON participants(session_id);
CREATE INDEX idx_participants_group ON participants(group_id, status);

CREATE TABLE group_moves(
  id TEXT PRIMARY KEY,
  participant_id TEXT NOT NULL REFERENCES participants(id),
  from_group_id TEXT,
  to_group_id TEXT,
  moved_by TEXT NOT NULL,
  at INTEGER NOT NULL
);

CREATE TABLE audit_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  action TEXT NOT NULL,
  target TEXT,
  detail_json TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX idx_audit_session ON audit_log(session_id, at);
`,
  },
  {
    id: "002_workspace",
    sql: `
ALTER TABLE stages ADD COLUMN reference_stage_ids_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE stage_questions ADD COLUMN deleted_at INTEGER;

CREATE TABLE attachments(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  group_id TEXT,
  owner_participant_id TEXT,
  owner_user_id TEXT,
  purpose TEXT NOT NULL CHECK(purpose IN ('entry','resource')),
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX idx_att_session ON attachments(session_id);

CREATE TABLE stage_resources(
  id TEXT PRIMARY KEY,
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('link','file')),
  title TEXT NOT NULL,
  url TEXT,
  attachment_id TEXT
);
CREATE INDEX idx_res_stage ON stage_resources(stage_id);

CREATE TABLE group_stage_settings(
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  availability_override TEXT CHECK(availability_override IS NULL OR availability_override IN ('locked','open','closed')),
  excluded INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(group_id, stage_id)
);

CREATE TABLE entries(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  question_id TEXT,
  author_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('text','table')),
  body TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  table_json TEXT,
  attachment_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  client_key TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  hidden_at INTEGER,
  hidden_by TEXT
);
CREATE INDEX idx_entries_gs ON entries(group_id, stage_id);
CREATE UNIQUE INDEX idx_entries_clientkey ON entries(author_id, client_key) WHERE client_key IS NOT NULL;

CREATE TABLE entry_versions(
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  question_id TEXT,
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  tags_json TEXT NOT NULL,
  table_json TEXT,
  attachment_id TEXT,
  saved_at INTEGER NOT NULL,
  PRIMARY KEY(entry_id, version)
);

CREATE TABLE group_synthesis(
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  version INTEGER NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(group_id, stage_id)
);
CREATE TABLE group_synthesis_versions(
  group_id TEXT NOT NULL,
  stage_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  body TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  PRIMARY KEY(group_id, stage_id, version)
);
`,
  },
  {
    id: "003_submission",
    sql: `
-- One row per submitted version. Rows are never edited except to record that the facilitator reopened that version.
CREATE TABLE submissions(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  submitted_by TEXT NOT NULL,
  submitted_by_name TEXT NOT NULL,
  submitted_at INTEGER NOT NULL,
  snapshot_json TEXT NOT NULL,
  request_key TEXT,
  reopened_at INTEGER,
  reopened_by TEXT,
  reopen_note TEXT,
  UNIQUE(group_id, stage_id, revision)
);
CREATE UNIQUE INDEX idx_sub_key ON submissions(group_id, stage_id, request_key) WHERE request_key IS NOT NULL;

CREATE TABLE proceed_overrides(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  missing_groups_json TEXT NOT NULL,
  at INTEGER NOT NULL
);

-- Who is typing right now (heartbeat), so a submit can warn about connected members' unsaved edits.
CREATE TABLE presence(
  participant_id TEXT PRIMARY KEY REFERENCES participants(id) ON DELETE CASCADE,
  stage_id TEXT,
  editing INTEGER NOT NULL DEFAULT 0,
  last_beat INTEGER NOT NULL
);

-- group_moves must be deleted together with its participant when a session is permanently deleted.
CREATE TABLE group_moves_new(
  id TEXT PRIMARY KEY,
  participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  from_group_id TEXT,
  to_group_id TEXT,
  moved_by TEXT NOT NULL,
  at INTEGER NOT NULL
);
INSERT INTO group_moves_new SELECT id, participant_id, from_group_id, to_group_id, moved_by, at FROM group_moves;
DROP TABLE group_moves;
ALTER TABLE group_moves_new RENAME TO group_moves;
`,
  },
  {
    id: "004_sharing",
    sql: `
ALTER TABLE sessions ADD COLUMN reaction_config_json TEXT NOT NULL DEFAULT '{"enabled":true,"scope":"both","types":[{"key":"like","label":"Like"},{"key":"heart","label":"Heart"},{"key":"thumbs","label":"Thumbs up"}]}';
ALTER TABLE sessions ADD COLUMN critique_config_json TEXT NOT NULL DEFAULT '{"enabled":true,"scope":"both","requireApproval":false,"prompts":[{"key":"clarify","label":"Ask a clarifying question","enabled":true},{"key":"evidence","label":"Point to supporting evidence","enabled":true},{"key":"alternative","label":"Offer an alternative interpretation","enabled":true},{"key":"improve","label":"Suggest an improvement","enabled":true}]}';

-- A publication is a frozen copy of selected content. Later edits to the source stay private until the facilitator republishes.
CREATE TABLE publications(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK(source_type IN ('entry','submission','ai_output')),
  source_id TEXT NOT NULL,
  source_version TEXT NOT NULL,
  stage_id TEXT,
  group_id TEXT,
  snapshot_json TEXT NOT NULL,
  attachment_ids_json TEXT NOT NULL DEFAULT '[]',
  label_no INTEGER NOT NULL,
  label_mode TEXT NOT NULL DEFAULT 'anonymous' CHECK(label_mode IN ('group','anonymous')),
  present INTEGER NOT NULL DEFAULT 0,
  published_by TEXT NOT NULL,
  published_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  unpublished_at INTEGER,
  UNIQUE(session_id, source_type, source_id),
  UNIQUE(session_id, label_no)
);

CREATE TABLE reactions(
  target_type TEXT NOT NULL CHECK(target_type IN ('entry','publication')),
  target_id TEXT NOT NULL,
  participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(target_type, target_id, participant_id, type)
);
CREATE INDEX idx_reactions_target ON reactions(target_type, target_id);

CREATE TABLE peer_comments(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK(target_type IN ('entry','publication')),
  target_id TEXT NOT NULL,
  author_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  author_group_id TEXT,
  prompt_key TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','approved','hidden')),
  created_at INTEGER NOT NULL,
  moderated_by TEXT,
  moderated_at INTEGER
);
CREATE INDEX idx_comments_target ON peer_comments(target_type, target_id);

CREATE TABLE presentation_state(
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE,
  show_summaries INTEGER NOT NULL DEFAULT 0,
  revealed_questions_json TEXT NOT NULL DEFAULT '[]',
  updated_at INTEGER NOT NULL
);
`,
  },
  {
    id: "005_ai",
    sql: `
ALTER TABLE sessions ADD COLUMN ai_criteria_json TEXT NOT NULL DEFAULT '{"preset":"general","purpose":"","criteria":"Themes, contrasting perspectives, unresolved questions, next steps","language":"English","detail":"standard"}';

-- AI drafts. original_json is exactly what the model returned; edited_json is the facilitator's version. Both are kept.
CREATE TABLE ai_outputs(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('group_summary','cross_group','discussion_points')),
  group_id TEXT,
  scope_json TEXT NOT NULL,
  criteria_json TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  simulated INTEGER NOT NULL DEFAULT 0,
  original_json TEXT NOT NULL,
  edited_json TEXT,
  sources_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','edited','reviewed','published')),
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  reviewed_at INTEGER,
  published_at INTEGER,
  generation_ms INTEGER
);
CREATE INDEX idx_ai_outputs_session ON ai_outputs(session_id, created_at);

-- Usage metadata only. Prompts, participant text and model replies are NOT stored here.
CREATE TABLE ai_usage(
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  session_id TEXT,
  output_id TEXT,
  kind TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('ok','error','invalid_output')),
  error_code TEXT,
  http_status INTEGER,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  latency_ms INTEGER,
  request_key TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX idx_ai_usage_user ON ai_usage(user_id, at);
CREATE UNIQUE INDEX idx_ai_usage_key ON ai_usage(user_id, request_key) WHERE request_key IS NOT NULL;

CREATE TABLE ai_limits(
  scope TEXT PRIMARY KEY,
  requests_per_day INTEGER NOT NULL,
  tokens_per_month INTEGER NOT NULL,
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);
`,
  },
  {
    id: "006_question_reveal_and_recovery",
    sql: `
-- A guiding question can be kept hidden from participants until the facilitator reveals it. Existing questions stay visible.
ALTER TABLE stage_questions ADD COLUMN visible INTEGER NOT NULL DEFAULT 1;

-- The participant's recovery code, encrypted (AES-256-GCM) with a key that is kept outside the database, so the
-- participant can look it up again later from their own signed-in device. recovery_lookup (a hash) is still what
-- signing in with a code checks. Participants who joined before this change have NULL here.
ALTER TABLE participants ADD COLUMN recovery_enc TEXT;
`,
  },
  {
    id: "007_subquestions_and_timer",
    sql: `
-- Optional sub-questions: a guiding question may have child questions (one level only). A sub-question is shown to
-- participants exactly when its parent is shown; its own visible column is not used.
ALTER TABLE stage_questions ADD COLUMN parent_id TEXT;
CREATE INDEX idx_stage_questions_parent ON stage_questions(parent_id);

-- One countdown timer per session, started by a facilitator. Informational only: it never locks anything.
-- Running: ends_at is set. Paused: remaining_ms is set and ends_at is NULL. Not started / reset: both NULL.
CREATE TABLE session_timers(
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL,
  ends_at INTEGER,
  remaining_ms INTEGER,
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);
`,
  },
  {
    id: "008_question_heading",
    sql: `
-- An optional short heading shown above a main guiding question (for example "Making a prediction").
ALTER TABLE stage_questions ADD COLUMN heading TEXT NOT NULL DEFAULT '';
`,
  },
  {
    id: "009_question_response_options",
    sql: `
-- A question can ask participants to choose one of the facilitator's options (for example Agree / Disagree) and give a
-- reason. An empty list means an open answer, as before. The chosen option is kept on the entry and in its versions.
ALTER TABLE stage_questions ADD COLUMN options_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE entries ADD COLUMN choice TEXT;
ALTER TABLE entry_versions ADD COLUMN choice TEXT;
CREATE INDEX idx_entries_question_choice ON entries(question_id, choice);
`,
  },
  {
    id: "010_individual_submission",
    sql: `
-- How a part is handed in. 'group' (default, as before): the group submits the whole part together and it locks for the
-- group. 'individual': each person submits each of their own answers separately; there is no group submission.
ALTER TABLE stages ADD COLUMN submit_mode TEXT NOT NULL DEFAULT 'group' CHECK(submit_mode IN ('group','individual'));
-- When the author submitted this entry (individual parts only). Submitted entries are read-only for the author until a
-- facilitator returns them.
ALTER TABLE entries ADD COLUMN submitted_at INTEGER;
`,
  },
  {
    id: "011_statement_walls",
    sql: `
-- A wall for one statement or question: every response to it on one page. 'off' (default): no wall.
-- 'group': each group sees a wall of its own members' responses. 'class': everyone sees every group's responses.
ALTER TABLE stage_questions ADD COLUMN wall TEXT NOT NULL DEFAULT 'off' CHECK(wall IN ('off','group','class'));
`,
  },
  {
    id: "012_questions_and_answers",
    sql: `
-- What a part is for. 'work' (default, as before): guiding questions and entries. 'qa': a questions-and-answers page where
-- participants raise questions that the facilitator can put on the projector straight away.
ALTER TABLE stages ADD COLUMN kind TEXT NOT NULL DEFAULT 'work' CHECK(kind IN ('work','qa'));

-- Questions raised by participants in a Q&A part. Other participants and the projector never see the author's name.
-- hidden_at: the facilitator took it off the list. deleted_at: removed by its author or the facilitator.
CREATE TABLE qa_questions(
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  group_id TEXT,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  answered_at INTEGER,
  hidden_at INTEGER,
  deleted_at INTEGER
);
CREATE INDEX idx_qa_questions_stage ON qa_questions(stage_id, created_at);

-- "I have this question too": one per person per question.
CREATE TABLE qa_votes(
  question_id TEXT NOT NULL REFERENCES qa_questions(id) ON DELETE CASCADE,
  participant_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(question_id, participant_id)
);
`,
  },
  {
    id: "013_educators_tasks_video_analysis",
    sql: `
-- A Teacher Educator is an ordinary staff account with one extra power: sharing template tasks with facilitators.
-- There can be several. An administrator switches the role on or off. It gives no access to anyone's sessions.
ALTER TABLE users ADD COLUMN is_educator INTEGER NOT NULL DEFAULT 0;

-- A template task: a ready-made session setup (template, parts, prompts, labels) that a Teacher Educator shares with
-- chosen facilitators. options_json holds the same settings the "New session" form sends. Nothing is copied into a
-- facilitator's account until that facilitator presses "Start a session from this task".
CREATE TABLE tasks(
  id TEXT PRIMARY KEY,
  educator_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  template TEXT NOT NULL,
  options_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  archived_at INTEGER
);
CREATE INDEX idx_tasks_educator ON tasks(educator_id, created_at);

CREATE TABLE task_assignments(
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  facilitator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_at INTEGER NOT NULL,
  assigned_by TEXT NOT NULL,
  PRIMARY KEY(task_id, facilitator_id)
);
CREATE INDEX idx_task_assignments_facilitator ON task_assignments(facilitator_id);

-- Which task (if any) a session was started from. Educators see only that a session was started, never its content.
ALTER TABLE sessions ADD COLUMN task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL;

-- Video Analysis: a label for the video episode, shown on every part (for example "Video Episode 1: Questioning in Grade 5 maths").
ALTER TABLE stages ADD COLUMN episode_label TEXT NOT NULL DEFAULT '';

-- Whether participants see the group submission (and the group response) in this part. Parts that existed before this
-- change keep showing it (1). New sessions start with it hidden (0) until the facilitator switches it on.
ALTER TABLE stages ADD COLUMN group_submission_visible INTEGER NOT NULL DEFAULT 1;
`,
  },
  {
    id: "014_projector_only_and_emails",
    sql: `
-- Work the facilitator puts straight on the projector (without sharing it on the class board) is a "projector only"
-- shared item: board_hidden=1 keeps it off the participants' board, reactions, responses and picture access.
ALTER TABLE publications ADD COLUMN board_hidden INTEGER NOT NULL DEFAULT 0;

-- Whether participants are offered "Share my email" on their session page. Sessions that existed before this change
-- stay off (0); new sessions start with it on and the facilitator can switch it off.
ALTER TABLE sessions ADD COLUMN collect_emails INTEGER NOT NULL DEFAULT 0;

-- A name and email a participant chose to share with the facilitators of their session, so the facilitator can send the
-- files after the session. One per participant, changeable and removable by that participant. Never used by the AI layer
-- and never part of the session export.
CREATE TABLE participant_contacts(
  participant_id TEXT PRIMARY KEY REFERENCES participants(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_participant_contacts_session ON participant_contacts(session_id);
`,
  },
];
