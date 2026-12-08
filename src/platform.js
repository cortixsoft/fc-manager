// The screens talk to the outside through this one object. In the desktop app it is Electron's
// window.fc; the web page installs its own (rpc over the opened extract, read-only, download export).
import { useSyncExternalStore } from 'react';

const electronPlatform = {
  rpc: (method, params) => window.fc.rpc(method, params),
  saveXlsx: (report) => window.fc.saveXlsx(report),
  readOnly: false,
};

let current = electronPlatform;
const listeners = new Set();

export function setPlatform(p) {
  current = p;
  listeners.forEach((l) => l());
}

export const platform = () => current;

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// True on the web page: write buttons are hidden and rows do not navigate.
export const useReadOnly = () => useSyncExternalStore(subscribe, () => !!current.readOnly);
