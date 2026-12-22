import { describe, expect, it } from "vitest";
import { applyAdjustments, generatePlan, macroAdvice, parseCommand } from "@/lib/engine";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import { cfg, content, makeQ, TODAY } from "./fixtures";

const q = makeQ();
const base = generatePlan(q, content as never, cfg, TODAY).nutrition;
const ctx = { exercises: EXERCISES, foods: FOODS, questionnaire: q, currentCalories: base.calories, currentMacros: { proteinG: base.proteinG, carbsG: base.carbsG, fatG: base.fatG } };

describe("objectifs de macros choisis", () => {
  it("« arriver à 277 g de glucides et enlever 20 g de lipides »", () => {
    const p = parseCommand("que dois-je baisser dans mes journées pour arriver à 277g de glucide et enlever 20g de lipides ?", ctx);
    const r = applyAdjustments(q, p.actions, ctx);
    expect(r.questionnaire.macroTargets).toEqual({ carbsG: 277, fatG: base.fatG - 20 });
    const fatFloor = Math.ceil(0.5 * base.referenceWeightKg);
    const n = generatePlan(r.questionnaire, content as never, cfg, TODAY).nutrition;
    expect(n.carbsG).toBe(277);
    expect(n.fatG).toBe(Math.max(base.fatG - 20, fatFloor));
    expect(n.proteinG).toBe(base.proteinG);
    expect(n.calories).toBe(n.proteinG * 4 + 277 * 4 + n.fatG * 9);
    const advice = macroAdvice({ before: base, after: n, q: r.questionnaire, foods: FOODS, logs: [], foodsById: new Map(FOODS.map((f) => [f.id, f])), trainingDaysPerWeek: 4, today: "2026-12-14" });
    expect(advice[0]).toMatch(/glucides .* → 277 g, lipides/);
    expect(advice.some((l) => /portions par jour/.test(l))).toBe(true);
  });

  it("garde-fous : minimum de glucides, de lipides et plancher calorique", () => {
    const n = generatePlan({ ...q, macroTargets: { carbsG: 40, fatG: 5 } }, content as never, cfg, TODAY).nutrition;
    expect(n.carbsG).toBeGreaterThanOrEqual(130);
    expect(n.fatG).toBeGreaterThan(5);
    expect(n.customMacros?.length).toBeGreaterThan(0);
  });

  it("changer les calories ou l'objectif remet le calcul automatique", () => {
    const withMacros = { ...q, macroTargets: { carbsG: 277 } };
    expect(applyAdjustments(withMacros, [{ type: "set_calories", number: 2400 }], ctx).questionnaire.macroTargets).toBeUndefined();
    expect(applyAdjustments(withMacros, [{ type: "reset_macros" }], ctx).questionnaire.macroTargets).toBeUndefined();
  });

  it("le journal indique quoi réduire", () => {
    const n = { ...base, fatG: base.fatG - 20 };
    const logs = [
      { id: "a", date: "2026-12-14", meal: "lunch" as const, foodId: "free:piemontaise", grams: 500, foodSnapshot: { name: "Piémontaise", kcal: 149, protein: 3.7, carbs: 7.9, fat: 11, fiber: 0 } },
    ];
    const advice = macroAdvice({ before: base, after: n, q, foods: FOODS, logs, foodsById: new Map(), trainingDaysPerWeek: 4, today: "2026-12-14" });
    const line = advice.find((l) => l.startsWith("Pour les lipides"));
    expect(line).toMatch(/Piémontaise/);
    expect(line).toMatch(/500 g à ≈ \d+ g/);
  });
});
