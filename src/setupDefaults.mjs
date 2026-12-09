// First-run screen defaults. The installer's hint (electron/installHint.js) preselects the kind of PC and, for a
// Secondary PC, fills in the Main PC it found. No hint: the usual defaults (Main PC, whatever address the config had).
export function setupDefaultsFromHint(hint, config = {}) {
  const base = { hostAddress: config.hostAddress || '', hostPort: config.hostPort || 47800 };
  if (!hint) return { mode: 'host', ...base, fromInstaller: false };
  if (hint.role === 'secondary') return { mode: 'client', hostAddress: hint.hostAddress, hostPort: hint.hostPort, fromInstaller: true };
  return { mode: 'host', ...base, fromInstaller: true };
}
