import { useT } from '../../../src/i18n';
import ErrorScreen from './ErrorScreen';

// The club's computer has not confirmed this user's key yet (or has no data for them yet). No polling: the user
// presses the button (or signs in again later).
export default function Waiting({ kind, error, onRefresh, onLogout }) {
  const t = useT();
  return (
    <ErrorScreen tone={error ? 'bad' : 'info'} title={t('web.page.waiting')}
      text={error || t(kind === 'noExtract' ? 'web.page.noExtract' : 'web.page.waitingText')}
      buttonLabel={t('web.page.refresh')} onButton={onRefresh}
      secondaryLabel={t('web.page.logout')} onSecondary={onLogout} />
  );
}
