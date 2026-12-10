import { useT } from '../i18n';

export const CORTIX_WEBSITE = 'https://www.cortixsoft.com/';

// Who makes the app (BL-12), a quiet line. With a version: «FC Manager 1.13.0 · by CortixSoft.com» (sidebar);
// without: «Developed by CortixSoft.com» (sign-in). The link opens in the default browser (electron/main.js).
// App screens only: the owner wants no credit on printed or exported documents.
export function Credit({ version, className = '' }) {
  const t = useT();
  return (
    <div className={`credit ${className}`}>
      {version && <span className="nowrap">FC Manager {version} ·</span>}
      {version && ' ' /* outside the nowrap parts, so the line can break here */}
      <span className="nowrap">
        {t(version ? 'about.by' : 'about.madeBy')}{' '}
        <a href={CORTIX_WEBSITE} target="_blank" rel="noreferrer">CortixSoft.com</a>
      </span>
    </div>
  );
}
