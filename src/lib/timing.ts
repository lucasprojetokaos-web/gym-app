export interface TimedExercise { id: string; name: string; started_at: string | null; ended_at: string | null }
export interface TimedSet { exercise_id: string; rest_seconds: number | null }

export interface TimingSummary {
  total: number;
  perExercise: { id: string; name: string; secs: number; rest: number }[];
  exerciseTotal: number;
  rest: number;
  idle: number;
}

const ms = (s: string) => new Date(s).getTime();

export function intervalSecs(start: string | null, end: string | null, now: number): number {
  if (!start) return 0;
  const e = end ? ms(end) : now;
  return Math.max(0, Math.round((e - ms(start)) / 1000));
}

export function computeTiming(
  session: { started_at: string | null; ended_at: string | null },
  exercises: TimedExercise[],
  sets: TimedSet[],
  now: number = Date.now(),
): TimingSummary {
  const total = intervalSecs(session.started_at, session.ended_at, now);
  const perExercise = exercises.map((ex) => ({
    id: ex.id,
    name: ex.name,
    secs: intervalSecs(ex.started_at, ex.ended_at, now),
    rest: sets.filter((s) => s.exercise_id === ex.id).reduce((a, s) => a + (s.rest_seconds ?? 0), 0),
  }));
  const exerciseTotal = perExercise.reduce((a, e) => a + e.secs, 0);
  const rest = perExercise.reduce((a, e) => a + e.rest, 0);
  return { total, perExercise, exerciseTotal, rest, idle: Math.max(0, total - exerciseTotal) };
}

export function fmtDuration(secs: number): string {
  const s = Math.max(0, Math.round(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
}
