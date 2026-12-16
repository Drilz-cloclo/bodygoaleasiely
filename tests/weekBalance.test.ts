import { describe, expect, it } from "vitest";
import { balanceDayGuide, generatePlan, weekBalance } from "@/lib/engine";
import { FOOD_BY_ID, FOODS } from "@/data/foods";
import type { FoodLogEntry } from "@/lib/types";
import { cfg, content, makeQ } from "./fixtures";

// Semaine du lundi 14 au dimanche 20 décembre 2026.
const SUNDAY = new Date("2026-12-20T18:00:00");
const WEDNESDAY = new Date("2026-12-16T09:00:00");
const q = makeQ();
const plan = generatePlan(q, content, cfg, new Date("2026-12-14T12:00:00"));
const t = plan.nutrition;
const RICE = FOOD_BY_ID.get("rice")!;
const day = (i: number) => `2026-12-${String(14 + i).padStart(2, "0")}`;

/** Un journal qui totalise `kcal` dans la journée (riz cru seulement : peu de protéines). */
function logKcal(date: string, kcal: number, extra: Partial<FoodLogEntry> = {}): FoodLogEntry {
  return { id: `${date}-${kcal}`, date, meal: "lunch", foodId: "rice", grams: (kcal / RICE.kcal) * 100, ...extra };
}
/** Journée « propre » : protéines, glucides, lipides, légumes et fruits proches de la cible. */
function balancedDay(date: string, factor = 1): FoodLogEntry[] {
  const items: [string, number][] = [
    ["chicken_breast", 400],
    ["rice", 260],
    ["olive_oil", 30],
    ["broccoli", 450],
    ["apple", 300],
    ["oat_flakes", 90],
  ];
  return items
    .filter(([id]) => FOOD_BY_ID.has(id))
    .map(([foodId, grams], i) => ({ id: `${date}-${i}`, date, meal: "lunch", foodId, grams: grams * factor }));
}

describe("équilibre de la semaine", () => {
  it("sans assez de jours notés, aucune compensation n'est proposée", () => {
    const b = weekBalance(t, q, [logKcal(day(0), t.calories)], FOOD_BY_ID, { now: SUNDAY });
    expect(b.status).toBe("not_enough_data");
    expect(b.recommended.kcal).toBe(t.calories);
    expect(b.messages.join(" ")).toMatch(/journal/);
  });

  it("semaine sous la cible : le dimanche est plus généreux, mais au plus +15 %", () => {
    const logs = [0, 1, 2, 3, 4, 5].map((i) => logKcal(day(i), t.calories * 0.8));
    const b = weekBalance(t, q, logs, FOOD_BY_ID, { now: SUNDAY });
    expect(b.status).toBe("under");
    expect(b.remainingDays).toBe(1);
    expect(b.countedDays).toBe(6);
    expect(b.recommended.kcal).toBeGreaterThan(t.calories);
    expect(b.recommended.kcal).toBeLessThanOrEqual(Math.round(t.calories * 1.15) + 5);
    expect(b.leftoverKcal).toBeGreaterThan(150);
    expect(b.messages.join(" ")).toMatch(/On ne rattrape pas tout/);
  });

  it("semaine au-dessus : le dimanche est plus léger, jamais sous 85 % ni sous le plancher", () => {
    const logs = [0, 1, 2, 3, 4, 5].map((i) => logKcal(day(i), t.calories * 1.3));
    const floor = Math.round(t.calories * 0.9);
    const b = weekBalance(t, q, logs, FOOD_BY_ID, { now: SUNDAY, minKcal: floor });
    expect(b.status).toBe("over");
    expect(b.recommended.kcal).toBeLessThan(t.calories);
    expect(b.recommended.kcal).toBeGreaterThanOrEqual(Math.max(floor, Math.round(t.calories * 0.85)) - 5);
    expect(b.recommended.protein).toBeGreaterThanOrEqual(t.proteinG);
    expect(b.messages.join(" ")).toMatch(/pas à compenser/);
  });

  it("protéines en retrait : on en ajoute, dans la limite de +30 %", () => {
    const logs = [0, 1, 2, 3, 4, 5].map((i) => logKcal(day(i), t.calories));
    const b = weekBalance(t, q, logs, FOOD_BY_ID, { now: SUNDAY });
    expect(b.gap.protein).toBeGreaterThan(15);
    expect(b.recommended.protein).toBeGreaterThan(t.proteinG);
    expect(b.recommended.protein).toBeLessThanOrEqual(Math.round(t.proteinG * 1.3) + 1);
    expect(b.extraPortions.veg).toBeGreaterThan(0);
    expect(b.extraPortions.veg).toBeLessThanOrEqual(2);
  });

  it("en milieu de semaine, l'écart est réparti sur les jours restants", () => {
    const logs = [0, 1].map((i) => logKcal(day(i), t.calories * 0.7));
    const b = weekBalance(t, q, logs, FOOD_BY_ID, { now: WEDNESDAY });
    expect(b.remainingDays).toBe(5);
    const perDay = Math.round(t.calories + (t.calories * 0.6) / 5);
    expect(Math.abs(b.ideal.kcal - perDay)).toBeLessThanOrEqual(2);
  });

  it("les jours vides ou à peine remplis ne faussent pas le bilan", () => {
    const logs = [logKcal(day(0), t.calories), logKcal(day(1), 300), logKcal(day(3), t.calories), logKcal(day(4), t.calories)];
    const b = weekBalance(t, q, logs, FOOD_BY_ID, { now: SUNDAY });
    expect(b.days[1].status).toBe("incomplete");
    expect(b.days[2].status).toBe("empty");
    expect(b.countedDays).toBe(3);
    expect(Math.abs(b.gap.kcal)).toBeLessThan(10);
    expect(b.messages.join(" ")).toMatch(/non compté/);
    expect(b.messages.join(" ")).toMatch(/sans journal/);
  });

  it("une semaine propre est jugée équilibrée", () => {
    const logs = [0, 1, 2, 3, 4, 5].flatMap((i) => balancedDay(day(i)));
    const real = weekBalance(t, q, logs, FOOD_BY_ID, { now: SUNDAY });
    const factor = t.calories / (real.consumed.kcal / 6);
    const b = weekBalance(t, q, [0, 1, 2, 3, 4, 5].flatMap((i) => balancedDay(day(i), factor)), FOOD_BY_ID, { now: SUNDAY });
    expect(b.status).toBe("on_track");
    expect(Math.abs(b.recommended.kcal - t.calories)).toBeLessThan(t.calories * 0.06);
  });

  it("antécédent de trouble alimentaire : aucune compensation calorique", () => {
    const qEd = makeQ({ medical: ["eating_disorder_history"] });
    const logs = [0, 1, 2, 3, 4, 5].map((i) => logKcal(day(i), t.calories * 1.4));
    const b = weekBalance(t, qEd, logs, FOOD_BY_ID, { now: SUNDAY });
    expect(b.noCompensation).toBe(true);
    expect(b.recommended.kcal).toBe(t.calories);
    expect(b.messages.join(" ")).toMatch(/sans rattrapage de calories/);
    expect(b.messages.join(" ")).not.toMatch(/dépassé/);
  });

  it("la journée d'équilibre se traduit en portions et aliments", () => {
    const logs = [0, 1, 2, 3, 4, 5].map((i) => logKcal(day(i), t.calories * 0.85));
    const b = weekBalance(t, q, logs, FOOD_BY_ID, { now: SUNDAY });
    const g = balanceDayGuide(b, t, q, FOODS, "rest");
    const base = balanceDayGuide({ ...b, recommended: b.daily, extraPortions: { veg: 0, fruit: 0 } }, t, q, FOODS, "rest");
    const portions = (x: typeof g, k: string) => x.groups.find((y) => y.group === k)!.portions;
    expect(g.targets.kcal).toBe(b.recommended.kcal);
    expect(portions(g, "carbs") + portions(g, "protein")).toBeGreaterThan(portions(base, "carbs") + portions(base, "protein"));
    expect(portions(g, "veg")).toBe(portions(base, "veg") + b.extraPortions.veg);
    expect(g.groups.every((x) => x.foods.length > 0)).toBe(true);
  });
});
