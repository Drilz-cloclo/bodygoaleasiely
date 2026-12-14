import { describe, expect, it } from "vitest";
import {
  applyMesocycle,
  applyReadiness,
  chooseSplit,
  detectPerformanceDecline,
  e1rm,
  generateTrainingProgram,
  LOCATION_EQUIPMENT,
  mesocycleWeek,
  personalRecords,
  readiness,
  suggestLoad,
} from "@/lib/engine";
import { EXERCISE_BY_ID, EXERCISES } from "@/data/exercises";
import type { Level, TrainingLocation, WorkoutSessionLog } from "@/lib/types";
import { cfg, makeQ, TODAY } from "./fixtures";

describe("choix du split", () => {
  it.each([
    [2, "beginner", "full_body"],
    [3, "intermediate", "full_body"],
    [4, "intermediate", "upper_lower"],
    [5, "beginner", "upper_lower_fb"],
    [5, "advanced", "ulppl"],
    [6, "intermediate", "ppl"],
  ] as const)("%i jours, %s → %s", (days, level, split) => {
    expect(chooseSplit(makeQ({ daysPerWeek: days, level: level as Level, goal: "muscle_gain" })).id).toBe(split);
  });
  it("6 jours, avancé, objectif très musclé → Arnold split", () => {
    expect(chooseSplit(makeQ({ daysPerWeek: 6, level: "advanced", targetBody: "very_muscular" })).id).toBe("arnold");
  });
  it("force 4 jours → upper/lower force, endurance → hybride", () => {
    expect(chooseSplit(makeQ({ goal: "strength" })).id).toBe("upper_lower_strength");
    expect(chooseSplit(makeQ({ goal: "endurance" })).id).toBe("endurance_hybrid");
  });
});

describe("génération du programme", () => {
  const locations: TrainingLocation[] = ["gym", "home_equipment", "home_bodyweight"];
  const minutes = [30, 45, 60, 90] as const;
  const days = [2, 3, 4, 5, 6] as const;

  it("respecte le matériel, la durée des séances et le nombre de séances, pour toutes les combinaisons", () => {
    for (const location of locations)
      for (const sessionMinutes of minutes)
        for (const daysPerWeek of days)
          for (const level of ["beginner", "intermediate", "advanced"] as Level[]) {
            const q = makeQ({ location, sessionMinutes, daysPerWeek, level });
            const p = generateTrainingProgram(q, 30, false, EXERCISES, cfg, TODAY);
            expect(p.weeklySchedule.filter(Boolean)).toHaveLength(daysPerWeek);
            for (const d of p.days) {
              expect(d.exercises.length).toBeGreaterThanOrEqual(3);
              expect(d.estimatedMinutes).toBeLessThanOrEqual(sessionMinutes + 3);
              for (const pe of d.exercises) {
                const ex = EXERCISE_BY_ID.get(pe.exerciseId)!;
                expect(ex.equipment.every((e) => LOCATION_EQUIPMENT[location].includes(e))).toBe(true);
                expect(pe.repRange[0]).toBeLessThanOrEqual(pe.repRange[1]);
              }
            }
          }
  });

  it("exclut les exercices contre-indiqués par les douleurs signalées", () => {
    const q = makeQ({ injuries: ["knee", "lower_back", "shoulder"] });
    const p = generateTrainingProgram(q, 30, false, EXERCISES, cfg, TODAY);
    for (const d of p.days)
      for (const pe of d.exercises) {
        const ex = EXERCISE_BY_ID.get(pe.exerciseId)!;
        expect(ex.contraindications.some((c) => q.injuries.includes(c))).toBe(false);
      }
  });

  it("atteint le volume minimal pour les muscles clés (4 j, salle, 60 min, intermédiaire)", () => {
    const p = generateTrainingProgram(makeQ({ goal: "muscle_gain" }), 30, false, EXERCISES, cfg, TODAY);
    for (const m of ["chest", "quads", "glutes"] as const) expect(p.weeklyVolume[m] ?? 0).toBeGreaterThanOrEqual(p.volumeTarget[0]);
  });

  it("force : fourchettes basses et repos longs sur les mouvements principaux", () => {
    const p = generateTrainingProgram(makeQ({ goal: "strength", level: "advanced" }), 30, false, EXERCISES, cfg, TODAY);
    const main = p.days[0].exercises.find((e) => e.role === "main")!;
    expect(main.repRange[1]).toBeLessThanOrEqual(5);
    expect(main.restSec).toBeGreaterThanOrEqual(180);
  });

  it("sommeil court : volume réduit et expliqué", () => {
    const base = generateTrainingProgram(makeQ(), 30, false, EXERCISES, cfg, TODAY);
    const tired = generateTrainingProgram(makeQ({ sleepHours: 5 }), 30, false, EXERCISES, cfg, TODAY);
    expect(tired.rationale.join(" ")).toMatch(/Sommeil/);
    expect(tired.volumeTarget[1]).toBeLessThan(base.volumeTarget[1]);
  });
});

describe("progression et fatigue", () => {
  const prescribed = { slotId: "x", exerciseId: "bench_press", pattern: "horizontal_push" as const, role: "main" as const, sets: 3, repRange: [6, 10] as [number, number], rir: 2, restSec: 150 };
  const bench = EXERCISE_BY_ID.get("bench_press")!;
  const session = (date: string, weight: number, reps: number[]): WorkoutSessionLog => ({
    id: date, date, dayId: "UP_A", dayName: "Haut A", sets: reps.map((r, i) => ({ exerciseId: "bench_press", setIndex: i, weightKg: weight, reps: r, completed: true })),
  });

  it("Epley", () => {
    expect(e1rm(100, 5)).toBeCloseTo(116.67, 1);
    expect(e1rm(100, 1)).toBe(100);
  });
  it("augmente la charge quand le haut de la fourchette est atteint", () => {
    const s = suggestLoad(prescribed, bench, [session("2026-12-01", 80, [10, 10, 10])]);
    expect(s.trend).toBe("increase");
    expect(s.weightKg).toBe(82.5);
  });
  it("maintient puis allège après deux séances sous la fourchette", () => {
    expect(suggestLoad(prescribed, bench, [session("2026-12-01", 80, [6, 5, 5])]).trend).toBe("hold");
    const s = suggestLoad(prescribed, bench, [session("2026-11-28", 80, [6, 5, 5]), session("2026-12-01", 80, [5, 5, 4])]);
    expect(s.trend).toBe("decrease");
    expect(s.weightKg).toBeLessThan(80);
  });
  it("forme du jour : réduit le volume quand la fatigue est élevée", () => {
    const r = readiness(1, 5, 1);
    expect(r.level).toBe("low");
    const adj = applyReadiness([prescribed], r);
    expect(adj[0].sets).toBe(2);
    expect(adj[0].rir).toBe(3);
    expect(readiness(5, 1, 5).level).toBe("good");
  });
  it("mésocycle : la dernière semaine est une décharge", () => {
    const gen = new Date("2026-11-16T12:00:00").toISOString();
    const w = mesocycleWeek(gen, cfg, TODAY);
    expect(w.index).toBe(4);
    expect(w.isDeload).toBe(true);
    const adj = applyMesocycle([prescribed], "intermediate", w, cfg);
    expect(adj[0].sets).toBe(2);
  });
  it("records personnels et détection de baisse de performance", () => {
    const logs = [session("2026-11-20", 80, [8, 8, 8]), session("2026-11-24", 80, [8, 8, 7]), session("2026-11-28", 70, [6, 6, 6])];
    const other = logs.map((l) => ({ ...l, sets: l.sets.map((x) => ({ ...x, exerciseId: "back_squat", weightKg: x.weightKg + 20 })) }));
    const merged = logs.map((l, i) => ({ ...l, sets: [...l.sets, ...other[i].sets] }));
    const prs = personalRecords(merged);
    expect(prs.find((p) => p.exerciseId === "bench_press")!.bestWeight).toBe(80);
    expect(detectPerformanceDecline(merged).decline).toBe(true);
  });
});
