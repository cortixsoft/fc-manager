// Telegram support bot link (BL-35). Pure, so it can be tested without React.
const BOT_NAME = /^[A-Za-z][A-Za-z0-9_]{3,31}bot$/i;

// https://t.me/<username> for a valid bot username, otherwise null (the card is then hidden).
export function supportBotUrl(username) {
  const name = typeof username === 'string' ? username.trim() : '';
  return BOT_NAME.test(name) ? `https://t.me/${name}` : null;
}
