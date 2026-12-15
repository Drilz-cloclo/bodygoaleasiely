import type { Budget, Food, FoodLogEntry, NutritionTargets } from "@/lib/types";
import { isFoodAllowed, type FoodPrefs } from "./mealPlanner";

// Liste d'aliments du jour : au lieu de menus imposés, un nombre de « portions » par
// groupe d'aliments, calculé à partir des objectifs, et une grande liste d'aliments
// classés (les plus intéressants d'abord) avec la quantité qui correspond à une portion.

export type PortionGroup = "protein" | "carbs" | "fat" | "veg" | "fruit";
export type DayType = "training" | "rest";

export const GROUP_ORDER: PortionGroup[] = ["protein", "carbs", "veg", "fruit", "fat"];

export const GROUP_INFO: Record<PortionGroup, { label: string; portion: string; macro: "protein" | "carbs" | "fat" | null; amount: number }> = {
  protein: { label: "Protéines", portion: "1 portion ≈ 25 g de protéines", macro: "protein", amount: 25 },
  carbs: { label: "Féculents & glucides", portion: "1 portion ≈ 40 g de glucides", macro: "carbs", amount: 40 },
  veg: { label: "Légumes", portion: "1 portion ≈ 150 g", macro: null, amount: 150 },
  fruit: { label: "Fruits", portion: "1 portion ≈ 15 g de glucides (≈ 1 fruit moyen)", macro: "carbs", amount: 15 },
  fat: { label: "Bonnes graisses", portion: "1 portion ≈ 10 g de lipides", macro: "fat", amount: 10 },
};

/** Rendement approximatif cru/sec → cuit, pour aider à peser après cuisson. */
const COOKED_FACTOR: Record<string, number> = {
  rice: 3, basmati: 3, brown_rice: 2.8, pasta: 2.5, ww_pasta: 2.5, gf_pasta: 2.5, quinoa: 2.7, couscous: 2.5, bulgur: 2.5, buckwheat: 2.5,
  lentils: 2.5, split_peas: 2.5, polenta: 4, rice_noodles: 2.5, potato: 1, sweet_potato: 1, tvp: 2.5,
};

export function groupOf(food: Food): PortionGroup | null {
  if (food.category === "vegetable") return "veg";
  if (food.category === "fruit") return "fruit";
  if (food.role === "P") return "protein";
  if (food.role === "C") return "carbs";
  if (food.role === "F") return "fat";
  return null;
}

export interface PortionMacros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface GuideFood {
  food: Food;
  grams: number;
  /** « ≈ 2 œufs », « ≈ 210 g cuit »… */
  hint?: string;
  macros: PortionMacros;
  costPerPortion: number;
  score: number;
  top: boolean;
  /** Point d'attention (ex. « riche en graisses saturées »). */
  caution?: string;
}

export interface GroupGuide {
  group: PortionGroup;
  label: string;
  portionLabel: string;
  portions: number;
  foods: GuideFood[];
}

export interface DailyFoodGuide {
  dayType: DayType;
  targets: { kcal: number; protein: number; carbs: number; fat: number; fiber: number };
  /** Estimation obtenue en choisissant des aliments « moyens » de chaque groupe. */
  estimate: PortionMacros;
  groups: GroupGuide[];
  notes: string[];
}

const round5 = (g: number) => Math.max(5, Math.round(g / 5) * 5);
const roundHalf = (n: number) => Math.round(n * 2) / 2;

export function portionGrams(food: Food, group: PortionGroup): number {
  const info = GROUP_INFO[group];
  if (!info.macro) return food.id === "tomato_sauce" ? 100 : 150;
  const per100 = food[info.macro];
  if (per100 <= 0) return 0;
  return round5((info.amount / per100) * 100);
}

function macrosFor(food: Food, grams: number): PortionMacros {
  const k = grams / 100;
  return { kcal: Math.round(food.kcal * k), protein: +(food.protein * k).toFixed(1), carbs: +(food.carbs * k).toFixed(1), fat: +(food.fat * k).toFixed(1), fiber: +(food.fiber * k).toFixed(1) };
}

const BUDGET_WEIGHT: Record<Budget, number> = { low: 1.2, medium: 0.6, flexible: 0.2 };

function scoreFood(food: Food, group: PortionGroup, m: PortionMacros, cost: number, budget: Budget): { score: number; caution?: string } {
  let score = 0;
  let caution: string | undefined;
  const satFatty = food.id === "butter" || (food.category === "dairy" && food.fat > 15);
  switch (group) {
    case "protein": {
      // Densité protéique : moins de calories « annexes » pour 25 g de protéines.
      score += 10 - m.kcal / 25;
      score += Math.min(3, m.fiber / 2);
      if (food.unitLabel === "dose") score -= 1.5; // complément pratique, pas une base
      if (["ham", "bresaola", "smoked_salmon", "chicken_slices"].includes(food.id)) {
        score -= 1;
        caution = "Riche en sel : à alterner.";
      }
      if (m.fat > 10) caution = caution ?? "Plus gras : compte-le aussi comme une demi-portion de lipides.";
      break;
    }
    case "carbs":
      score += Math.min(4, m.fiber * 0.8) + Math.min(2, m.protein / 5);
      if (m.protein >= 12) caution = "Légumineuse : apporte aussi ≈ ½ portion de protéines.";
      break;
    case "fat":
      score += Math.min(4, m.fiber) + m.protein / 3;
      if (["olive_oil", "rapeseed_oil", "walnuts", "flax_seeds", "chia", "avocado", "almonds"].includes(food.id)) score += 3; // insaturés / oméga-3
      if (satFatty) {
        score -= 3;
        caution = "Riche en graisses saturées : à limiter.";
      }
      if (food.id === "dark_chocolate") caution = "Plaisir : 1 portion maximum.";
      break;
    case "veg":
      score += m.fiber + m.protein / 3;
      break;
    case "fruit":
      score += m.fiber * 1.5;
      if (food.id === "dried_apricots" || food.id === "dates") {
        score -= 1;
        caution = "Fruit sec : petite quantité, pratique autour de l'entraînement.";
      }
      break;
  }
  score -= cost * BUDGET_WEIGHT[budget];
  return { score: +score.toFixed(2), caution };
}

function hintFor(food: Food, grams: number): string | undefined {
  if (food.unitGrams && food.unitLabel) {
    const r = Math.max(0.25, Math.round((grams / food.unitGrams) * 4) / 4);
    const whole = Math.floor(r);
    const frac = { 0: "", 0.25: "¼", 0.5: "½", 0.75: "¾" }[r - whole as 0 | 0.25 | 0.5 | 0.75] ?? "";
    const qty = whole ? `${whole}${frac ? ` ${frac}` : ""}` : frac;
    return `≈ ${qty} ${food.unitLabel}${r > 1 && !food.unitLabel.endsWith("s") ? "s" : ""}`;
  }
  const f = COOKED_FACTOR[food.id];
  if (f && f !== 1) return `≈ ${round5(grams * f)} g une fois cuit`;
  return undefined;
}

/** Répartition des glucides entre jour d'entraînement et jour de repos (moyenne hebdomadaire inchangée). */
export function dayTargets(t: NutritionTargets, dayType: DayType, trainingDaysPerWeek: number, minKcal = 0) {
  const base = { kcal: t.calories, protein: t.proteinG, carbs: t.carbsG, fat: t.fatG, fiber: t.fiberG };
  const d = Math.min(6, Math.max(0, trainingDaysPerWeek));
  if (d === 0 || d === 7) return base;
  // +X g de glucides les jours d'entraînement, compensés les jours de repos (au plus −20 %).
  const up = Math.min(0.12 * t.carbsG, (0.2 * t.carbsG * (7 - d)) / d);
  const down = (up * d) / (7 - d);
  const delta = dayType === "training" ? up : -down;
  const carbs = Math.round(t.carbsG + delta);
  const kcal = Math.round(t.calories + delta * 4);
  if (kcal < minKcal) return base;
  return { ...base, carbs, kcal };
}

interface Avg {
  protein: number;
  carbs: number;
  fat: number;
  kcal: number;
  fiber: number;
}

/** Profil moyen d'une portion du groupe (tous les aliments autorisés, pour rester réaliste). */
function averageOf(list: GuideFood[]): Avg {
  const top = list;
  const a: Avg = { protein: 0, carbs: 0, fat: 0, kcal: 0, fiber: 0 };
  if (!top.length) return a;
  for (const g of top) {
    a.protein += g.macros.protein;
    a.carbs += g.macros.carbs;
    a.fat += g.macros.fat;
    a.kcal += g.macros.kcal;
    a.fiber += g.macros.fiber;
  }
  (Object.keys(a) as (keyof Avg)[]).forEach((k) => (a[k] /= top.length));
  return a;
}

export function dailyFoodGuide(
  t: NutritionTargets,
  prefs: Pick<FoodPrefs, "diet" | "allergies" | "dislikes" | "budget">,
  foods: Food[],
  opts: { dayType?: DayType; trainingDaysPerWeek?: number; minKcal?: number } = {},
): DailyFoodGuide {
  const dayType = opts.dayType ?? "training";
  const targets = dayTargets(t, dayType, opts.trainingDaysPerWeek ?? 0, opts.minKcal);
  const lists = Object.fromEntries(GROUP_ORDER.map((g) => [g, [] as GuideFood[]])) as Record<PortionGroup, GuideFood[]>;

  for (const food of foods) {
    const group = groupOf(food);
    if (!group || !isFoodAllowed(food, prefs)) continue;
    const grams = portionGrams(food, group);
    if (!grams || grams > 600) continue; // portion irréaliste (aliment trop pauvre pour ce groupe)
    const macros = macrosFor(food, grams);
    const cost = +((food.pricePerKg * grams) / 1000).toFixed(2);
    const { score, caution } = scoreFood(food, group, macros, cost, prefs.budget);
    lists[group].push({ food, grams, hint: hintFor(food, grams), macros, costPerPortion: cost, score, top: false, caution });
  }
  for (const g of GROUP_ORDER) {
    lists[g].sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name, "fr"));
    lists[g].slice(0, 4).forEach((x) => (x.top = true));
  }

  // Portions fixes : légumes (≥ 400 g/jour) et fruits selon les glucides disponibles.
  const veg = targets.kcal < 1500 ? 3 : targets.kcal > 2800 ? 4 : 3;
  const fruit = targets.carbs < 120 ? 1 : targets.carbs > 300 ? 3 : 2;
  const aV = averageOf(lists.veg);
  const aFr = averageOf(lists.fruit);
  const aP = averageOf(lists.protein);
  const aC = averageOf(lists.carbs);
  const aF = averageOf(lists.fat);
  const rest = {
    protein: targets.protein - veg * aV.protein - fruit * aFr.protein,
    carbs: targets.carbs - veg * aV.carbs - fruit * aFr.carbs,
    fat: targets.fat - veg * aV.fat - fruit * aFr.fat,
  };
  // Résolution itérative (système 3×3 à diagonale dominante), portions positives.
  let nP = 0;
  let nC = 0;
  let nF = 0;
  for (let i = 0; i < 60; i++) {
    nP = aP.protein ? Math.max(0, (rest.protein - nC * aC.protein - nF * aF.protein) / aP.protein) : 0;
    nC = aC.carbs ? Math.max(0, (rest.carbs - nP * aP.carbs - nF * aF.carbs) / aC.carbs) : 0;
    nF = aF.fat ? Math.max(0, (rest.fat - nP * aP.fat - nC * aC.fat) / aF.fat) : 0;
  }
  const portions: Record<PortionGroup, number> = {
    protein: Math.max(lists.protein.length ? 2 : 0, roundHalf(nP)),
    carbs: roundHalf(nC),
    veg,
    fruit,
    fat: Math.max(lists.fat.length ? 1 : 0, roundHalf(nF)),
  };
  const avg: Record<PortionGroup, Avg> = { protein: aP, carbs: aC, veg: aV, fruit: aFr, fat: aF };
  const estimateOf = (): PortionMacros => {
    const e: PortionMacros = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
    for (const g of GROUP_ORDER) {
      e.kcal += portions[g] * avg[g].kcal;
      e.protein += portions[g] * avg[g].protein;
      e.carbs += portions[g] * avg[g].carbs;
      e.fat += portions[g] * avg[g].fat;
      e.fiber += portions[g] * avg[g].fiber;
    }
    return e;
  };
  // Les arrondis à la demi-portion peuvent décaler les calories : correction par pas de ½ portion.
  for (let i = 0; i < 8; i++) {
    const e = estimateOf();
    if (e.kcal > targets.kcal * 1.05) {
      if (e.fat > targets.fat && portions.fat > 1) portions.fat -= 0.5;
      else if (portions.carbs > 1) portions.carbs -= 0.5;
      else break;
    } else if (e.kcal < targets.kcal * 0.95) {
      if (e.protein < targets.protein) portions.protein += 0.5;
      else portions.carbs += 0.5;
    } else break;
  }
  const estimate = estimateOf();
  (Object.keys(estimate) as (keyof PortionMacros)[]).forEach((k) => (estimate[k] = Math.round(estimate[k])));

  const notes = [
    "Choisis librement dans chaque groupe : les aliments marqués ★ sont les plus intéressants (densité nutritionnelle, fibres, prix).",
    "Quantités en poids cru ou sec, sauf mention. Répartis les portions comme tu veux dans la journée.",
    "Les estimations restent approximatives : c'est la régularité sur la semaine qui compte.",
  ];
  if (dayType === "training") notes.push("Jour d'entraînement : un peu plus de glucides, idéalement autour de la séance.");
  else notes.push("Jour de repos : un peu moins de glucides, protéines identiques pour la récupération.");

  return {
    dayType,
    targets,
    estimate,
    notes,
    groups: GROUP_ORDER.map((g) => ({ group: g, label: GROUP_INFO[g].label, portionLabel: GROUP_INFO[g].portion, portions: portions[g], foods: lists[g] })),
  };
}

/** Portions déjà consommées par groupe, d'après le journal du jour. */
export function portionsEaten(logs: FoodLogEntry[], foodsById: Map<string, Food>): Record<PortionGroup, number> {
  const out: Record<PortionGroup, number> = { protein: 0, carbs: 0, veg: 0, fruit: 0, fat: 0 };
  for (const l of logs) {
    const food = foodsById.get(l.foodId);
    if (!food) continue;
    const g = groupOf(food);
    if (!g) continue;
    const per = portionGrams(food, g);
    if (per > 0) out[g] += l.grams / per;
  }
  (Object.keys(out) as PortionGroup[]).forEach((k) => (out[k] = roundHalf(out[k])));
  return out;
}
