import { describe, it, expect } from "vitest";
import { computeTiming, fmtDuration } from "./timing";

const t = (m: number) => new Date(Date.UTC(2026, 0, 1, 10, m)).toISOString();

describe("computeTiming", () => {
  it("soma tempo por exercício e calcula tempo parado fora dos exercícios", () => {
    const r = computeTiming(
      { started_at: t(0), ended_at: t(60) },
      [
        { id: "a", name: "Supino", started_at: t(5), ended_at: t(25) },
        { id: "b", name: "Remada", started_at: t(30), ended_at: t(50) },
      ],
      [{ exercise_id: "a", rest_seconds: 90 }, { exercise_id: "a", rest_seconds: 60 }, { exercise_id: "b", rest_seconds: 120 }],
    );
    expect(r.total).toBe(3600);
    expect(r.perExercise[0].secs).toBe(1200);
    expect(r.perExercise[0].rest).toBe(150);
    expect(r.exerciseTotal).toBe(2400);
    expect(r.idle).toBe(1200);
    expect(r.rest).toBe(270);
  });
  it("exercício em andamento conta até agora", () => {
    const now = new Date(t(10)).getTime();
    const r = computeTiming({ started_at: t(0), ended_at: null }, [{ id: "a", name: "x", started_at: t(4), ended_at: null }], [], now);
    expect(r.total).toBe(600);
    expect(r.perExercise[0].secs).toBe(360);
  });
});

describe("fmtDuration", () => {
  it("formata", () => {
    expect(fmtDuration(75)).toBe("01:15");
    expect(fmtDuration(3725)).toBe("1:02:05");
  });
});
