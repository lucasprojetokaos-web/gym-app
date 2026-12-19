import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db } from "./db";
import { DEFAULT_SETTINGS, getSettings, type Settings } from "./actions";
import { groupSets, sessionOrder } from "./training";
import type { CatalogEntry } from "./types";

export function useSettings(): Settings {
  return useLiveQuery(getSettings, [], DEFAULT_SETTINGS);
}

/** Catálogo indexado pela chave do nome. */
export function useCatalog(): Map<string, CatalogEntry> {
  const rows = useLiveQuery(() => db.catalog.toArray(), [], []);
  return useMemo(() => new Map(rows.map((c) => [c.key, c])), [rows]);
}

/**
 * Todos os treinos com exercícios e séries, para histórico e relatórios.
 * O volume de um uso pessoal (milhares de séries) cabe com folga em memória.
 */
export function useAllData() {
  const data = useLiveQuery(async () => {
    const [sessions, exercises, sets] = await Promise.all([db.sessions.toArray(), db.exercises.toArray(), db.sets.toArray()]);
    return { sessions: sessions.sort(sessionOrder), exercises, sets };
  }, []);
  const setsByExercise = useMemo(() => groupSets(data?.sets ?? []), [data]);
  return data ? { ...data, setsByExercise } : undefined;
}
