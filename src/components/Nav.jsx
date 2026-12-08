import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n';
import { isConfirmOpen, useConfirm } from './ui';
import { NavCtx, leaveBridge } from './navContext';
import { createHistory, samePlace } from '../navHistory.mjs';
import { createKeptRegistry } from '../keptRegistry.mjs';
import { pickAnchor, restoreReady, restoreTop } from '../scrollKeep.mjs';
import { placeToRoute, routeToPlace, toRoute, usableFor } from '../navRoute.mjs';

export { useModalBack } from './navContext';

export const useNav = () => useContext(NavCtx);

const RESTORE_MS = 2000;

const rowsOf = (el) => {
  const base = el.getBoundingClientRect().top - el.scrollTop;
  return [...el.querySelectorAll('[data-row-id]')].map((r) => {
    const box = r.getBoundingClientRect();
    return { id: r.dataset.rowId, top: box.top - base, height: box.height };
  });
};

// { name: { anchor, raw } } for every scroll container on screen; called before the page unmounts.
function snapshotScroll() {
  const out = {};
  for (const el of document.querySelectorAll('[data-keep-scroll]')) {
    out[el.dataset.keepScroll] = { anchor: pickAnchor(rowsOf(el), el.scrollTop), raw: el.scrollTop };
  }
  return out;
}

// Re-applies a snapshot once the page has rendered and loaded enough rows; returns a cancel function.
// Stops at once when the user scrolls (wheel/touch/keys/pointer) so we never fight them.
function restoreScroll(saved) {
  const pending = new Map(Object.entries(saved || {}));
  if (!pending.size) return () => {};
  const started = performance.now();
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const ev of USER_SCROLL) window.removeEventListener(ev, stop, true);
  };
  for (const ev of USER_SCROLL) window.addEventListener(ev, stop, true);
  const tick = () => {
    const timedOut = performance.now() - started > RESTORE_MS;
    for (const [name, s] of [...pending]) {
      const el = document.querySelector(`[data-keep-scroll="${name}"]`);
      if (!el) continue;
      const rows = rowsOf(el);
      const ready = restoreReady({
        anchor: s.anchor,
        anchorRowFound: s.anchor && rows.some((r) => r.id === s.anchor.id),
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        raw: s.raw,
        elapsed: performance.now() - started,
      });
      if (!ready) continue;
      el.scrollTop = restoreTop(s.anchor, rows, s.raw);
      pending.delete(name);
    }
    if (!pending.size || timedOut) return stop();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return stop;
}
const USER_SCROLL = ['wheel', 'touchstart', 'keydown', 'pointerdown'];

// Holds the current place, the Back history, the kept-state registry, open modals and leave guards.
// allowedPages: page ids this user may open (a history entry for another page is skipped by Back).
// It is mounted inside the sign-in gate, so login / logout / switch user remount it: a fresh history on `students`.
export function NavProvider({ allowedPages, children }) {
  const t = useT();
  const confirm = useConfirm();
  const history = useRef(null);
  const registry = useRef(null);
  if (!history.current) history.current = createHistory({ max: 50 });
  if (!registry.current) registry.current = createKeptRegistry();

  const [route, setRoute] = useState({ page: 'students' });
  const routeRef = useRef(route);
  const [arrivedByBack, setArrivedByBack] = useState(false);
  const [canBack, setCanBack] = useState(false);
  const modals = useRef([]);
  const closingModals = useRef(false);
  const guards = useRef(new Set());
  const allowedRef = useRef(allowedPages);
  allowedRef.current = allowedPages;
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;
  const tRef = useRef(t);
  tRef.current = t;

  const cancelRestore = useRef(() => {});
  useEffect(() => () => cancelRestore.current(), []);
  // Set by back(); consumed once the new route has committed, so the loop never reads the old page's DOM
  // (the .page container itself stays mounted across pages).
  const pendingScroll = useRef(null);
  useEffect(() => {
    const saved = pendingScroll.current;
    pendingScroll.current = null;
    if (saved) cancelRestore.current = restoreScroll(saved);
  }, [route]);

  // Changes on every show() (nav, Back, reset, even to the page already open), so the page remounts
  // and its useKept/useState initials are read again.
  const [placeKey, setPlaceKey] = useState(0);
  const show = (r, byBack) => {
    routeRef.current = r;
    setRoute(r);
    setPlaceKey((k) => k + 1);
    setArrivedByBack(byBack);
    setCanBack(history.current.canBack());
  };

  // Restoring ends once the new page has mounted (its useKept initial values were read while rendering).
  useEffect(() => {
    registry.current.setRestoring(null);
  }, [route]);

  const registerModal = useCallback((close) => {
    modals.current.push(close);
    return () => {
      modals.current = modals.current.filter((c) => c !== close);
    };
  }, []);

  const registerGuard = useCallback((getText) => {
    guards.current.add(getText);
    return () => guards.current.delete(getText);
  }, []);

  // Runs `go` at once when nothing is unsaved (keeps it synchronous), else after the user agrees to lose it.
  const guarded = (go) => {
    // A modal's own close handler runs while we close modals after the user already agreed: don't ask twice.
    if (closingModals.current) return go();
    let text = null;
    for (const g of guards.current) text = text || g();
    if (!text) return go();
    return confirmRef.current({ text: tRef.current(text), confirmLabel: tRef.current('sheet.discard') }).then((ok) => ok && go());
  };

  const closeModals = () => {
    closingModals.current = true;
    try {
      for (const close of [...modals.current].reverse()) close();
    } finally {
      closingModals.current = false;
    }
  };

  const nav = (page, params = {}) => {
    const target = toRoute(page, params);
    if (samePlace(routeToPlace(routeRef.current), routeToPlace(target))) return;
    guarded(() => {
      // Collected before the modals close, so their pages' state is still what the user saw.
      const entry = { ...routeToPlace(routeRef.current), kept: registry.current.collect(), scroll: snapshotScroll() };
      cancelRestore.current();
      pendingScroll.current = null;
      closeModals();
      history.current.push(entry);
      registry.current.setRestoring(null);
      show(target, false);
    });
  };

  const back = () => {
    if (modals.current.length) return modals.current[modals.current.length - 1]();
    if (!history.current.canBack()) return;
    guarded(() => {
      const entry = history.current.back(usableFor(allowedRef.current));
      if (!entry) return setCanBack(false);
      cancelRestore.current();
      registry.current.setRestoring(entry.kept);
      pendingScroll.current = entry.scroll;
      show(placeToRoute(entry), true);
    });
  };

  // A side-menu click: a fresh start, nothing restored (even when it is the item already open).
  const reset = (page = 'students') => {
    guarded(() => {
      cancelRestore.current();
      pendingScroll.current = null;
      closeModals();
      history.current.reset();
      registry.current.setRestoring(null);
      show(toRoute(page), false);
    });
  };

  // Sign out / switch user ask first when something is unsaved; the gate remounts us on the sign-in screen.
  const guardLeave = (go) => guarded(go);

  // For the window-× sign-out, which the gate handles above us.
  useEffect(() => {
    leaveBridge.dirty = () => [...guards.current].some((g) => g());
    leaveBridge.ask = () =>
      new Promise((resolve) => {
        const r = guarded(() => resolve(true));
        if (r && r.then) r.then((ok) => ok || resolve(false));
      });
    return () => {
      leaveBridge.dirty = () => false;
      leaveBridge.ask = async () => true;
    };
  }, []);

  // The listeners must call the newest closures: keep them in a ref, register once.
  const latest = useRef({});
  latest.current = { back };
  useEffect(() => {
    const onMouseDown = (e) => e.button === 3 && e.preventDefault();
    const onMouseUp = (e) => {
      if (e.button !== 3) return;
      e.preventDefault();
      if (!isConfirmOpen()) latest.current.back();
    };
    const onKey = (e) => {
      if (!(e.altKey && e.key === 'ArrowLeft') || e.repeat || e.ctrlKey || e.shiftKey || e.metaKey) return;
      e.preventDefault();
      if (!isConfirmOpen()) latest.current.back();
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const value = {
    route,
    placeKey,
    nav,
    back,
    canBack,
    reset,
    arrivedByBack,
    guardLeave,
    registry: registry.current,
    registerModal,
    registerGuard,
  };
  return <NavCtx.Provider value={value}>{children}</NavCtx.Provider>;
}

// Like useState, but the value is kept with the place in the Back history and restored when Back returns to it.
export function useKept(name, initial) {
  const { registry } = useContext(NavCtx);
  const [value, setValue] = useState(() => registry.initial(name, typeof initial === 'function' ? initial() : initial));
  const latest = useRef(value);
  latest.current = value;
  useEffect(() => registry.register(name, () => latest.current), [registry, name]);
  return [value, setValue];
}

// While `isDirty`, leaving the page (nav, Back, side menu, sign-out) asks first. textKey: a locale key for the question.
export function useLeaveGuard(isDirty, textKey = 'nav.unsavedConfirm') {
  const registerGuard = useContext(NavCtx)?.registerGuard; // none outside the app shell (sign-in gate)
  const latest = useRef({ isDirty, textKey });
  latest.current = { isDirty, textKey };
  useEffect(() => (registerGuard ? registerGuard(() => (latest.current.isDirty ? latest.current.textKey : null)) : undefined), [registerGuard]);
}

// For a modal with a form: guards leaving the page while `dirty`, and returns the close handler for its ×, Escape,
// backdrop, Cancel and Back, which asks first when dirty. Saving should call the plain onClose (nothing to lose then).
export function useDirtyClose(dirty, onClose) {
  useLeaveGuard(dirty);
  const guardLeave = useContext(NavCtx)?.guardLeave;
  return () => (dirty && guardLeave ? guardLeave(onClose) : onClose());
}
