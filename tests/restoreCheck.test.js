// A restore must refuse a file that is not a usable FC Manager backup BEFORE the live database is touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { makeService, ok } = require('./helpers');
const { createBackups } = require('../electron/backups');
const { SCHEMA_VERSION } = require('../electron/db');
const { checkBackupFile } = require('../electron/restoreCheck');

const tmp = (name) => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-restore-')), name);
function realBackup() {
  const { service, db, dir } = makeService();
  ok(service.call('groups.save', { name: 'U10', monthly_fee: 1000, championship: 0 }));
  return createBackups({ getDb: () => db, dir: path.join(dir, 'backups') }).writeDaily();
}

test('a real backup passes and is left exactly as it was', () => {
  const file = realBackup();
  const before = fs.readFileSync(file);
  assert.equal(checkBackupFile(file), null);
  assert.deepEqual(fs.readFileSync(file), before);
  assert.deepEqual(fs.readdirSync(path.dirname(file)).filter((f) => /-(wal|shm|journal)$/.test(f)), []);
});

test('a backup made by an older version passes (it is upgraded on start)', () => {
  const file = realBackup();
  const d = new DatabaseSync(file);
  d.exec('PRAGMA user_version = 5');
  d.close();
  assert.equal(checkBackupFile(file), null);
});

test('an empty file, a text file and another program\'s database are not backups', () => {
  const empty = tmp('empty.db');
  fs.writeFileSync(empty, '');
  assert.equal(checkBackupFile(empty), 'BACKUP_NOT_FCM');
  const text = tmp('text.db');
  fs.writeFileSync(text, 'hello '.repeat(1000));
  assert.equal(checkBackupFile(text), 'BACKUP_NOT_FCM');
  const other = tmp('other.db');
  const d = new DatabaseSync(other);
  d.exec('CREATE TABLE notes (id INTEGER); PRAGMA user_version = 3');
  d.close();
  assert.equal(checkBackupFile(other), 'BACKUP_NOT_FCM');
});

test('a backup from a newer FC Manager is refused', () => {
  const file = realBackup();
  const d = new DatabaseSync(file);
  d.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
  d.close();
  assert.equal(checkBackupFile(file), 'BACKUP_NEWER');
});

test('a cut-off backup (half copied) is refused as damaged', () => {
  const file = realBackup();
  fs.truncateSync(file, Math.floor(fs.statSync(file).size / 2 / 4096) * 4096);
  assert.equal(checkBackupFile(file), 'BACKUP_DAMAGED');
});

test('restoreFrom checks the copied file before the live database is stopped', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8');
  const fn = src.slice(src.indexOf('async function restoreFrom('), src.indexOf('// Google Drive (main computer only).'));
  const at = fn.indexOf('checkBackupFile(held)');
  assert.ok(at > 0 && at < fn.indexOf("createBackup('before-restore'") && at < fn.indexOf('stopBackend()'));
});

test('a file with the right table names but other columns is not a backup', () => {
  const f = tmp('hollow.db');
  const d = new DatabaseSync(f);
  d.exec('CREATE TABLE settings (x); CREATE TABLE groups (x); CREATE TABLE students (x); CREATE TABLE charges (x); PRAGMA user_version = 1');
  d.close();
  assert.equal(checkBackupFile(f), 'BACKUP_NOT_FCM');
});
