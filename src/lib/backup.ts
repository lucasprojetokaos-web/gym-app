import { DATA_TABLES, db, nameKey, type DataTable } from "./db";
import { asMuscleGroup, parseSecondaries, suggestMuscleGroup } from "./muscles";
import type {
  CatalogEntry,
  Exercise,
  PinnedNote,
  Session,
  SetKind,
  Template,
  TemplateExercise,
  TemplateSet,
  WorkSet,
} from "./types";

export const BACKUP_APP = "gym-logbook";
export const BACKUP_VERSION = 1;

export type BackupData = { [K in DataTable]: unknown[] };
export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  data: BackupData;
}

export async function exportBackup(): Promise<Backup> {
  const data = {} as BackupData;
  await db.transaction("r", DATA_TABLES.map((t) => db[t]), async () => {
    for (const t of DATA_TABLES) data[t] = await db[t].toArray();
  });
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data };
}

export const backupFileName = (d = new Date()) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `gym-logbook-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
};

export interface ImportSummary {
  sessions: number;
  sets: number;
  templates: number;
  source: "backup" | "lovable";
}

/**
 * Importa um backup deste app ou dados do app antigo (Lovable/Supabase).
 * "replace" apaga tudo antes; "merge" junta, atualizando registros com o mesmo id.
 */
export async function importBackup(raw: unknown, mode: "replace" | "merge"): Promise<ImportSummary> {
  const { data, source } = normalize(raw);
  await db.transaction("rw", DATA_TABLES.map((t) => db[t]), async () => {
    if (mode === "replace") for (const t of DATA_TABLES) await db[t].clear();
    for (const t of DATA_TABLES) {
      const rows = data[t] ?? [];
      // @ts-expect-error tabelas heterogêneas: cada lista já está no formato da sua tabela
      if (rows.length) await db[t].bulkPut(rows);
    }
  });
  return { sessions: data.sessions.length, sets: data.sets.length, templates: data.templates.length, source };
}

export function normalize(raw: unknown): { data: BackupData; source: ImportSummary["source"] } {
  if (isObj(raw) && raw.app === BACKUP_APP && isObj(raw.data)) {
    if (typeof raw.version === "number" && raw.version > BACKUP_VERSION) {
      throw new Error("Backup de uma versão mais nova do app. Atualize o app antes de restaurar.");
    }
    const data = {} as BackupData;
    for (const t of DATA_TABLES) {
      const rows = (raw.data as Record<string, unknown>)[t];
      data[t] = Array.isArray(rows) ? rows : [];
    }
    if (!data.sessions.every((s) => isObj(s) && typeof s.id === "string" && typeof s.date === "string")) {
      throw new Error("Arquivo de backup corrompido (sessões inválidas).");
    }
    const catalog = new Map((data.catalog as CatalogEntry[]).map((c) => [c.key, c]));
    addMissingCatalog(catalog, data.exercises as Exercise[]);
    data.catalog = [...catalog.values()];
    return { data, source: "backup" };
  }
  if (isObj(raw) && Array.isArray(raw.workout_sessions)) return { data: fromLovableTables(raw), source: "lovable" };
  if (Array.isArray(raw) && raw.every((s) => isObj(s) && "date" in s && Array.isArray(s.exercises))) {
    return { data: fromLovableNested(raw), source: "lovable" };
  }
  throw new Error("Arquivo não reconhecido: use um backup deste app ou o export do app antigo.");
}

// ---------- formato antigo (Lovable / Supabase) ----------

type Row = Record<string, any>;
const isObj = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const ts = (v: unknown): number | null => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : null;
};
const num = (v: unknown): number | null => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const kindOf = (v: unknown): SetKind => (v === "warmup" || v === "prep" || v === "pap" ? v : "valid");

/** status antigo (normal/failure/rir) + rir → campo único de RIR (0 = falha). */
const rirOf = (status: unknown, rir: unknown): number | null =>
  status === "failure" ? 0 : status === "rir" ? num(rir) : null;

function legacySession(s: Row): Session {
  const created = ts(s.created_at) ?? Date.now();
  return {
    id: String(s.id),
    date: String(s.date).slice(0, 10),
    note: s.note ?? "",
    improvement: s.improvement_note ?? "",
    templateId: s.template_id ?? null,
    createdAt: created,
    startedAt: ts(s.started_at),
    endedAt: ts(s.ended_at),
  };
}

function legacyExercise(e: Row, sessionId: string): Exercise {
  return {
    id: String(e.id),
    sessionId,
    name: String(e.name ?? "").trim(),
    nameKey: nameKey(String(e.name ?? "")),
    note: e.note ?? "",
    position: num(e.position) ?? 0,
    repMin: null,
    repMax: null,
    createdAt: ts(e.created_at) ?? Date.now(),
  };
}

function legacySet(s: Row, exerciseId: string, sessionId: string): WorkSet {
  const reps = num(s.reps);
  // No app antigo não existia "concluir" no início: série com reps registradas conta como feita.
  const completedAt = ts(s.completed_at) ?? (reps && reps > 0 ? ts(s.created_at) ?? Date.now() : null);
  return {
    id: String(s.id),
    exerciseId,
    sessionId,
    position: num(s.position) ?? 0,
    weight: num(s.weight),
    reps,
    kind: kindOf(s.set_kind),
    rir: rirOf(s.status, s.rir),
    note: s.note ?? "",
    completedAt,
    restSeconds: num(s.rest_seconds),
    createdAt: ts(s.created_at) ?? Date.now(),
  };
}

/** Dump das tabelas do banco antigo: { workout_sessions: [...], exercises: [...], ... }. */
export function fromLovableTables(raw: Row): BackupData {
  const arr = (k: string): Row[] => (Array.isArray(raw[k]) ? raw[k] : []);
  const sessions = arr("workout_sessions").map(legacySession);
  const exercises = arr("exercises").map((e) => legacyExercise(e, String(e.session_id)));
  const exSession = new Map(exercises.map((e) => [e.id, e.sessionId]));
  const sets = arr("exercise_sets")
    .filter((s) => exSession.has(String(s.exercise_id)))
    .map((s) => legacySet(s, String(s.exercise_id), exSession.get(String(s.exercise_id))!));

  const catalog = new Map<string, CatalogEntry>();
  for (const n of arr("exercise_names")) {
    const key = nameKey(String(n.name ?? ""));
    if (!key) continue;
    catalog.set(key, {
      key,
      name: String(n.name).trim(),
      group: asMuscleGroup(n.muscle_group),
      secondaries: parseSecondaries(n.secondaries, n.secondary_group, n.secondary_factor),
      archived: !!n.archived,
    });
  }
  addMissingCatalog(catalog, exercises);

  const templates: Template[] = arr("workout_templates").map((t) => ({
    id: String(t.id),
    name: String(t.name ?? "plano"),
    position: num(t.position) ?? 0,
    createdAt: ts(t.created_at) ?? Date.now(),
  }));
  const templateExercises: TemplateExercise[] = arr("template_exercises").map((t) => ({
    id: String(t.id),
    templateId: String(t.template_id),
    name: String(t.name ?? "").trim(),
    note: t.note ?? "",
    position: num(t.position) ?? 0,
    repMin: null,
    repMax: null,
  }));
  const templateSets: TemplateSet[] = arr("template_sets").map((t) => ({
    id: String(t.id),
    templateExerciseId: String(t.template_exercise_id),
    position: num(t.position) ?? 0,
    weight: num(t.weight),
    reps: num(t.reps),
    kind: kindOf(t.set_kind),
  }));
  const pinned: PinnedNote[] = arr("pinned_notes").map((p) => ({
    id: String(p.id),
    scope: p.scope === "template" ? "template" : "exercise",
    target: p.scope === "template" ? String(p.target) : nameKey(String(p.target)),
    text: String(p.text ?? ""),
    sourceSessionId: p.source_session_id ?? null,
    active: p.active !== false,
    createdAt: ts(p.created_at) ?? Date.now(),
  }));

  return { sessions, exercises, sets, catalog: [...catalog.values()], templates, templateExercises, templateSets, pinned, settings: [] };
}

/** Export JSON do app antigo (aba histórico): sessões com exercises[].exercise_sets[]. */
export function fromLovableNested(raw: Row[]): BackupData {
  const sessions: Session[] = [];
  const exercises: Exercise[] = [];
  const sets: WorkSet[] = [];
  for (const s of raw) {
    const session = legacySession(s);
    sessions.push(session);
    for (const e of s.exercises as Row[]) {
      const ex = legacyExercise(e, session.id);
      exercises.push(ex);
      for (const st of (e.exercise_sets ?? []) as Row[]) sets.push(legacySet(st, ex.id, session.id));
    }
  }
  const catalog = new Map<string, CatalogEntry>();
  addMissingCatalog(catalog, exercises);
  return { sessions, exercises, sets, catalog: [...catalog.values()], templates: [], templateExercises: [], templateSets: [], pinned: [], settings: [] };
}

function addMissingCatalog(catalog: Map<string, CatalogEntry>, exercises: Exercise[]) {
  for (const e of exercises) {
    if (e.nameKey && !catalog.has(e.nameKey)) {
      catalog.set(e.nameKey, { key: e.nameKey, name: e.name, group: suggestMuscleGroup(e.name), secondaries: [], archived: false });
    }
  }
}

// ---------- arquivo ----------

/** Abre o menu Compartilhar do iOS (Salvar em Arquivos / iCloud Drive) ou baixa o arquivo. */
export async function shareOrDownload(backup: Backup): Promise<"shared" | "downloaded" | "cancelled"> {
  const name = backupFileName();
  const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
  const file = new File([blob], name, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
