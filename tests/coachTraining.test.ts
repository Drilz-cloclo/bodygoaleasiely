import { describe, expect, it } from "vitest";
import { adviseAfterSet, buildCoachContext, generatePlan, parseSetReport, prescriptionFor, ruleBasedAnswer, trainingAnswer } from "@/lib/engine";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import type { Questionnaire, UserData } from "@/lib/types";
import { cfg, content, makeQ, TODAY } from "./fixtures";

const byId = new Map(EXERCISES.map((e) => [e.id, e]));
const dataFor = (over: Partial<Questionnaire> = {}): UserData => {
  const q = makeQ({ location: "gym", level: "intermediate", daysPerWeek: 4, ...over });
  const plan = generatePlan(q, content, cfg, TODAY);
  return { questionnaire: q, plan, workouts: [], progress: [], foodLogs: [], motivation: [], photos: [], recommendations: [], exerciseSwaps: {} } as unknown as UserData;
};
const USER_Q = "là j'ai fais mon max au développé couché guidé j'ai mis 120kg j'en ai fais 12 en première série, je dois faire quoi mtn ?";

describe("lecture d'une série décrite", () => {
  it("phrase réelle", () => {
    const r = parseSetReport(USER_Q, EXERCISES, new Set());
    expect(r.exercise?.id).toBe("smith_bench_press");
    expect(r).toMatchObject({ weightKg: 120, reps: 12, setIndex: 1, toFailure: true, rir: 0 });
  });
  it.each([
    ["100 kg x 8 au squat, il m'en restait 2, deuxième série", "back_squat", 100, 8, 2, 2],
    ["dc 80kg 6 reps", "bench_press", 80, 6, null, null],
    ["tirage vertical poulie 55 kg douze reps", "lat_pulldown", 55, 12, null, null],
    ["presse à cuisses 200 kg, 15 répétitions", "leg_press", 200, 15, null, null],
  ])("%s", (text, id, kg, reps, rir, set) => {
    const r = parseSetReport(text, EXERCISES, new Set());
    expect(r.exercise?.id).toBe(id);
    expect(r.weightKg).toBe(kg);
    expect(r.reps).toBe(reps);
    expect(r.rir).toBe(rir);
    expect(r.setIndex).toBe(set);
  });
});

describe("charge après une série", () => {
  const data = dataFor();
  const q = data.questionnaire!;
  const program = data.plan!.training;
  const smith = byId.get("smith_bench_press")!;
  const pres = (repRange: [number, number], rir = 2) => ({ ...prescriptionFor(smith, program, q, cfg, TODAY), p: { slotId: "x", exerciseId: smith.id, pattern: smith.pattern, role: "main" as const, sets: 4, repRange, rir, restSec: 150 } });
  it("au-dessus de la fourchette → on monte", () => {
    const a = adviseAfterSet({ exercise: smith, weightKg: 120, reps: 12, setIndex: 1, rir: 0, toFailure: true }, pres([6, 10]));
    expect(a.verdict).toBe("above");
    expect(a.nextWeightKg).toBeGreaterThan(120);
    expect(a.nextReps).toBeGreaterThanOrEqual(6);
    expect(a.nextReps).toBeLessThanOrEqual(10);
    expect(a.remainingSets).toBe(3);
    expect(a.text).toMatch(/Prochaine série : 12\d(,5)? kg × \d+ répétitions/);
  });
  it("dans la fourchette → on garde la charge", () => {
    const a = adviseAfterSet({ exercise: smith, weightKg: 100, reps: 9, setIndex: 2, rir: 2, toFailure: false }, pres([8, 12]));
    expect(a.nextWeightKg).toBe(100);
    expect(a.nextReps).toBe(9);
  });
  it("sous la fourchette → on baisse", () => {
    const a = adviseAfterSet({ exercise: smith, weightKg: 100, reps: 4, setIndex: 1, rir: 1, toFailure: false }, pres([8, 12]));
    expect(a.nextWeightKg).toBeLessThan(100);
    expect(a.nextReps).toBeGreaterThanOrEqual(8);
  });
  it("prochaine séance plus lourde après une série au-dessus de la fourchette", () => {
    const a = adviseAfterSet({ exercise: smith, weightKg: 120, reps: 12, setIndex: 1, rir: 0, toFailure: true }, pres([8, 12]));
    expect(a.nextSessionKg).toBeGreaterThan(120);
  });
});

describe("réponses du coach à règles", () => {
  const data = dataFor();
  const ctx = buildCoachContext(data, new Map(FOODS.map((f) => [f.id, f])), byId, cfg, TODAY)!;
  it("la question réelle reçoit une charge précise, pas le résumé générique", () => {
    const a = ruleBasedAnswer(USER_Q, ctx, data, EXERCISES, cfg, TODAY);
    expect(a).toMatch(/Développé couché guidé/);
    expect(a).toMatch(/\*\*.*prochaine série : \d+(,5)? kg × \d+ répétitions\*\*/);
    expect(a).not.toMatch(/Je peux t'aider sur/);
  });
  it("série sans exercice → demande l'exercice", () => {
    expect(trainingAnswer("60 kg 15 reps", data, EXERCISES, cfg, TODAY)).toMatch(/Sur quel exercice/);
  });
  it("séance du jour", () => {
    expect(trainingAnswer("c'est quoi ma séance aujourd'hui ?", data, EXERCISES, cfg, TODAY)).toMatch(/\d+ × \d+-\d+/);
  });
  it("question hors entraînement → pas de réponse d'entraînement", () => {
    expect(trainingAnswer("Pourquoi mon poids stagne ?", data, EXERCISES, cfg, TODAY)).toBeNull();
  });
  it("le contexte transmis à l'IA contient le programme détaillé", () => {
    expect(ctx.program?.length).toBe(data.plan!.training.days.length);
    expect(ctx.program?.[0].exercises[0]).toHaveProperty("reps");
  });
});
