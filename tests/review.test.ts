import { describe, expect, it } from "vitest";
import { generatePlan, DEFAULT_ENGINE_CONFIG, periodReview } from "@/lib/engine";
import { PHYSICAL_MODELS } from "@/data/physicalModels";
import { EXERCISES } from "@/data/exercises";
import { FOOD_BY_ID } from "@/data/foods";
import { makeQ, TODAY } from "./fixtures";
import type { ProgressLog, WorkoutSessionLog } from "@/lib/types";

const plan = generatePlan(makeQ({ currentBody: "overweight", goal: "fat_loss" }), { models: PHYSICAL_MODELS, exercises: EXERCISES }, DEFAULT_ENGINE_CONFIG, TODAY);
const iso = (offset: number) => { const d = new Date(TODAY); d.setDate(d.getDate() - offset); return d.toISOString().slice(0, 10); };

describe("periodReview", () => {
  it("compare des moyennes de début et de fin de période", () => {
    const progress: ProgressLog[] = Array.from({ length: 28 }, (_, i) => ({ id: String(i), date: iso(27 - i), weightKg: 90 - i * 0.1 + (i % 2 ? 0.4 : -0.4), steps: 9000, sleepHours: 6.5 }));
    const r = periodReview({ progress, workouts: [], foodLogs: [] }, plan, FOOD_BY_ID, TODAY, 28);
    expect(r.weightChangeKg).not.toBeNull();
    expect(r.weightChangeKg!).toBeLessThan(-1.5);
    expect(r.weightChangeKg!).toBeGreaterThan(-3.5);
    expect(r.avgSleep).toBe(6.5);
    expect(r.focus.some((f) => f.includes("Sommeil"))).toBe(true);
  });
  it("ne conclut rien sans données et reste bienveillant", () => {
    const r = periodReview({ progress: [], workouts: [], foodLogs: [] }, plan, FOOD_BY_ID, TODAY, 7);
    expect(r.weightChangeKg).toBeNull();
    expect(r.avgKcal).toBeNull();
    expect(r.focus.join(" ")).not.toMatch(/échec|nul|mauvais/i);
  });
  it("compte les séances distinctes de la période", () => {
    const w = (date: string): WorkoutSessionLog => ({ id: date, date, dayId: "FB_A", dayName: "A", sets: [{ exerciseId: "x", setIndex: 0, weightKg: 50, reps: 8, completed: true }] });
    const r = periodReview({ progress: [], workouts: [w(iso(1)), w(iso(3)), w(iso(10))], foodLogs: [] }, plan, FOOD_BY_ID, TODAY, 7);
    expect(r.workoutsDone).toBe(2);
    expect(r.setsCompleted).toBe(2);
  });
});
