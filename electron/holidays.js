// Holidays → the share of the monthly fee each month costs. The logic lives in feeShares.mjs (shared with the
// browser reports); this file keeps the CommonJS names the main process uses.
const { feeShares, freeHalves, parseHolidays } = require('./feeShares.mjs');

module.exports = { feeShares, freeHalves, parseHolidays };
