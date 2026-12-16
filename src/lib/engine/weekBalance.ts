import type { Food, FoodLogEntry, NutritionTargets, Questionnaire } from "@/lib/types";
import { foodLogTotals } from "./adaptation";
import { dailyFoodGuide, portionsEaten, type DailyFoodGuide, type DayType, type PortionGroup } from "./foodGuide";
import type { FoodPrefs } from "./mealPlanner";

// Équilibre de la semaine : à partir du journal (lundi → aujourd'hui), on calcule ce qu'il
// reste à manger pour que la semaine colle à la cible, puis une « journée d'équilibre »
// concrète (portions et aliments). Garde-fous : jamais de journée extrême, jamais de
// rattrapage pour compenser un excès, et pas de compensation calorique du tout en cas
// d'antécédent de trouble du comportement alimentaire.

export interface DayMacros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export type BalanceDayStatus = "logged" | "incomplete" | "empty" | "today" | "upcoming";

export interface BalanceDay {
  date: string;
  /** 0 = lundi … 6 = dimanche */
  weekday: number;
  status: BalanceDayStatus;
  totals: DayMacros;
  portions: Record<PortionGroup, number>;
}

export type BalanceStatus = "not_enough_data" | "on_track" | "under" | "over";

export interface WeekBalance {
  weekStart: string;
  today: string;
  days: BalanceDay[];
  /** Jours passés complets, comptés dans le bilan. */
  countedDays: number;
  /** Jours restants, aujourd'hui compris (1 le dimanche). */
  remainingDays: number;
  daily: DayMacros;
  consumed: DayMacros;
  target: DayMacros;
  /** Écart (cible − consommé) sur les jours comptés : positif = il manque, négatif = en trop. */
  gap: DayMacros;
  /** Cible par jour restant, avant garde-fous. */
  ideal: DayMacros;
  /** Cible recommandée par jour restant, après garde-fous. */
  recommended: DayMacros;
  /** Calories qui ne seront pas rattrapées (garde-fous) : positif = déficit laissé, négatif = excès laissé. */
  leftoverKcal: number;
  /** Portions de légumes / fruits à ajouter aujourd'hui pour rééquilibrer la semaine. */
  extraPortions: { veg: number; fruit: number };
  vegFruit: { vegEaten: number; vegTarget: number; fruitEaten: number; fruitTarget: number };
  /** Ce qui a déjà été mangé aujourd'hui. */
  todayEaten: DayMacros;
  status: BalanceStatus;
  noCompensation: boolean;
  /** Dépense des séances en plus ponctuelles de la semaine, ajoutée à la cible (kcal). */
  extraKcal: number;
  messages: string[];
}

const ZERO: DayMacros = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
const KEYS: (keyof DayMacros)[] = ["kcal", "protein", "carbs", "fat", "fiber"];
const add = (a: DayMacros, b: DayMacros): DayMacros => ({ kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat, fiber: a.fiber + b.fiber });
const scale = (a: DayMacros, k: number): DayMacros => ({ kcal: a.kcal * k, protein: a.protein * k, carbs: a.carbs * k, fat: a.fat * k, fiber: a.fiber * k });
const roundAll = (a: DayMacros): DayMacros => Object.fromEntries(KEYS.map((k) => [k, Math.round(a[k])])) as unknown as DayMacros;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Lundi de la semaine de `now` (date locale). */
export function weekStartOf(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Une journée notée sous ce seuil (part de la cible) est jugée incomplète et n'est pas comptée. */
export const INCOMPLETE_SHARE = 0.4;

export function weekBalance(
  t: NutritionTargets,
  q: Pick<Questionnaire, "medical" | "weightKg">,
  logs: FoodLogEntry[],
  foodsById: Map<string, Food>,
  opts: {
    now?: Date;
    minKcal?: number;
    vegPerDay?: number;
    fruitPerDay?: number;
    /** Dépense des séances en plus ponctuelles, par jour (0 = lundi) : ajoutée à la cible de ces jours, surtout en glucides. */
    extraKcal?: number[];
  } = {},
): WeekBalance {
  const now = opts.now ?? new Date();
  const today = iso(now);
  const monday = weekStartOf(now);
  const daily: DayMacros = { kcal: t.calories, protein: t.proteinG, carbs: t.carbsG, fat: t.fatG, fiber: t.fiberG };
  const vegPerDay = opts.vegPerDay ?? 3;
  const fruitPerDay = opts.fruitPerDay ?? 2;
  const noCompensation = q.medical.includes("eating_disorder_history");

  const days: BalanceDay[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const date = iso(d);
    const dayLogs = logs.filter((l) => l.date === date);
    const totals = foodLogTotals(dayLogs, foodsById);
    const portions = portionsEaten(dayLogs, foodsById);
    let status: BalanceDayStatus;
    if (date === today) status = "today";
    else if (date > today) status = "upcoming";
    else if (!dayLogs.length) status = "empty";
    else if (totals.kcal < daily.kcal * INCOMPLETE_SHARE) status = "incomplete";
    else status = "logged";
    days.push({ date, weekday: i, status, totals, portions });
  }

  const counted = days.filter((d) => d.status === "logged");
  const todayRow = days.find((d) => d.status === "today")!;
  const remainingDays = days.filter((d) => d.status === "today" || d.status === "upcoming").length;
  const consumed = counted.reduce((s, d) => add(s, d.totals), ZERO);
  // Séances en plus ponctuelles : leur dépense s'ajoute à la cible (énergie surtout fournie par les glucides).
  const extraOf = (d: BalanceDay) => Math.max(0, opts.extraKcal?.[d.weekday] ?? 0);
  const extraCounted = counted.reduce((s, d) => s + extraOf(d), 0);
  const extraLeft = days.filter((d) => d.status === "today" || d.status === "upcoming").reduce((s, d) => s + extraOf(d), 0);
  const extraKcal = days.reduce((s, d) => s + extraOf(d), 0);
  const extraDay: DayMacros = { ...ZERO, kcal: extraLeft / remainingDays, carbs: extraLeft / remainingDays / 4 };
  const target = add(scale(daily, counted.length), { ...ZERO, kcal: extraCounted, carbs: extraCounted / 4 });
  const gap = roundAll(Object.fromEntries(KEYS.map((k) => [k, target[k] - consumed[k]])) as unknown as DayMacros);
  const ideal = roundAll(add(add(daily, extraDay), scale(gap, 1 / remainingDays)));

  // Garde-fous : on étale l'écart sur les jours restants, dans des bornes raisonnables.
  const minKcal = Math.max(opts.minKcal ?? 0, daily.kcal * 0.85);
  const protein = clamp(ideal.protein, daily.protein, daily.protein * 1.3);
  const fat = clamp(ideal.fat, Math.max(daily.fat * 0.8, 0.6 * q.weightKg), daily.fat * 1.25);
  const kcalWanted = noCompensation ? daily.kcal + extraDay.kcal : clamp(ideal.kcal, minKcal, daily.kcal * 1.15 + extraDay.kcal);
  const carbs = clamp((kcalWanted - protein * 4 - fat * 9) / 4, daily.carbs * 0.6, daily.carbs * 1.4 + extraDay.carbs);
  let recommended: DayMacros = {
    protein,
    fat,
    carbs,
    kcal: protein * 4 + carbs * 4 + fat * 9,
    fiber: clamp(ideal.fiber, daily.fiber, daily.fiber * 1.5),
  };
  if (noCompensation) recommended = { ...add(daily, extraDay), protein: Math.max(daily.protein, protein), fiber: recommended.fiber };
  recommended = roundAll(recommended);
  const leftoverKcal = Math.round((ideal.kcal - recommended.kcal) * remainingDays);

  // Légumes et fruits : on regarde les jours comptés, et on propose un rattrapage modeste.
  const vegEaten = counted.reduce((s, d) => s + d.portions.veg, 0);
  const fruitEaten = counted.reduce((s, d) => s + d.portions.fruit, 0);
  const vegTarget = vegPerDay * counted.length;
  const fruitTarget = fruitPerDay * counted.length;
  const extraPortions = {
    veg: Math.min(2, Math.max(0, Math.round((vegTarget - vegEaten) / remainingDays))),
    fruit: Math.min(1, Math.max(0, Math.round((fruitTarget - fruitEaten) / remainingDays))),
  };

  const messages: string[] = [];
  let status: BalanceStatus;
  if (counted.length < 2) {
    status = "not_enough_data";
    messages.push(
      counted.length
        ? "Un seul jour complet noté cette semaine : continue à remplir ton journal pour que le bilan soit fiable."
        : "Note tes repas dans le journal pendant la semaine : dès 2 jours complets, on te dit exactement quoi manger pour équilibrer.",
    );
  } else {
    const pct = gap.kcal / target.kcal;
    status = Math.abs(pct) < 0.04 ? "on_track" : pct > 0 ? "under" : "over";
    if (noCompensation) {
      messages.push("Ton bilan se concentre sur la régularité et la variété (protéines, légumes, fruits), sans rattrapage de calories : garde ta journée habituelle.");
    } else if (status === "on_track") {
      messages.push("Ta semaine est déjà équilibrée : garde ta journée habituelle.");
    } else if (status === "under") {
      messages.push(`Il te manque environ ${Math.round(gap.kcal)} kcal sur la semaine : ${remainingDays > 1 ? `tes ${remainingDays} derniers jours sont` : "ta journée est"} un peu plus généreu${remainingDays > 1 ? "x" : "se"}.`);
    } else {
      messages.push(`Tu as dépassé d'environ ${Math.round(-gap.kcal)} kcal : ${remainingDays > 1 ? `tes ${remainingDays} derniers jours sont` : "ta journée est"} un peu plus légère${remainingDays > 1 ? "s" : ""}, sans excès.`);
    }
    if (!noCompensation && leftoverKcal > 150) {
      messages.push(`On ne rattrape pas tout d'un coup : ${leftoverKcal} kcal restent de côté, c'est sans conséquence sur ta progression.`);
    } else if (!noCompensation && leftoverKcal < -150) {
      messages.push(`Le reste de l'écart (${-leftoverKcal} kcal) n'est pas à compenser : un écart ponctuel ne change pas la tendance, on ne fait jamais de journée extrême.`);
    }
    if (gap.protein > 15) messages.push(`Protéines un peu justes cette semaine (−${Math.round(gap.protein)} g) : on en ajoute un peu.`);
    if (extraPortions.veg || extraPortions.fruit) {
      const parts = [extraPortions.veg ? `${extraPortions.veg} portion${extraPortions.veg > 1 ? "s" : ""} de légumes` : "", extraPortions.fruit ? `${extraPortions.fruit} fruit` : ""].filter(Boolean);
      messages.push(`Légumes et fruits en retrait (${vegEaten}/${vegTarget} portions de légumes, ${fruitEaten}/${fruitTarget} de fruits) : ajoute ${parts.join(" et ")} aujourd'hui.`);
    }
  }
  if (extraKcal > 0)
    messages.push(`Séance en plus cette semaine : ≈ ${Math.round(extraKcal)} kcal dépensées en plus, ajoutées à ta cible (surtout en glucides, pour récupérer).`);
  const skipped = days.filter((d) => d.status === "incomplete").length;
  const empty = days.filter((d) => d.status === "empty").length;
  if (skipped) messages.push(`${skipped} jour${skipped > 1 ? "s" : ""} trop peu rempli${skipped > 1 ? "s" : ""} (moins de ${Math.round(INCOMPLETE_SHARE * 100)} % de la cible) : non compté${skipped > 1 ? "s" : ""}, pour ne pas fausser le bilan.`);
  if (empty) messages.push(`${empty} jour${empty > 1 ? "s" : ""} sans journal : ignoré${empty > 1 ? "s" : ""} (on ne suppose pas que tu n'as rien mangé).`);

  return {
    weekStart: iso(monday),
    today,
    days,
    countedDays: counted.length,
    remainingDays,
    daily,
    consumed: roundAll(consumed),
    target: roundAll(target),
    gap,
    ideal,
    recommended: status === "not_enough_data" ? roundAll(add(daily, extraDay)) : recommended,
    leftoverKcal: status === "not_enough_data" ? 0 : leftoverKcal,
    extraPortions: status === "not_enough_data" ? { veg: 0, fruit: 0 } : extraPortions,
    vegFruit: { vegEaten, vegTarget, fruitEaten, fruitTarget },
    todayEaten: todayRow.totals,
    status,
    noCompensation,
    extraKcal: Math.round(extraKcal),
    messages,
  };
}

/** Liste d'aliments de la journée d'équilibre : la liste du jour habituelle, recalculée sur la cible recommandée. */
export function balanceDayGuide(
  b: WeekBalance,
  t: NutritionTargets,
  prefs: Pick<FoodPrefs, "diet" | "allergies" | "dislikes" | "budget">,
  foods: Food[],
  dayType: DayType,
): DailyFoodGuide {
  const r = b.recommended;
  const guide = dailyFoodGuide({ ...t, calories: r.kcal, proteinG: r.protein, carbsG: r.carbs, fatG: r.fat, fiberG: r.fiber }, prefs, foods, { dayType, trainingDaysPerWeek: 0 });
  guide.groups = guide.groups.map((g) =>
    g.group === "veg" ? { ...g, portions: g.portions + b.extraPortions.veg } : g.group === "fruit" ? { ...g, portions: g.portions + b.extraPortions.fruit } : g,
  );
  guide.notes = guide.notes.filter((n) => !n.startsWith("Jour d'"));
  return guide;
}
