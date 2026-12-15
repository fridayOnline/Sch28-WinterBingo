PRAGMA foreign_keys = ON;
CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 60),
  role TEXT NOT NULL CHECK(role IN ('mentor','member')),
  UNIQUE(group_id,name),
  UNIQUE(id,group_id)
);
CREATE TABLE bingo_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE RESTRICT,
  card_number INTEGER NOT NULL DEFAULT 1 CHECK(card_number>=1),
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0),
  UNIQUE(group_id,card_number),
  UNIQUE(id,group_id)
);
CREATE TABLE missions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bingo_card_id INTEGER NOT NULL,
  group_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 24),
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 120),
  creator_id INTEGER NOT NULL,
  completed_by INTEGER,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(bingo_card_id,group_id) REFERENCES bingo_cards(id,group_id) ON DELETE CASCADE,
  FOREIGN KEY(creator_id,group_id) REFERENCES members(id,group_id) ON DELETE RESTRICT,
  FOREIGN KEY(completed_by,group_id) REFERENCES members(id,group_id) ON DELETE RESTRICT,
  UNIQUE(bingo_card_id,position),
  CHECK((completed_by IS NULL AND completed_at IS NULL) OR (completed_by IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE INDEX missions_card_completion ON missions(bingo_card_id,completed_at);
