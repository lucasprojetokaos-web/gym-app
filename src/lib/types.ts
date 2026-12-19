import type { MuscleGroup, Secondary } from "./muscles";

export type SetKind = "valid" | "warmup" | "prep" | "pap";

export const SET_KINDS: SetKind[] = ["valid", "warmup", "prep", "pap"];
export const SET_KIND_LABEL: Record<SetKind, string> = { valid: "VÁL", warmup: "AQC", prep: "PREP", pap: "PAP" };
export const SET_KIND_FULL: Record<SetKind, string> = {
  valid: "válida",
  warmup: "aquecimento",
  prep: "preparatória",
  pap: "potenciação pós-ativação",
};

/** Datas de calendário são strings YYYY-MM-DD no fuso do aparelho; instantes são epoch ms. */
export interface Session {
  id: string;
  date: string;
  note: string;
  improvement: string;
  templateId: string | null;
  createdAt: number;
  /** Definido na primeira série concluída. */
  startedAt: number | null;
  /** Definido ao finalizar. */
  endedAt: number | null;
}

export interface Exercise {
  id: string;
  sessionId: string;
  name: string;
  /** Nome normalizado (minúsculas, sem espaços extras): liga o exercício ao catálogo e ao histórico. */
  nameKey: string;
  note: string;
  position: number;
  /** Faixa de repetições do plano (dupla progressão). */
  repMin: number | null;
  repMax: number | null;
  createdAt: number;
}

export interface WorkSet {
  id: string;
  exerciseId: string;
  sessionId: string;
  position: number;
  weight: number | null;
  reps: number | null;
  kind: SetKind;
  /** Repetições em reserva: 0 = falha, null = não informado. */
  rir: number | null;
  note: string;
  /** Só séries concluídas contam em volume, histórico, recordes e relatórios. */
  completedAt: number | null;
  restSeconds: number | null;
  createdAt: number;
}

export interface CatalogEntry {
  key: string;
  name: string;
  group: MuscleGroup;
  secondaries: Secondary[];
  archived: boolean;
  /** Último descanso escolhido para este exercício (segundos). */
  restSeconds?: number;
}

export interface Template {
  id: string;
  name: string;
  position: number;
  createdAt: number;
}

export interface TemplateExercise {
  id: string;
  templateId: string;
  name: string;
  note: string;
  position: number;
  repMin: number | null;
  repMax: number | null;
}

export interface TemplateSet {
  id: string;
  templateExerciseId: string;
  position: number;
  weight: number | null;
  reps: number | null;
  kind: SetKind;
}

/** Lembrete que aparece no próximo treino até ser dispensado. */
export interface PinnedNote {
  id: string;
  scope: "exercise" | "template";
  /** nameKey do exercício ou id do plano. */
  target: string;
  text: string;
  sourceSessionId: string | null;
  active: boolean;
  createdAt: number;
}

export interface Setting {
  key: string;
  value: unknown;
}
