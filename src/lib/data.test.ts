import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import {
  addExercise,
  addSet,
  addTemplateExercise,
  createSession,
  createTemplate,
  deleteSession,
  previousSets,
  renameEverywhere,
  renameExercise,
  restoreSession,
  toggleComplete,
} from "./actions";
import { exportBackup, importBackup, normalize } from "./backup";

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe("treino", () => {
  it("iniciar pelo plano copia exercícios e séries-alvo sem concluí-las", async () => {
    const tid = await createTemplate("A");
    await addTemplateExercise(tid, "Supino reto");
    const sid = await createSession(tid);
    const exs = await db.exercises.where("sessionId").equals(sid).toArray();
    expect(exs).toHaveLength(1);
    expect(exs[0]).toMatchObject({ name: "Supino reto", nameKey: "supino reto", repMin: 8, repMax: 12 });
    const sets = await db.sets.where("sessionId").equals(sid).toArray();
    expect(sets).toHaveLength(3);
    expect(sets.every((s) => s.completedAt == null)).toBe(true);
    expect((await db.catalog.get("supino reto"))?.group).toBe("chest");
  });

  it("concluir define o início do treino e desmarcar limpa", async () => {
    const sid = await createSession();
    const eid = await addExercise(sid, "Rosca direta");
    const [s] = await db.sets.where("exerciseId").equals(eid).toArray();
    expect(await toggleComplete(s.id)).toBe(true);
    expect((await db.sessions.get(sid))?.startedAt).not.toBeNull();
    expect(await toggleComplete(s.id)).toBe(false);
    expect((await db.sets.get(s.id))?.completedAt).toBeNull();
  });

  it("novo exercício começa com as séries da última vez", async () => {
    const s1 = await createSession();
    const e1 = await addExercise(s1, "Agachamento");
    await db.sets.where("exerciseId").equals(e1).modify({ weight: 100, reps: 5 });
    await addSet(e1);
    for (const s of await db.sets.where("exerciseId").equals(e1).toArray()) await toggleComplete(s.id);
    await db.sessions.update(s1, { date: "2026-12-01" });

    const s2 = await createSession();
    const session2 = (await db.sessions.get(s2))!;
    expect((await previousSets("agachamento", session2)).map((s) => s.weight)).toEqual([100, 100]);
    const e2 = await addExercise(s2, "  agachamento ");
    const seeded = await db.sets.where("exerciseId").equals(e2).toArray();
    expect(seeded.map((s) => [s.weight, s.reps, s.completedAt])).toEqual([[100, 5, null], [100, 5, null]]);
  });

  it("renomear registra o nome novo no catálogo", async () => {
    const sid = await createSession();
    const eid = await addExercise(sid, "Supino");
    await renameExercise(eid, "Remada curvada");
    expect((await db.exercises.get(eid))?.nameKey).toBe("remada curvada");
    expect((await db.catalog.get("remada curvada"))?.group).toBe("lats");
  });

  it("renomear em todo o histórico junta nomes duplicados", async () => {
    const sid = await createSession();
    await addExercise(sid, "supino reto barra");
    await addExercise(sid, "Supino reto");
    await db.catalog.update("supino reto", { group: "chest", secondaries: [{ group: "triceps", factor: 0.5 }] });
    await renameEverywhere("supino reto barra", "Supino reto");
    const keys = (await db.exercises.toArray()).map((e) => e.nameKey);
    expect(keys).toEqual(["supino reto", "supino reto"]);
    expect(await db.catalog.get("supino reto barra")).toBeUndefined();
    expect((await db.catalog.get("supino reto"))?.secondaries).toHaveLength(1);
  });

  it("excluir treino pode ser desfeito", async () => {
    const sid = await createSession();
    await addExercise(sid, "Leg press");
    const snap = await deleteSession(sid);
    expect(await db.sessions.count()).toBe(0);
    await restoreSession(snap!);
    expect(await db.sets.count()).toBe(1);
  });
});

describe("backup", () => {
  it("exporta e restaura tudo", async () => {
    const tid = await createTemplate("B");
    await addTemplateExercise(tid, "Puxada");
    await createSession(tid);
    const b = JSON.parse(JSON.stringify(await exportBackup()));
    await Promise.all(db.tables.map((t) => t.clear()));
    const r = await importBackup(b, "replace");
    expect(r).toMatchObject({ sessions: 1, sets: 3, templates: 1, source: "backup" });
    expect(await db.templateSets.count()).toBe(3);
  });

  it("rejeita arquivo desconhecido", () => {
    expect(() => normalize({ foo: 1 })).toThrow(/não reconhecido/);
  });

  it("importa as tabelas do banco antigo (Lovable)", async () => {
    const legacy = {
      workout_sessions: [{ id: "s1", date: "2026-11-20", note: "ok", created_at: "2026-11-20T21:00:00Z", started_at: null, ended_at: null, improvement_note: null, template_id: null }],
      exercises: [{ id: "e1", session_id: "s1", name: "Supino Reto", note: null, position: 0, created_at: "2026-11-20T21:00:00Z" }],
      exercise_sets: [
        { id: "x1", exercise_id: "e1", position: 0, weight: 80, reps: 8, status: "rir", rir: 2, set_kind: "valid", note: null, created_at: "2026-11-20T21:05:00Z", completed_at: null, rest_seconds: 120 },
        { id: "x2", exercise_id: "e1", position: 1, weight: 80, reps: 6, status: "failure", rir: null, set_kind: "valid", note: null, created_at: "2026-11-20T21:08:00Z", completed_at: "2026-11-20T21:08:30Z", rest_seconds: null },
        { id: "x3", exercise_id: "e1", position: 2, weight: 40, reps: 12, status: "normal", rir: null, set_kind: "warmup", note: null, created_at: "2026-11-20T21:01:00Z", completed_at: null, rest_seconds: null },
      ],
      exercise_names: [{ name: "Supino Reto", muscle_group: "chest", secondaries: [{ group: "triceps", factor: 0.5 }], archived: false }],
      workout_templates: [{ id: "t1", name: "Peito", position: 0, created_at: "2026-11-01T00:00:00Z" }],
      template_exercises: [{ id: "te1", template_id: "t1", name: "Supino Reto", note: null, position: 0 }],
      template_sets: [{ id: "ts1", template_exercise_id: "te1", position: 0, weight: 80, reps: 8, set_kind: "valid" }],
      pinned_notes: [{ id: "p1", scope: "exercise", target: "Supino Reto", text: "banco 2 furos", active: true, source_session_id: "s1", created_at: "2026-11-20T21:10:00Z" }],
    };
    const r = await importBackup(legacy, "merge");
    expect(r).toMatchObject({ sessions: 1, sets: 3, templates: 1, source: "lovable" });
    const sets = await db.sets.orderBy("id").toArray();
    expect(sets.map((s) => s.rir)).toEqual([2, 0, null]);
    expect(sets.every((s) => s.completedAt != null)).toBe(true);
    expect((await db.catalog.get("supino reto"))?.secondaries).toEqual([{ group: "triceps", factor: 0.5 }]);
    expect((await db.pinned.get("p1"))?.target).toBe("supino reto");
  });

  it("importa o export JSON do app antigo (histórico)", async () => {
    const nested = [{ id: "s9", date: "2026-10-01", created_at: "2026-10-01T10:00:00Z", exercises: [{ id: "e9", name: "Rosca", position: 0, exercise_sets: [{ id: "z1", weight: 12, reps: 10, status: "normal", set_kind: "valid", position: 0, created_at: "2026-10-01T10:05:00Z" }] }] }];
    const r = await importBackup(nested, "merge");
    expect(r.sets).toBe(1);
    expect((await db.catalog.get("rosca"))?.group).toBe("biceps");
  });
});
