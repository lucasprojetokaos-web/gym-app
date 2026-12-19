const pad = (n: number) => String(n).padStart(2, "0");

/** Data de calendário local (YYYY-MM-DD), nunca UTC: treino às 23h fica no dia certo. */
export function toYmd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const todayYmd = () => toYmd(new Date());

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(ymd: string, days: number): string {
  const d = parseYmd(ymd);
  d.setDate(d.getDate() + days);
  return toYmd(d);
}

/** Semana de segunda a domingo que contém a data. */
export function weekRange(anchor: string): { start: string; end: string } {
  const d = parseYmd(anchor);
  const dow = (d.getDay() + 6) % 7;
  const start = addDays(anchor, -dow);
  return { start, end: addDays(start, 6) };
}

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "seg 15 dez" (ano só quando diferente do atual). */
export function fmtDate(ymd: string, withWeekday = true): string {
  const d = parseYmd(ymd);
  const year = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${withWeekday ? WEEKDAYS[d.getDay()] + " " : ""}${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
}

export const fmtShort = (ymd: string) => {
  const d = parseYmd(ymd);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};

/** Diferença em dias de calendário (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / 86_400_000);
}

export function fmtDuration(secs: number): string {
  const s = Math.max(0, Math.round(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
}

/** "1h05" / "42 min" para resumos. */
export function fmtMinutes(secs: number): string {
  const m = Math.round(secs / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h${pad(m % 60)}` : `${m} min`;
}

/** Duração curta de descanso: "45s", "1:30". */
export const fmtRest = (secs: number) => (secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}:${pad(secs % 60)}`);
