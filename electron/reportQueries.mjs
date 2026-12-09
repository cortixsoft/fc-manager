// The report queries of the app's Reports: the same code runs in the main process (service.js delegates here) and,
// later, in the browser over a per-user SQLite extract. Pure ES module: imports only other shared .mjs files.
//   db:  { all(sql, params?) => rows[], one(sql, params?) => row | undefined } (named params, as service.js binds them)
//   env: { clock: () => Date, settings: () => object, may: (perm) => boolean, user: string | null }
// The SQL functions in_scope() and scope_all() are registered on the database by the caller.

import { addDays, addMonths, dateOf, monthsBetween, str } from './dates.mjs';
import { makeFees } from './feeShares.mjs';
import * as H from './hdmLine.mjs';

export const REPORT_API = 1;
export const REPORT_METHODS = [
  'dashboard.summary', 'dashboard.today.list', 'reports.list', 'reports.sheet',
  'stats.sheet', 'individual.sheet', 'groups.list', 'students.list',
];

// Thrown where service.js throws AppError (the caller turns it into one).
export class ReportError extends Error {}

// Settings → Features: parts of the app the club can switch off (settings key feature_<id> = '0').
export const FEATURES = { schedule: { methods: /^schedule\./, licensed: true /* a licence can lock it (electron/licence) */, name: 'Դասացուցակ' } };
const featureOn = (settings, id) => settings[`feature_${id}`] !== '0';

// A charges row's student is in scope (for queries on charges without the students table).
const IN_SCOPE_C = 'in_scope((SELECT group_id FROM students WHERE id = charges.student_id))';

// The lessons in a package: the number at the end of its service («Ֆուտբոլ անհ. 8» → 8).
const lessonsIn = (service) => Number(/(\d+)\s*$/.exec(service || '')?.[1]) || 0;

// «Անհատական»: one month's sheet (individual.list, the Անհատական report) — every individual student who has
// a package / lessons that month (being active doesn't carry a student into a month), with the month's package (its charge) and the lessons counted toward it.
export const individualRowsOf = (db, period, t) =>
  db.all(
    `SELECT s.id, s.first_name, s.last_name, s.parent_first_name, s.birth_year, s.parent_phone, s.coach, s.service,
            s.monthly_fee, s.status, s.join_date, s.version,
            (SELECT json_object('id', c.id, 'student_id', c.student_id, 'kind', c.kind, 'period', c.period, 'description', c.description,
                                'amount', c.amount, 'status', c.status, 'due_date', c.due_date, 'paid_at', c.paid_at, 'method', c.method,
                                'hdm_receipt', c.hdm_receipt, 'excused_by', c.excused_by)
             FROM charges c WHERE c.student_id = s.id AND c.kind = 'monthly' AND c.period = :period) AS package,
            (SELECT json_group_array(json_object('id', l.id, 'date', l.date))
             FROM (SELECT id, date FROM individual_lessons WHERE student_id = s.id AND period = :period ORDER BY date, id) l) AS lessons,
            IFNULL((SELECT SUM(amount) FROM charges c WHERE c.student_id = s.id AND c.status = 'unpaid' AND c.due_date < :t), 0) AS overdue
     FROM students s
     WHERE s.individual = 1
       AND (EXISTS (SELECT 1 FROM charges c WHERE c.student_id = s.id AND c.kind = 'monthly' AND c.period = :period)
            OR EXISTS (SELECT 1 FROM individual_lessons l WHERE l.student_id = s.id AND l.period = :period))
     ORDER BY s.id`,
    { period, t }
  )
    .map((r) => ({ ...r, package: r.package ? JSON.parse(r.package) : null, lessons: JSON.parse(r.lessons || '[]') }));

export function createReportQueries(db) {
  const { all, one } = db;

  // What the handlers share, read from env at each call so a changed setting or clock is seen at once.
  const helpersOf = (env) => {
    const today = () => dateOf(env.clock());
    const currentPeriod = () => today().slice(0, 7);
    // SQL conditions that leave a switched-off feature's actions out of the activity log (col: the action column).
    const hiddenActions = (col) => {
      const settings = env.settings();
      return Object.keys(FEATURES).filter((id) => !featureOn(settings, id)).map((id) => `${col} NOT LIKE '${id}.%'`);
    };
    return {
      today, currentPeriod, hiddenActions,
      studentFee: makeFees(env.settings).studentFee,
      individualRows: (period) => individualRowsOf(db, period, today()),
    };
  };

  const methods = {
    'dashboard.summary': (_p, env, { today, currentPeriod, hiddenActions }) => {
      const t = today();
      const period = currentPeriod();
      const months = [];
      for (let i = 5; i >= 0; i--) months.push(addMonths(period, -i));
      const collectedRows = all(
        `SELECT substr(paid_at, 1, 7) AS period, SUM(amount) AS total
         FROM charges WHERE status = 'paid' AND paid_at >= :from AND ${IN_SCOPE_C} GROUP BY 1`,
        { from: `${months[0]}-01` }
      );
      const byPeriod = Object.fromEntries(collectedRows.map((r) => [r.period, r.total]));

      return {
        activeStudents: one(`SELECT COUNT(*) AS n FROM students WHERE status = 'active' AND individual = 0 AND in_scope(group_id)`).n,
        // The active students of the training groups («Ուսումնամարզական») and of the championship teams («Առաջնություն»).
        activeByKind: one(
          `SELECT SUM(IFNULL(g.championship, 0) = 0 AND s.group_id IS NOT NULL) AS training, SUM(g.championship = 1) AS championship,
                  SUM(s.group_id IS NULL) AS noGroup
           FROM students s LEFT JOIN groups g ON g.id = s.group_id WHERE s.status = 'active' AND s.individual = 0 AND in_scope(s.group_id)`
        ),
        newThisMonth: one(`SELECT COUNT(*) AS n FROM students WHERE substr(join_date, 1, 7) = :period AND individual = 0 AND in_scope(group_id)`, { period }).n,
        // Students terminated this month: made inactive with a leave date («Դադարեցման ամսաթիվ») in this month.
        leftThisMonth: one(
          `SELECT COUNT(*) AS n FROM students
           WHERE status = 'inactive' AND substr(IFNULL(leave_date, ''), 1, 7) = :period AND individual = 0 AND in_scope(group_id)`,
          { period }
        ).n,
        // Of those, the ones the club closed on its own side («Միակողմանի դադարեցում»).
        leftUnilateralThisMonth: one(
          `SELECT COUNT(*) AS n FROM students
           WHERE status = 'inactive' AND unilateral = 1 AND substr(IFNULL(leave_date, ''), 1, 7) = :period AND individual = 0 AND in_scope(group_id)`,
          { period }
        ).n,
        collectedThisMonth: byPeriod[period] || 0,
        collectedLastMonth: byPeriod[addMonths(period, -1)] || 0,
        // Today's sales: the payments taken today, and how much of it went through the ՀԴՄ.
        today: one(
          `SELECT IFNULL(SUM(amount), 0) AS total, COUNT(*) AS count,
                  IFNULL(SUM(CASE WHEN hdm_receipt IS NOT NULL THEN amount END), 0) AS hdm
           FROM charges WHERE status = 'paid' AND substr(paid_at, 1, 10) = :t AND ${IN_SCOPE_C} AND (:all = 1 OR paid_by = :user)`,
          // Without «reports.salesAll»: what this user took today (as the card's list shows).
          { t, all: env.may('reports.salesAll') || !env.user ? 1 : 0, user: env.user || null }
        ),
        overdue: one(
          `SELECT IFNULL(SUM(amount), 0) AS total, COUNT(DISTINCT student_id) AS students
           FROM charges WHERE status = 'unpaid' AND due_date < :t AND ${IN_SCOPE_C}`,
          { t }
        ),
        monthlyThisPeriod: one(
          `SELECT IFNULL(SUM(amount), 0) AS expected,
                  IFNULL(SUM(CASE WHEN status = 'paid' THEN amount END), 0) AS paid,
                  COUNT(*) AS count,
                  SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paidCount
           FROM charges WHERE kind = 'monthly' AND period = :period AND status != 'waived' AND ${IN_SCOPE_C}`,
          { period }
        ),
        // «Անհատականներ» card: active individual students, and this month's lessons and packages (whole-club users only).
        individual: one(
          `SELECT (SELECT COUNT(*) FROM students s WHERE s.individual = 1
                    AND (EXISTS (SELECT 1 FROM charges c WHERE c.student_id = s.id AND c.kind = 'monthly' AND c.period = :period AND c.status != 'waived')
                         OR EXISTS (SELECT 1 FROM individual_lessons l WHERE l.student_id = s.id AND l.period = :period))) AS active,
                  (SELECT COUNT(*) FROM individual_lessons WHERE period = :period) AS lessons,
                  (SELECT COUNT(*) FROM charges c JOIN students s ON s.id = c.student_id
                    WHERE s.individual = 1 AND c.kind = 'monthly' AND c.period = :period AND c.status != 'waived') AS packages,
                  (SELECT COUNT(*) FROM charges c JOIN students s ON s.id = c.student_id
                    WHERE s.individual = 1 AND c.kind = 'monthly' AND c.period = :period AND c.status = 'paid') AS paid
           WHERE scope_all() = 1`,
          { period }
        ) || { active: 0, lessons: 0, packages: 0, paid: 0 },
        attendanceToday: one(
          `SELECT COUNT(*) AS marked,
                  SUM(CASE WHEN status IN ('present', 'late') THEN 1 ELSE 0 END) AS present
           FROM attendance WHERE date = :t AND in_scope((SELECT group_id FROM students WHERE id = attendance.student_id))`,
          { t }
        ),
        collections: months.map((m) => ({ period: m, total: byPeriod[m] || 0 })),
        // The same money by the month the fee is for (as in the groups Excel), whenever it was paid.
        feesPaid: (() => {
          const rows = Object.fromEntries(
            all(
              `SELECT period, SUM(amount) AS total FROM charges WHERE status = 'paid' AND kind = 'monthly' AND period >= :from AND ${IN_SCOPE_C} GROUP BY period`,
              { from: months[0] }
            ).map((r) => [r.period, r.total])
          );
          return months.map((m) => ({ period: m, total: rows[m] || 0 }));
        })(),
        debtors: all(
          `SELECT s.id, s.first_name, s.last_name, g.name AS group_name, SUM(c.amount) AS debt,
                  MIN(c.due_date) AS oldest
           FROM charges c JOIN students s ON s.id = c.student_id
           LEFT JOIN groups g ON g.id = s.group_id
           WHERE c.status = 'unpaid' AND c.due_date < :t AND in_scope(s.group_id)
           GROUP BY s.id ORDER BY debt DESC, s.id LIMIT 8`,
          { t }
        ),
        recentPayments: all(
          `SELECT c.id, c.kind, c.period, c.description, c.amount, c.paid_at, c.method,
                  s.id AS student_id, s.first_name, s.last_name
           FROM charges c JOIN students s ON s.id = c.student_id
           WHERE c.status = 'paid' AND in_scope(s.group_id) ORDER BY c.paid_at DESC, c.id DESC LIMIT 8`
        ),
        expiringContracts: all(
          `SELECT ct.id, ct.number, ct.end_date, s.first_name, s.last_name, s.id AS student_id
           FROM contracts ct JOIN students s ON s.id = ct.student_id
           WHERE ct.status = 'signed' AND ct.end_date BETWEEN :t AND date(:t, '+30 days') AND in_scope(s.group_id)
           ORDER BY ct.end_date, ct.id LIMIT 8`,
          { t }
        ),
        activity: all(
          `SELECT * FROM activity_log
           WHERE (scope_all() OR (student_id IS NOT NULL AND in_scope((SELECT group_id FROM students WHERE id = activity_log.student_id))))
           ${hiddenActions('action').map((c) => `AND ${c}`).join(' ')}
           ORDER BY id DESC LIMIT 12`
        ),
      };
    },

    // «Այսօրվա վաճառքներ» opened: today's payments, each with the moment it was taken (from the activity log,
    // else when its ՀԴՄ receipt was printed). mine: only the ones the signed-in user took.
    // date: one of the last 7 days (default today), or 'week' for all 7 of them.
    'dashboard.today.list': ({ mine = true, date } = {}, env, { today }) => {
      const onlyMine = !!mine && !!env.user;
      const t = today();
      const weekFrom = addDays(t, -6);
      const week = date === 'week';
      const day = !week && /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) && date >= weekFrom && date <= t ? date : t;
      const rows = all(
        `SELECT c.id, c.kind, c.period, c.description, c.amount, c.paid_at, c.method, c.paid_by, c.hdm_receipt,
                s.id AS student_id, s.first_name, s.last_name, c.paid_by AS paid_by_name,
                IFNULL((SELECT MAX(l.at) FROM activity_log l
                        WHERE l.action IN ('charge.paid', 'charge.created_paid') AND l.student_id = c.student_id
                          AND json_extract(l.meta, '$.chargeId') = c.id), c.hdm_at) AS taken_at
         FROM charges c JOIN students s ON s.id = c.student_id
         WHERE c.status = 'paid' AND substr(c.paid_at, 1, 10) BETWEEN :from AND :to AND (:mine = 0 OR c.paid_by = :user) AND in_scope(s.group_id)
         ORDER BY substr(c.paid_at, 1, 10), IFNULL(taken_at, c.paid_at), c.id`,
        { from: week ? weekFrom : day, to: week ? t : day, mine: onlyMine ? 1 : 0, user: env.user || null }
      );
      return { rows, mine: onlyMine, signedIn: !!env.user, date: week ? 'week' : day };
    },

    // days_total / days_filled: the month's training days (this month unless `month` is given), and how many
    // of them have saved attendance.
    'groups.list': (p, _env, { currentPeriod }) =>
      all(
        `SELECT g.*,
                (SELECT COUNT(*) FROM students s WHERE s.group_id = g.id AND s.status = 'active') AS student_count,
                (SELECT COUNT(*) FROM training_days td WHERE td.group_id = g.id AND substr(td.date, 1, 7) = :period) AS days_total,
                (SELECT COUNT(*) FROM training_days td WHERE td.group_id = g.id AND substr(td.date, 1, 7) = :period
                   AND EXISTS (SELECT 1 FROM attendance a JOIN students s ON s.id = a.student_id
                               WHERE s.group_id = g.id AND a.date = td.date)) AS days_filled
         FROM groups g WHERE in_scope(g.id) ORDER BY g.id`, // same-named groups: by id (the sort below is stable)
        { period: /^\d{4}-\d{2}$/.test(p?.month || '') ? p.month : currentPeriod() }
      ).sort((a, b) => a.archived - b.archived || a.name.localeCompare(b.name, 'hy', { numeric: true, sensitivity: 'base' })),

    'students.list': (p = {}, _env, { today }) =>
      all(
        `SELECT s.id, s.first_name, s.last_name, s.birth_date, s.phone, s.parent_name, s.parent_phone,
                s.group_id, g.name AS group_name, g.color AS group_color, g.coach AS group_coach, s.monthly_fee, s.join_date, s.status, s.inactive_reason, s.medical_doc, s.patronymic, s.category, s.contract_no, s.service,
                s.parent_first_name, s.parent_last_name, s.parent_doc_no, s.parent_doc_issuer, s.parent_doc_date, s.parent_ssn, s.parent_address, s.parent_email, s.parent_messenger,
                s.document_no, (SELECT group_concat(n.text, char(10)) FROM (SELECT text FROM student_notes WHERE student_id = s.id ORDER BY id) n) AS notes, s.leave_date,
                IFNULL((SELECT SUM(amount) FROM charges c
                        WHERE c.student_id = s.id AND c.status = 'unpaid' AND c.due_date < :t), 0) AS overdue,
                IFNULL((SELECT SUM(amount) FROM charges c
                        WHERE c.student_id = s.id AND c.status = 'unpaid'), 0) AS unpaid,
                -- Monthly fee per month in the requested range (the season shown in the students list).
                (SELECT json_group_array(json_object('id', c.id, 'period', c.period, 'status', c.status,
                                                     'due_date', c.due_date, 'amount', c.amount, 'excused_by', c.excused_by,
                                                     'paid_at', c.paid_at))
                 FROM (SELECT * FROM charges c WHERE c.student_id = s.id AND c.kind = 'monthly'
                         AND c.period BETWEEN :monthsFrom AND :monthsTo ORDER BY c.period, c.id) c) AS months
         FROM students s LEFT JOIN groups g ON g.id = s.group_id
         WHERE (:status IS NULL OR s.status = :status) AND in_scope(s.group_id) AND s.individual = 0
           AND (:groupId IS NULL OR s.group_id = :groupId)
           AND (:search IS NULL OR ulower(s.first_name || ' ' || s.last_name || ' ' || IFNULL(s.patronymic, '') || ' ' || s.first_name || ' ' ||
                IFNULL(s.phone, '') || ' ' || IFNULL(s.parent_name, '') || ' ' || IFNULL(s.parent_phone, '') || ' ' ||
                IFNULL(s.contract_no, ''))
                LIKE '%' || ulower(:search) || '%')
         ORDER BY s.created_at DESC, s.id DESC`, // the newest students first
        {
          t: today(),
          status: str(p.status),
          groupId: p.groupId || null,
          search: str(p.search),
          monthsFrom: str(p.monthsFrom) || '9999-99',
          monthsTo: str(p.monthsTo) || '0000-00',
        }
      ).map((r) => ({ ...r, months: JSON.parse(r.months || '[]') })),

    // «Անհատականների հաշվետվություն»: the month sheets of every month from `from` to `to` (dates or months); the
    // Reports window adds the summaries by coach / student and the unused lessons from them.
    'individual.sheet': ({ from, to } = {}, _env, { individualRows }) => {
      const months = monthsBetween(from, to);
      return { months: months.map((period) => ({ period, rows: individualRows(period) })) };
    },

    // «Վիճակագրություն»: the whole club month by month from `from` to `to` — students, money, attendance and
    // individual lessons — and, for the whole range, by group, birth year, category, service and coach.
    'stats.sheet': ({ from, to } = {}) => {
      const months = monthsBetween(from, to);
      if (!months.length) return { months: [], groups: [], years: [], categories: [], services: [], coaches: [] };
      const f = `${months[0]}-01`;
      const tt = `${months[months.length - 1]}-31`;
      const end = (m) => `${m}-31`;
      const perMonth = months.map((m) => {
        const me = end(m);
        const studentsOf = (ind) =>
          one(
            `SELECT SUM(join_date <= :me AND (status = 'active' OR IFNULL(leave_date, '') > :me)) AS active,
                    SUM(substr(join_date, 1, 7) = :m) AS joined,
                    SUM(status = 'inactive' AND substr(IFNULL(leave_date, ''), 1, 7) = :m) AS left_count
             FROM students WHERE individual = :ind`,
            { me, m, ind }
          );
        const st = studentsOf(0);
        const money = one(
          `SELECT IFNULL(SUM(CASE WHEN kind = 'monthly' AND period = :m AND status != 'waived' THEN amount END), 0) AS billed,
                  IFNULL(SUM(CASE WHEN kind = 'monthly' AND period = :m AND status = 'paid' THEN amount END), 0) AS fees_paid,
                  IFNULL(SUM(CASE WHEN kind = 'monthly' AND period = :m AND status = 'unpaid' THEN amount END), 0) AS fees_unpaid,
                  IFNULL(SUM(CASE WHEN kind = 'monthly' AND period = :m AND status = 'waived' THEN 1 END), 0) AS waived,
                  IFNULL(SUM(CASE WHEN status = 'paid' AND substr(paid_at, 1, 7) = :m THEN amount END), 0) AS collected,
                  IFNULL(SUM(CASE WHEN status = 'paid' AND substr(paid_at, 1, 7) = :m AND method = 'card' THEN amount END), 0) AS card,
                  IFNULL(SUM(CASE WHEN status = 'paid' AND substr(paid_at, 1, 7) = :m AND method = 'easypay' THEN amount END), 0) AS easypay,
                  IFNULL(SUM(CASE WHEN status = 'paid' AND substr(paid_at, 1, 7) = :m AND method = 'transfer' THEN amount END), 0) AS transfer,
                  IFNULL(SUM(CASE WHEN status = 'paid' AND substr(paid_at, 1, 7) = :m AND kind = 'product' THEN amount END), 0) AS products,
                  IFNULL(SUM(CASE WHEN status = 'paid' AND substr(paid_at, 1, 7) = :m THEN 1 END), 0) AS payments,
                  IFNULL(SUM(CASE WHEN status = 'paid' AND substr(paid_at, 1, 7) = :m AND hdm_receipt IS NOT NULL THEN 1 END), 0) AS hdm_count,
                  IFNULL(SUM(CASE WHEN status = 'paid' AND substr(paid_at, 1, 7) = :m AND hdm_receipt IS NOT NULL THEN amount END), 0) AS hdm_amount
           FROM charges`,
          { m }
        );
        const att = one(
          `SELECT IFNULL(SUM(status IN ('present', 'late')), 0) AS present, IFNULL(SUM(status = 'absent'), 0) AS absent,
                  IFNULL(SUM(status = 'excused'), 0) AS excused, COUNT(*) AS marked
           FROM attendance WHERE substr(date, 1, 7) = :m`,
          { m }
        );
        // «Անհատական»: active in a month = has a package or lessons that month (no student is carried over by itself).
        const ind = {
          ...studentsOf(1),
          active: one(
            `SELECT COUNT(*) AS n FROM students s WHERE s.individual = 1
               AND (EXISTS (SELECT 1 FROM charges c WHERE c.student_id = s.id AND c.kind = 'monthly' AND c.period = :m AND c.status != 'waived')
                    OR EXISTS (SELECT 1 FROM individual_lessons l WHERE l.student_id = s.id AND l.period = :m))`,
            { m }
          ).n,
        };
        const pk = all(
          `SELECT c.description, c.amount, c.status FROM charges c JOIN students s ON s.id = c.student_id
           WHERE s.individual = 1 AND c.kind = 'monthly' AND c.period = :m AND c.status != 'waived'`,
          { m }
        );
        const lessons = one('SELECT COUNT(*) AS n FROM individual_lessons WHERE period = :m', { m }).n;
        const bought = pk.reduce((n, c) => n + lessonsIn(c.description), 0);
        return {
          period: m,
          active: st.active || 0, joined: st.joined || 0, left: st.left_count || 0,
          ...money,
          present: att.present, absent: att.absent, excused: att.excused, marked: att.marked,
          ind_active: ind.active || 0, ind_joined: ind.joined || 0,
          ind_packages: pk.length, ind_billed: pk.reduce((n, c) => n + c.amount, 0),
          ind_paid: pk.filter((c) => c.status === 'paid').reduce((n, c) => n + c.amount, 0),
          ind_bought: bought, ind_lessons: lessons, ind_unused: Math.max(bought - lessons, 0),
        };
      });
      const range = { f, tt, pf: months[0], pt: months[months.length - 1] };
      const groups = all(
        `SELECT g.name, g.coach,
                (SELECT COUNT(*) FROM students s WHERE s.group_id = g.id AND s.status = 'active') AS active,
                (SELECT COUNT(*) FROM students s WHERE s.group_id = g.id AND s.join_date BETWEEN :f AND :tt) AS joined,
                (SELECT COUNT(*) FROM students s WHERE s.group_id = g.id AND s.status = 'inactive' AND s.leave_date BETWEEN :f AND :tt) AS left_count,
                (SELECT IFNULL(SUM(c.amount), 0) FROM charges c JOIN students s ON s.id = c.student_id
                  WHERE s.group_id = g.id AND c.kind = 'monthly' AND c.period BETWEEN :pf AND :pt AND c.status != 'waived') AS billed,
                (SELECT IFNULL(SUM(c.amount), 0) FROM charges c JOIN students s ON s.id = c.student_id
                  WHERE s.group_id = g.id AND c.kind = 'monthly' AND c.period BETWEEN :pf AND :pt AND c.status = 'paid') AS paid,
                (SELECT IFNULL(SUM(c.amount), 0) FROM charges c JOIN students s ON s.id = c.student_id
                  WHERE s.group_id = g.id AND c.kind = 'monthly' AND c.period BETWEEN :pf AND :pt AND c.status = 'unpaid') AS unpaid,
                (SELECT IFNULL(SUM(c.amount), 0) FROM charges c JOIN students s ON s.id = c.student_id
                  WHERE s.group_id = g.id AND c.status = 'paid' AND substr(c.paid_at, 1, 10) BETWEEN :f AND :tt) AS collected,
                (SELECT COUNT(*) FROM attendance a JOIN students s ON s.id = a.student_id
                  WHERE s.group_id = g.id AND a.date BETWEEN :f AND :tt AND a.status IN ('present', 'late')) AS present,
                (SELECT COUNT(*) FROM attendance a JOIN students s ON s.id = a.student_id
                  WHERE s.group_id = g.id AND a.date BETWEEN :f AND :tt) AS marked
         FROM groups g WHERE g.archived = 0 ORDER BY g.name COLLATE NOCASE, g.id`,
        range
      );
      const years = all(
        `SELECT substr(birth_date, 1, 4) AS year, COUNT(*) AS active, SUM(monthly_fee) AS fees
         FROM students WHERE status = 'active' AND individual = 0 GROUP BY 1 ORDER BY 1`
      );
      const categories = all(
        `SELECT IFNULL(category, '') AS category, COUNT(*) AS active, SUM(monthly_fee) AS fees
         FROM students WHERE status = 'active' AND individual = 0 GROUP BY 1 ORDER BY 2 DESC, 1`
      );
      const services = all(
        `SELECT IFNULL(s.service, '') AS service, SUM(s.status = 'active') AS active, SUM(s.individual) AS individual,
                (SELECT IFNULL(SUM(c.amount), 0) FROM charges c JOIN students x ON x.id = c.student_id
                  WHERE IFNULL(x.service, '') = IFNULL(s.service, '') AND c.status = 'paid' AND substr(c.paid_at, 1, 10) BETWEEN :f AND :tt) AS collected
         FROM students s GROUP BY 1 HAVING SUM(s.status = 'active') > 0 OR collected > 0 ORDER BY 2 DESC, 1`,
        range
      );
      // A coach: their groups (as main coach), students and attendance; and their individual students and lessons.
      const coachNames = [...new Set([
        ...all(`SELECT coach FROM groups WHERE archived = 0 AND IFNULL(coach, '') != ''`).map((r) => r.coach.trim()),
        ...all(`SELECT coach FROM students WHERE individual = 1 AND IFNULL(coach, '') != ''`).map((r) => r.coach.trim()),
      ])].sort((a, b) => a.localeCompare(b, 'hy'));
      const coaches = coachNames.map((name) => {
        const g = one(
          `SELECT COUNT(*) AS groups,
                  IFNULL(SUM((SELECT COUNT(*) FROM students s WHERE s.group_id = g.id AND s.status = 'active')), 0) AS active,
                  IFNULL(SUM((SELECT COUNT(*) FROM attendance a JOIN students s ON s.id = a.student_id
                    WHERE s.group_id = g.id AND a.date BETWEEN :f AND :tt AND a.status IN ('present', 'late'))), 0) AS present,
                  IFNULL(SUM((SELECT COUNT(*) FROM attendance a JOIN students s ON s.id = a.student_id
                    WHERE s.group_id = g.id AND a.date BETWEEN :f AND :tt)), 0) AS marked
           FROM groups g WHERE g.archived = 0 AND trim(g.coach) = :name`,
          { ...range, name }
        );
        const i = one(
          `SELECT SUM(EXISTS (SELECT 1 FROM charges c WHERE c.student_id = s.id AND c.kind = 'monthly' AND c.period BETWEEN :pf AND :pt AND c.status != 'waived')
                      OR EXISTS (SELECT 1 FROM individual_lessons l WHERE l.student_id = s.id AND l.period BETWEEN :pf AND :pt)) AS ind_active,
                  (SELECT COUNT(*) FROM individual_lessons l JOIN students x ON x.id = l.student_id
                    WHERE trim(x.coach) = :name AND l.period BETWEEN :pf AND :pt) AS ind_lessons,
                  (SELECT IFNULL(SUM(c.amount), 0) FROM charges c JOIN students x ON x.id = c.student_id
                    WHERE x.individual = 1 AND trim(x.coach) = :name AND c.kind = 'monthly' AND c.period BETWEEN :pf AND :pt AND c.status = 'paid') AS ind_paid
           FROM students s WHERE s.individual = 1 AND trim(s.coach) = :name`,
          { ...range, name }
        );
        return { coach: name, ...g, ind_active: i.ind_active || 0, ind_lessons: i.ind_lessons || 0, ind_paid: i.ind_paid || 0 };
      });
      return { months: perMonth, groups, years, categories, services, coaches };
    },

    // Payments received between two dates, for Excel export: one method, or all when method is empty.
    'reports.list': ({ method, from, to } = {}) =>
      all(
        `SELECT c.id, c.paid_at, c.amount, c.kind, c.period, c.description, c.quantity, c.method, c.paid_by, c.note,
                pr.name AS product_name, s.first_name, s.last_name, s.patronymic, s.contract_no, s.parent_name,
                s.parent_phone, g.name AS group_name
         FROM charges c
         JOIN students s ON s.id = c.student_id
         LEFT JOIN groups g ON g.id = s.group_id
         LEFT JOIN products pr ON pr.id = c.product_id
         WHERE c.status = 'paid' AND (:method IS NULL OR c.method = :method) AND c.paid_at BETWEEN :from AND :to AND in_scope(s.group_id)
         ORDER BY c.paid_at, s.last_name COLLATE NOCASE, s.first_name COLLATE NOCASE, c.id`,
        { method: str(method), from: str(from) || '0000-00-00', to: str(to) || '9999-12-31' }
      ),

    // The rows of one report; the app turns them into an Excel sheet. kind: debts · feesByGroup · discounts ·
    // attendance · joinsLeaves · hdmReceipts · groupsSummary · missingDocs. period = 'YYYY-MM'; from / to = dates.
    'reports.sheet': ({ kind, period, from, to, groupId } = {}, _env, { today, currentPeriod, studentFee }) => {
      const t = today();
      const month = /^\d{4}-\d{2}$/.test(period || '') ? period : currentPeriod();
      const f = str(from) || '0000-00-00';
      const tt = str(to) || '9999-12-31';
      const gid = Number(groupId) || null;
      const student = `s.first_name || ' ' || s.last_name || IFNULL(' ' || s.patronymic, '')`;
      const byGroup = `ORDER BY g.name IS NULL, g.name COLLATE NOCASE, s.last_name COLLATE NOCASE, s.first_name COLLATE NOCASE, s.id`;
      const groupFilter = `${gid ? 'AND s.group_id = :gid' : ''} AND in_scope(s.group_id)`;
      switch (kind) {
        case 'debts':
          return all(
            `SELECT ${student} AS student, g.name AS group_name, s.contract_no, s.parent_name, s.parent_phone,
                    GROUP_CONCAT(IFNULL(c.period, substr(c.due_date, 1, 7)), ',' ORDER BY c.due_date, c.id) AS periods, COUNT(c.id) AS months,
                    MIN(c.due_date) AS oldest, SUM(c.amount) AS debt
             FROM students s JOIN charges c ON c.student_id = s.id LEFT JOIN groups g ON g.id = s.group_id
             WHERE c.status = 'unpaid' AND c.due_date < :t ${groupFilter}
             GROUP BY s.id ${byGroup}`,
            { t, gid }
          );
        case 'feesByGroup':
          return all(
            `SELECT IFNULL(g.name, '—') AS group_name, g.coach,
                    COUNT(DISTINCT s.id) AS students,
                    SUM(c.amount) AS expected,
                    SUM(CASE WHEN c.status = 'paid' THEN c.amount ELSE 0 END) AS paid,
                    SUM(CASE WHEN c.status = 'unpaid' THEN c.amount ELSE 0 END) AS unpaid,
                    SUM(c.status = 'paid') AS paid_count, COUNT(c.id) AS charge_count
             FROM charges c JOIN students s ON s.id = c.student_id LEFT JOIN groups g ON g.id = s.group_id
             WHERE c.kind = 'monthly' AND c.period = :month AND c.status != 'waived' ${groupFilter}
             GROUP BY g.id ORDER BY g.name IS NULL, g.name COLLATE NOCASE, g.id`,
            { month, gid }
          );
        // With each student's payments in from – to: the day, the amount, how it was paid and what for.
        case 'discounts': {
          const discounted = `(s.category IS NOT NULL OR s.monthly_fee = 0) ${groupFilter}`;
          const rows = all(
            `SELECT s.id AS sid, ${student} AS student, g.name AS group_name, s.category, s.monthly_fee, s.status, (SELECT group_concat(n.text, char(10)) FROM (SELECT text FROM student_notes WHERE student_id = s.id ORDER BY id) n) AS notes,
                    (SELECT IFNULL(SUM(amount), 0) FROM charges c WHERE c.student_id = s.id AND c.status = 'paid') AS paid_total,
                    (SELECT IFNULL(SUM(amount), 0) FROM charges c WHERE c.student_id = s.id AND c.status = 'paid'
                       AND substr(c.paid_at, 1, 10) BETWEEN :f AND :tt) AS paid_in_range,
                    -- What the contract uses, from the student's card (personal fields are blanked without «students.personal»)
                    IFNULL(ct.number, s.contract_no) AS contract_no, ct.contract_date, ct.start_date AS contract_start, ct.end_date AS contract_end,
                    s.birth_date, s.document_no, s.address,
                    trim(IFNULL(s.parent_first_name, '') || ' ' || IFNULL(s.parent_last_name, '')) AS parent_full_name,
                    s.parent_name, s.parent_phone, s.parent_email, s.parent_doc_no, s.parent_doc_issuer, s.parent_doc_date, s.parent_ssn, s.parent_address
             FROM students s LEFT JOIN groups g ON g.id = s.group_id
             -- The student's latest contract: a signed one first, then the newest.
             LEFT JOIN contracts ct ON ct.id = (
               SELECT c2.id FROM contracts c2 WHERE c2.student_id = s.id
               ORDER BY c2.status = 'signed' DESC, IFNULL(c2.contract_date, c2.created_at) DESC, c2.id DESC LIMIT 1)
             WHERE ${discounted} ${byGroup}`,
            { gid, f, tt }
          );
          const pays = all(
            `SELECT c.student_id, c.paid_at, c.amount, c.method, c.kind, c.period, c.description, c.quantity
             FROM charges c JOIN students s ON s.id = c.student_id
             WHERE c.status = 'paid' AND substr(c.paid_at, 1, 10) BETWEEN :f AND :tt AND ${discounted}
             ORDER BY c.paid_at, c.id`,
            { gid, f, tt }
          );
          const byStudent = new Map();
          for (const p of pays) {
            if (!byStudent.has(p.student_id)) byStudent.set(p.student_id, []);
            byStudent.get(p.student_id).push(p);
          }
          return rows.map(({ sid, ...r }) => ({ ...r, payments: byStudent.get(sid) || [] }));
        }
        case 'attendance':
          return all(
            `SELECT ${student} AS student, g.name AS group_name,
                    (SELECT COUNT(*) FROM training_days td WHERE td.group_id = s.group_id AND substr(td.date, 1, 7) = :month) AS days,
                    SUM(a.status IN ('present', 'late')) AS present, SUM(a.status = 'absent') AS absent, SUM(a.status = 'excused') AS excused
             FROM students s LEFT JOIN groups g ON g.id = s.group_id
             LEFT JOIN attendance a ON a.student_id = s.id AND substr(a.date, 1, 7) = :month
             WHERE s.status = 'active' AND s.individual = 0 AND s.join_date <= :monthEnd ${groupFilter}
             GROUP BY s.id ${byGroup}`,
            { month, monthEnd: `${month}-31`, gid }
          );
        case 'joinsLeaves':
          return all(
            // sid / ord only break ties (same day, group and surname); the result keeps its columns.
            `SELECT change, date, student, group_name, monthly_fee, contract_no, parent_phone, reason, gname, lname FROM (
               SELECT 'joined' AS change, s.join_date AS date, ${student} AS student, g.name AS group_name, s.monthly_fee, s.contract_no, s.parent_phone, NULL AS reason,
                      g.name AS gname, s.last_name AS lname, s.id AS sid, 0 AS ord
               FROM students s LEFT JOIN groups g ON g.id = s.group_id WHERE s.individual = 0 AND s.join_date BETWEEN :f AND :tt ${groupFilter}
               UNION ALL
               SELECT 'left', s.leave_date, ${student}, g.name, s.monthly_fee, s.contract_no, s.parent_phone, s.inactive_reason, g.name, s.last_name, s.id, 1
               FROM students s LEFT JOIN groups g ON g.id = s.group_id WHERE s.individual = 0 AND s.status = 'inactive' AND s.leave_date BETWEEN :f AND :tt ${groupFilter}
             ) ORDER BY date, gname COLLATE NOCASE, lname COLLATE NOCASE, sid, ord`,
            { f, tt, gid }
          );
        // «Վաճառքների վերլուծություն» as ՀԾ makes it: one row per payment with a ՀԴՄ receipt, on the receipt's
        // day. Payments from before the receipt line was saved get it from their group (and their discount
        // from the group's full fee, for students with a discount status).
        case 'salesAnalysis': {
          const rows = all(
            `SELECT substr(IFNULL(c.hdm_at, c.paid_at), 1, 10) AS day, c.hdm_receipt, c.hdm_code, c.hdm_name, c.hdm_unit, c.hdm_full,
                    c.amount, c.kind, c.period, s.category, s.join_date, s.service, g.monthly_fee AS group_fee, g.championship
             FROM charges c JOIN students s ON s.id = c.student_id LEFT JOIN groups g ON g.id = s.group_id
             WHERE c.status = 'paid' AND c.hdm_receipt IS NOT NULL
               AND substr(IFNULL(c.hdm_at, c.paid_at), 1, 10) BETWEEN :f AND :tt ${groupFilter}
             ORDER BY IFNULL(c.hdm_at, c.paid_at), CAST(c.hdm_receipt AS INTEGER), c.id`,
            { f, tt, gid }
          );
          return rows.map((r) => {
            const line = r.hdm_code ? { code: r.hdm_code, name: r.hdm_name || '', unit: r.hdm_unit || 'ամիս' } : H.lineFor(H.DEFAULTS, { champ: !!r.championship, service: r.service });
            let full = r.hdm_full;
            if (full == null)
              full = r.kind === 'monthly' && ['siblings', 'half', 'orphan', 'staff', 'order'].includes(r.category) && Number(r.group_fee) > 0
                ? Math.max(studentFee(r.group_fee, r.period, r.join_date), r.amount)
                : r.amount;
            // ԿՀ as the ՀԴՄ prints it: 00001211.
            const receipt = /^\d+$/.test(String(r.hdm_receipt ?? '')) ? String(r.hdm_receipt).padStart(8, '0') : r.hdm_receipt;
            return { day: r.day, receipt, code: line.code, name: line.name, unit: line.unit, amount: r.amount, full: Math.max(full, r.amount) };
          });
        }
        case 'hdmReceipts':
          return all(
            `SELECT c.paid_at, ${student} AS student, g.name AS group_name, c.kind, c.period, c.description, c.amount, c.method,
                    c.hdm_receipt, c.hdm_fiscal, c.hdm_crn
             FROM charges c JOIN students s ON s.id = c.student_id LEFT JOIN groups g ON g.id = s.group_id
             WHERE c.status = 'paid' AND c.paid_at BETWEEN :f AND :tt ${groupFilter}
             ORDER BY c.paid_at, s.last_name COLLATE NOCASE, c.id`,
            { f, tt, gid }
          );
        case 'groupsSummary':
          return all(
            `SELECT g.name AS group_name, g.coach, g.assistant,
                    (SELECT COUNT(*) FROM students s WHERE s.group_id = g.id AND s.status = 'active') AS students,
                    (SELECT COUNT(*) FROM students s WHERE s.group_id = g.id AND substr(s.join_date, 1, 7) = :month) AS joined,
                    (SELECT COUNT(*) FROM students s WHERE s.group_id = g.id AND s.status = 'inactive' AND substr(s.leave_date, 1, 7) = :month) AS left_count,
                    (SELECT COUNT(*) FROM training_days td WHERE td.group_id = g.id AND substr(td.date, 1, 7) = :month) AS days,
                    (SELECT COUNT(*) FROM attendance a JOIN students s ON s.id = a.student_id
                      WHERE s.group_id = g.id AND substr(a.date, 1, 7) = :month AND a.status IN ('present', 'late')) AS present_marks,
                    (SELECT COUNT(*) FROM attendance a JOIN students s ON s.id = a.student_id
                      WHERE s.group_id = g.id AND substr(a.date, 1, 7) = :month) AS all_marks,
                    (SELECT IFNULL(SUM(c.amount), 0) FROM charges c JOIN students s ON s.id = c.student_id
                      WHERE s.group_id = g.id AND c.kind = 'monthly' AND c.period = :month AND c.status = 'paid') AS paid,
                    (SELECT IFNULL(SUM(c.amount), 0) FROM charges c JOIN students s ON s.id = c.student_id
                      WHERE s.group_id = g.id AND c.status = 'unpaid' AND c.due_date < :t) AS debt
             FROM groups g WHERE g.archived = 0 AND in_scope(g.id) ${gid ? 'AND g.id = :gid' : ''} ORDER BY g.name COLLATE NOCASE, g.id`,
            { month, t, gid }
          );
        case 'missingDocs':
          return all(
            `SELECT ${student} AS student, g.name AS group_name, s.parent_name, s.parent_phone,
                    s.medical_doc, s.contract_no, s.document_no, s.birth_date, s.parent_doc_no, s.parent_ssn
             FROM students s LEFT JOIN groups g ON g.id = s.group_id
             WHERE s.status = 'active' AND s.individual = 0 ${groupFilter}
               AND (s.medical_doc = 0 OR IFNULL(s.contract_no, '') = '' OR IFNULL(s.document_no, '') = '' OR IFNULL(s.birth_date, '') = ''
                    OR IFNULL(s.parent_doc_no, '') = '' OR IFNULL(s.parent_ssn, '') = '' OR IFNULL(s.parent_phone, '') = '')
             ${byGroup}`,
            { gid }
          );
        default:
          throw new ReportError('NOT_FOUND');
      }
    },
  };

  return Object.fromEntries(REPORT_METHODS.map((m) => [m, (p, env) => methods[m](p, env, helpersOf(env))]));
}
