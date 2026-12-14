import { describe, expect, it } from "vitest";
import {
  dayTotals,
  foodReplacementOptions,
  generateMealPlan,
  generatePlan,
  isFoodAllowed,
  itemMacros,
  levelFromXp,
  recalibrate,
  replaceFoodInMeal,
  shoppingList,
  streak,
  toISODate,
  weightSeries,
  weightTrendPerWeek,
  buildCoachContext,
  ruleBasedAnswer,
} from "@/lib/engine";
import { FOOD_BY_ID, FOODS } from "@/data/foods";
import { RECIPES } from "@/data/recipes";
import { EXERCISE_BY_ID, EXERCISES } from "@/data/exercises";
import type { FoodLogEntry, ProgressLog, UserData } from "@/lib/types";
import { cfg, content, makeQ, TODAY } from "./fixtures";

function weights(days: number, start: number, perWeek: number, noise = 0): ProgressLog[] {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(TODAY);
    d.setDate(d.getDate() - (days - 1 - i));
    const n = noise ? Math.sin(i * 1.7) * noise : 0;
    return { id: `w${i}`, date: toISODate(d), weightKg: Math.round((start + (perWeek / 7) * i + n) * 100) / 100 };
  });
}

describe("suivi et recalibrage", () => {
  it("moyenne mobile 7 jours", () => {
    const s = weightSeries(weights(7, 80, 0));
    expect(s[6].avg7).toBe(80);
  });
  it("tendance linéaire robuste aux fluctuations", () => {
    const t = weightTrendPerWeek(weights(21, 80, -0.5, 0.6), 28, TODAY)!;
    expect(t.slopeKgPerWeek).toBeGreaterThan(-0.8);
    expect(t.slopeKgPerWeek).toBeLessThan(-0.2);
  });
  it("données insuffisantes → aucun changement", () => {
    const q = makeQ();
    const plan = generatePlan(q, content, cfg, TODAY);
    const r = recalibrate(q, plan, plan.nutrition.calories, weights(5, 80, -0.5), [], FOOD_BY_ID, cfg, TODAY);
    expect(r.status).toBe("insufficient_data");
    expect(r.deltaKcal).toBe(0);
  });
  it("TDEE observé à partir du journal : apport − variation × 7 700", () => {
    const q = makeQ();
    const plan = generatePlan(q, content, cfg, TODAY);
    const progress = weights(28, 82, -0.5);
    // 2 000 kcal/jour journalisés : 800 g de riz sec ≈ 2 840 kcal → on journalise 563 g ≈ 2 000 kcal
    const foodLogs: FoodLogEntry[] = progress.map((p, i) => ({ id: `f${i}`, date: p.date, meal: "lunch", foodId: "rice", grams: 2000 / 3.55 }));
    const r = recalibrate(q, plan, 2000, progress, foodLogs, FOOD_BY_ID, cfg, TODAY);
    expect(r.observedTdee).toBeGreaterThan(2500);
    expect(r.observedTdee).toBeLessThan(2600);
    expect(Math.abs(r.deltaKcal)).toBeLessThanOrEqual(200);
  });
  it("perte trop lente en sèche sans journal → −150 kcal max, jamais sous le plancher", () => {
    const q = makeQ();
    const plan = generatePlan(q, content, cfg, TODAY);
    const r = recalibrate(q, plan, plan.nutrition.calories, weights(21, 80, 0, 0.3), [], FOOD_BY_ID, cfg, TODAY);
    expect(r.status).toBe("adjust");
    expect(r.deltaKcal).toBe(-150);
    expect(r.suggestion).toMatch(/pas/);
  });
});

describe("planificateur de repas", () => {
  const plan = generatePlan(makeQ(), content, cfg, TODAY);
  const prefs = makeQ();

  it("menus proches des cibles (calories ±10 %, protéines ≥ 85 %)", () => {
    const mp = generateMealPlan(plan.nutrition, prefs, FOODS, RECIPES, TODAY);
    expect(mp.days).toHaveLength(7);
    for (const d of mp.days) {
      const t = dayTotals(d, FOOD_BY_ID);
      expect(Math.abs(t.kcal - plan.nutrition.calories) / plan.nutrition.calories).toBeLessThan(0.1);
      expect(t.protein).toBeGreaterThanOrEqual(plan.nutrition.proteinG * 0.85);
    }
  });
  it("régime végétalien et allergies respectés", () => {
    const vegan = makeQ({ diet: "vegan", allergies: ["peanuts", "gluten"], mealsPerDay: 4 });
    const mp = generateMealPlan(plan.nutrition, vegan, FOODS, RECIPES, TODAY);
    for (const d of mp.days)
      for (const m of d.meals)
        for (const it of m.items) {
          const f = FOOD_BY_ID.get(it.foodId)!;
          expect(f.animal).toBe("none");
          expect(f.allergens.includes("peanuts") || f.allergens.includes("gluten")).toBe(false);
        }
  });
  it("aliments non aimés exclus", () => {
    expect(isFoodAllowed(FOOD_BY_ID.get("salmon")!, { diet: "omnivore", allergies: [], dislikes: ["salmon"] })).toBe(false);
  });
  it("remplacement d'un aliment : protéines conservées", () => {
    const mp = generateMealPlan(plan.nutrition, prefs, FOODS, RECIPES, TODAY);
    const meal = mp.days[0].meals.find((m) => m.items.some((i) => FOOD_BY_ID.get(i.foodId)?.role === "P"))!;
    const pItem = meal.items.find((i) => FOOD_BY_ID.get(i.foodId)?.role === "P")!;
    const opt = foodReplacementOptions(pItem.foodId, prefs, FOODS, FOOD_BY_ID, pItem.grams)[0];
    const replaced = replaceFoodInMeal(meal, pItem.foodId, opt.food.id, FOOD_BY_ID);
    const before = itemMacros(meal.items, FOOD_BY_ID).protein;
    const after = itemMacros(replaced.items, FOOD_BY_ID).protein;
    expect(Math.abs(after - before)).toBeLessThan(6);
  });
  it("liste de courses agrégée avec budget", () => {
    const mp = generateMealPlan(plan.nutrition, prefs, FOODS, RECIPES, TODAY);
    const list = shoppingList(mp, FOOD_BY_ID);
    expect(list.lines.length).toBeGreaterThan(5);
    expect(list.total).toBeGreaterThan(0);
  });
  it("budget économique → coût hebdomadaire inférieur au budget flexible", () => {
    const low = shoppingList(generateMealPlan(plan.nutrition, makeQ({ budget: "low" }), FOODS, RECIPES, TODAY), FOOD_BY_ID).total;
    const flex = shoppingList(generateMealPlan(plan.nutrition, makeQ({ budget: "flexible" }), FOODS, RECIPES, TODAY), FOOD_BY_ID).total;
    expect(low).toBeLessThanOrEqual(flex);
  });
});

describe("gamification et coach", () => {
  it("niveaux", () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    expect(levelFromXp(400).level).toBe(3);
  });
  it("série : un oubli n'efface pas la série (joker)", () => {
    const logs = weights(10, 80, 0).filter((_, i) => i !== 5);
    const s = streak({ progress: logs, workouts: [], foodLogs: [] }, TODAY);
    expect(s.days).toBe(9);
    expect(s.jokersUsed).toBe(1);
  });
  it("le coach à règles cite uniquement les données enregistrées", () => {
    const q = makeQ();
    const data: UserData = {
      profile: null, questionnaire: q, plan: generatePlan(q, content, cfg, TODAY), planValidated: true, mealPlan: null,
      progress: weights(21, 80, 0, 0.3), workouts: [], foodLogs: [], motivation: [], photos: [], recommendations: [], exerciseSwaps: {},
    };
    const ctx = buildCoachContext(data, FOOD_BY_ID, EXERCISE_BY_ID, cfg, TODAY)!;
    expect(ctx.facts.weighIns14d.length).toBe(14);
    const answer = ruleBasedAnswer("Pourquoi mon poids stagne ?", ctx, data, EXERCISES);
    expect(answer).toMatch(/Faits/);
    expect(answer).toMatch(/Pas de journal alimentaire/);
    const alt = ruleBasedAnswer("Comment remplacer développé couché barre ?", ctx, data, EXERCISES);
    expect(alt).toMatch(/Alternatives/);
  });
});

describe("adhérence et nouveaux utilisateurs", () => {
  it("ne pénalise pas les jours antérieurs au plan ni ne déclare une baisse de rythme le premier jour", async () => {
    const { adherence, motivationInsight } = await import("@/lib/engine");
    const { makeQ, content, cfg } = await import("./fixtures");
    const q = makeQ();
    const plan = generatePlan(q, content, cfg, new Date("2026-12-14T08:00:00"));
    const today = new Date("2026-12-14T18:00:00");
    const fresh = { ...plan, createdAt: "2026-12-14T08:00:00.000Z" };
    const w = [{ id: "w1", dayId: "FB_A", date: "2026-12-14", durationMin: 45, exercises: [] }];
    const a = adherence(fresh, [], w as never, [], today, 14);
    expect(a.workoutsPlanned).toBeLessThanOrEqual(1);
    expect(a.score).toBe(100);
    expect(motivationInsight({ progress: [], workouts: w as never, foodLogs: [] }, fresh, q, today).struggling).toBe(false);
    expect(adherence(fresh, [], [], [], today, 14).score).toBe(100);
  });
});
