// A plain full-page message with up to two buttons; used when no data may be shown (bad file, ended session, waiting).
export default function ErrorScreen({ title, text, tone = 'bad', buttonLabel, onButton, secondaryLabel, onSecondary }) {
  return (
    <div className="wb-center">
      <div className="wb-card">
        {title && <h1 className="wb-title">{title}</h1>}
        <div className={tone === 'bad' ? 'wb-error' : 'wb-sub'} role="alert">{text}</div>
        {buttonLabel && <button type="button" className="btn primary wb-btn" onClick={onButton}>{buttonLabel}</button>}
        {secondaryLabel && <button type="button" className="btn wb-btn" onClick={onSecondary}>{secondaryLabel}</button>}
      </div>
    </div>
  );
}
