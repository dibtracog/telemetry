import type { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE theories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  pace TEXT NOT NULL CHECK (pace IN ('daily', 'each_time', 'quick')),
  created_at TEXT NOT NULL,
  archived_at TEXT
) STRICT;

CREATE TABLE questions (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  wording TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('yes_no', 'pick_one', 'number')),
  unit TEXT,
  options TEXT,
  win TEXT NOT NULL DEFAULT 'none' CHECK (win IN ('higher', 'lower', 'yes', 'no', 'none')),
  sayings TEXT,
  created_at TEXT NOT NULL
) STRICT;

CREATE TABLE theory_questions (
  theory_id INTEGER NOT NULL REFERENCES theories(id),
  question_id INTEGER NOT NULL REFERENCES questions(id),
  role TEXT NOT NULL CHECK (role IN ('target', 'clue')),
  position INTEGER NOT NULL,
  PRIMARY KEY (theory_id, question_id, role)
) STRICT;

-- A day, shared by every daily theory (theory_id is empty), or one turn of one theory.
CREATE TABLE turns (
  id INTEGER PRIMARY KEY,
  theory_id INTEGER REFERENCES theories(id),
  day TEXT,
  number INTEGER,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled', 'skipped')),
  created_at TEXT NOT NULL,
  CHECK ((theory_id IS NULL AND day IS NOT NULL AND number IS NULL) OR (theory_id IS NOT NULL AND number IS NOT NULL)),
  UNIQUE (theory_id, number)
) STRICT;
CREATE UNIQUE INDEX one_turn_per_day ON turns(day) WHERE theory_id IS NULL;

CREATE TABLE answers (
  turn_id INTEGER NOT NULL REFERENCES turns(id),
  question_id INTEGER NOT NULL REFERENCES questions(id),
  value REAL NOT NULL,
  late INTEGER NOT NULL DEFAULT 0 CHECK (late IN (0, 1)),
  entered_at TEXT NOT NULL,
  corrected_at TEXT,
  PRIMARY KEY (turn_id, question_id)
) STRICT;

CREATE TABLE calls (
  id INTEGER PRIMARY KEY,
  theory_id INTEGER NOT NULL REFERENCES theories(id),
  question_id INTEGER NOT NULL REFERENCES questions(id),
  turn_id INTEGER NOT NULL REFERENCES turns(id),
  claim TEXT NOT NULL,
  sure REAL NOT NULL,
  votes TEXT NOT NULL,
  usual_agrees INTEGER NOT NULL CHECK (usual_agrees IN (0, 1)),
  usual_option INTEGER,
  reason TEXT NOT NULL,
  sentence TEXT NOT NULL,
  wording TEXT NOT NULL,
  engine_version INTEGER NOT NULL,
  made_at TEXT NOT NULL,
  UNIQUE (theory_id, question_id, turn_id)
) STRICT;

-- The track record is only worth something if calls can't be touched afterwards.
CREATE TRIGGER calls_are_final BEFORE UPDATE ON calls BEGIN SELECT RAISE(ABORT, 'calls can never be changed'); END;
CREATE TRIGGER calls_are_kept BEFORE DELETE ON calls BEGIN SELECT RAISE(ABORT, 'calls can never be deleted'); END;
CREATE TRIGGER calls_come_first BEFORE INSERT ON calls
WHEN EXISTS (SELECT 1 FROM answers WHERE turn_id = NEW.turn_id AND question_id = NEW.question_id)
BEGIN SELECT RAISE(ABORT, 'a call must be made before the answer'); END;
`;

/** Each entry moves the database up one version. Old entries never change. */
export const UPGRADES = [
  SCHEMA,
  // A removed clue stays on record, so old reasons can still name it.
  'ALTER TABLE theory_questions ADD COLUMN removed_at TEXT;',
];
export const VERSION = UPGRADES.length;

/** Runs everything or nothing, so a crash can't leave half a turn behind. */
export function together<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
