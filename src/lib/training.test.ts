import { describe, expect, it } from "vitest";
import { computeTiming, e1rm, findPRs, priorBest, statsOf, suggestNext, type HistoryPoint } from "./training";
import { toYmd, weekRange } from "./dates";
import { computeVolume, volumeLevel } from "./muscles";
import type { WorkSet } from "./types";

let n = 0;
const set = (p: Partial<WorkSet>): WorkSet => ({
  id: `s${n++}`,
  exerciseId: "e1",
  sessionId: "x",
  position: 0,
  weight: 100,
  reps: 5,
  kind: "valid",
  rir: null,
  note: "",
  completedAt: 1,
  restSeconds: null,
  createdAt: 0,
  ...p,
});

describe("datas locais", () => {
  it("usa o dia do aparelho, não UTC", () => {
    // 23h30 do dia 19 em qualquer fuso continua dia 19.
    expect(toYmd(new Date(2026, 11, 19, 23, 30))).toBe("2026-12-19");
  });
  it("semana vai de segunda a domingo", () => {
    expect(weekRange("2026-12-19")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(weekRange("2026-12-14")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(weekRange("2026-12-20")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
  });
});

describe("e1RM", () => {
  it("Epley até 12 reps", () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 10)).toBeCloseTo(133.3, 1);
    expect(e1rm(100, 13)).toBeNull();
    expect(e1rm(0, 5)).toBeNull();
  });
});

describe("séries que contam", () => {
  it("ignora planejadas (não concluídas), aquecimento e sem reps", () => {
    const s = statsOf([
      set({ weight: 100, reps: 5 }),
      set({ weight: 120, reps: 5, completedAt: null }),
      set({ weight: 60, reps: 10, kind: "warmup" }),
      set({ weight: 80, reps: 0 }),
    ]);
    expect(s.sets).toHaveLength(1);
    expect(s.maxWeight).toBe(100);
    expect(s.tonnage).toBe(500);
  });
});

describe("recordes", () => {
  it("marca maior e1RM e maior carga quando superam o histórico", () => {
    const a = set({ weight: 100, reps: 8 }); // e1RM 126,7
    const b = set({ weight: 110, reps: 3 }); // e1RM 121
    const prs = findPRs([a, b], { e1rm: 120, maxWeight: 105 });
    expect(prs.get(a.id)).toEqual(["e1rm"]);
    expect(prs.get(b.id)).toEqual(["weight"]);
  });
  it("sem histórico não há recorde", () => {
    expect(findPRs([set({})], null).size).toBe(0);
  });
  it("priorBest considera só sessões anteriores", () => {
    const pt = (date: string, e: number, w: number) => ({ date, createdAt: 0, e1rm: e, maxWeight: w }) as HistoryPoint;
    const h = [pt("2026-12-01", 100, 90), pt("2026-12-10", 120, 100)];
    expect(priorBest(h, { date: "2026-12-05", createdAt: 0 })).toEqual({ e1rm: 100, maxWeight: 90 });
    expect(priorBest(h, { date: "2026-11-01", createdAt: 0 })).toBeNull();
  });
});

describe("dupla progressão", () => {
  it("sobe a carga quando todas as séries chegam ao topo", () => {
    const s = suggestNext([set({ weight: 60, reps: 12 }), set({ weight: 60, reps: 12 })], 8, 12, 2.5);
    expect(s).toMatchObject({ weight: 62.5, reps: 8 });
  });
  it("mantém a carga e pede +1 rep", () => {
    const s = suggestNext([set({ weight: 60, reps: 12 }), set({ weight: 60, reps: 10 })], 8, 12, 2.5);
    expect(s).toMatchObject({ weight: 60, reps: 11 });
  });
  it("sem faixa, sem sugestão", () => {
    expect(suggestNext([set({})], null, null, 2.5)).toBeNull();
  });
});

describe("tempos automáticos", () => {
  it("divide o tempo pelas conclusões e soma descanso", () => {
    const t = computeTiming({ startedAt: 0, endedAt: 600_000 }, [
      set({ exerciseId: "a", completedAt: 60_000, restSeconds: 90 }),
      set({ exerciseId: "a", completedAt: 180_000, restSeconds: 90 }),
      set({ exerciseId: "b", completedAt: 400_000, restSeconds: 120 }),
      set({ exerciseId: "b", completedAt: null }),
    ]);
    expect(t.total).toBe(600);
    expect(t.perExercise.get("a")).toBe(180);
    expect(t.perExercise.get("b")).toBe(220);
    expect(t.rest).toBe(300);
  });
});

describe("volume semanal", () => {
  it("principal conta 1 e auxiliar a fração", () => {
    const info = new Map([
      ["supino", { group: "chest" as const, secondaries: [{ group: "triceps" as const, factor: 0.5 }] }],
      ["x", { group: "other" as const, secondaries: [], name: "X" }],
    ]);
    const v = computeVolume(["supino", "supino", "x"], info);
    expect(v.totals.chest).toBe(2);
    expect(v.totals.triceps).toBe(1);
    expect(v.direct.triceps).toBe(0);
    expect(v.unclassified).toEqual([{ name: "X", sets: 1 }]);
  });
  it("faixas: 20–30 é alto, não excesso", () => {
    expect(volumeLevel(19)).toBe(3);
    expect(volumeLevel(20)).toBe(4);
    expect(volumeLevel(30)).toBe(4);
    expect(volumeLevel(31)).toBe(5);
  });
});
