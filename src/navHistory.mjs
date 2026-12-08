// App-wide Back history: a capped stack of places (page + params + kept state + scroll).

// Key order and undefined values must not make two equal params look different.
function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) if (v[k] !== undefined) out[k] = canon(v[k]);
    return out;
  }
  return v;
}

export function samePlace(a, b) {
  if (!a || !b || a.page !== b.page) return false;
  return JSON.stringify(canon(a.params || {})) === JSON.stringify(canon(b.params || {}));
}

export function createHistory({ max = 50 } = {}) {
  let stack = [];
  return {
    push(entry) {
      if (stack.length && samePlace(stack[stack.length - 1], entry)) return;
      stack.push(entry);
      if (stack.length > max) stack = stack.slice(stack.length - max);
    },
    // Pops until a still-valid entry (e.g. record not deleted) is found.
    back(isUsable = () => true) {
      while (stack.length) {
        const entry = stack.pop();
        if (isUsable(entry)) return entry;
      }
      return null;
    },
    reset() { stack = []; },
    canBack() { return stack.length > 0; },
    size() { return stack.length; },
  };
}
