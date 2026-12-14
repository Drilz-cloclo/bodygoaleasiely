import type { Exercise, PrescribedExercise, WorkoutSessionLog, WorkoutSetLog } from "@/lib/types";
import type { EngineConfig } from "./config";

/** Epley (1985) : 1RM ≈ charge × (1 + répétitions / 30) */
export function e1rm(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

const LOWER = new Set(["squat", "hinge", "lunge", "glute", "quad_iso", "hamstring_iso", "calves"]);

export interface LoadSuggestion {
  weightKg: number | null;
  targetReps: number;
  message: string;
  trend: "increase" | "hold" | "decrease" | "new";
}

export function roundLoad(kg: number, equipment: Exercise["equipment"]): number {
  const step = equipment.includes("barbell") || equipment.includes("machine") || equipment.includes("cable") ? 2.5 : 1;
  return Math.max(0, Math.round(kg / step) * step);
}

export function lastSetsFor(exerciseId: string, workouts: WorkoutSessionLog[]): { date: string; sets: WorkoutSetLog[] } | null {
  const sorted = [...workouts].sort((a, b) => b.date.localeCompare(a.date));
  for (const w of sorted) {
    const sets = w.sets.filter((x) => x.exerciseId === exerciseId && x.completed);
    if (sets.length) return { date: w.date, sets };
  }
  return null;
}

/** Double progression. */
export function suggestLoad(p: PrescribedExercise, exercise: Exercise, workouts: WorkoutSessionLog[]): LoadSuggestion {
  const last = lastSetsFor(exercise.id, workouts);
  const [lo, hi] = p.repRange;
  if (!last) {
    return {
      weightKg: null,
      targetReps: lo,
      trend: "new",
      message: exercise.loadType === "external" ? `Première fois : choisis une charge qui te laisse environ ${p.rir} répétitions en réserve à ${lo}-${hi} répétitions.` : `Première fois : vise ${lo}-${hi} ${exercise.loadType === "time" ? "secondes" : "répétitions"} en gardant ${p.rir} en réserve.`,
    };
  }
  const working = last.sets;
  const topWeight = Math.max(...working.map((x) => x.weightKg));
  const allTop = working.every((x) => x.reps >= hi);
  const anyBelow = working.some((x) => x.reps < lo);

  if (exercise.loadType !== "external" || topWeight === 0) {
    if (allTop) return { weightKg: topWeight || null, targetReps: hi, trend: "increase", message: "Tu as atteint le haut de la fourchette : passe à une variante plus difficile, ralentis la descente ou ajoute du lest." };
    return { weightKg: topWeight || null, targetReps: Math.min(hi, Math.max(...working.map((x) => x.reps)) + 1), trend: "hold", message: "Vise une répétition de plus par série que la dernière fois." };
  }
  if (allTop) {
    const inc = LOWER.has(exercise.pattern) ? 0.05 : 0.025;
    const minStep = LOWER.has(exercise.pattern) ? 2.5 : 1;
    const next = roundLoad(Math.max(topWeight + minStep, topWeight * (1 + inc)), exercise.equipment);
    return { weightKg: next, targetReps: lo, trend: "increase", message: `Objectif atteint la dernière fois : on monte à ${next} kg et on repart du bas de la fourchette (${lo} répétitions).` };
  }
  if (anyBelow) {
    const twoMisses = (() => {
      const older = workouts
        .filter((w) => w.date < last.date)
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((w) => w.sets.filter((x) => x.exerciseId === exercise.id && x.completed))
        .find((sets) => sets.length);
      return older ? older.some((x) => x.reps < lo) : false;
    })();
    if (twoMisses) {
      const next = roundLoad(topWeight * 0.92, exercise.equipment);
      return { weightKg: next, targetReps: lo + 1, trend: "decrease", message: `Deux séances sous la fourchette : on allège à ${next} kg pour repartir proprement. C'est normal et fait partie de la progression.` };
    }
    return { weightKg: topWeight, targetReps: lo, trend: "hold", message: `Garde ${topWeight} kg et vise au moins ${lo} répétitions sur chaque série.` };
  }
  const best = Math.max(...working.map((x) => x.reps));
  return { weightKg: topWeight, targetReps: Math.min(hi, best + 1), trend: "hold", message: `Garde ${topWeight} kg et ajoute une répétition (objectif ${Math.min(hi, best + 1)}).` };
}

export interface ReadinessResult {
  score: number; // 1..5
  level: "good" | "moderate" | "low";
  setDelta: number; // séries à retirer sur les exercices concernés
  rirDelta: number;
  message: string;
}

/** Ajustement selon la forme du jour (sommeil, courbatures, énergie sur 1..5). */
export function readiness(sleep: number, soreness: number, energy: number): ReadinessResult {
  const score = Math.round(((sleep + (6 - soreness) + energy) / 3) * 10) / 10;
  if (score >= 3.5) return { score, level: "good", setDelta: 0, rirDelta: 0, message: "Bonne forme : séance prévue sans changement." };
  if (score >= 2.5) return { score, level: "moderate", setDelta: 1, rirDelta: 0, message: "Forme moyenne : une série en moins sur les exercices d'isolation. Garde la qualité." };
  return { score, level: "low", setDelta: 1, rirDelta: 1, message: "Fatigue élevée : une série en moins partout et une répétition de plus en réserve. Une séance allégée vaut mieux qu'une séance manquée." };
}

export function applyReadiness(exs: PrescribedExercise[], r: ReadinessResult): PrescribedExercise[] {
  if (r.setDelta === 0 && r.rirDelta === 0) return exs;
  return exs.map((p) => {
    const affected = r.level === "low" || p.role === "accessory";
    return affected ? { ...p, sets: Math.max(1, p.sets - r.setDelta), rir: p.rir + r.rirDelta } : p;
  });
}

/** Semaine du mésocycle (0..n-1) depuis la génération du programme. La dernière semaine est une décharge. */
export function mesocycleWeek(generatedAt: string, cfg: EngineConfig, today = new Date()): { index: number; isDeload: boolean } {
  const weeks = Math.floor((today.getTime() - new Date(generatedAt).getTime()) / (7 * 86400000));
  const index = ((weeks % cfg.training.mesocycleWeeks) + cfg.training.mesocycleWeeks) % cfg.training.mesocycleWeeks;
  return { index, isDeload: index === cfg.training.mesocycleWeeks - 1 };
}

export function applyMesocycle(exs: PrescribedExercise[], level: string, week: { index: number; isDeload: boolean }, cfg: EngineConfig): PrescribedExercise[] {
  const rirs = cfg.training.rirByWeek[level] ?? cfg.training.rirByWeek.intermediate;
  const baseRir = rirs[0];
  const weekRir = rirs[week.index] ?? baseRir;
  return exs.map((p) => {
    if (p.pattern === "conditioning" || p.pattern === "power") return p;
    const rir = Math.max(0, p.rir + (weekRir - baseRir));
    const sets = week.isDeload ? Math.max(1, Math.round(p.sets * cfg.training.deloadVolumeFactor)) : p.sets;
    return { ...p, rir, sets };
  });
}

export interface PersonalRecord {
  exerciseId: string;
  bestE1rm: number;
  bestWeight: number;
  bestReps: number;
  date: string;
}

export function personalRecords(workouts: WorkoutSessionLog[]): PersonalRecord[] {
  const map = new Map<string, PersonalRecord>();
  for (const w of workouts) {
    for (const st of w.sets) {
      if (!st.completed || st.reps <= 0) continue;
      const est = e1rm(st.weightKg, st.reps);
      const cur = map.get(st.exerciseId);
      if (!cur || est > cur.bestE1rm || (est === cur.bestE1rm && st.reps > cur.bestReps)) {
        map.set(st.exerciseId, { exerciseId: st.exerciseId, bestE1rm: Math.round(est * 10) / 10, bestWeight: st.weightKg, bestReps: st.reps, date: w.date });
      }
    }
  }
  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** Série temporelle du meilleur 1RM estimé par séance pour un exercice. */
export function e1rmSeries(exerciseId: string, workouts: WorkoutSessionLog[]): { date: string; e1rm: number; volume: number }[] {
  return [...workouts]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((w) => {
      const sets = w.sets.filter((x) => x.exerciseId === exerciseId && x.completed);
      if (!sets.length) return null;
      return {
        date: w.date,
        e1rm: Math.round(Math.max(...sets.map((x) => e1rm(x.weightKg, x.reps))) * 10) / 10,
        volume: Math.round(sets.reduce((a, x) => a + x.weightKg * x.reps, 0)),
      };
    })
    .filter((x): x is { date: string; e1rm: number; volume: number } => x !== null);
}

/** Détecte une baisse de performance sur plusieurs exercices (signe de fatigue accumulée). */
export function detectPerformanceDecline(workouts: WorkoutSessionLog[]): { decline: boolean; exercises: string[] } {
  const ids = new Set(workouts.flatMap((w) => w.sets.map((x) => x.exerciseId)));
  const declining: string[] = [];
  for (const id of ids) {
    const series = e1rmSeries(id, workouts).filter((x) => x.e1rm > 0);
    if (series.length < 3) continue;
    const last = series[series.length - 1].e1rm;
    const prev = (series[series.length - 2].e1rm + series[series.length - 3].e1rm) / 2;
    if (prev > 0 && last < prev * 0.95) declining.push(id);
  }
  return { decline: declining.length >= 2, exercises: declining };
}
