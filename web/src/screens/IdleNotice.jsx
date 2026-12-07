import { useT } from '../../../src/i18n';

// «Դեռ այստե՞ղ եք»: one minute before the idle logout. Any click or key counts as activity (App's listeners), the
// button also closes the notice.
export default function IdleNotice({ onStay, onLogout }) {
  const t = useT();
  return (
    <div className="overlay">
      <div className="wb-card wb-idle" role="alertdialog" aria-modal="true">
        <h2 className="wb-title">{t('web.page.idleTitle')}</h2>
        <p className="wb-sub">{t('web.page.idleText')}</p>
        <div className="wb-actions">
          <button type="button" className="btn wb-btn" onClick={onLogout}>{t('web.page.logout')}</button>
          <button type="button" className="btn primary wb-btn" onClick={onStay} autoFocus>{t('web.page.idleStay')}</button>
        </div>
      </div>
    </div>
  );
}
