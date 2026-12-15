import { describe, expect, it } from "vitest";
import { generatePlan, generateTrainingProgram, nextSession, rebuildPlan, scheduledDays, swapExercise, withTrainingDays } from "@/lib/engine";
import { EXERCISE_BY_ID, EXERCISES } from "@/data/exercises";
import type { WorkoutSessionLog } from "@/lib/types";
import { cfg, content, makeQ, TODAY } from "./fixtures";

const log = (date: string, dayId: string): WorkoutSessionLog => ({ id: `${date}-${dayId}`, date, dayId, dayName: dayId, sets: [] });

describe("planification", () => {
  it("respecte les jours choisis en mode cadre précis", () => {
    const p = generateTrainingProgram(makeQ({ daysPerWeek: 3, structure: "structured", trainingDays: [1, 3, 6] }), 30, true, EXERCISES, cfg, TODAY);
    expect(scheduledDays(p)).toEqual([1, 3, 6]);
    expect(p.scheduleMode).toBe("fixed");
  });

  it("ignore une sélection de jours incohérente avec le nombre de séances", () => {
    const p = generateTrainingProgram(makeQ({ daysPerWeek: 3, trainingDays: [0, 1] }), 30, true, EXERCISES, cfg, TODAY);
    expect(scheduledDays(p)).toEqual([0, 2, 4]);
  });

  it("mode flexible : propose la séance suivante de la rotation, quel que soit le jour", () => {
    const p = generateTrainingProgram(makeQ({ daysPerWeek: 4, structure: "flexible" }), 30, true, EXERCISES, cfg, new Date("2026-12-07T10:00:00"));
    expect(p.scheduleMode).toBe("flexible");
    const rot = p.rotation!;
    expect(nextSession(p, [], TODAY).day?.id).toBe(rot[0]);
    const n = nextSession(p, [log("2026-12-08", rot[0]), log("2026-12-12", rot[1])], TODAY);
    expect(n.day?.id).toBe(rot[2]);
    expect(n.today).toBe(true);
    // Une séance faite hors ordre recale la rotation
    expect(nextSession(p, [log("2026-12-12", rot[2])], TODAY).day?.id).toBe(rot[3]);
  });

  it("mode flexible : objectif hebdomadaire atteint → pas de séance imposée", () => {
    const p = generateTrainingProgram(makeQ({ daysPerWeek: 2, level: "beginner", structure: "flexible" }), 30, true, EXERCISES, cfg, new Date("2026-12-01T10:00:00"));
    const n = nextSession(p, [log("2026-12-14", p.rotation![0]), log("2026-12-15", p.rotation![1])], new Date("2026-12-16T10:00:00"));
    expect(n.doneThisWeek).toBe(2);
    expect(n.today).toBe(false);
  });

  it("changer les jours ne régénère pas les séances", () => {
    const p = generateTrainingProgram(makeQ({ daysPerWeek: 3 }), 30, true, EXERCISES, cfg, TODAY);
    const moved = withTrainingDays(p, [5, 1, 3]);
    expect(scheduledDays(moved)).toEqual([1, 3, 5]);
    expect(moved.days).toEqual(p.days);
  });
});

describe("préférence machines", () => {
  it("privilégie machines et poulies en salle", () => {
    const share = (pref: "machines" | "free") => {
      const p = generateTrainingProgram(makeQ({ equipmentPref: pref }), 30, true, EXERCISES, cfg, TODAY);
      const ex = p.days.flatMap((d) => d.exercises.map((x) => EXERCISE_BY_ID.get(x.exerciseId)!));
      return ex.filter((e) => e.equipment.includes("machine") || e.equipment.includes("cable")).length / ex.length;
    };
    expect(share("machines")).toBeGreaterThan(0.6);
    expect(share("machines")).toBeGreaterThan(share("free"));
  });

  it("propose les tirages machine et le développé guidé", () => {
    const p = generateTrainingProgram(makeQ({ equipmentPref: "machines", level: "beginner", daysPerWeek: 4 }), 30, true, EXERCISES, cfg, TODAY);
    const ids = p.days.flatMap((d) => d.exercises.map((x) => x.exerciseId));
    expect(ids.some((id) => ["machine_lat_pulldown", "lat_pulldown", "assisted_pull_up", "close_grip_pulldown"].includes(id))).toBe(true);
    expect(ids.some((id) => ["machine_seated_row", "cable_row", "tbar_row_machine", "single_arm_cable_row"].includes(id))).toBe(true);
  });

  it("n'utilise jamais un exercice exclu", () => {
    const p = generateTrainingProgram(makeQ({ excludedExercises: ["back_squat", "leg_press", "deadlift"] }), 30, true, EXERCISES, cfg, TODAY);
    const ids = p.days.flatMap((d) => d.exercises.map((x) => x.exerciseId));
    expect(ids).not.toContain("back_squat");
    expect(ids).not.toContain("leg_press");
    expect(ids).not.toContain("deadlift");
  });
});

describe("régénération qui conserve les ajustements", () => {
  it("garde le cycle, les remplacements compatibles et borne les calories", () => {
    const q = makeQ();
    const plan = generatePlan(q, content, cfg, new Date("2026-11-01T10:00:00"));
    const day = plan.training.days[0];
    const slot = day.exercises[0];
    const alt = EXERCISES.find((e) => e.pattern === EXERCISE_BY_ID.get(slot.exerciseId)!.pattern && e.id !== slot.exerciseId && e.equipment.every((x) => x !== "band"))!;
    const swapped = { ...plan, training: swapExercise(plan.training, day.id, slot.slotId, alt.id) };
    const next = rebuildPlan({ plan: swapped, calorieOverride: 2100, swaps: { [`${day.id}:${slot.slotId}`]: alt.id } }, { ...q, sessionMinutes: 45 }, content, cfg, { now: TODAY });
    expect(next.plan.createdAt).toBe(plan.createdAt);
    expect(next.plan.training.generatedAt).toBe(plan.training.generatedAt);
    expect(next.plan.training.days[0].exercises.find((x) => x.slotId === slot.slotId)?.exerciseId).toBe(alt.id);
    expect(next.calorieOverride).toBe(2100);

    const extreme = rebuildPlan({ plan, swaps: {} }, q, content, cfg, { now: TODAY, calories: 900 });
    expect(extreme.calorieOverride).toBeGreaterThanOrEqual(1500);
    expect(extreme.plan.nutrition.calories).toBeGreaterThanOrEqual(1500);

    const reset = rebuildPlan({ plan, calorieOverride: 2100, swaps: {} }, q, content, cfg, { now: TODAY, calories: null });
    expect(reset.calorieOverride).toBeUndefined();
  });
});
