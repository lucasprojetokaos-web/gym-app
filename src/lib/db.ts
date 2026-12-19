import Dexie, { type EntityTable } from "dexie";
import type {
  CatalogEntry,
  Exercise,
  PinnedNote,
  Session,
  Setting,
  Template,
  TemplateExercise,
  TemplateSet,
  WorkSet,
} from "./types";

export class GymDB extends Dexie {
  sessions!: EntityTable<Session, "id">;
  exercises!: EntityTable<Exercise, "id">;
  sets!: EntityTable<WorkSet, "id">;
  catalog!: EntityTable<CatalogEntry, "key">;
  templates!: EntityTable<Template, "id">;
  templateExercises!: EntityTable<TemplateExercise, "id">;
  templateSets!: EntityTable<TemplateSet, "id">;
  pinned!: EntityTable<PinnedNote, "id">;
  settings!: EntityTable<Setting, "key">;

  constructor(name = "gym-logbook") {
    super(name);
    this.version(1).stores({
      sessions: "id, date, createdAt",
      exercises: "id, sessionId, nameKey",
      sets: "id, exerciseId, sessionId",
      catalog: "key",
      templates: "id, position",
      templateExercises: "id, templateId",
      templateSets: "id, templateExerciseId",
      pinned: "id, [scope+target]",
      settings: "key",
    });
    // v2: índice em completedAt (lembrete de backup sem varrer todas as séries).
    this.version(2).stores({ sets: "id, exerciseId, sessionId, completedAt" });
  }
}

export const db = new GymDB();

/** Tabelas com dados do usuário, na ordem usada por backup/restauração. */
export const DATA_TABLES = [
  "sessions",
  "exercises",
  "sets",
  "catalog",
  "templates",
  "templateExercises",
  "templateSets",
  "pinned",
  "settings",
] as const;
export type DataTable = (typeof DATA_TABLES)[number];

export const uid = () => crypto.randomUUID();

/** Nome sem espaços sobrando ("  Supino   reto " → "Supino reto"). */
export const cleanName = (name: string) => name.trim().replace(/\s+/g, " ");
/** Chave do exercício: liga treinos, catálogo e histórico independentemente de maiúsculas. */
export const nameKey = (name: string) => cleanName(name).toLowerCase();

/** Pede ao navegador para não apagar os dados sob pressão de espaço (iOS concede a apps da Tela de Início). */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
