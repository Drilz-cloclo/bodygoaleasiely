import type { Food, GeneratedPlan, UserData } from "@/lib/types";
import { daysBetween, foodLogTotals, toISODate, weightSeries } from "./adaptation";

export interface PeriodReview {
  start: string;
  end: string;
  days: number;
  weightStartAvg: number | null;
  weightEndAvg: number | null;
  weightChangeKg: number | null;
  weighIns: number;
  workoutsDone: number;
  workoutsPlanned: number;
  setsCompleted: number;
  foodDays: number;
  avgKcal: number | null;
  avgProtein: number | null;
  avgSteps: number | null;
  avgSleep: number | null;
  highlights: string[];
  focus: string[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

/**
 * Bilan d'une période (semaine, mois). Compare des MOYENNES de poids (début vs fin) pour ne pas
 * sur-interpréter une pesée isolée. Les messages sont factuels et sans culpabilisation.
 */
export function periodReview(data: Pick<UserData, "progress" | "workouts" | "foodLogs">, plan: GeneratedPlan, foods: Map<string, Food>, end: Date, days: number): PeriodReview {
  const endKey = toISODate(end);
  const startDate = new Date(end);
  startDate.setDate(end.getDate() - (days - 1));
  const startKey = toISODate(startDate);
  const inP = (d: string) => daysBetween(startKey, d) >= 0 && daysBetween(d, endKey) >= 0;

  const series = weightSeries(data.progress).filter((p) => inP(p.date));
  const firstWindow = series.filter((p) => daysBetween(startKey, p.date) < Math.max(3, Math.round(days / 4)));
  const lastWindow = series.filter((p) => daysBetween(p.date, endKey) < Math.max(3, Math.round(days / 4)));
  const ws = series.length >= 2 ? mean(firstWindow.map((p) => p.weight)) : null;
  const we = series.length >= 2 ? mean(lastWindow.map((p) => p.weight)) : null;
  const change = ws !== null && we !== null && firstWindow[0]?.date !== lastWindow.at(-1)?.date ? Math.round((we - ws) * 100) / 100 : null;

  const workouts = data.workouts.filter((w) => inP(w.date));
  const sessions = new Set(workouts.map((w) => w.date)).size;
  const planned = Math.round((plan.training.daysPerWeek * days) / 7);
  const sets = workouts.reduce((s, w) => s + w.sets.filter((x) => x.completed).length, 0);
  const foodDates = [...new Set(data.foodLogs.filter((f) => inP(f.date)).map((f) => f.date))];
  const intakes = foodDates.map((d) => foodLogTotals(data.foodLogs.filter((f) => f.date === d), foods));
  const prog = data.progress.filter((p) => inP(p.date));
  const steps = prog.map((p) => p.steps).filter((x): x is number => typeof x === "number");
  const sleep = prog.map((p) => p.sleepHours).filter((x): x is number => typeof x === "number");

  const avgKcal = mean(intakes.map((i) => i.kcal));
  const avgProtein = mean(intakes.map((i) => i.protein));
  const avgSteps = mean(steps);
  const avgSleep = mean(sleep);

  const highlights: string[] = [];
  const focus: string[] = [];
  if (sessions >= planned && planned > 0) highlights.push(`Toutes les séances prévues réalisées (${sessions}/${planned}).`);
  else if (sessions > 0) highlights.push(`${sessions} séance(s) réalisée(s) sur ${planned} prévue(s).`);
  else focus.push("Reprendre avec une séance, même courte : c'est la régularité qui fait la différence.");
  if (change !== null) {
    const phase = plan.nutrition.phase;
    const dir = change < -0.05 ? "baisse" : change > 0.05 ? "hausse" : "stable";
    highlights.push(`Poids moyen ${dir === "stable" ? "stable" : `en ${dir} de ${Math.abs(change).toLocaleString("fr-FR")} kg`} sur la période.`);
    if (phase === "cut" && dir !== "baisse" && days >= 14) focus.push("Le poids moyen ne baisse pas encore : vérifie la régularité des pesées et du journal avant de modifier quoi que ce soit.");
  } else focus.push("Pèse-toi au moins 3 fois par semaine pour obtenir une tendance fiable.");
  if (avgProtein !== null && avgProtein >= plan.nutrition.proteinG * 0.9) highlights.push("Apport en protéines au rendez-vous les jours journalisés.");
  else if (avgProtein !== null) focus.push(`Protéines : ≈ ${Math.round(avgProtein)} g/jour journalisés pour une cible de ${plan.nutrition.proteinG} g.`);
  if (avgSteps !== null && avgSteps >= plan.stepsTarget * 0.9) highlights.push("Objectif de pas globalement atteint.");
  else if (avgSteps !== null) focus.push(`Pas : ≈ ${Math.round(avgSteps).toLocaleString("fr-FR")} par jour, objectif ${plan.stepsTarget.toLocaleString("fr-FR")}.`);
  if (avgSleep !== null && avgSleep < 7) focus.push(`Sommeil moyen de ${r1(avgSleep)?.toLocaleString("fr-FR")} h : viser 7 h ou plus aide la récupération.`);

  return {
    start: startKey,
    end: endKey,
    days,
    weightStartAvg: r1(ws),
    weightEndAvg: r1(we),
    weightChangeKg: change,
    weighIns: series.length,
    workoutsDone: sessions,
    workoutsPlanned: planned,
    setsCompleted: sets,
    foodDays: foodDates.length,
    avgKcal: avgKcal === null ? null : Math.round(avgKcal),
    avgProtein: avgProtein === null ? null : Math.round(avgProtein),
    avgSteps: avgSteps === null ? null : Math.round(avgSteps),
    avgSleep: r1(avgSleep),
    highlights,
    focus,
  };
}
