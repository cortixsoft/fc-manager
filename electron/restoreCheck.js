// Is this file a usable FC Manager backup? SQLite opens an empty file or any other program's database without a word,
// and the upgrade steps then make an empty club out of it, so a restore checks the file before it touches anything.
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');
const { SCHEMA_VERSION, checkIntegrity } = require('./db');

// In every version since the first.
const TABLES = { settings: ['key', 'value'], groups: ['name', 'monthly_fee'], students: ['first_name', 'last_name', 'join_date', 'parent_name'], charges: ['student_id', 'period', 'amount', 'status', 'paid_at'] };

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
    const has = ([table, cols]) => {
      const there = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
      return cols.every((c) => there.includes(c));
    };
    if (version < 1 || !Object.entries(TABLES).every(has)) return 'BACKUP_NOT_FCM';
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
