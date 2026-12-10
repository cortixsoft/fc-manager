import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Mail, Phone, Globe, Copy, ClipboardCheck, Send } from 'lucide-react';
import { useT } from '../i18n';
import { supportBotUrl } from '../supportBot.mjs';
import { Button, useToast } from './ui';
import { CORTIX_WEBSITE } from './Credit';
import cortixLogo from '../assets/cortixsoft-logo.png';

// Developer contact data (one place to change it).
const CONTACT = {
  email: 'info@cortixsoft.com',
  phone: '+374 44 809888',
  phoneTel: '+37444809888',
  website: CORTIX_WEBSITE,
};
const SUPPORT_BOT = { username: 'CortixSoftSupport_bot' }; // the CortixSoft Support bot in Telegram (BL-35)
const BRAND_RED = '#DF2733'; // the CortixSoft logo colour

// Telegram support: QR for the phone plus a link. Renders nothing until a valid bot username is set.
function SupportCard({ t }) {
  const url = supportBotUrl(SUPPORT_BOT.username);
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!url) return undefined;
    let live = true;
    QRCode.toDataURL(url, { margin: 1, width: 176 }).then((u) => live && setSrc(u), () => live && setSrc(''));
    return () => {
      live = false;
    };
  }, [url]);
  if (!url) return null;
  return (
    <div className="card settings-section">
      <div className="card-pad about-support">
        {src && <img className="about-qr" src={src} alt={t('about.supportQrAlt')} width={176} height={176} />}
        <div className="about-support-text">
          <div className="strong" style={{ fontSize: 16 }}>{t('about.supportTitle')}</div>
          <div className="muted" style={{ marginTop: 4 }}>{t('about.supportText')}</div>
          <a className="about-support-link" href={url} target="_blank" rel="noreferrer"><Send size={16} /> {t('about.supportOpen')}</a>
        </div>
      </div>
    </div>
  );
}

// One way to reach us: the whole tile opens it (mail app, phone, browser); the small button copies the text.
function ContactTile({ icon: Icon, label, value, href, onCopy }) {
  return (
    <div className="about-tile">
      <a className="about-tile-main" href={href} target="_blank" rel="noreferrer">
        <span className="about-tile-icon"><Icon size={18} /></span>
        <span className="about-tile-text">
          <span className="muted small">{label}</span>
          <span className="strong">{value}</span>
        </span>
      </a>
      {onCopy && <Button variant="ghost" size="sm" icon={Copy} onClick={onCopy} title={label} aria-label={label} />}
    </div>
  );
}

export function AboutSettings({ appState }) {
  const t = useT();
  const toast = useToast();
  const version = appState?.version || '';
  const copy = (text, msg) => navigator.clipboard?.writeText(text).then(() => toast.success(msg), () => {});
  // What support needs to know first, ready to paste into an email or chat.
  const details = [
    `FC Manager ${version}`,
    appState?.config?.mode === 'host' ? t('about.pcMain') : t('about.pcSecondary'),
  ].join(' · ');

  return (
    <>
      <style>{`
        .about-hero { position: relative; overflow: hidden; }
        .about-hero::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 4px; background: ${BRAND_RED}; }
        .about-hero-body { display: flex; align-items: center; gap: 20px; padding: 26px 24px 24px; }
        .about-hero img { width: 76px; height: 76px; flex: none; filter: drop-shadow(0 4px 10px rgba(223,39,51,.25)); }
        .about-name { font-size: 22px; font-weight: 700; letter-spacing: .2px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
        .about-version { font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--border); color: var(--text-2); }
        .about-by { margin-top: 6px; color: var(--text-2); }
        .about-by b { color: ${BRAND_RED}; font-weight: 700; }
        .about-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; margin-top: 14px; }
        .about-tile { display: flex; align-items: center; gap: 4px; padding-right: 6px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface-2); transition: border-color .15s, background .15s; }
        .about-tile:hover { border-color: var(--border-strong); background: var(--surface-hover); }
        .about-tile-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 12px 6px 12px 14px; color: var(--text); text-decoration: none; }
        .about-tile-icon { width: 36px; height: 36px; flex: none; border-radius: 50%; display: grid; place-items: center; color: ${BRAND_RED}; background: rgba(223,39,51,.1); }
        .about-tile-text { display: flex; flex-direction: column; min-width: 0; }
        .about-tile-text .strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .about-support { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; }
        .about-qr { flex: none; background: #fff; padding: 8px; border-radius: 12px; box-sizing: content-box; }
        .about-support-text { flex: 1; min-width: 220px; }
        .about-support-link { display: inline-flex; align-items: center; gap: 8px; margin-top: 14px; padding: 8px 14px; border-radius: var(--radius); background: ${BRAND_RED}; color: #fff; font-weight: 600; text-decoration: none; }
        .about-support-link:hover { filter: brightness(1.08); }
        .about-foot { text-align: center; margin: 18px 0 4px; }
      `}</style>

      <div className="card settings-section about-hero">
        <div className="about-hero-body">
          <img src={cortixLogo} alt="CortixSoft" />
          <div>
            <div className="about-name">
              FC Manager
              {version && <span className="about-version">{t('about.version', { v: version })}</span>}
            </div>
            <div className="about-by">{t('about.tagline')}</div>
            <div className="about-by small">{t('about.madeBy')} <b>CortixSoft</b></div>
          </div>
        </div>
      </div>

      <div className="card settings-section">
        <div className="card-pad">
          <div className="strong" style={{ fontSize: 16 }}>{t('about.helpTitle')}</div>
          <div className="muted" style={{ marginTop: 4 }}>{t('about.helpText')}</div>
          <div className="about-tiles">
            <ContactTile icon={Mail} label={t('about.email')} value={CONTACT.email} href={`mailto:${CONTACT.email}`}
              onCopy={() => copy(CONTACT.email, t('about.copied'))} />
            <ContactTile icon={Phone} label={t('about.phone')} value={CONTACT.phone} href={`tel:${CONTACT.phoneTel}`}
              onCopy={() => copy(CONTACT.phone, t('about.copied'))} />
            {CONTACT.website && (
              <ContactTile icon={Globe} label={t('about.web')} value={CONTACT.website.replace(/^https?:\/\//, '').replace(/\/$/, '')} href={CONTACT.website} />
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
            <Button size="sm" icon={ClipboardCheck} onClick={() => copy(details, t('about.detailsCopied'))}>{t('about.copyDetails')}</Button>
            <span className="muted small">{details}</span>
          </div>
        </div>
      </div>

      <SupportCard t={t} />

      <div className="muted small about-foot">{t('about.rights')}</div>
    </>
  );
}
