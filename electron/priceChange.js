// «Գնացուցակ» price change from a chosen month: decides each student's new monthly fee.
// Pure (no database), so the rule is easy to test.

// Order matters: free and special categories are never touched; a fee above the new price is kept
// (it was set on purpose); only whole 5 % shares of the old price scale with the new price.
function newFeeFor(fee, category, oldPrice, newPrice) {
  if (fee === 0) return { fee: 0, rule: 'free' };
  if (category === 'order') return { fee, rule: 'special' };
  if (fee === oldPrice) return { fee: newPrice, rule: 'price' };
  if (fee > newPrice) return { fee, rule: 'above' };
  if (fee > 0 && fee < oldPrice && (fee * 20) % oldPrice === 0) {
    return { fee: Math.round((fee * newPrice) / oldPrice), rule: 'share' };
  }
  return { fee, rule: 'special' };
}

module.exports = { newFeeFor };
