import { DatabaseSync } from 'node:sqlite'
import { fillDemoCatalog, seed } from './catalog.mjs'

export function openLibrary(filename, demo, now) {
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      avatar INTEGER,
      password TEXT,
      seen INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      member INTEGER REFERENCES members(id),
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tools (
      id INTEGER PRIMARY KEY,
      image TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT NOT NULL,
      photo BLOB
    );
    CREATE TABLE IF NOT EXISTS loans (
      id INTEGER PRIMARY KEY,
      tool INTEGER NOT NULL REFERENCES tools(id),
      member INTEGER NOT NULL REFERENCES members(id),
      borrowed INTEGER NOT NULL,
      due INTEGER NOT NULL,
      returned INTEGER
    );
    CREATE TABLE IF NOT EXISTS saved (
      member INTEGER NOT NULL REFERENCES members(id),
      tool INTEGER NOT NULL REFERENCES tools(id),
      PRIMARY KEY (member, tool)
    );
  `)
  const version = db.prepare('PRAGMA user_version').get().user_version
  if (version < 2) {
    // Older checkouts were immediate. Keep them returnable without making up a pickup time.
    db.exec(`
      ALTER TABLE loans ADD COLUMN pickedUp INTEGER;
      ALTER TABLE loans ADD COLUMN canceled INTEGER;
      ALTER TABLE loans ADD COLUMN pickupRequired INTEGER NOT NULL DEFAULT 1;
      UPDATE loans SET pickupRequired = 0;
      DROP INDEX IF EXISTS one_active_loan;
      CREATE UNIQUE INDEX one_active_loan ON loans(tool) WHERE returned IS NULL AND canceled IS NULL;
      PRAGMA user_version = 2;
    `)
  }
  if (version < 3) {
    if (demo && version === 0) seed(db, now)
    else if (demo && db.prepare('SELECT 1 FROM members WHERE password IS NULL').get()) fillDemoCatalog(db)
    db.exec('PRAGMA user_version = 3')
  }
  db.exec('COMMIT')
  return db
}
