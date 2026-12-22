/**
 * Conseils concrets après un changement d'objectifs de macros : où réduire (ou ajouter) dans la journée.
 * 1. Liste du jour (jour d'entraînement) : portions avant → après, avec un exemple d'aliment et de quantité.
 * 2. Journal des 7 derniers jours : moyenne réelle et aliments qui pèsent le plus, avec la portion qui suffirait.
 */
import type { Food, FoodLogEntry, NutritionTargets, Questionnaire } from "@/lib/types";
import { dailyFoodGuide, type PortionGroup } from "./foodGuide";

const fr = (v: number) => Math.round(v).toLocaleString("fr-FR");
const half = (v: number) => (Math.round(v * 2) / 2).toLocaleString("fr-FR");
const round5 = (g: number) => Math.max(5, Math.round(g / 5) * 5);

const GROUP_TIPS: Partial<Record<PortionGroup, string>> = {
  carbs: "garde tes féculents autour des séances et réduis plutôt ceux du soir",
  fat: "cuissons sans matière grasse, laitages 0 %, viandes maigres, sauces et fromages en petite quantité",
};

export function macroAdvice(args: {
  before: NutritionTargets;
  after: NutritionTargets;
  q: Questionnaire;
  foods: Food[];
  logs: FoodLogEntry[];
  foodsById: Map<string, Food>;
  trainingDaysPerWeek: number;
  minKcal?: number;
  today: string;
}): string[] {
  const { before, after, q, foods, logs, foodsById, trainingDaysPerWeek, minKcal, today } = args;
  const out: string[] = [];

  // Bilan chiffré
  const parts: string[] = [];
  if (before.carbsG !== after.carbsG) parts.push(`glucides ${before.carbsG} → ${after.carbsG} g`);
  if (before.fatG !== after.fatG) parts.push(`lipides ${before.fatG} → ${after.fatG} g`);
  if (before.proteinG !== after.proteinG) parts.push(`protéines ${before.proteinG} → ${after.proteinG} g`);
  if (before.calories !== after.calories) parts.push(`calories ${fr(before.calories)} → ${fr(after.calories)} kcal`);
  if (parts.length) out.push(`Nouveaux objectifs par jour : ${parts.join(", ")}.`);
  for (const n of after.customMacros ?? []) out.push(n);

  // 1. Liste du jour : ce qui change concrètement
  const opts = { dayType: "training" as const, trainingDaysPerWeek, minKcal };
  const g0 = dailyFoodGuide(before, q, foods, opts);
  const g1 = dailyFoodGuide(after, q, foods, opts);
  for (const grp of g1.groups) {
    const old = g0.groups.find((x) => x.group === grp.group);
    if (!old) continue;
    const d = grp.portions - old.portions;
    if (Math.abs(d) < 0.5) continue;
    const ex = old.foods.find((f) => f.top) ?? old.foods[0];
    const sample = ex ? `, par exemple ≈ ${fr(round5(Math.abs(d) * ex.grams))} g de ${ex.food.name.toLowerCase()} ${d < 0 ? "en moins" : "en plus"}` : "";
    const tip = d < 0 && GROUP_TIPS[grp.group] ? ` (${GROUP_TIPS[grp.group]})` : "";
    out.push(`${grp.label} : ${half(old.portions)} → ${half(grp.portions)} portions par jour${sample}${tip}.`);
  }

  // 2. Journal réel des 7 derniers jours
  const from = new Date(`${today}T12:00:00`);
  from.setDate(from.getDate() - 6);
  const since = from.toISOString().slice(0, 10);
  // Journées terminées d'abord ; à défaut, la journée en cours.
  const past = logs.filter((e) => e.date >= since && e.date < today);
  const partial = past.length === 0;
  const recent = partial ? logs.filter((e) => e.date === today) : past;
  const days = new Set(recent.map((e) => e.date)).size;
  if (days > 0) {
    type Agg = { name: string; grams: number; count: number; carbs: number; fat: number; protein: number };
    const by = new Map<string, Agg>();
    let carbs = 0;
    let fat = 0;
    for (const e of recent) {
      const f = foodsById.get(e.foodId) ?? e.foodSnapshot;
      if (!f) continue;
      const k = e.grams / 100;
      carbs += f.carbs * k;
      fat += f.fat * k;
      const a = by.get(f.name) ?? { name: f.name, grams: 0, count: 0, carbs: 0, fat: 0, protein: 0 };
      a.grams += e.grams;
      a.count += 1;
      a.carbs += f.carbs * k;
      a.fat += f.fat * k;
      a.protein += f.protein * k;
      by.set(f.name, a);
    }
    out.push(
      partial
        ? `Ton journal d'aujourd'hui (journée en cours) : ${fr(carbs)} g de glucides et ${fr(fat)} g de lipides pour l'instant.`
        : `Ton journal (${days} jour${days > 1 ? "s" : ""}) : en moyenne ${fr(carbs / days)} g de glucides et ${fr(fat / days)} g de lipides par jour.`,
    );
    for (const [key, label, target, avg] of [
      ["fat", "lipides", after.fatG, fat / days],
      ["carbs", "glucides", after.carbsG, carbs / days],
    ] as const) {
      const excess = avg - target;
      if (excess < 3) continue;
      const top = [...by.values()].sort((x, y) => y[key] - x[key]).filter((x) => x[key] / days >= 3).slice(0, 3);
      if (!top.length) continue;
      const first = top[0];
      const perDay = first[key] / days;
      const portion = first.grams / first.count;
      const share = Math.min(1, excess / perDay);
      const newPortion = round5(portion * (1 - share));
      const fix =
        share >= 1
          ? `même en le retirant, il resterait ≈ ${fr(excess - perDay)} g à trouver ailleurs`
          : `passer de ≈ ${fr(portion)} g à ≈ ${fr(newPortion)} g par prise suffirait`;
      out.push(
        `Pour les ${label} (${fr(excess)} g au-dessus du nouvel objectif) : ce qui pèse le plus, ${top.map((x) => `${x.name} (≈ ${fr(x[key] / days)} g/jour)`).join(", ")}. Le plus efficace : ${first.name}, ${fix}.`,
      );
    }
  } else {
    out.push("Note tes repas (« j'ai mangé… ») pour que je te dise précisément quels aliments réduire dans tes journées.");
  }
  return out;
}
