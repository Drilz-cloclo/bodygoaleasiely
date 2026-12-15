import { describe, expect, it } from "vitest";
import { dailyFoodGuide, dayTargets, generatePlan, portionsEaten } from "@/lib/engine";
import { FOOD_BY_ID, FOODS } from "@/data/foods";
import { cfg, content, makeQ, TODAY } from "./fixtures";

describe("liste d'aliments du jour", () => {
  const cases = [makeQ(), makeQ({ sex: "female", weightKg: 60, heightCm: 165 }), makeQ({ diet: "vegan" }), makeQ({ goal: "muscle_gain", weightKg: 70 })];
  it.each(cases.map((q, i) => [i, q]))("cas %i : portions cohérentes avec les objectifs (±10 %)", (_i, q) => {
    const plan = generatePlan(q, content, cfg, TODAY);
    for (const dayType of ["training", "rest"] as const) {
      const g = dailyFoodGuide(plan.nutrition, q, FOODS, { dayType, trainingDaysPerWeek: q.daysPerWeek });
      expect(Math.abs(g.estimate.kcal - g.targets.kcal) / g.targets.kcal).toBeLessThan(0.1);
      expect(g.estimate.protein).toBeGreaterThanOrEqual(g.targets.protein * 0.9);
      for (const gr of g.groups) {
        expect(gr.foods.length).toBeGreaterThan(4);
        expect(gr.foods.filter((f) => f.top).length).toBe(4);
      }
    }
  });

  it("respecte le régime et les allergies", () => {
    const q = makeQ({ diet: "vegan", allergies: ["nuts", "gluten"], dislikes: ["tofu"] });
    const plan = generatePlan(q, content, cfg, TODAY);
    const all = dailyFoodGuide(plan.nutrition, q, FOODS).groups.flatMap((g) => g.foods.map((f) => f.food));
    expect(all.every((f) => f.animal === "none")).toBe(true);
    expect(all.some((f) => f.allergens.includes("nuts") || f.allergens.includes("gluten"))).toBe(false);
    expect(all.some((f) => f.id === "tofu")).toBe(false);
  });

  it("jour d'entraînement / repos : moyenne hebdomadaire conservée", () => {
    const plan = generatePlan(makeQ({ daysPerWeek: 4 }), content, cfg, TODAY);
    const tr = dayTargets(plan.nutrition, "training", 4);
    const re = dayTargets(plan.nutrition, "rest", 4);
    expect(tr.carbs).toBeGreaterThan(re.carbs);
    expect(Math.abs((tr.kcal * 4 + re.kcal * 3) / 7 - plan.nutrition.calories)).toBeLessThan(5);
    expect(tr.protein).toBe(re.protein);
  });

  it("compte les portions déjà mangées", () => {
    const eaten = portionsEaten([{ id: "1", date: "2026-12-14", meal: "lunch", foodId: "chicken_breast", grams: 220 }], FOOD_BY_ID);
    expect(eaten.protein).toBe(2);
  });
});
