// The `meta` table of a per-user extract (key/value TEXT): who it was made for, when, and the report API it speaks.
// Pure ES module (shared with the browser). adapter: { all(sql, params?), one(...), run(sql, params?) } for writing.

const parseJson = (v, fallback) => {
  try {
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
};

export function readMeta(adapter) {
  const m = Object.fromEntries(adapter.all('SELECT key, value FROM meta').map((r) => [r.key, r.value]));
  const groups = parseJson(m.groups, null); // 'null' = all groups
  return {
    clubName: m.club_name ?? '',
    currency: m.currency ?? 'AMD',
    madeAt: m.made_at ?? null,
    timeZone: m.time_zone ?? 'Asia/Yerevan',
    reportApi: Number(m.report_api),
    schemaVersion: Number(m.schema_version),
    account: {
      is_admin: m.is_admin === '1',
      perms: parseJson(m.perms, []),
      groups: Array.isArray(groups) ? groups.map(Number) : null,
    },
    user: { id: m.user_id != null ? Number(m.user_id) : null, username: m.username ?? null, fullName: m.full_name ?? null },
  };
}

// meta: { key: value }; strings stay as they are, anything else (arrays, null) is stored as JSON.
export function writeMeta(adapter, meta) {
  adapter.run('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)');
  for (const [key, value] of Object.entries(meta)) {
    adapter.run('INSERT OR REPLACE INTO meta (key, value) VALUES (:key, :value)', {
      key,
      value: typeof value === 'string' ? value : JSON.stringify(value),
    });
  }
}
