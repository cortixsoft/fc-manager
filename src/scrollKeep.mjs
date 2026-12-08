// Pure scroll-keeping maths. rows: [{ id, top, height }] with `top` relative to the scroll container's content.

// The first row still (partly) visible at viewTop, with how far its top is from the view top.
// An anchor row survives lists that grew or shrank above it, which a raw scrollTop would not.
export function pickAnchor(rows, viewTop) {
  for (const r of rows) {
    if (r.top + r.height > viewTop) return { id: r.id, offset: r.top - viewTop };
  }
  return null;
}

// Where to scroll so the anchor row sits where it was; the raw position when the row is gone.
export function restoreTop(anchor, rows, rawTop) {
  if (!anchor) return rawTop;
  const row = rows.find((r) => r.id === anchor.id);
  return row ? row.top - anchor.offset : rawTop;
}

// May the scroll be applied now? With an anchor, only once its row exists (a tall skeleton must not
// pass), or when time is up (then the raw position is used). Without one, once the content is tall enough.
export function restoreReady({ anchor, anchorRowFound, scrollHeight, clientHeight, raw, elapsed, limit = 2000 }) {
  if (elapsed > limit) return true;
  if (anchor) return !!anchorRowFound;
  return scrollHeight >= raw + clientHeight;
}
