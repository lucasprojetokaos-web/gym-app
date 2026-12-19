import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db } from "./db";
import { DEFAULT_SETTINGS, getSettings, type Settings } from "./actions";
import { groupSets, sessionOrder } from "./training";
import type { CatalogEntry, PinnedNote, WorkSet } from "./types";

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
  const grouped = useMemo(() => {
    const setsBySession = new Map<string, WorkSet[]>();
    for (const s of data?.sets ?? []) {
      const list = setsBySession.get(s.sessionId);
      if (list) list.push(s);
      else setsBySession.set(s.sessionId, [s]);
    }
    return { setsByExercise: groupSets(data?.sets ?? []), setsBySession };
  }, [data]);
  return data ? { ...data, ...grouped } : undefined;
}

/** Lembretes ativos de um exercício (nameKey) ou de um plano (id). */
export function useActivePins(scope: PinnedNote["scope"], target: string | null): PinnedNote[] {
  return useLiveQuery(
    async () => (target ? db.pinned.where("[scope+target]").equals([scope, target]).filter((p) => p.active).toArray() : []),
    [scope, target],
    [],
  );
}

/** Quantas vezes cada exercício (nameKey) aparece nos treinos. */
export function useExerciseUsage(enabled = true): Map<string, number> | undefined {
  return useLiveQuery(async () => {
    if (!enabled) return undefined;
    const uses = new Map<string, number>();
    await db.exercises.each((e) => uses.set(e.nameKey, (uses.get(e.nameKey) ?? 0) + 1));
    return uses;
  }, [enabled]);
}
