// Kept apart from Nav.jsx so ui.jsx (Modal) can use it without importing ui.jsx back.
import { createContext, useContext, useEffect, useRef } from 'react';

export const NavCtx = createContext(null);

// While a Modal is open, Back closes it (the top one first) instead of leaving the page.
export function useModalBack(onClose, active = true) {
  const ctx = useContext(NavCtx);
  const latest = useRef(onClose);
  latest.current = onClose;
  const register = ctx?.registerModal;
  const on = active && !!onClose;
  useEffect(() => (on && register ? register(() => latest.current?.()) : undefined), [register, on]);
}
