import { useSyncExternalStore } from "react";

/**
 * Estado que pertence a este aparelho e não deve viajar no backup
 * (ex.: quando foi o último backup feito daqui).
 */
const LAST_BACKUP = "gym:last-backup";
const subs = new Set<() => void>();

export const getLastBackup = () => Number(localStorage.getItem(LAST_BACKUP)) || 0;

export function markBackup(at = Date.now()) {
  localStorage.setItem(LAST_BACKUP, String(at));
  subs.forEach((f) => f());
}

export const useLastBackup = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    getLastBackup,
  );
