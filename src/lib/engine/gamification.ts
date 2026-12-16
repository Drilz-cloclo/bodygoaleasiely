import type { CoachTone, Food, FoodLogEntry, GeneratedPlan, ProgressLog, Questionnaire, WorkoutSessionLog } from "@/lib/types";
import { daysBetween, foodLogTotals, toISODate, adherence } from "./adaptation";
import { countSessions, nextSession, weeklyTarget } from "./schedule";
import { personalRecords } from "./progression";

export interface Activity {
  progress: ProgressLog[];
  workouts: WorkoutSessionLog[];
  foodLogs: FoodLogEntry[];
}

export const XP = { workout: 50, foodDay: 10, weighIn: 5, stepsMet: 10, checkin: 5 };

export function computeXp(a: Activity, plan: GeneratedPlan | null): number {
  const foodDays = new Set(a.foodLogs.map((f) => f.date)).size;
  const weighIns = a.progress.filter((p) => p.weightKg).length;
  const stepsMet = plan ? a.progress.filter((p) => (p.steps ?? 0) >= plan.stepsTarget).length : 0;
  const checkins = a.progress.filter((p) => p.energy || p.mood || p.sleepHours).length;
  return a.workouts.length * XP.workout + foodDays * XP.foodDay + weighIns * XP.weighIn + stepsMet * XP.stepsMet + checkins * XP.checkin;
}

export function levelFromXp(xp: number) {
  const level = Math.floor(Math.sqrt(xp / 100)) + 1;
  const cur = (level - 1) ** 2 * 100;
  const next = level ** 2 * 100;
  return { level, xpInLevel: xp - cur, xpForNext: next - cur, progress: (xp - cur) / (next - cur) };
}

/** Jours actifs consécutifs, avec un « joker » par fenêtre de 7 jours : un oubli ne casse pas la série. */
export function streak(a: Activity, today = new Date()): { days: number; jokersUsed: number } {
  const active = new Set([...a.progress.map((p) => p.date), ...a.workouts.map((w) => w.date), ...a.foodLogs.map((f) => f.date)]);
  let days = 0;
  let jokersUsed = 0;
  let missesInWindow: number[] = [];
  const d = new Date(today);
  if (!active.has(toISODate(d))) d.setDate(d.getDate() - 1); // la journée en cours n'est pas encore terminée
  for (let i = 0; i < 365; i++) {
    const key = toISODate(d);
    if (active.has(key)) days++;
    else {
      missesInWindow = missesInWindow.filter((m) => i - m < 7);
      if (missesInWindow.length >= 1 || days === 0) break;
      missesInWindow.push(i);
      jokersUsed++;
    }
    d.setDate(d.getDate() - 1);
  }
  return { days, jokersUsed };
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  earned: boolean;
}

export function badges(a: Activity, plan: GeneratedPlan | null, foods: Map<string, Food>, today = new Date()): Badge[] {
  const prs = personalRecords(a.workouts);
  const weighIns = a.progress.filter((p) => p.weightKg).length;
  const foodDays = new Set(a.foodLogs.map((f) => f.date));
  const st = streak(a, today).days;
  const proteinDays = plan
    ? [...foodDays].filter((d) => foodLogTotals(a.foodLogs.filter((f) => f.date === d), foods).protein >= plan.nutrition.proteinG * 0.9).length
    : 0;
  const stepsDays = plan ? a.progress.filter((p) => (p.steps ?? 0) >= plan.stepsTarget).length : 0;
  const list: (Omit<Badge, "earned"> & { test: boolean })[] = [];
  const add = (id: string, name: string, description: string, icon: string, test: boolean) => list.push({ id, name, description, icon, test });
  add("first_workout", "Premier pas", "Terminer ta première séance", "dumbbell", a.workouts.length >= 1);
  add("ten_workouts", "Régularité", "Terminer 10 séances", "flame", a.workouts.length >= 10);
  add("fifty_workouts", "Inarrêtable", "Terminer 50 séances", "trophy", a.workouts.length >= 50);
  add("first_pr", "Record personnel", "Établir un premier record", "medal", prs.length >= 1);
  add("weigh_7", "Données fiables", "7 pesées enregistrées", "scale", weighIns >= 7);
  add("food_7", "Carnet tenu", "7 jours de journal alimentaire", "notebook", foodDays.size >= 7);
  add("protein_5", "Protéines au rendez-vous", "Atteindre ta cible de protéines 5 jours", "beef", proteinDays >= 5);
  add("steps_10", "Marcheur", "Atteindre ton objectif de pas 10 jours", "footprints", stepsDays >= 10);
  add("streak_7", "Une semaine", "7 jours actifs d'affilée", "calendar", st >= 7);
  add("streak_30", "Un mois", "30 jours actifs d'affilée", "crown", st >= 30);
  return list.map(({ test, ...b }) => ({ ...b, earned: test }));
}

export interface DailyGoal {
  id: string;
  label: string;
  done: boolean;
  detail?: string;
}

export function dailyGoals(a: Activity, plan: GeneratedPlan, foods: Map<string, Food>, today = new Date()): DailyGoal[] {
  const key = toISODate(today);
  const prog = a.progress.filter((p) => p.date === key);
  const totals = foodLogTotals(a.foodLogs.filter((f) => f.date === key), foods);
  const next = nextSession(plan.training, a.workouts, today);
  const steps = Math.max(0, ...prog.map((p) => p.steps ?? 0));
  const goals: DailyGoal[] = [
    { id: "weigh", label: "Pesée du matin", done: prog.some((p) => p.weightKg) },
    { id: "steps", label: `${plan.stepsTarget.toLocaleString("fr-FR")} pas`, done: steps >= plan.stepsTarget, detail: steps ? `${steps.toLocaleString("fr-FR")} enregistrés` : undefined },
    { id: "protein", label: `${plan.nutrition.proteinG} g de protéines`, done: totals.protein >= plan.nutrition.proteinG * 0.9, detail: totals.protein ? `${totals.protein} g journalisés` : undefined },
  ];
  if (next.day && (next.today || next.doneToday)) {
    goals.unshift({
      id: "workout",
      label: `Séance : ${next.day.name}`,
      done: next.doneToday,
      detail: next.mode === "flexible" ? `Planning flexible · ${next.doneThisWeek}/${next.target} cette semaine` : undefined,
    });
  }
  return goals;
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
}

export function weeklyChallenges(a: Activity, plan: GeneratedPlan, q: Questionnaire, foods: Map<string, Food>, today = new Date()): Challenge[] {
  // semaine courante (lundi → dimanche)
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const start = toISODate(monday);
  const inWeek = (d: string) => daysBetween(start, d) >= 0 && daysBetween(start, d) < 7;
  const workouts = countSessions(a.workouts.filter((w) => inWeek(w.date)));
  const target = weeklyTarget(plan.training);
  const steps = a.progress.filter((p) => inWeek(p.date) && (p.steps ?? 0) >= plan.stepsTarget).length;
  const sleep = a.progress.filter((p) => inWeek(p.date) && (p.sleepHours ?? 0) >= 7).length;
  const weigh = a.progress.filter((p) => inWeek(p.date) && p.weightKg).length;
  const foodDays = [...new Set(a.foodLogs.filter((f) => inWeek(f.date)).map((f) => f.date))];
  const protein = foodDays.filter((d) => foodLogTotals(a.foodLogs.filter((f) => f.date === d), foods).protein >= plan.nutrition.proteinG * 0.9).length;
  const list: Challenge[] = [
    { id: "workouts", title: "Séances de la semaine", description: target > plan.training.daysPerWeek ? `Réaliser tes ${target} séances prévues (dont ${target - plan.training.daysPerWeek} en plus)` : `Réaliser tes ${target} séances prévues`, current: workouts, target },
    { id: "steps", title: "Objectif de pas", description: `Atteindre ${plan.stepsTarget.toLocaleString("fr-FR")} pas 5 jours`, current: steps, target: 5 },
    { id: "protein", title: "Protéines", description: "Atteindre ta cible de protéines 4 jours", current: protein, target: 4 },
  ];
  if (q.sleepHours < 7) list.push({ id: "sleep", title: "Sommeil", description: "Dormir 7 h ou plus 4 nuits", current: sleep, target: 4 });
  else list.push({ id: "weigh", title: "Suivi du poids", description: "Te peser 4 matins", current: weigh, target: 4 });
  return list;
}

export interface MotivationInsight {
  struggling: boolean;
  message: string;
  proposals: { id: string; label: string; detail: string }[];
}

/** Détection bienveillante des difficultés et propositions d'objectifs plus réalistes. */
export function motivationInsight(a: Activity, plan: GeneratedPlan, q: Questionnaire, today = new Date()): MotivationInsight {
  const adh14 = adherence(plan, a.progress, a.workouts, a.foodLogs, today, 14);
  const lastWorkout = a.workouts.map((w) => w.date).sort().pop();
  const daysSince = lastWorkout ? daysBetween(lastWorkout, toISODate(today)) : null;
  // Au moins une semaine de plan avant de parler de baisse de rythme
  const planAgeDays = plan.createdAt ? daysBetween(plan.createdAt.slice(0, 10), toISODate(today)) : 0;
  const hasHistory = planAgeDays >= 7 && (a.workouts.length > 0 || a.progress.length > 3);
  const struggling = hasHistory && (adh14.score < 50 || (daysSince !== null && daysSince >= 9));
  const tone = (enc: string, dem: string) => (q.coachTone === "encouraging" ? enc : dem);
  if (!struggling) {
    return {
      struggling: false,
      message: tone(
        adh14.score >= 80 ? "Superbe régularité ces deux dernières semaines. Continue comme ça, un jour à la fois." : "Tu avances. Chaque séance compte, même les plus courtes.",
        adh14.score >= 80 ? "Régularité solide. Maintiens le cap et vise la qualité d'exécution." : "Le plan est en place. Concentre-toi sur la prochaine séance, sans négocier.",
      ),
      proposals: [],
    };
  }
  const proposals = [] as MotivationInsight["proposals"];
  if (q.daysPerWeek > 2) proposals.push({ id: "fewer_days", label: `Passer à ${q.daysPerWeek - 1} séances par semaine`, detail: "Un programme que tu tiens vaut mieux qu'un programme idéal que tu ne tiens pas." });
  if (q.sessionMinutes > 30) proposals.push({ id: "shorter", label: "Séances de 30 minutes", detail: "On garde l'essentiel : les exercices principaux." });
  proposals.push({ id: "fewer_steps", label: "Objectif de pas allégé", detail: `${Math.max(5000, plan.stepsTarget - 2000).toLocaleString("fr-FR")} pas par jour pour reprendre le rythme.` });
  return {
    struggling: true,
    message: tone(
      "Les dernières semaines ont été plus compliquées, et c'est normal : la vie ne suit pas toujours le plan. On peut alléger les objectifs le temps de retrouver ton rythme.",
      "Le rythme a baissé. Pas de culpabilité : on ajuste la charge pour qu'elle soit tenable, puis on remonte progressivement.",
    ),
    proposals,
  };
}

const MOTIVE_TEXT: Record<string, string> = {
  health: "prendre soin de ta santé",
  confidence: "gagner en confiance",
  appearance: "te sentir bien dans ton corps",
  energy: "avoir plus d'énergie",
  performance: "progresser dans ton sport",
  event: "être prêt·e pour ton événement",
  mental: "te sentir mieux au quotidien",
};

export function personalizedMessage(q: Questionnaire, tone: CoachTone, hour: number): string {
  const name = q.firstName;
  const motive = q.motivations.map((m) => MOTIVE_TEXT[m]).find(Boolean);
  const greet = hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";
  if (tone === "demanding") return `${greet} ${name}. ${motive ? `Ton objectif : ${motive}. ` : ""}Aujourd'hui, on exécute le plan.`;
  return `${greet} ${name} ! ${motive ? `Garde en tête ton « pourquoi » : ${motive}. ` : ""}Chaque petite action compte.`;
}
