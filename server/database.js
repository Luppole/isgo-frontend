import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { Refused } from '../shared/core.js';

const MONTH = 30 * 24 * 60 * 60 * 1000;
const digest = (token) => createHash('sha256').update(token).digest('hex');

/** The same store as the one in memory, in an SQLite file. */
export class Database {
  constructor(file) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS records (
        number INTEGER PRIMARY KEY,
        kind TEXT NOT NULL,
        id TEXT NOT NULL,
        parent TEXT NOT NULL,
        value TEXT NOT NULL,
        UNIQUE (kind, id)
      );
      CREATE INDEX IF NOT EXISTS records_by_parent ON records (kind, parent, number);
      CREATE TABLE IF NOT EXISTS passwords (user TEXT PRIMARY KEY, salt BLOB NOT NULL, hash BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user TEXT NOT NULL, ends INTEGER NOT NULL);
    `);
    const sql = (text) => this.db.prepare(text);
    this.sql = {
      get: sql('SELECT value FROM records WHERE kind = ? AND id = ?'),
      put: sql(`INSERT INTO records (kind, id, parent, value) VALUES (?, ?, ?, ?)
                ON CONFLICT (kind, id) DO UPDATE SET parent = excluded.parent, value = excluded.value`),
      remove: sql('DELETE FROM records WHERE kind = ? AND id = ?'),
      list: sql('SELECT value FROM records WHERE kind = ? AND parent = ? ORDER BY number'),
      messages: sql(`SELECT count(*) AS n FROM records WHERE kind = 'message' AND value ->> '$.from.id' = ?`),
      marks: sql(`SELECT count(*) AS n FROM records WHERE kind = 'mark' AND value ->> '$.by' = ?`),
      password: sql('SELECT salt, hash FROM passwords WHERE user = ?'),
      setPassword: sql('INSERT INTO passwords (user, salt, hash) VALUES (?, ?, ?)'),
      session: sql('SELECT user FROM sessions WHERE token = ? AND ends > ?'),
      addSession: sql('INSERT INTO sessions (token, user, ends) VALUES (?, ?, ?)'),
      endSession: sql('DELETE FROM sessions WHERE token = ? OR ends < ?'),
    };
  }

  get(kind, id) {
    const row = this.sql.get.get(kind, id);
    return row ? JSON.parse(row.value) : null;
  }

  put(kind, id, parent, value) {
    this.sql.put.run(kind, id, parent, JSON.stringify(value));
  }

  remove(kind, id) {
    this.sql.remove.run(kind, id);
  }

  list(kind, parent = '') {
    return this.sql.list.all(kind, parent).map((row) => JSON.parse(row.value));
  }

  counts(user) {
    return { messages: this.sql.messages.get(user).n, marks: this.sql.marks.get(user).n };
  }

  addPassword(user, password) {
    if (this.sql.password.get(user)) throw new Refused('This name is taken.');
    const salt = randomBytes(16);
    this.sql.setPassword.run(user, salt, scryptSync(password, salt, 32));
  }

  checkPassword(user, password) {
    const row = this.sql.password.get(user);
    // Unknown names take as long as wrong passwords, so the time doesn't tell who has an account.
    const hash = scryptSync(password, row?.salt ?? 'nobody', 32);
    return row !== undefined && timingSafeEqual(hash, row.hash);
  }

  startSession(user) {
    const token = randomBytes(32).toString('base64url');
    this.sql.addSession.run(digest(token), user, Date.now() + MONTH);
    return token;
  }

  userOf(token) {
    return this.sql.session.get(digest(String(token)), Date.now())?.user ?? null;
  }

  endSession(token) {
    this.sql.endSession.run(digest(String(token)), Date.now());
  }

  close() {
    this.db.close();
  }
}
