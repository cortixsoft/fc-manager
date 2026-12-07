// The ՀԴՄ receipt line of a payment and the ՀԴՄ default settings. Pure (no Node imports) so the browser reports
// can use it; electron/hdm.js re-exports both.

export const DEFAULTS = {
  enabled: false,
  mode: 'test', // 'test' | 'device'
  host: '',
  port: '',
  hdmPassword: '', // «ՀԴՄ գաղտնաբառ» (integration password set on the device)
  dep: '', // «ՀԴՄ բաժին» — department of the simple receipt
  cashier: '', // «ՀԴՄ օպերատոր» — operator ID
  password: '', // «ՀԴՄ օպերատորի գաղտնաբառ» — operator PIN
  devicePos: true, // card payments go through the ՀԴՄ's own POS terminal
  // The receipt line, as on the club's existing receipts: «Ուսումնամարզական ծառայություն», Դաս. 85.51, Ն/Կ 1.7.6, 1 ամիս.
  productName: 'Ուսումնամարզական ծառայություն',
  adgCode: '85.51',
  // Part of a month (the club's closure / holidays, joining mid-month): the full monthly fee × the part of the
  // month («30000.00 × 0.500»), under its own activity code.
  partAdgCode: '85.60',
  productCode: '1.7.6',
  // Championship teams («Առաջնության թիմ» groups) have their own receipt line.
  champProductName: 'Ուսումնամարզական ծառայություն առաջնության թիմ',
  champProductCode: '1.7.7',
  // A service of its own on the receipt (the student's «Ծառայություններ»), e.g. goalkeeper training; the other
  // services use their group's line.
  serviceLines: { 'Դարպասապահ 4': { name: 'Դարպասապահների ամսական 4 մարզում', code: '2005' } },
  unit: 'ամիս',
  methods: ['card'], // payment methods that need a receipt
  testCounter: 0,
};

// The receipt line of a payment: the student's service when it has a line of its own, else the group's
// (championship teams' or the regular one).
export function lineFor(settings, { champ, service } = {}) {
  const own = (settings.serviceLines || DEFAULTS.serviceLines || {})[service];
  const pick =
    own && String(own.name || '').trim() && String(own.code || '').trim()
      ? { name: own.name, code: own.code }
      : champ
        ? { name: settings.champProductName || DEFAULTS.champProductName, code: settings.champProductCode || DEFAULTS.champProductCode }
        : { name: settings.productName || DEFAULTS.productName, code: settings.productCode || DEFAULTS.productCode };
  return { name: String(pick.name).trim().slice(0, 50), code: String(pick.code).trim().slice(0, 50), unit: String(settings.unit || DEFAULTS.unit).slice(0, 50) };
}
