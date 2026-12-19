import type { Exercise, Session, WorkSet } from "./types";

/** "1 série feita" · "3 séries feitas" */
export const fmtDoneSets = (n: number) => (n === 1 ? "1 série feita" : `${n} séries feitas`);

/** Formata carga: 62,5 · 60 · 1,25 */
export function fmtKg(n: number | null | undefined): string {
  if (n == null) return "–";
  return String(Math.round(n * 100) / 100).replace(".", ",");
}

/** Série que conta: válida, concluída e com repetições. */
export const isWork = (s: WorkSet) => s.kind === "valid" && s.completedAt != null && (s.reps ?? 0) > 0;

/**
 * 1RM estimado (Epley). Só usa séries de até 12 reps, onde a fórmula é confiável;
 * retorna null fora disso.
 */
export function e1rm(weight: number | null, reps: number | null): number | null {
  if (!weight || !reps || weight <= 0 || reps <= 0 || reps > 12) return null;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

const load = (s: WorkSet) => (s.weight ?? 0) * (s.reps ?? 0);

/** Melhor série: maior e1RM; empate ou sem e1RM → maior carga × reps. */
export function bestSet(sets: WorkSet[]): WorkSet | null {
  let best: WorkSet | null = null;
  for (const s of sets) {
    if (!best) { best = s; continue; }
    const a = e1rm(s.weight, s.reps) ?? -1;
    const b = e1rm(best.weight, best.reps) ?? -1;
    if (a > b || (a === b && load(s) > load(best))) best = s;
  }
  return best;
}

export interface ExerciseStats {
  sets: WorkSet[];
  best: WorkSet | null;
  e1rm: number | null;
  maxWeight: number;
  tonnage: number;
}

export function statsOf(sets: WorkSet[]): ExerciseStats {
  const work = sets.filter(isWork);
  const best = bestSet(work);
  return {
    sets: work,
    best,
    e1rm: work.reduce<number | null>((m, s) => {
      const v = e1rm(s.weight, s.reps);
      return v != null && (m == null || v > m) ? v : m;
    }, null),
    maxWeight: work.reduce((m, s) => Math.max(m, s.weight ?? 0), 0),
    tonnage: work.reduce((t, s) => t + load(s), 0),
  };
}

export interface HistoryPoint extends ExerciseStats {
  sessionId: string;
  exerciseId: string;
  date: string;
  createdAt: number;
}

export const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

/** Ordem cronológica das sessões: data e, no mesmo dia, criação. */
export const sessionOrder = (a: { date: string; createdAt: number }, b: { date: string; createdAt: number }) =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt;

/**
 * Histórico de todos os exercícios, por nome, numa única passada:
 * do mais antigo ao mais recente, só sessões com séries que contam.
 */
export function exerciseHistories(
  sessions: Session[],
  exercises: Exercise[],
  setsByExercise: Map<string, WorkSet[]>,
): Map<string, HistoryPoint[]> {
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const out = new Map<string, HistoryPoint[]>();
  for (const ex of exercises) {
    const session = sessionById.get(ex.sessionId);
    if (!session) continue;
    const stats = statsOf(setsByExercise.get(ex.id) ?? []);
    if (stats.sets.length === 0) continue;
    const point = { ...stats, sessionId: session.id, exerciseId: ex.id, date: session.date, createdAt: session.createdAt };
    const list = out.get(ex.nameKey);
    if (list) list.push(point);
    else out.set(ex.nameKey, [point]);
  }
  for (const list of out.values()) list.sort(sessionOrder);
  return out;
}

export type PrKind = "e1rm" | "weight";

/**
 * Recordes da sessão atual frente ao histórico anterior: a série de maior e1RM
 * e a de maior carga, se superarem tudo o que veio antes.
 */
export function findPRs(
  current: WorkSet[],
  previous: { e1rm: number | null; maxWeight: number } | null,
): Map<string, PrKind[]> {
  const out = new Map<string, PrKind[]>();
  const work = current.filter(isWork);
  if (!previous || work.length === 0) return out;
  const add = (id: string, k: PrKind) => out.set(id, [...(out.get(id) ?? []), k]);
  const best = bestSet(work);
  const bestE = best ? e1rm(best.weight, best.reps) : null;
  if (best && bestE != null && bestE > (previous.e1rm ?? 0)) add(best.id, "e1rm");
  const heaviest = work.reduce<WorkSet | null>((m, s) => (!m || (s.weight ?? 0) > (m.weight ?? 0) ? s : m), null);
  if (heaviest && (heaviest.weight ?? 0) > previous.maxWeight && previous.maxWeight > 0) add(heaviest.id, "weight");
  return out;
}

/** Melhor marca anterior a uma sessão (para detectar recordes). */
export function priorBest(history: HistoryPoint[], before: { date: string; createdAt: number }) {
  const prior = history.filter((p) => sessionOrder(p, before) < 0);
  if (prior.length === 0) return null;
  return {
    e1rm: prior.reduce<number | null>((m, p) => (p.e1rm != null && (m == null || p.e1rm > m) ? p.e1rm : m), null),
    maxWeight: prior.reduce((m, p) => Math.max(m, p.maxWeight), 0),
  };
}

export interface Suggestion {
  weight: number;
  reps: number;
  reason: string;
}

/**
 * Dupla progressão: quando todas as séries na carga de trabalho chegam ao topo
 * da faixa, sobe a carga e volta ao início da faixa; senão, mesma carga e +1 rep.
 */
export function suggestNext(
  lastWork: WorkSet[],
  repMin: number | null,
  repMax: number | null,
  step: number,
): Suggestion | null {
  const work = lastWork.filter(isWork);
  if (!repMax || work.length === 0) return null;
  const top = Math.max(...work.map((s) => s.weight ?? 0));
  if (top <= 0) return null;
  const atTop = work.filter((s) => (s.weight ?? 0) === top);
  const minReps = Math.min(...atTop.map((s) => s.reps ?? 0));
  if (minReps >= repMax) {
    return { weight: Math.round((top + step) * 100) / 100, reps: repMin ?? repMax, reason: `todas as séries bateram ${repMax} reps` };
  }
  return { weight: top, reps: Math.min(minReps + 1, repMax), reason: `busque ${repMax} reps antes de subir a carga` };
}

export interface Timing {
  start: number | null;
  end: number | null;
  total: number;
  perExercise: Map<string, number>;
  restByExercise: Map<string, number>;
  rest: number;
}

/**
 * Tempos calculados a partir dos horários de conclusão das séries: cada série
 * "ocupa" o intervalo desde a conclusão anterior. Não depende de botões manuais.
 */
export function computeTiming(session: Pick<Session, "startedAt" | "endedAt">, sets: WorkSet[], now = Date.now()): Timing {
  const done = sets.filter((s) => s.completedAt != null).sort((a, b) => a.completedAt! - b.completedAt!);
  const perExercise = new Map<string, number>();
  const restByExercise = new Map<string, number>();
  const start = session.startedAt ?? done[0]?.completedAt ?? null;
  let prev = start;
  for (const s of done) {
    const slot = prev == null ? 0 : Math.max(0, s.completedAt! - prev) / 1000;
    perExercise.set(s.exerciseId, (perExercise.get(s.exerciseId) ?? 0) + slot);
    restByExercise.set(s.exerciseId, (restByExercise.get(s.exerciseId) ?? 0) + (s.restSeconds ?? 0));
    prev = s.completedAt!;
  }
  const end = session.endedAt ?? (start == null ? null : now);
  const total = start != null && end != null ? Math.max(0, (end - start) / 1000) : 0;
  const rest = [...restByExercise.values()].reduce((a, b) => a + b, 0);
  return { start, end, total, perExercise, restByExercise, rest };
}

/** Agrupa séries por exercício, ordenadas pela posição. */
export function groupSets(sets: WorkSet[]): Map<string, WorkSet[]> {
  const map = new Map<string, WorkSet[]>();
  for (const s of sets) {
    const list = map.get(s.exerciseId);
    if (list) list.push(s);
    else map.set(s.exerciseId, [s]);
  }
  for (const list of map.values()) list.sort(byPosition);
  return map;
}
