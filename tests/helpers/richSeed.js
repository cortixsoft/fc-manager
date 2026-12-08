// A club with enough of everything for the reports extract tests (BL-29): 4 groups, 12 students (one group-less,
// two «Անհատական»), 18 months of fees with holidays and part-months, discounts, individual lessons, attendance,
// products and sales by two cashiers, contracts, notes, an activity log with a switched-off feature's action, and
// secret / marker values that must never (or only for some users) reach an extract (Task 6 leak tests).
// Run the service with the clock NOW (makeService(..., () => new Date(NOW))).
const { ok } = require('../helpers');

const NOW = new Date(2026, 10, 20, 14, 30); // 2026-11-20 14:30, club time
const TODAY = '2026-11-20';
const MADE_AT = '2026-11-20T14:30:00';

const PERSONAL = ['phone', 'email', 'address', 'document_no', 'parent_phone', 'parent_doc_no', 'parent_doc_issuer', 'parent_doc_date',
  'parent_ssn', 'parent_address', 'parent_email', 'parent_messenger'];
const personalMarker = (field, sid) => `ZZPERS_${field}_${sid}`;

// Cashier B: their name is on their sales (charges.paid_by); without «reports.salesAll» and «reports.view» another
// user's extract must not hold it.
const CASHIER_B = 'ZZSALEB Kassa';
const CASHIER_A = 'Kassa One';

const MARKERS = {
  // Only with «students.personal» (every PERSONAL_FIELDS cell of students 1–12 that is filled).
  personal: [],
  // Never in any extract.
  alwaysSecret: {
    oldNotesColumn: 'ZZSECRET_students_notes_col',
    contractBody: 'ZZSECRET_contract_body',
    contractTitle: 'ZZSECRET_contract_title',
    fileName: 'ZZSECRET_file_name.pdf',
    fileData: 'ZZSECRET_file_data',
    passwordHash: 'ZZSECRET_password_hash',
    session: 'ZZSECRET_session_token',
    smtpPassword: 'ZZSECRET_smtp_password',
    botToken: 'ZZSECRET_bot_token',
    hdmPassword: 'ZZSECRET_hdm_password',
    parentChat: 'ZZSECRET_parent_chat',
    outbox: 'ZZSECRET_outbox_body',
    telemetry: 'ZZSECRET_telemetry_body',
    chargeCreatedBy: 'ZZSECRET_created_by',
    oldActivity: 'ZZSECRET_old_activity', // an activity row far below the dashboard's 12
  },
  otherUserSale: CASHIER_B,
  // The app's dashboard shows these old/new values of a student change to every «reports.dashboard» user
  // (activity_log.meta of «student.updated»), so the extract keeps them: an app-side finding, not a leak test.
  appShowsInActivity: 'ZZACT_old_phone',
  // Notes text follows the app (students.list / discounts show it): present in extracts that can show it.
  noteText: 'ZZNOTE_text_s2',
};

// Groups 1–4 (G4 archived; G3 championship). Students: [id, group, extra fields].
const GROUPS = [
  { id: 1, name: 'Ա-2014', coach: 'Coach One', monthly_fee: 30000, championship: 0, archived: 0, assistant: 'Asst One' },
  { id: 2, name: 'Բ-2015', coach: 'Coach Two', monthly_fee: 25000, championship: 0, archived: 0, assistant: null },
  { id: 3, name: 'Չեմպ', coach: 'Coach One', monthly_fee: 35000, championship: 1, archived: 0, assistant: null },
  { id: 4, name: 'Հին', coach: 'Coach Old', monthly_fee: 20000, championship: 0, archived: 1, assistant: null },
];
const STUDENTS = [
  { id: 1, group_id: 1, first_name: 'Արամ', last_name: 'Ավետիսյան', join_date: '2025-06-01', birth_date: '2014-03-02' },
  { id: 2, group_id: 1, first_name: 'Բաբկեն', last_name: 'Բաղդասարյան', join_date: '2025-06-01', category: 'siblings', monthly_fee: 15000, birth_date: '2014-05-02' },
  { id: 3, group_id: 1, first_name: 'Գագիկ', last_name: 'Գրիգորյան', join_date: '2026-10-20', birth_date: '2014-07-02', noDocs: true },
  { id: 4, group_id: 2, first_name: 'Դավիթ', last_name: 'Դանիելյան', join_date: '2025-06-01', birth_date: '2015-01-02' },
  { id: 5, group_id: 2, first_name: 'Եղիշե', last_name: 'Եղիազարյան', join_date: '2025-09-01', monthly_fee: 0, birth_date: '2015-02-02' },
  { id: 6, group_id: 2, first_name: 'Զավեն', last_name: 'Զաքարյան', join_date: '2026-11-05', birth_date: '2015-03-02' },
  { id: 7, group_id: 3, first_name: 'Էդգար', last_name: 'Էլոյան', join_date: '2025-06-01', category: 'half', monthly_fee: 17500, birth_date: '2012-01-02' },
  { id: 8, group_id: 3, first_name: 'Թաթուլ', last_name: 'Թադևոսյան', join_date: '2025-06-01', birth_date: '2012-02-02' },
  { id: 9, group_id: 4, first_name: 'Ժիրայր', last_name: 'Ժամկոչյան', join_date: '2025-06-01', birth_date: '2013-02-02' },
  { id: 10, group_id: null, first_name: 'Իգոր', last_name: 'Իսրայելյան', join_date: '2026-02-01', monthly_fee: 20000, birth_date: '2016-02-02' },
  { id: 11, group_id: null, first_name: 'Լևոն', last_name: 'Լալայան', join_date: '2026-09-01', individual: 1, coach: 'Coach Ind', service: 'Ֆուտբոլ անհ. 8', monthly_fee: 40000 },
  { id: 12, group_id: null, first_name: 'Խաչիկ', last_name: 'Խաչատրյան', join_date: '2026-08-01', individual: 1, coach: 'Coach One', service: 'Ֆուտբոլ անհ. 4', monthly_fee: 24000 },
];

const ins = (db, table, row) => {
  const keys = Object.keys(row);
  return db.prepare(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map((k) => row[k]));
};
const act = (db, row) => Number(ins(db, 'activity_log', { at: `${TODAY} 09:00:00`, ...row, meta: row.meta ? JSON.stringify(row.meta) : null }).lastInsertRowid);

// users: [{ key, username, full_name, perms, groups: [group ids] | null }] — signed in, tokens returned by key.
function richSeed(service, db, { users = [] } = {}) {
  ok(service.call('users.save', { username: 'admin', password: 'admin1', full_name: 'Admin' }));
  const tokens = { admin: ok(service.call('auth.login', { username: 'admin', password: 'admin1' })).token };
  const asAdmin = { token: tokens.admin };

  for (const g of GROUPS) ins(db, 'groups', { ...g, color: '#336699', coach_phone: '+37410000000' });
  const made = (u) => ok(service.call('users.save', { password: 'pass1', groups: null, ...u, key: undefined }, asAdmin));
  // Cashier A («Kassa One»): a caller's user with that full name takes A's sales as their own.
  if (!users.some((u) => u.full_name === CASHIER_A)) made({ username: 'kassa1', full_name: CASHIER_A, perms: ['payments.view', 'payments.take'] });
  made({ username: 'kassa2', full_name: CASHIER_B, perms: ['payments.view', 'payments.take'] });
  for (const u of users) {
    made(u);
    tokens[u.key] = ok(service.call('auth.login', { username: u.username, password: 'pass1' })).token;
  }

  for (const [key, value] of Object.entries({
    billing_start: '2025-06', due_day: '10',
    holidays: JSON.stringify([{ from: '2025-08-01', to: '2025-08-31' }, { from: '2026-01-01', to: '2026-01-10' }]),
    feature_schedule: '0',
    smtp_password: MARKERS.alwaysSecret.smtpPassword, parent_bot_token: MARKERS.alwaysSecret.botToken, hdm_password: MARKERS.alwaysSecret.hdmPassword,
  }))
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);

  MARKERS.personal.length = 0;
  for (const s of STUDENTS) {
    const { noDocs, ...row } = s;
    const personal = {};
    for (const f of PERSONAL) {
      if (noDocs && ['document_no', 'parent_doc_no', 'parent_ssn'].includes(f)) continue; // «missing documents»
      personal[f] = personalMarker(f, s.id);
      MARKERS.personal.push(personal[f]);
    }
    ins(db, 'students', {
      monthly_fee: s.group_id ? GROUPS[s.group_id - 1].monthly_fee : 0, status: 'active', individual: 0, medical_doc: s.id % 3 ? 1 : 0,
      parent_name: `Ծնող ${s.id}`, parent_first_name: `Ծնող${s.id}`, parent_last_name: s.last_name, contract_no: s.id === 3 ? null : `26-08-${1000 + s.id}`,
      patronymic: 'Ա.', service: 'Ֆուտբոլ', notes: MARKERS.alwaysSecret.oldNotesColumn, created_at: `${s.join_date} 10:00:00`,
      ...personal, ...row,
    });
  }

  // This month's fees and every month back to billing_start (holidays: no fee in 2025-08, half in 2026-01).
  ok(service.call('dashboard.summary', {}, asAdmin));

  // Payments: everything up to 2026-09 paid (but student 2 owes 2026-07 on), by the two cashiers in turn.
  const methods = ['card', 'easypay', 'transfer', 'easypay'];
  for (const c of db.prepare(`SELECT id, student_id, period FROM charges WHERE kind = 'monthly' ORDER BY id`).all()) {
    if (c.period > '2026-10' || (c.student_id === 2 && c.period >= '2026-07') || (c.period === '2026-10' && c.student_id % 2)) continue;
    db.prepare(`UPDATE charges SET status = 'paid', paid_at = ?, method = ?, paid_by = ?, created_by = ? WHERE id = ?`).run(
      `${c.period}-0${1 + (c.id % 9)}`, methods[c.id % 4], c.id % 2 ? 'Kassa One' : CASHIER_B, MARKERS.alwaysSecret.chargeCreatedBy, c.id
    );
  }
  db.prepare(`UPDATE charges SET status = 'waived', excused_by = 1 WHERE student_id = 1 AND period = '2026-02'`).run();
  db.prepare(`UPDATE charges SET note = 'partly in cash' WHERE student_id = 4 AND period = '2026-03'`).run();
  // Older payments with a ՀԴՄ receipt but no saved line (salesAnalysis takes it from the group).
  db.prepare(`UPDATE charges SET hdm_receipt = CAST(1000 + id AS TEXT), hdm_fiscal = 'F' || id, hdm_crn = 'CRN1' WHERE status = 'paid' AND period BETWEEN '2026-06' AND '2026-09'`).run();

  // Today's and this week's sales: Kassa One and cashier B, with receipts and the moment taken in the activity log.
  const pay = (studentId, period, by, at, extra = {}) => {
    const id = db.prepare(`SELECT id FROM charges WHERE student_id = ? AND kind = 'monthly' AND period = ?`).get(studentId, period).id;
    db.prepare(`UPDATE charges SET status = 'paid', paid_at = ?, method = 'card', paid_by = ?, hdm_receipt = ?, hdm_at = ?, hdm_code = ?, hdm_name = ?, hdm_unit = ?, hdm_full = ? WHERE id = ?`)
      .run(at.slice(0, 10), by, extra.receipt ?? null, extra.receipt ? at : null, extra.code ?? null, extra.code ? 'Մարզում' : null, extra.code ? 'ամիս' : null, extra.full ?? null, id);
    return id;
  };
  const product = Number(ins(db, 'products', { name: 'Մարզաշապիկ', price: 4000 }).lastInsertRowid);
  ins(db, 'products', { name: 'Unsold product', price: 1 });
  const bSale = Number(ins(db, 'charges', {
    student_id: 7, kind: 'product', product_id: product, description: 'Մարզաշապիկ', quantity: 2, amount: 8000, status: 'paid',
    paid_at: '2026-11-19', method: 'card', paid_by: CASHIER_B, hdm_receipt: '1211', hdm_at: '2026-11-19 12:00:00', hdm_code: '64.11', created_by: CASHIER_B,
  }).lastInsertRowid);
  act(db, { at: '2026-11-19 11:58:00', user: CASHIER_B, action: 'charge.created_paid', details: 'B sale', student_id: 7, meta: { chargeId: bSale } });
  const bToday = pay(8, '2026-11', CASHIER_B, `${TODAY} 09:30:00`, { receipt: '1212', code: '93.12', full: 35000 });
  act(db, { at: `${TODAY} 09:29:00`, user: CASHIER_B, action: 'charge.paid', details: 'B today', student_id: 8, meta: { chargeId: bToday } });
  // Far below the dashboard's 12 latest rows.
  for (let i = 0; i < 5; i++) act(db, { at: '2026-10-01 09:00:00', user: 'Admin', action: 'student.updated', details: MARKERS.alwaysSecret.oldActivity, student_id: 1 });

  const aToday = pay(1, '2026-11', 'Kassa One', `${TODAY} 10:05:00`, { receipt: '1213', code: '93.11', full: 30000 });
  act(db, { at: `${TODAY} 10:04:00`, user: 'Kassa One', action: 'charge.paid', details: 'A today', student_id: 1, meta: { chargeId: aToday } });
  pay(2, '2026-11', 'Kassa One', `${TODAY} 11:00:00`); // no activity row: taken_at falls back to hdm_at (none)
  const aWeek = pay(10, '2026-11', 'Kassa One', '2026-11-16 15:00:00', { receipt: '1210' });
  act(db, { at: '2026-11-16 14:59:00', user: 'Kassa One', action: 'charge.paid', details: 'A week', student_id: 10, meta: { chargeId: aWeek } });

  // «Անհատական»: student 11 has packages in 10 and 11 (10 paid) and lessons; student 12 one unpaid package in 9.
  const pkg = (sid, period, amount, status, desc) =>
    ins(db, 'charges', { student_id: sid, kind: 'monthly', period, description: desc, amount, due_date: `${period}-10`, status,
      paid_at: status === 'paid' ? `${period}-03` : null, method: status === 'paid' ? 'transfer' : null, paid_by: status === 'paid' ? 'Kassa One' : null });
  pkg(11, '2026-10', 40000, 'paid', 'Ֆուտբոլ անհ. 8');
  pkg(11, '2026-11', 40000, 'unpaid', 'Ֆուտբոլ անհ. 8');
  pkg(12, '2026-09', 24000, 'unpaid', 'Ֆուտբոլ անհ. 4');
  for (const [sid, d] of [[11, '2026-10-05'], [11, '2026-10-12'], [11, '2026-10-19'], [11, '2026-11-02'], [11, '2026-11-09'], [12, '2026-09-07']])
    ins(db, 'individual_lessons', { student_id: sid, period: d.slice(0, 7), date: d, created_by: 'Coach Ind' });

  // Training days and attendance in 10 and 11 (and today) for groups 1–3.
  const statuses = ['present', 'absent', 'late', 'excused', 'present'];
  let n = 0;
  for (const g of [1, 2, 3])
    for (const d of ['2026-10-07', '2026-10-14', '2026-10-21', '2026-11-04', '2026-11-11', '2026-11-18', TODAY]) {
      ins(db, 'training_days', { group_id: g, date: d });
      if (d === '2026-11-18') continue; // a day without attendance
      for (const s of STUDENTS.filter((x) => x.group_id === g && x.join_date <= d))
        ins(db, 'attendance', { student_id: s.id, date: d, status: statuses[n++ % statuses.length], group_id: g, marked_by: 'Coach' });
    }

  // Contracts (student 1 ends within 30 days), notes, files.
  for (const [sid, status, end] of [[1, 'signed', '2026-12-05'], [2, 'signed', '2027-05-31'], [7, 'draft', '2027-05-31'], [10, 'signed', '2026-12-01']])
    ins(db, 'contracts', { number: `26-08-${2000 + sid}`, student_id: sid, title: MARKERS.alwaysSecret.contractTitle, body: MARKERS.alwaysSecret.contractBody,
      start_date: '2026-06-01', end_date: end, status, contract_date: '2026-06-01', created_at: '2026-06-01 10:00:00' });
  ins(db, 'student_notes', { student_id: 2, text: MARKERS.noteText, created_by: 'Admin' });
  ins(db, 'student_notes', { student_id: 7, text: 'Note about 7', created_by: 'Admin' });
  ins(db, 'student_files', { student_id: 1, kind: 'medical', file_name: MARKERS.alwaysSecret.fileName, mime: 'application/pdf', size: 20,
    data: Buffer.from(MARKERS.alwaysSecret.fileData) });

  // Secrets elsewhere in the database.
  db.prepare('UPDATE users SET password_hash = ? WHERE username = ?').run(MARKERS.alwaysSecret.passwordHash, 'kassa2');
  const kassa2 = db.prepare(`SELECT id FROM users WHERE username = 'kassa2'`).get().id;
  ins(db, 'sessions', { token: MARKERS.alwaysSecret.session, user_id: kassa2 });
  ins(db, 'parent_chats', { chat_id: MARKERS.alwaysSecret.parentChat, student_id: 1, linked_by: 'phone', phone: '+37499000000' });
  ins(db, 'outbox', { channel: 'telegram', recipient: '12345', body: MARKERS.alwaysSecret.outbox, kind: 'receipt', student_id: 1 });
  ins(db, 'telemetry_queue', { uuid: 'u-1', kind: 'event', level: 'info', body: MARKERS.alwaysSecret.telemetry, created_at: 1 });

  // Student 4 leaves this month on the club's side; 8 left in September; 9 (archived group) in March.
  ok(service.call('students.terminate', { id: 4, date: '2026-11-10', reason: 'moved', unilateral: true }, asAdmin));
  for (const [sid, d] of [[8, '2026-09-15'], [9, '2026-03-01']]) {
    db.prepare(`UPDATE students SET status = 'inactive', leave_date = ?, inactive_reason = 'left' WHERE id = ?`).run(d, sid);
    db.prepare(`DELETE FROM charges WHERE student_id = ? AND status = 'unpaid' AND period > ?`).run(sid, d.slice(0, 7));
  }

  // The latest activity rows (the dashboard's 12): a switched-off feature's action (hidden), a note, a change of
  // a student's phone, rows for each group and for no student.
  act(db, { user: 'Admin', action: 'schedule.setDay', details: 'hidden: schedule is off', student_id: null });
  act(db, { user: 'Admin', action: 'note.added', details: `Բաբկեն — ${MARKERS.noteText}`, student_id: 2 });
  act(db, { user: 'Admin', action: 'student.updated', details: 'Արամ', student_id: 1, meta: { changes: [['phone', MARKERS.appShowsInActivity, 'ZZACT_new_phone']] } });
  for (const sid of [3, 5, 7, 10, 11, null, 1, 4]) act(db, { user: 'Kassa One', action: 'attendance.saved', details: `row ${sid}`, student_id: sid });
  act(db, { user: 'Admin', action: 'schedule.saveBase', details: 'hidden too', student_id: 2 });

  // A write the fees care about, then a read: this month's fees are complete before the snapshot.
  ok(service.call('students.terminate', { id: 9, date: '2026-03-01', reason: 'left' }, asAdmin));
  ok(service.call('dashboard.summary', {}, asAdmin));
  return { tokens, groups: GROUPS.map((g) => g.id), groupless: 10 };
}

module.exports = { richSeed, MARKERS, NOW, TODAY, MADE_AT, CASHIER_A, CASHIER_B };
