import type { Food, FoodLogEntry, GeneratedPlan, Level, ProgressLog, Questionnaire, WorkoutSessionLog } from "@/lib/types";
import type { EngineConfig } from "./config";
import { countSessions, recurringTarget } from "./schedule";

export const DAY_MS = 86400000;
export const toISODate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};
export const parseDate = (s: string) => new Date(s + "T12:00:00");
export const daysBetween = (a: string, b: string) => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / DAY_MS);

export interface WeightPoint {
  date: string;
  weight: number;
  avg7: number;
}

/** Moyenne mobile sur 7 jours calendaires (moyenne des pesées disponibles dans la fenêtre). */
export function weightSeries(logs: ProgressLog[]): WeightPoint[] {
  const pts = logs
    .filter((l) => typeof l.weightKg === "number" && l.weightKg > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  // une pesée par jour (la dernière saisie)
  const byDay = new Map<string, number>();
  for (const p of pts) byDay.set(p.date, p.weightKg as number);
  const days = [...byDay.entries()];
  return days.map(([date, weight]) => {
    const window = days.filter(([d]) => {
      const diff = daysBetween(d, date);
      return diff >= 0 && diff < 7;
    });
    const avg7 = window.reduce((a, [, w]) => a + w, 0) / window.length;
    return { date, weight, avg7: Math.round(avg7 * 100) / 100 };
  });
}

/** Pente de régression linéaire (kg/semaine) sur les pesées des `windowDays` derniers jours. */
export function weightTrendPerWeek(logs: ProgressLog[], windowDays = 21, today = new Date()): { slopeKgPerWeek: number; points: number; spanDays: number } | null {
  const series = weightSeries(logs);
  const end = toISODate(today);
  const recent = series.filter((p) => daysBetween(p.date, end) < windowDays && daysBetween(p.date, end) >= 0);
  if (recent.length < 3) return null;
  const x = recent.map((p) => daysBetween(recent[0].date, p.date));
  const y = recent.map((p) => p.weight);
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (x[i] - mx) * (y[i] - my);
    den += (x[i] - mx) ** 2;
  }
  if (den === 0) return null;
  return { slopeKgPerWeek: Math.round((num / den) * 7 * 1000) / 1000, points: n, spanDays: x[n - 1] - x[0] };
}

export function foodLogTotals(entries: FoodLogEntry[], foods: Map<string, Food>) {
  let kcal = 0, protein = 0, carbs = 0, fat = 0, fiber = 0;
  for (const e of entries) {
    const f = foods.get(e.foodId) ?? e.foodSnapshot;
    if (!f) continue;
    const k = e.grams / 100;
    kcal += f.kcal * k;
    protein += f.protein * k;
    carbs += f.carbs * k;
    fat += f.fat * k;
    fiber += f.fiber * k;
  }
  const r = (v: number) => Math.round(v);
  return { kcal: r(kcal), protein: r(protein), carbs: r(carbs), fat: r(fat), fiber: r(fiber) };
}

export function dailyIntake(entries: FoodLogEntry[], foods: Map<string, Food>): Map<string, ReturnType<typeof foodLogTotals>> {
  const byDay = new Map<string, FoodLogEntry[]>();
  for (const e of entries) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  return new Map([...byDay.entries()].map(([d, list]) => [d, foodLogTotals(list, foods)]));
}

export interface Recalibration {
  status: "insufficient_data" | "on_track" | "adjust";
  currentCalories: number;
  recommendedCalories: number;
  deltaKcal: number;
  observedTdee?: number;
  weeklyRatePct?: number;
  reason: string;
  details: string[];
  suggestion?: string;
}

/**
 * Recalibrage après plusieurs semaines de données réelles.
 * - Avec un journal alimentaire suffisant : TDEE observé = apport moyen − variation de poids × 7 700 kcal.
 * - Sinon : règles sur la vitesse d'évolution du poids (moyenne lissée) selon la phase.
 * Les variations sont plafonnées (±200 kcal) et jamais sous le plancher de sécurité.
 */
export function recalibrate(q: Questionnaire, plan: GeneratedPlan, currentCalories: number, progress: ProgressLog[], foodLogs: FoodLogEntry[], foods: Map<string, Food>, cfg: EngineConfig, today = new Date()): Recalibration {
  const a = cfg.adaptation;
  const floor = Math.max(cfg.goals.minKcal[q.sex], plan.energy.bmrUsed);
  const details: string[] = [];
  const trend = weightTrendPerWeek(progress, 28, today);
  const base = { currentCalories, recommendedCalories: currentCalories, deltaKcal: 0 };

  if (!trend || trend.spanDays < a.minDaysWeight || trend.points < 8) {
    return { ...base, status: "insufficient_data", reason: `Il faut au moins ${a.minDaysWeight} jours et 8 pesées pour analyser une tendance fiable.`, details: trend ? [`${trend.points} pesées sur ${trend.spanDays} jours pour l'instant.`] : ["Pas encore assez de pesées."] };
  }
  const series = weightSeries(progress);
  const avgWeight = series.slice(-7).reduce((s, p) => s + p.weight, 0) / Math.min(7, series.length);
  const ratePct = (trend.slopeKgPerWeek / avgWeight) * 100;
  details.push(`Tendance lissée : ${trend.slopeKgPerWeek > 0 ? "+" : ""}${trend.slopeKgPerWeek.toFixed(2)} kg/semaine (${ratePct.toFixed(2)} %/sem.) sur ${trend.points} pesées.`);

  // Journal alimentaire : jours "complets" = au moins 50 % de la cible
  const end = toISODate(today);
  const intake = [...dailyIntake(foodLogs, foods).entries()].filter(([d, t]) => daysBetween(d, end) < 28 && daysBetween(d, end) >= 0 && t.kcal >= currentCalories * 0.5);
  let delta = 0;
  let observedTdee: number | undefined;
  const phase = plan.nutrition.phase;

  if (intake.length >= a.minDaysIntake) {
    const avgIntake = intake.reduce((s, [, t]) => s + t.kcal, 0) / intake.length;
    observedTdee = Math.round(avgIntake - (trend.slopeKgPerWeek / 7) * cfg.goals.kcalPerKg);
    const w = Math.min(0.7, 0.2 + intake.length / 42);
    const blended = (1 - w) * plan.energy.tdee + w * observedTdee;
    const target = blended + plan.nutrition.adjustmentKcal;
    delta = target - currentCalories;
    details.push(`Apport moyen journalisé : ${Math.round(avgIntake)} kcal sur ${intake.length} jours.`);
    details.push(`Dépense observée ≈ ${observedTdee} kcal (estimation initiale ${plan.energy.tdee} kcal, pondération des données réelles ${Math.round(w * 100)} %).`);
  } else {
    details.push(`Journal alimentaire insuffisant (${intake.length} jours complets) : ajustement fondé sur la tendance du poids.`);
    if (phase === "cut") {
      if (ratePct > -a.cutMinLossPctPerWeek) delta = -150;
      else if (ratePct < -a.cutMaxLossPctPerWeek) delta = 150;
    } else if (phase === "lean_bulk") {
      const max = a.bulkMaxGainPctPerWeek[q.level as Level];
      if (ratePct < a.bulkMinGainPctPerWeek) delta = 150;
      else if (ratePct > max) delta = -100;
    } else {
      if (ratePct > 0.25) delta = -100;
      else if (ratePct < -0.75) delta = 100;
    }
  }

  delta = Math.max(-a.maxStepKcal, Math.min(a.maxStepKcal, delta));
  let recommended = Math.round((currentCalories + delta) / 10) * 10;
  if (recommended < floor) recommended = Math.round(floor / 10) * 10;
  delta = recommended - currentCalories;

  if (Math.abs(delta) < 50) {
    return { ...base, status: "on_track", observedTdee, weeklyRatePct: Math.round(ratePct * 100) / 100, reason: "Ton évolution correspond à l'objectif : on ne change rien.", details };
  }
  const reason = delta < 0
    ? "Ton poids évolue moins vite que prévu pour ta phase : un léger ajustement est proposé."
    : "Ton évolution est plus rapide (ou plus basse) que prévu : on remonte légèrement les apports pour préserver muscle et énergie.";
  const suggestion = delta < 0 && phase === "cut" ? "Alternative sans toucher aux calories : ajouter environ 1 500 pas par jour." : undefined;
  return { status: "adjust", currentCalories, recommendedCalories: recommended, deltaKcal: delta, observedTdee, weeklyRatePct: Math.round(ratePct * 100) / 100, reason, details, suggestion };
}

export interface Adherence {
  score: number; // 0..100
  workoutsDone: number;
  workoutsPlanned: number;
  foodDays: number;
  weighIns: number;
  stepsDaysMet: number;
  stepsDaysLogged: number;
}

/** Adhérence sur les 7 derniers jours. Les composantes non suivies ne pénalisent pas l'utilisateur. */
export function adherence(plan: GeneratedPlan, progress: ProgressLog[], workouts: WorkoutSessionLog[], foodLogs: FoodLogEntry[], today = new Date(), days = 7): Adherence {
  const end = toISODate(today);
  // La fenêtre ne remonte pas avant le début du plan : un nouvel utilisateur n'est pas jugé
  // sur des jours où il n'avait pas encore de programme.
  const planAge = plan.createdAt ? daysBetween(plan.createdAt.slice(0, 10), end) + 1 : days;
  days = Math.max(1, Math.min(days, planAge));
  const inWindow = (d: string) => daysBetween(d, end) >= 0 && daysBetween(d, end) < days;
  const workoutsDone = countSessions(workouts.filter((w) => inWindow(w.date)));
  const workoutsPlanned = Math.floor((recurringTarget(plan.training) * days) / 7);
  const foodDays = new Set(foodLogs.filter((f) => inWindow(f.date)).map((f) => f.date)).size;
  const weighIns = progress.filter((p) => inWindow(p.date) && p.weightKg).length;
  const stepLogs = progress.filter((p) => inWindow(p.date) && typeof p.steps === "number");
  const stepsDaysMet = stepLogs.filter((p) => (p.steps ?? 0) >= plan.stepsTarget * 0.9).length;

  const parts: number[] = [];
  if (workoutsPlanned > 0 || workoutsDone > 0) parts.push(Math.min(1, workoutsDone / Math.max(1, workoutsPlanned)));
  if (foodDays > 0) parts.push(Math.min(1, foodDays / days));
  if (stepLogs.length > 0) parts.push(stepsDaysMet / stepLogs.length);
  // Rien d'attendu ni de noté sur la période (premier jour) : pas de pénalité
  const score = parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) : 100;
  return { score, workoutsDone, workoutsPlanned, foodDays, weighIns, stepsDaysMet, stepsDaysLogged: stepLogs.length };
}
