import { cleanName, db, nameKey, uid } from "./db";
import { todayYmd } from "./dates";
import { suggestMuscleGroup, suggestSecondaryGroup } from "./muscles";
import { byPosition, groupSets, sessionOrder, statsOf } from "./training";
import type { Exercise, PinnedNote, Session, SetKind, Template, TemplateExercise, TemplateSet, WorkSet } from "./types";

const now = () => Date.now();

// ---------- configurações ----------

export const DEFAULT_SETTINGS = {
  restDefault: 120,
  /** Incremento de carga sugerido (kg) para compostos / isolados. */
  stepBig: 2.5,
  stepSmall: 1,
  backupReminderDays: 7,
};
export type Settings = typeof DEFAULT_SETTINGS;

export async function getSettings(): Promise<Settings> {
  const rows = await db.settings.toArray();
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out as Settings;
}

export const setSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => db.settings.put({ key, value });

/** Descanso do exercício (último escolhido) ou o padrão. */
export async function restFor(exerciseKey: string, restDefault: number): Promise<number> {
  return (await db.catalog.get(exerciseKey))?.restSeconds || restDefault;
}
export const rememberRest = (exerciseKey: string, secs: number) => db.catalog.update(exerciseKey, { restSeconds: secs });

// ---------- catálogo ----------

/** Garante que o nome exista no catálogo, com grupo sugerido. Vale para criação e renomeação. */
export async function ensureCatalog(name: string) {
  const key = nameKey(name);
  if (!key) return;
  const existing = await db.catalog.get(key);
  if (existing) {
    if (existing.archived) await db.catalog.update(key, { archived: false });
    return;
  }
  const secondary = suggestSecondaryGroup(name);
  await db.catalog.put({
    key,
    name: cleanName(name),
    group: suggestMuscleGroup(name),
    secondaries: secondary ? [{ group: secondary, factor: 0.5 }] : [],
    archived: false,
  });
}

/**
 * Renomeia um exercício em todo o histórico, planos e lembretes. Se o novo nome já
 * existir, os dois viram um só (a classificação do nome de destino é mantida).
 */
export async function renameEverywhere(oldKey: string, newName: string) {
  const name = cleanName(newName);
  const key = nameKey(name);
  if (!key) return;
  await db.transaction("rw", [db.catalog, db.exercises, db.templateExercises, db.pinned], async () => {
    const old = await db.catalog.get(oldKey);
    const target = await db.catalog.get(key);
    if (oldKey !== key) await db.catalog.delete(oldKey);
    await db.catalog.put(target && oldKey !== key ? target : { ...(old ?? { group: suggestMuscleGroup(name), secondaries: [], archived: false }), key, name });
    await db.exercises.where("nameKey").equals(oldKey).modify({ name, nameKey: key });
    await db.templateExercises.filter((t) => nameKey(t.name) === oldKey).modify({ name });
    await db.pinned.where("[scope+target]").equals(["exercise", oldKey]).modify({ target: key });
  });
}

// ---------- sessões ----------

export async function createSession(templateId: string | null = null): Promise<string> {
  const id = uid();
  await db.transaction("rw", [db.sessions, db.exercises, db.sets, db.templateExercises, db.templateSets, db.catalog], async () => {
    const session: Session = {
      id,
      date: todayYmd(),
      note: "",
      improvement: "",
      templateId,
      createdAt: now(),
      startedAt: null,
      endedAt: null,
    };
    await db.sessions.add(session);
    if (templateId) await applyTemplate(templateId, id);
  });
  return id;
}

/** Copia exercícios e séries-alvo de um plano para a sessão, numa única transação. */
export async function applyTemplate(templateId: string, sessionId: string) {
  await db.transaction("rw", [db.exercises, db.sets, db.templateExercises, db.templateSets, db.catalog, db.sessions], async () => {
    const tExercises = (await db.templateExercises.where("templateId").equals(templateId).toArray()).sort(byPosition);
    let position = await db.exercises.where("sessionId").equals(sessionId).count();
    const session = await db.sessions.get(sessionId);
    if (session && !session.templateId) await db.sessions.update(sessionId, { templateId });
    for (const te of tExercises) {
      const exerciseId = uid();
      await db.exercises.add({
        id: exerciseId,
        sessionId,
        name: te.name,
        nameKey: nameKey(te.name),
        note: te.note,
        position: position++,
        repMin: te.repMin,
        repMax: te.repMax,
        createdAt: now(),
      });
      await ensureCatalog(te.name);
      const tSets = (await db.templateSets.where("templateExerciseId").equals(te.id).toArray()).sort(byPosition);
      await db.sets.bulkAdd(
        tSets.map((ts, i) => newSet(exerciseId, sessionId, i, { weight: ts.weight, reps: ts.reps, kind: ts.kind })),
      );
    }
  });
}

export const updateSession = (id: string, patch: Partial<Session>) => db.sessions.update(id, patch);

export async function finishSession(id: string) {
  await db.sessions.update(id, { endedAt: now() });
}

export const reopenSession = (id: string) => db.sessions.update(id, { endedAt: null });

export interface SessionSnapshot {
  session: Session;
  exercises: Exercise[];
  sets: WorkSet[];
}

export async function deleteSession(id: string): Promise<SessionSnapshot | null> {
  return db.transaction("rw", [db.sessions, db.exercises, db.sets], async () => {
    const session = await db.sessions.get(id);
    if (!session) return null;
    const exercises = await db.exercises.where("sessionId").equals(id).toArray();
    const sets = await db.sets.where("sessionId").equals(id).toArray();
    await db.sets.bulkDelete(sets.map((s) => s.id));
    await db.exercises.bulkDelete(exercises.map((e) => e.id));
    await db.sessions.delete(id);
    return { session, exercises, sets };
  });
}

export async function restoreSession(snap: SessionSnapshot) {
  await db.transaction("rw", [db.sessions, db.exercises, db.sets], async () => {
    await db.sessions.put(snap.session);
    await db.exercises.bulkPut(snap.exercises);
    await db.sets.bulkPut(snap.sets);
  });
}

// ---------- exercícios ----------

export interface ExerciseContext {
  /** Séries concluídas da última vez que o exercício foi feito antes desta sessão. */
  prev: WorkSet[];
  prevDate: string | null;
  /** Melhor marca anterior (para recordes). */
  best: { e1rm: number | null; maxWeight: number } | null;
}

export async function exerciseContext(key: string, before: Pick<Session, "id" | "date" | "createdAt">): Promise<ExerciseContext> {
  // A sessão atual fica de fora da leitura: assim, mudanças nela não refazem esta consulta.
  const exercises = (await db.exercises.where("nameKey").equals(key).toArray()).filter((e) => e.sessionId !== before.id);
  const sessions = new Map((await db.sessions.bulkGet(exercises.map((e) => e.sessionId))).filter(Boolean).map((s) => [s!.id, s!]));
  const prior = exercises
    .filter((e) => sessions.has(e.sessionId) && sessionOrder(sessions.get(e.sessionId)!, before) < 0)
    .sort((a, b) => sessionOrder(sessions.get(b.sessionId)!, sessions.get(a.sessionId)!));
  const bySet = groupSets(await db.sets.where("exerciseId").anyOf(prior.map((e) => e.id)).toArray());
  let prev: WorkSet[] = [];
  let prevDate: string | null = null;
  let bestE1rm: number | null = null;
  let maxWeight = 0;
  let any = false;
  for (const ex of prior) {
    const sets = bySet.get(ex.id) ?? [];
    const done = sets.filter((s) => s.completedAt != null);
    if (!prevDate && done.length > 0) {
      prev = done;
      prevDate = sessions.get(ex.sessionId)!.date;
    }
    const st = statsOf(sets);
    if (st.sets.length === 0) continue;
    any = true;
    if (st.e1rm != null && (bestE1rm == null || st.e1rm > bestE1rm)) bestE1rm = st.e1rm;
    maxWeight = Math.max(maxWeight, st.maxWeight);
  }
  const best = any ? { e1rm: bestE1rm, maxWeight } : null;
  return { prev, prevDate, best };
}

export const previousSets = async (key: string, before: Pick<Session, "id" | "date" | "createdAt">) =>
  (await exerciseContext(key, before)).prev;

export async function addExercise(sessionId: string, name: string): Promise<string> {
  const id = uid();
  await db.transaction("rw", [db.sessions, db.exercises, db.sets, db.catalog], async () => {
    const session = await db.sessions.get(sessionId);
    if (!session) return;
    const position = await db.exercises.where("sessionId").equals(sessionId).count();
    const key = nameKey(name);
    await db.exercises.add({
      id,
      sessionId,
      name: cleanName(name),
      nameKey: key,
      note: "",
      position,
      repMin: null,
      repMax: null,
      createdAt: now(),
    });
    await ensureCatalog(name);
    // Começa com as mesmas séries da última vez (valores prontos para confirmar).
    const prev = await previousSets(key, session);
    const seed = prev.length > 0 ? prev : [null];
    await db.sets.bulkAdd(
      seed.map((p, i) => newSet(id, sessionId, i, p ? { weight: p.weight, reps: p.reps, kind: p.kind } : {})),
    );
  });
  return id;
}

export async function renameExercise(id: string, name: string) {
  const clean = cleanName(name);
  if (!clean) return;
  await db.transaction("rw", [db.exercises, db.catalog], async () => {
    await db.exercises.update(id, { name: clean, nameKey: nameKey(clean) });
    await ensureCatalog(clean);
  });
}

export const updateExercise = (id: string, patch: Partial<Exercise>) => db.exercises.update(id, patch);

export interface ExerciseSnapshot {
  exercise: Exercise;
  sets: WorkSet[];
}

export async function deleteExercise(id: string): Promise<ExerciseSnapshot | null> {
  return db.transaction("rw", [db.exercises, db.sets], async () => {
    const exercise = await db.exercises.get(id);
    if (!exercise) return null;
    const sets = await db.sets.where("exerciseId").equals(id).toArray();
    await db.sets.bulkDelete(sets.map((s) => s.id));
    await db.exercises.delete(id);
    return { exercise, sets };
  });
}

export async function restoreExercise(snap: ExerciseSnapshot) {
  await db.transaction("rw", [db.exercises, db.sets], async () => {
    await db.exercises.put(snap.exercise);
    await db.sets.bulkPut(snap.sets);
  });
}

// ---------- séries ----------

function newSet(
  exerciseId: string,
  sessionId: string,
  position: number,
  v: { weight?: number | null; reps?: number | null; kind?: SetKind },
): WorkSet {
  return {
    id: uid(),
    exerciseId,
    sessionId,
    position,
    weight: v.weight ?? null,
    reps: v.reps ?? null,
    kind: v.kind ?? "valid",
    rir: null,
    note: "",
    completedAt: null,
    restSeconds: null,
    createdAt: now(),
  };
}

/** Nova série copiando a última do exercício (carga, reps e tipo válido). */
export async function addSet(exerciseId: string) {
  const ex = await db.exercises.get(exerciseId);
  if (!ex) return;
  const sets = (await db.sets.where("exerciseId").equals(exerciseId).toArray()).sort(byPosition);
  const last = sets.at(-1);
  await db.sets.add(
    newSet(exerciseId, ex.sessionId, (last?.position ?? -1) + 1, { weight: last?.weight, reps: last?.reps, kind: last && last.kind !== "warmup" ? last.kind : "valid" }),
  );
}

export const updateSet = (id: string, patch: Partial<WorkSet>) => db.sets.update(id, patch);

/**
 * Marca/desmarca a série. Na primeira conclusão do treino, define o início:
 * a criação da sessão, se recente, ou um minuto antes (treino criado com antecedência).
 */
export async function toggleComplete(id: string, fill: Partial<Pick<WorkSet, "weight" | "reps">> = {}): Promise<boolean> {
  return db.transaction("rw", [db.sets, db.sessions], async () => {
    const set = await db.sets.get(id);
    if (!set) return false;
    if (set.completedAt != null) {
      await db.sets.update(id, { completedAt: null, restSeconds: null });
      return false;
    }
    const t = now();
    // Campos vazios são preenchidos com os valores sugeridos (os do placeholder).
    await db.sets.update(id, {
      completedAt: t,
      ...(set.weight == null && fill.weight != null ? { weight: fill.weight } : {}),
      ...(set.reps == null && fill.reps != null ? { reps: fill.reps } : {}),
    });
    const session = await db.sessions.get(set.sessionId);
    if (session && session.startedAt == null) {
      const recent = t - session.createdAt < 20 * 60_000;
      await db.sessions.update(session.id, { startedAt: recent ? session.createdAt : t - 60_000 });
    }
    return true;
  });
}

export async function deleteSet(id: string): Promise<WorkSet | undefined> {
  const set = await db.sets.get(id);
  if (set) await db.sets.delete(id);
  return set;
}

export const restoreSet = (set: WorkSet) => db.sets.put(set);

/** Move a série uma posição para cima/baixo, regravando as posições 0..n-1. */
export async function moveSet(id: string, dir: -1 | 1) {
  await db.transaction("rw", db.sets, async () => {
    const set = await db.sets.get(id);
    if (!set) return;
    const list = (await db.sets.where("exerciseId").equals(set.exerciseId).toArray()).sort(byPosition);
    const i = list.findIndex((s) => s.id === id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await Promise.all(list.map((s, k) => db.sets.update(s.id, { position: k })));
  });
}

export async function reorder(table: "exercises" | "templateExercises", ids: string[]) {
  const t = db[table];
  await db.transaction("rw", t, async () => {
    await Promise.all(ids.map((id, position) => t.update(id, { position })));
  });
}

// ---------- planos ----------

export async function createTemplate(name: string): Promise<string> {
  const id = uid();
  const position = await db.templates.count();
  await db.templates.add({ id, name: name.trim() || "novo plano", position, createdAt: now() });
  return id;
}

/** Salva um treino como plano: exercícios, séries (exceto aquecimento não planejado) e cargas feitas. */
export async function templateFromSession(sessionId: string, name: string): Promise<string> {
  const id = uid();
  await db.transaction("rw", [db.templates, db.templateExercises, db.templateSets, db.exercises, db.sets], async () => {
    await db.templates.add({ id, name: name.trim() || "novo plano", position: await db.templates.count(), createdAt: now() });
    const exercises = (await db.exercises.where("sessionId").equals(sessionId).toArray()).sort(byPosition);
    for (const [i, ex] of exercises.entries()) {
      const teId = uid();
      await db.templateExercises.add({ id: teId, templateId: id, name: ex.name, note: ex.note, position: i, repMin: ex.repMin, repMax: ex.repMax });
      const sets = (await db.sets.where("exerciseId").equals(ex.id).toArray()).sort(byPosition);
      await db.templateSets.bulkAdd(
        sets.map((s, k) => ({ id: uid(), templateExerciseId: teId, position: k, weight: s.weight, reps: s.reps, kind: s.kind })),
      );
    }
  });
  return id;
}

export const updateTemplate = (id: string, patch: Partial<Template>) => db.templates.update(id, patch);

export interface TemplateSnapshot {
  template: Template;
  exercises: TemplateExercise[];
  sets: TemplateSet[];
}

export async function deleteTemplate(id: string): Promise<TemplateSnapshot | null> {
  return db.transaction("rw", [db.templates, db.templateExercises, db.templateSets], async () => {
    const template = await db.templates.get(id);
    if (!template) return null;
    const exercises = await db.templateExercises.where("templateId").equals(id).toArray();
    const sets = await db.templateSets.where("templateExerciseId").anyOf(exercises.map((e) => e.id)).toArray();
    await db.templateSets.bulkDelete(sets.map((s) => s.id));
    await db.templateExercises.bulkDelete(exercises.map((e) => e.id));
    await db.templates.delete(id);
    return { template, exercises, sets };
  });
}

export async function restoreTemplate(snap: TemplateSnapshot) {
  await db.transaction("rw", [db.templates, db.templateExercises, db.templateSets], async () => {
    await db.templates.put(snap.template);
    await db.templateExercises.bulkPut(snap.exercises);
    await db.templateSets.bulkPut(snap.sets);
  });
}

export async function addTemplateExercise(templateId: string, name: string) {
  const id = uid();
  await db.transaction("rw", [db.templateExercises, db.templateSets, db.catalog], async () => {
    const position = await db.templateExercises.where("templateId").equals(templateId).count();
    await db.templateExercises.add({ id, templateId, name: cleanName(name), note: "", position, repMin: 8, repMax: 12 });
    await db.templateSets.bulkAdd([0, 1, 2].map((i) => ({ id: uid(), templateExerciseId: id, position: i, weight: null, reps: 10, kind: "valid" as SetKind })));
    await ensureCatalog(name);
  });
  return id;
}

export async function updateTemplateExercise(id: string, patch: Partial<TemplateExercise>) {
  await db.templateExercises.update(id, patch);
  if (patch.name) await ensureCatalog(patch.name);
}

export async function deleteTemplateExercise(id: string) {
  await db.transaction("rw", [db.templateExercises, db.templateSets], async () => {
    await db.templateSets.where("templateExerciseId").equals(id).delete();
    await db.templateExercises.delete(id);
  });
}

export async function addTemplateSet(templateExerciseId: string) {
  const sets = (await db.templateSets.where("templateExerciseId").equals(templateExerciseId).toArray()).sort(byPosition);
  const last = sets.at(-1);
  await db.templateSets.add({
    id: uid(),
    templateExerciseId,
    position: (last?.position ?? -1) + 1,
    weight: last?.weight ?? null,
    reps: last?.reps ?? null,
    kind: last?.kind ?? "valid",
  });
}

export const updateTemplateSet = (id: string, patch: Partial<TemplateSet>) => db.templateSets.update(id, patch);
export const deleteTemplateSet = (id: string) => db.templateSets.delete(id);

// ---------- lembretes fixados ----------

export async function addPinned(scope: PinnedNote["scope"], target: string, text: string, sourceSessionId: string) {
  const t = text.trim();
  if (!t) return;
  await db.pinned.add({ id: uid(), scope, target, text: t, sourceSessionId, active: true, createdAt: now() });
}

export const dismissPinned = (id: string) => db.pinned.update(id, { active: false });

// ---------- consultas auxiliares ----------

/** Há algum dado ainda não incluído no último backup? */
export async function hasUnsavedData(lastBackupAt: number): Promise<boolean> {
  return (await db.sets.where("completedAt").above(lastBackupAt).count()) > 0;
}
