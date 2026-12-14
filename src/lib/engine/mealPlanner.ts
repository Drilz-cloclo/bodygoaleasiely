import type { DayMealPlan, Food, FoodCategory, MacroRole, MealItem, MealPlan, MealType, NutritionTargets, PlannedMeal, Questionnaire, Recipe } from "@/lib/types";

export type FoodPrefs = Pick<Questionnaire, "diet" | "allergies" | "dislikes" | "budget" | "cooking" | "variety" | "mealsPerDay">;

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export function isFoodAllowed(food: Food, prefs: Pick<FoodPrefs, "diet" | "allergies" | "dislikes">): boolean {
  if (prefs.dislikes.includes(food.id)) return false;
  if (food.allergens.some((a) => prefs.allergies.includes(a))) return false;
  switch (prefs.diet) {
    case "vegan":
      return food.animal === "none";
    case "vegetarian":
      return ["none", "dairy", "egg"].includes(food.animal);
    case "pescatarian":
      return ["none", "dairy", "egg", "fish", "shellfish"].includes(food.animal);
    case "halal":
    case "no_pork":
      return food.animal !== "pork";
    default:
      return true;
  }
}

export function itemMacros(items: MealItem[], foods: Map<string, Food>): Macros {
  const m: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  for (const it of items) {
    const f = foods.get(it.foodId);
    if (!f) continue;
    const k = it.grams / 100;
    m.kcal += f.kcal * k;
    m.protein += f.protein * k;
    m.carbs += f.carbs * k;
    m.fat += f.fat * k;
    m.fiber += f.fiber * k;
  }
  return m;
}

export function roundMacros(m: Macros): Macros {
  return { kcal: Math.round(m.kcal), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat), fiber: Math.round(m.fiber) };
}

export function itemCost(items: MealItem[], foods: Map<string, Food>): number {
  return items.reduce((s, it) => s + ((foods.get(it.foodId)?.pricePerKg ?? 0) * it.grams) / 1000, 0);
}

const ROLE_KEY: Record<MacroRole, keyof Macros> = { P: "protein", C: "carbs", F: "fat", V: "kcal", X: "kcal" };
const COMPATIBLE_CATEGORIES: Partial<Record<FoodCategory, FoodCategory[]>> = {
  protein: ["protein", "dairy"],
  dairy: ["dairy", "protein"],
  starch: ["starch", "fruit"],
  fruit: ["fruit", "starch"],
};

/** Grammage équivalent : même quantité du macronutriment clé du rôle (ou mêmes calories). */
export function equivalentGrams(from: Food, grams: number, to: Food, role: MacroRole): number {
  if (role === "V") return grams;
  const key = ROLE_KEY[role];
  const a = from[key as "kcal"] as number;
  const b = to[key as "kcal"] as number;
  if (!a || !b) return grams;
  return Math.round(((grams * a) / b) / 5) * 5;
}

export function substitutesFor(food: Food, role: MacroRole, prefs: Pick<FoodPrefs, "diet" | "allergies" | "dislikes">, foods: Food[]): Food[] {
  const cats = COMPATIBLE_CATEGORIES[food.category] ?? [food.category];
  const key = ROLE_KEY[role];
  const density = (f: Food) => (f[key as "kcal"] as number) / Math.max(1, f.kcal);
  return foods
    .filter((f) => f.id !== food.id && cats.includes(f.category) && (f.role === role || role === "X" || role === "V") && isFoodAllowed(f, prefs))
    .sort((a, b) => Math.abs(density(a) - density(food)) - Math.abs(density(b) - density(food)) || (f2(a) - f2(b)));
  function f2(f: Food) {
    return f.category === food.category ? 0 : 1;
  }
}

export interface ResolvedRecipe {
  recipe: Recipe;
  items: (MealItem & { role: MacroRole })[];
  substitutions: { from: string; to: string }[];
}

export function resolveRecipe(recipe: Recipe, prefs: Pick<FoodPrefs, "diet" | "allergies" | "dislikes">, foods: Food[], byId: Map<string, Food>): ResolvedRecipe | null {
  const items: ResolvedRecipe["items"] = [];
  const substitutions: ResolvedRecipe["substitutions"] = [];
  for (const ing of recipe.ingredients) {
    const f = byId.get(ing.foodId);
    if (!f) return null;
    if (isFoodAllowed(f, prefs)) {
      items.push({ foodId: f.id, grams: ing.grams, role: ing.role });
      continue;
    }
    const sub = substitutesFor(f, ing.role, prefs, foods)[0];
    if (!sub) {
      if (ing.role === "V" || ing.role === "X") continue; // ingrédient secondaire retiré
      return null;
    }
    const g = equivalentGrams(f, ing.grams, sub, ing.role);
    if (g > ing.grams * 2.5) return null; // substitution incohérente
    items.push({ foodId: sub.id, grams: g, role: ing.role });
    substitutions.push({ from: f.id, to: sub.id });
  }
  if (!items.some((i) => i.role === "P") && !items.some((i) => i.role === "C")) return null;
  return { recipe, items, substitutions };
}

/**
 * Mise à l'échelle par groupes (P, C, F) pour approcher la cible du repas.
 * Moindres carrés pondérés sous contraintes de bornes, résolus par descente par coordonnées.
 */
export function scaleItems(items: ResolvedRecipe["items"], target: Omit<Macros, "fiber">, byId: Map<string, Food>, bounds: [number, number] = [0.35, 3.2]): MealItem[] {
  const groups: MacroRole[] = ["P", "C", "F"];
  const macroKeys = ["protein", "carbs", "fat", "kcal"] as const;
  const weights = { protein: 4, carbs: 1, fat: 0.6, kcal: 2.5 };
  const contrib = (role: MacroRole) => {
    const m = itemMacros(items.filter((i) => i.role === role), byId);
    return { protein: m.protein, carbs: m.carbs, fat: m.fat, kcal: m.kcal };
  };
  const fixed = items.filter((i) => !groups.includes(i.role));
  const fx = itemMacros(fixed, byId);
  const A = Object.fromEntries(groups.map((g) => [g, contrib(g)])) as Record<string, Record<(typeof macroKeys)[number], number>>;
  const present = groups.filter((g) => items.some((i) => i.role === g));
  const sc: Record<string, number> = { P: 1, C: 1, F: 1 };
  const b = {
    protein: target.protein - fx.protein,
    carbs: target.carbs - fx.carbs,
    fat: target.fat - fx.fat,
    kcal: target.kcal - fx.kcal,
  };
  for (let iter = 0; iter < 60; iter++) {
    for (const g of present) {
      // minimise Σ w_k/t_k² (Σ_g A_kg s_g − b_k)² par rapport à s_g
      let num = 0;
      let den = 0;
      for (const k of macroKeys) {
        const norm = weights[k] / Math.max(1, Math.abs(target[k])) ** 2;
        const others = present.filter((x) => x !== g).reduce((s, x) => s + A[x][k] * sc[x], 0);
        num += norm * A[g][k] * (b[k] - others);
        den += norm * A[g][k] * A[g][k];
      }
      if (den > 0) sc[g] = Math.min(bounds[1], Math.max(bounds[0], num / den));
    }
  }
  return items.map((i) => {
    const raw = groups.includes(i.role) ? i.grams * sc[i.role] : i.grams;
    const f = byId.get(i.foodId);
    const step = f?.category === "fat" && raw < 30 ? 1 : 5;
    return { foodId: i.foodId, grams: Math.max(step, Math.round(raw / step) * step) };
  });
}

export function mealSlots(mealsPerDay: number): { type: MealType; share: number; label: string }[] {
  switch (mealsPerDay) {
    case 2:
      return [
        { type: "lunch", share: 0.5, label: "Déjeuner" },
        { type: "dinner", share: 0.5, label: "Dîner" },
      ];
    case 4:
      return [
        { type: "breakfast", share: 0.25, label: "Petit-déjeuner" },
        { type: "lunch", share: 0.35, label: "Déjeuner" },
        { type: "snack", share: 0.12, label: "Collation" },
        { type: "dinner", share: 0.28, label: "Dîner" },
      ];
    case 5:
      return [
        { type: "breakfast", share: 0.2, label: "Petit-déjeuner" },
        { type: "snack", share: 0.1, label: "Collation du matin" },
        { type: "lunch", share: 0.3, label: "Déjeuner" },
        { type: "snack", share: 0.15, label: "Collation" },
        { type: "dinner", share: 0.25, label: "Dîner" },
      ];
    default:
      return [
        { type: "breakfast", share: 0.3, label: "Petit-déjeuner" },
        { type: "lunch", share: 0.38, label: "Déjeuner" },
        { type: "dinner", share: 0.32, label: "Dîner" },
      ];
  }
}

function targetShare(t: NutritionTargets, share: number) {
  return { kcal: t.calories * share, protein: t.proteinG * share, carbs: t.carbsG * share, fat: t.fatG * share };
}

export function buildMeal(resolved: ResolvedRecipe, type: MealType, label: string, target: Omit<Macros, "fiber">, byId: Map<string, Food>, id: string): PlannedMeal {
  return { id, type, label, recipeId: resolved.recipe.id, items: scaleItems(resolved.items, target, byId) };
}

function scoreRecipe(res: ResolvedRecipe, prefs: FoodPrefs, uses: number, byId: Map<string, Food>, target: Omit<Macros, "fiber">): number {
  let score = 0;
  score -= res.substitutions.length * 3;
  if (prefs.cooking === "quick" && res.recipe.prepMinutes > 20) score -= 4;
  if (prefs.cooking === "elaborate" && res.recipe.prepMinutes >= 20) score += 1;
  const scaled = scaleItems(res.items, target, byId);
  const m = itemMacros(scaled, byId);
  const cost = itemCost(scaled, byId);
  const costPer500 = (cost / Math.max(1, m.kcal)) * 500;
  if (prefs.budget === "low") score -= costPer500 * 2.5;
  else if (prefs.budget === "medium") score -= costPer500 * 1;
  // précision des macros
  score -= Math.abs(m.protein - target.protein) / Math.max(10, target.protein) * 6;
  score -= Math.abs(m.kcal - target.kcal) / Math.max(100, target.kcal) * 6;
  score -= (Math.max(0, m.fat - target.fat) / Math.max(8, target.fat)) * 5;
  if (prefs.variety === "vary") score -= uses * 2.5;
  else score += Math.min(uses, 3) * 1.5;
  return score;
}

export function generateMealPlan(targets: NutritionTargets, prefs: FoodPrefs, foods: Food[], recipes: Recipe[], now = new Date()): MealPlan {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const slots = mealSlots(prefs.mealsPerDay);
  const resolved = recipes.map((r) => resolveRecipe(r, prefs, foods, byId)).filter((x): x is ResolvedRecipe => x !== null);
  const uses = new Map<string, number>();
  const notes: string[] = [];
  const days: DayMealPlan[] = [];
  const lastUsedDay = new Map<string, number>();

  for (let d = 0; d < 7; d++) {
    const usedToday = new Set<string>();
    const meals: PlannedMeal[] = slots.map((slot, si) => {
      const target = targetShare(targets, slot.share);
      let pool = resolved.filter((r) => r.recipe.mealTypes.includes(slot.type) && !usedToday.has(r.recipe.id));
      if (!pool.length) pool = resolved.filter((r) => !usedToday.has(r.recipe.id));
      if (!pool.length) pool = resolved;
      if (!pool.length) return null;
      const ranked = pool
        .map((r) => {
          let sc = scoreRecipe(r, prefs, uses.get(r.recipe.id) ?? 0, byId, target);
          const last = lastUsedDay.get(r.recipe.id);
          if (prefs.variety === "vary" && last !== undefined && d - last < 2) sc -= 6;
          return { r, sc };
        })
        .sort((a, b) => b.sc - a.sc || a.r.recipe.id.localeCompare(b.r.recipe.id));
      // Mode "répéter" : rotation entre les 2 meilleures options
      const chosen = prefs.variety === "repeat" ? ranked[Math.min(ranked.length - 1, d % 2)].r : ranked[0].r;
      usedToday.add(chosen.recipe.id);
      uses.set(chosen.recipe.id, (uses.get(chosen.recipe.id) ?? 0) + 1);
      lastUsedDay.set(chosen.recipe.id, d);
      return buildMeal(chosen, slot.type, slot.label, target, byId, `d${d}-m${si}`);
    }).filter((m): m is PlannedMeal => m !== null);
    days.push({ day: d, meals });
  }

  if (!resolved.length) notes.push("Aucune recette compatible avec tes contraintes : ajoute des aliments ou des recettes depuis l'onglet Nutrition.");
  const subs = new Set(resolved.flatMap((r) => r.substitutions.map((s) => `${byId.get(s.from)?.name} → ${byId.get(s.to)?.name}`)));
  if (subs.size) notes.push(`Substitutions automatiques selon ton régime/allergies : ${[...subs].slice(0, 6).join(", ")}${subs.size > 6 ? "…" : ""}.`);
  if (prefs.diet === "halal") notes.push("Régime halal : choisis des viandes certifiées halal ; le porc est exclu.");
  const avgProtein = days.reduce((s, d) => s + itemMacros(d.meals.flatMap((m) => m.items), byId).protein, 0) / 7;
  if (avgProtein < targets.proteinG * 0.9) notes.push(`Avec tes contraintes, les menus apportent ≈ ${Math.round(avgProtein)} g de protéines/jour (cible ${targets.proteinG} g) : une collation riche en protéines peut aider.`);
  return { days, generatedAt: now.toISOString(), notes };
}

export function dayTotals(day: DayMealPlan, byId: Map<string, Food>): Macros {
  return roundMacros(itemMacros(day.meals.flatMap((m) => m.items), byId));
}

/** Remplace un aliment d'un repas en conservant l'apport du macronutriment clé. */
export function replaceFoodInMeal(meal: PlannedMeal, oldFoodId: string, newFoodId: string, byId: Map<string, Food>): PlannedMeal {
  const oldF = byId.get(oldFoodId);
  const newF = byId.get(newFoodId);
  if (!oldF || !newF) return meal;
  return {
    ...meal,
    items: meal.items.map((it) => {
      if (it.foodId !== oldFoodId) return it;
      const g = Math.min(it.grams * 3, equivalentGrams(oldF, it.grams, newF, oldF.role));
      return { foodId: newFoodId, grams: Math.max(5, g) };
    }),
  };
}

export function foodReplacementOptions(foodId: string, prefs: Pick<FoodPrefs, "diet" | "allergies" | "dislikes">, foods: Food[], byId: Map<string, Food>, grams: number) {
  const f = byId.get(foodId);
  if (!f) return [];
  return substitutesFor(f, f.role, prefs, foods)
    .slice(0, 8)
    .map((s) => {
      const g = Math.min(grams * 3, equivalentGrams(f, grams, s, f.role));
      const before = itemMacros([{ foodId, grams }], byId);
      const after = itemMacros([{ foodId: s.id, grams: g }], byId);
      return { food: s, grams: g, kcalDelta: Math.round(after.kcal - before.kcal), proteinDelta: Math.round(after.protein - before.protein) };
    });
}

/** Remplace un repas par une autre recette, remise à l'échelle sur les mêmes apports. */
export function replaceMeal(meal: PlannedMeal, recipe: Recipe, prefs: Pick<FoodPrefs, "diet" | "allergies" | "dislikes">, foods: Food[], byId: Map<string, Food>): PlannedMeal | null {
  const res = resolveRecipe(recipe, prefs, foods, byId);
  if (!res) return null;
  const m = itemMacros(meal.items, byId);
  return buildMeal(res, meal.type, meal.label, { kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat }, byId, meal.id);
}

export interface ShoppingLine {
  food: Food;
  grams: number;
  cost: number;
}

export function shoppingList(plan: MealPlan, byId: Map<string, Food>, dayIndexes: number[] = [0, 1, 2, 3, 4, 5, 6]) {
  const totals = new Map<string, number>();
  for (const d of plan.days.filter((x) => dayIndexes.includes(x.day))) {
    for (const m of d.meals) for (const it of m.items) totals.set(it.foodId, (totals.get(it.foodId) ?? 0) + it.grams);
  }
  const lines: ShoppingLine[] = [...totals.entries()]
    .map(([id, grams]) => {
      const food = byId.get(id);
      return food ? { food, grams: Math.ceil(grams / 10) * 10, cost: (food.pricePerKg * grams) / 1000 } : null;
    })
    .filter((x): x is ShoppingLine => x !== null)
    .sort((a, b) => a.food.category.localeCompare(b.food.category) || a.food.name.localeCompare(b.food.name));
  const total = lines.reduce((s, l) => s + l.cost, 0);
  return { lines, total: Math.round(total * 100) / 100 };
}
