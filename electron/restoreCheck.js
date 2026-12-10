// Is this file a usable FC Manager backup? SQLite opens an empty file or any other program's database without a word,
// and the upgrade steps then make an empty club out of it, so a restore checks the file before it touches anything.
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');
const { SCHEMA_VERSION, checkIntegrity } = require('./db');

const TABLES = ['settings', 'groups', 'students', 'charges']; // in every version since the first

// null = good; else 'BACKUP_NOT_FCM' | 'BACKUP_NEWER' | 'BACKUP_DAMAGED'. Give it a copy, not the only file:
// opening a database in WAL mode makes -wal / -shm files next to it (removed again here).
function checkBackupFile(file) {
  const fd = fs.openSync(file, 'r');
  const head = Buffer.alloc(16);
  try {
    fs.readSync(fd, head, 0, 16, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (head.toString('latin1') !== 'SQLite format 3\0') return 'BACKUP_NOT_FCM';
  let db = null;
  try {
    db = new DatabaseSync(file);
    const version = db.prepare('PRAGMA user_version').get().user_version;
    const names = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
    if (version < 1 || !TABLES.every((t) => names.has(t))) return 'BACKUP_NOT_FCM';
    if (version > SCHEMA_VERSION) return 'BACKUP_NEWER';
    return checkIntegrity(db) === 'ok' ? null : 'BACKUP_DAMAGED';
  } catch {
    return 'BACKUP_DAMAGED'; // it says it is a database but cannot be read
  } finally {
    try {
      db?.close();
    } catch {}
    for (const s of ['-wal', '-shm']) fs.rmSync(file + s, { force: true });
  }
}

module.exports = { checkBackupFile };
