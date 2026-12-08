const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const marker = require('../electron/priceRestoreMarker');
const { writeJsonSafe, readJsonSafe } = require('../electron/safeFile');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fcm-pm-'));

test('no marker: settle returns true and does not call cancelDue', () => {
  const file = path.join(tmp(), 'm.json');
  let calls = 0;
  assert.equal(marker.settle({ file, cancelDue: () => { calls++; } }), true);
  assert.equal(calls, 0);
});

test('marker present: cancelDue gets the ids, marker removed, true', () => {
  const file = path.join(tmp(), 'm.json');
  writeJsonSafe(file, { ids: [3, 5] }, 2, { backup: false });
  let got;
  assert.equal(marker.settle({ file, cancelDue: (ids) => { got = ids; } }), true);
  assert.deepEqual(got, [3, 5]);
  assert.equal(readJsonSafe(file).data, null);
  assert.equal(fs.existsSync(file), false);
});

test('cancelDue throws: marker kept, false, error logged', () => {
  const file = path.join(tmp(), 'm.json');
  writeJsonSafe(file, { ids: [1] }, 2, { backup: false });
  let logged = 0;
  const logger = { error: () => { logged++; } };
  assert.equal(marker.settle({ file, cancelDue: () => { throw new Error('x'); }, logger }), false);
  assert.deepEqual(readJsonSafe(file).data, { ids: [1] });
  assert.equal(logged, 1);
});

test('write collects the scheduled ids of the source file; none or no table: no marker', () => {
  const dir = tmp();
  const src = path.join(dir, 's.db');
  const db = new DatabaseSync(src);
  db.exec(`CREATE TABLE price_changes (id INTEGER PRIMARY KEY, status TEXT)`);
  db.exec(`INSERT INTO price_changes (id, status) VALUES (1,'scheduled'),(2,'applied'),(3,'scheduled')`);
  db.close();
  const file = path.join(dir, 'm.json');
  assert.equal(marker.write(file, src), true);
  assert.deepEqual(readJsonSafe(file).data, { ids: [1, 3] });

  const empty = path.join(dir, 'e.db');
  new DatabaseSync(empty).close();
  const file2 = path.join(dir, 'm2.json');
  assert.equal(marker.write(file2, empty), false);
  assert.equal(fs.existsSync(file2), false);
});

// Code-read check for electron/main.js: applyWebRestoreMarker reads `readJsonSafe(...).data` (the shape written is { id }).
