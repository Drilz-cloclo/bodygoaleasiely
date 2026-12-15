import type {
  Equipment,
  EquipmentPref,
  Exercise,
  Goal,
  InjuryArea,
  Level,
  MovementPattern,
  Muscle,
  PrescribedExercise,
  Questionnaire,
  TrainingLocation,
  TrainingProgram,
  WorkoutDay,
} from "@/lib/types";
import type { EngineConfig } from "./config";

type Role = PrescribedExercise["role"];
interface Slot {
  id: string;
  pattern: MovementPattern;
  role: Role;
}
interface DayTemplate {
  key: string;
  name: string;
  focus: string;
  slots: Slot[];
  conditioning?: boolean;
}

const s = (id: string, pattern: MovementPattern, role: Role): Slot => ({ id, pattern, role });

const T: Record<string, DayTemplate> = {
  FB_A: { key: "FB_A", name: "Full Body A", focus: "Corps entier — dominante squat et poussée", slots: [s("a1", "squat", "main"), s("a2", "horizontal_push", "main"), s("a3", "horizontal_pull", "secondary"), s("a4", "hinge", "secondary"), s("a5", "side_delt", "accessory"), s("a6", "core", "accessory"), s("a7", "biceps", "accessory"), s("a8", "calves", "accessory")] },
  FB_B: { key: "FB_B", name: "Full Body B", focus: "Corps entier — dominante charnière et tirage", slots: [s("b1", "hinge", "main"), s("b2", "vertical_pull", "main"), s("b3", "horizontal_push", "secondary"), s("b4", "lunge", "secondary"), s("b5", "rear_delt", "accessory"), s("b6", "triceps", "accessory"), s("b7", "core", "accessory"), s("b8", "hamstring_iso", "accessory")] },
  FB_C: { key: "FB_C", name: "Full Body C", focus: "Corps entier — épaules, fessiers et bras", slots: [s("c1", "squat", "main"), s("c2", "vertical_push", "main"), s("c3", "horizontal_pull", "secondary"), s("c4", "glute", "secondary"), s("c5", "chest_iso", "accessory"), s("c6", "biceps", "accessory"), s("c7", "side_delt", "accessory"), s("c8", "core", "accessory")] },
  UP_A: { key: "UP_A", name: "Haut du corps A", focus: "Pectoraux, dos, épaules, bras", slots: [s("ua1", "horizontal_push", "main"), s("ua2", "horizontal_pull", "main"), s("ua3", "vertical_push", "secondary"), s("ua4", "vertical_pull", "secondary"), s("ua5", "side_delt", "accessory"), s("ua6", "biceps", "accessory"), s("ua7", "triceps", "accessory"), s("ua8", "rear_delt", "accessory")] },
  LO_A: { key: "LO_A", name: "Bas du corps A", focus: "Quadriceps, fessiers, ischios", slots: [s("la1", "squat", "main"), s("la2", "hinge", "secondary"), s("la3", "lunge", "secondary"), s("la4", "hamstring_iso", "accessory"), s("la5", "quad_iso", "accessory"), s("la6", "calves", "accessory"), s("la7", "core", "accessory"), s("la8", "glute", "accessory")] },
  UP_B: { key: "UP_B", name: "Haut du corps B", focus: "Dos, pectoraux, épaules, bras", slots: [s("ub1", "vertical_pull", "main"), s("ub2", "horizontal_push", "main"), s("ub3", "horizontal_pull", "secondary"), s("ub4", "chest_iso", "accessory"), s("ub5", "side_delt", "accessory"), s("ub6", "triceps", "accessory"), s("ub7", "biceps", "accessory"), s("ub8", "rear_delt", "accessory")] },
  LO_B: { key: "LO_B", name: "Bas du corps B", focus: "Ischios, fessiers, quadriceps", slots: [s("lb1", "hinge", "main"), s("lb2", "squat", "secondary"), s("lb3", "glute", "secondary"), s("lb4", "lunge", "accessory"), s("lb5", "hamstring_iso", "accessory"), s("lb6", "calves", "accessory"), s("lb7", "core", "accessory"), s("lb8", "quad_iso", "accessory")] },
  PUSH: { key: "PUSH", name: "Push", focus: "Pectoraux, épaules, triceps", slots: [s("pu1", "horizontal_push", "main"), s("pu2", "vertical_push", "secondary"), s("pu3", "horizontal_push", "secondary"), s("pu4", "side_delt", "accessory"), s("pu5", "chest_iso", "accessory"), s("pu6", "triceps", "accessory"), s("pu7", "side_delt", "accessory"), s("pu8", "triceps", "accessory")] },
  PULL: { key: "PULL", name: "Pull", focus: "Dos, arrière d'épaules, biceps", slots: [s("pl1", "vertical_pull", "main"), s("pl2", "horizontal_pull", "main"), s("pl3", "horizontal_pull", "secondary"), s("pl4", "rear_delt", "accessory"), s("pl5", "biceps", "accessory"), s("pl6", "vertical_pull", "accessory"), s("pl7", "biceps", "accessory"), s("pl8", "core", "accessory")] },
  LEGS: { key: "LEGS", name: "Legs", focus: "Jambes complètes et gainage", slots: [s("lg1", "squat", "main"), s("lg2", "hinge", "secondary"), s("lg3", "lunge", "secondary"), s("lg4", "quad_iso", "accessory"), s("lg5", "hamstring_iso", "accessory"), s("lg6", "calves", "accessory"), s("lg7", "glute", "accessory"), s("lg8", "core", "accessory")] },
  CHEST_BACK: { key: "CHEST_BACK", name: "Pectoraux & Dos", focus: "Arnold split — pectoraux et dos", slots: [s("cb1", "horizontal_push", "main"), s("cb2", "horizontal_pull", "main"), s("cb3", "horizontal_push", "secondary"), s("cb4", "vertical_pull", "secondary"), s("cb5", "chest_iso", "accessory"), s("cb6", "horizontal_pull", "accessory"), s("cb7", "vertical_pull", "accessory"), s("cb8", "core", "accessory")] },
  SHOULDERS_ARMS: { key: "SHOULDERS_ARMS", name: "Épaules & Bras", focus: "Arnold split — épaules, biceps, triceps", slots: [s("sa1", "vertical_push", "main"), s("sa2", "side_delt", "secondary"), s("sa3", "biceps", "secondary"), s("sa4", "triceps", "secondary"), s("sa5", "rear_delt", "accessory"), s("sa6", "biceps", "accessory"), s("sa7", "triceps", "accessory"), s("sa8", "side_delt", "accessory")] },
  COND_Z2: { key: "COND_Z2", name: "Cardio zone 2", focus: "Endurance fondamentale", conditioning: true, slots: [s("z1", "conditioning", "main"), s("z2", "core", "accessory"), s("z3", "core", "accessory")] },
  COND_INT: { key: "COND_INT", name: "Intervalles", focus: "Capacité cardio et puissance", conditioning: true, slots: [s("i1", "conditioning", "main"), s("i2", "power", "secondary"), s("i3", "core", "accessory")] },
};

interface SplitDef {
  id: string;
  name: string;
  days: string[];
  why: string;
}

/** Sélection automatique du split selon jours disponibles, niveau, objectif et physique visé. */
export function chooseSplit(q: Questionnaire): SplitDef {
  const d = q.daysPerWeek;
  const advancedAesthetic = q.level === "advanced" && ["very_muscular", "bodybuilding", "muscular"].includes(q.targetBody);
  if (q.goal === "endurance") {
    const seq = ["FB_A", "COND_Z2", "FB_B", "COND_INT", "FB_C", "COND_Z2"].slice(0, d);
    if (d === 2) seq.splice(0, 2, "FB_A", "FB_B");
    return { id: "endurance_hybrid", name: "Hybride force-endurance", days: seq, why: "Objectif endurance : séances de renforcement complet alternées avec du cardio en zone 2 et des intervalles." };
  }
  if (d === 2) return { id: "full_body", name: "Full Body", days: ["FB_A", "FB_B"], why: "2 séances : le full body permet de travailler chaque muscle 2 fois par semaine." };
  if (d === 3) return { id: "full_body", name: "Full Body", days: ["FB_A", "FB_B", "FB_C"], why: "3 séances : full body pour une fréquence élevée par muscle et une récupération simple." };
  if (d === 4) {
    if (q.goal === "strength") return { id: "upper_lower_strength", name: "Upper / Lower force", days: ["UP_A", "LO_A", "UP_B", "LO_B"], why: "Force : 4 séances haut/bas centrées sur les mouvements de base lourds." };
    return { id: "upper_lower", name: "Upper / Lower", days: ["UP_A", "LO_A", "UP_B", "LO_B"], why: "4 séances : haut/bas du corps, chaque muscle 2 fois par semaine avec un volume confortable." };
  }
  if (d === 5) {
    if (q.level === "beginner") return { id: "upper_lower_fb", name: "Upper / Lower + Full Body", days: ["UP_A", "LO_A", "FB_C", "UP_B", "LO_B"], why: "5 séances débutant : haut/bas complété d'un full body pour apprendre les mouvements sans surcharge." };
    return { id: "ulppl", name: "Upper / Lower / Push / Pull / Legs", days: ["UP_A", "LO_A", "PUSH", "PULL", "LEGS"], why: "5 séances : combinaison haut/bas et PPL, fréquence ~2× par muscle avec plus de volume." };
  }
  // 6 jours
  if (q.level === "beginner") return { id: "upper_lower_6", name: "Upper / Lower ×3", days: ["UP_A", "LO_A", "UP_B", "LO_B", "UP_A", "LO_A"], why: "6 séances débutant : haut/bas avec un volume par séance limité pour bien récupérer." };
  if (advancedAesthetic) return { id: "arnold", name: "Arnold Split", days: ["CHEST_BACK", "SHOULDERS_ARMS", "LEGS", "CHEST_BACK", "SHOULDERS_ARMS", "LEGS"], why: "Niveau avancé et objectif esthétique : Arnold split (pectoraux/dos, épaules/bras, jambes) deux fois par semaine." };
  return { id: "ppl", name: "Push / Pull / Legs", days: ["PUSH", "PULL", "LEGS", "PUSH", "PULL", "LEGS"], why: "6 séances : Push/Pull/Legs deux fois par semaine." };
}

export const WEEK_LAYOUT: Record<number, number[]> = {
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 3, 4, 5],
  6: [0, 1, 2, 4, 5, 6],
};

export const LOCATION_EQUIPMENT: Record<TrainingLocation, Equipment[]> = {
  gym: ["barbell", "dumbbell", "machine", "cable", "bench", "pullup_bar", "band", "kettlebell", "bodyweight", "cardio_machine"],
  home_equipment: ["dumbbell", "band", "pullup_bar", "bench", "kettlebell", "bodyweight"],
  home_bodyweight: ["bodyweight"],
};

/** Valide une liste de jours (0 = lundi … 6 = dimanche) : uniques, triés, dans la semaine. */
export function normalizeDays(days: number[] | undefined): number[] {
  return Array.from(new Set((days ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort((a, b) => a - b);
}

/**
 * Place les séances de la rotation sur la semaine : sur les jours choisis s'ils sont
 * en nombre suffisant, sinon selon une répartition par défaut (repos intercalés).
 */
export function layoutSchedule(rotation: string[], trainingDays?: number[]): (string | null)[] {
  const schedule: (string | null)[] = Array(7).fill(null);
  const chosen = normalizeDays(trainingDays);
  const days = chosen.length === rotation.length ? chosen : (WEEK_LAYOUT[rotation.length] ?? WEEK_LAYOUT[3]).slice(0, rotation.length);
  days.forEach((dayIdx, i) => (schedule[dayIdx] = rotation[i]));
  return schedule;
}

const FALLBACK: Partial<Record<MovementPattern, MovementPattern[]>> = {
  vertical_pull: ["horizontal_pull"],
  horizontal_pull: ["vertical_pull"],
  quad_iso: ["lunge", "squat"],
  hamstring_iso: ["hinge"],
  chest_iso: ["horizontal_push"],
  side_delt: ["vertical_push"],
  rear_delt: ["horizontal_pull"],
  glute: ["hinge", "lunge"],
  vertical_push: ["horizontal_push"],
  power: ["conditioning", "core"],
  conditioning: ["core"],
  hinge: ["glute"],
  squat: ["lunge"],
  lunge: ["squat"],
};

const LEVEL_MAX_DIFF: Record<Level, number> = { beginner: 2, intermediate: 3, advanced: 3 };
const LEVEL_IDEAL_DIFF: Record<Level, number> = { beginner: 1, intermediate: 2, advanced: 3 };

export interface SelectionContext {
  exercises: Exercise[];
  equipment: Equipment[];
  injuries: InjuryArea[];
  level: Level;
  goal: Goal;
  excluded?: string[];
  pref?: EquipmentPref;
}

export function candidatesFor(pattern: MovementPattern, ctx: SelectionContext, ignoreDifficulty = false): Exercise[] {
  return ctx.exercises.filter(
    (e) =>
      e.pattern === pattern &&
      e.equipment.every((eq) => ctx.equipment.includes(eq)) &&
      (ignoreDifficulty || e.difficulty <= LEVEL_MAX_DIFF[ctx.level]) &&
      !e.contraindications.some((c) => ctx.injuries.includes(c)) &&
      !(ctx.excluded ?? []).includes(e.id),
  );
}

function scoreExercise(e: Exercise, role: Role, ctx: SelectionContext, usage: Map<string, number>): number {
  let score = 0;
  score -= Math.abs(e.difficulty - LEVEL_IDEAL_DIFF[ctx.level]) * 2;
  if (role === "main" && e.compound) score += 3;
  const guided = e.equipment.includes("machine") || e.equipment.includes("cable");
  const free = e.equipment.includes("barbell") || e.equipment.includes("dumbbell") || e.equipment.includes("kettlebell");
  if (ctx.pref === "machines") {
    if (guided) score += 4;
    else if (free) score -= 2;
  } else if (ctx.pref === "free") {
    if (free) score += 3;
    else if (guided) score -= 2;
  }
  if (role === "main" && e.equipment.includes("barbell") && ctx.pref !== "machines" && (ctx.goal === "strength" || ctx.level !== "beginner")) score += 3;
  if (role === "main" && ctx.level === "beginner" && (e.equipment.includes("machine") || e.equipment.includes("dumbbell"))) score += 2;
  if (role === "accessory" && !e.compound) score += 1;
  if (e.loadType === "time" && e.pattern !== "conditioning" && e.pattern !== "core") score -= 2;
  // Variation : pénalise les exercices déjà utilisés dans la semaine
  score -= (usage.get(e.id) ?? 0) * 4;
  return score;
}

export function pickExercise(pattern: MovementPattern, role: Role, ctx: SelectionContext, usage: Map<string, number>, usedToday: Set<string>): Exercise | null {
  const patterns = [pattern, ...(FALLBACK[pattern] ?? [])];
  for (const p of patterns) {
    let cands = candidatesFor(p, ctx).filter((e) => !usedToday.has(e.id));
    if (!cands.length) cands = candidatesFor(p, ctx, true).filter((e) => !usedToday.has(e.id));
    if (cands.length) {
      cands.sort((a, b) => scoreExercise(b, role, ctx, usage) - scoreExercise(a, role, ctx, usage) || a.id.localeCompare(b.id));
      return cands[0];
    }
  }
  return null;
}

export function alternativesFor(exercise: Exercise, ctx: SelectionContext): Exercise[] {
  const same = candidatesFor(exercise.pattern, ctx, true).filter((e) => e.id !== exercise.id);
  const fb = (FALLBACK[exercise.pattern] ?? []).flatMap((p) => candidatesFor(p, ctx, true));
  const seen = new Set<string>();
  return [...same, ...fb].filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
}

interface Scheme {
  reps: [number, number];
  rest: number;
}

export function schemeFor(goal: Goal, level: Level, role: Role): Scheme {
  if (goal === "strength") {
    if (role === "main") return { reps: level === "beginner" ? [5, 8] : [3, 5], rest: 210 };
    if (role === "secondary") return { reps: [5, 8], rest: 150 };
    return { reps: [8, 12], rest: 90 };
  }
  if (goal === "endurance") {
    if (role === "main") return { reps: [10, 15], rest: 75 };
    if (role === "secondary") return { reps: [12, 15], rest: 60 };
    return { reps: [15, 20], rest: 45 };
  }
  // hypertrophie / perte de graisse / recomposition
  if (role === "main") return { reps: level === "beginner" ? [8, 12] : [6, 10], rest: 150 };
  if (role === "secondary") return { reps: [8, 12], rest: 120 };
  return { reps: [10, 15], rest: 75 };
}

function baseSets(level: Level, role: Role): number {
  if (level === "beginner") return role === "accessory" ? 2 : 3;
  if (role === "main") return 4;
  return 3;
}

export function recoveryFactor(q: Questionnaire, age: number, phaseIsCut: boolean, cfg: EngineConfig): { factor: number; reasons: string[] } {
  let factor = 1;
  const reasons: string[] = [];
  if (q.sleepHours < cfg.training.lowSleepHours) {
    factor *= cfg.training.lowSleepVolumeFactor;
    reasons.push(`Sommeil < ${cfg.training.lowSleepHours} h : volume réduit de ${Math.round((1 - cfg.training.lowSleepVolumeFactor) * 100)} %.`);
  }
  if (age > 55) {
    factor *= cfg.training.olderAgeVolumeFactor;
    reasons.push("Âge > 55 ans : volume légèrement réduit, récupération prioritaire.");
  }
  if (phaseIsCut) {
    factor *= 0.95;
    reasons.push("Déficit calorique : volume légèrement réduit pour préserver la récupération.");
  }
  if (q.jobType === "physical") {
    factor *= 0.95;
    reasons.push("Travail physique : volume ajusté à la fatigue quotidienne.");
  }
  return { factor, reasons };
}

export function exerciseMinutes(p: Pick<PrescribedExercise, "sets" | "restSec">, cfg: EngineConfig, exercise?: Exercise): number {
  if (exercise?.pattern === "conditioning") return p.sets * 1 + 0; // la durée est portée par les "répétitions" (minutes)
  return (p.sets * (cfg.training.setSeconds + p.restSec) + 60) / 60;
}

function dayMinutes(day: WorkoutDay, cfg: EngineConfig, sessionMinutes: number, byId: Map<string, Exercise>): number {
  const warm = cfg.training.warmupMinutes[sessionMinutes] ?? 6;
  return (
    warm +
    day.exercises.reduce((acc, p) => {
      const ex = byId.get(p.exerciseId);
      if (ex?.pattern === "conditioning") return acc + p.repRange[1];
      return acc + exerciseMinutes(p, cfg, ex);
    }, 0)
  );
}

export function weeklyVolume(days: WorkoutDay[], weeklyCount: Record<string, number>, byId: Map<string, Exercise>): Partial<Record<Muscle, number>> {
  const vol: Partial<Record<Muscle, number>> = {};
  for (const d of days) {
    const times = weeklyCount[d.id] ?? 1;
    for (const p of d.exercises) {
      const ex = byId.get(p.exerciseId);
      if (!ex || ex.pattern === "conditioning") continue;
      for (const m of ex.primary) vol[m] = (vol[m] ?? 0) + p.sets * times;
      for (const m of ex.secondary) vol[m] = (vol[m] ?? 0) + p.sets * 0.5 * times;
    }
  }
  for (const k of Object.keys(vol) as Muscle[]) vol[k] = Math.round((vol[k] ?? 0) * 10) / 10;
  return vol;
}

export function generateTrainingProgram(q: Questionnaire, age: number, phaseIsCut: boolean, exercises: Exercise[], cfg: EngineConfig, now = new Date()): TrainingProgram {
  const split = chooseSplit(q);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const ctx: SelectionContext = { exercises, equipment: LOCATION_EQUIPMENT[q.location], injuries: q.injuries, level: q.level, goal: q.goal, excluded: q.excludedExercises, pref: q.location === "gym" ? q.equipmentPref : undefined };
  const { factor, reasons } = recoveryFactor(q, age, phaseIsCut, cfg);
  const rir0 = cfg.training.rirByWeek[q.level][0];
  const maxEx = cfg.training.maxExercises[q.sessionMinutes] ?? 6;
  const usage = new Map<string, number>();

  // Jours uniques (un modèle répété ne génère qu'une séance)
  const uniqueKeys = Array.from(new Set(split.days));
  const weeklyCount: Record<string, number> = {};
  for (const k of split.days) weeklyCount[k] = (weeklyCount[k] ?? 0) + 1;

  const days: WorkoutDay[] = uniqueKeys.map((key) => {
    const tpl = T[key];
    const usedToday = new Set<string>();
    let slots = [...tpl.slots];
    // Objectif performance : ajout d'un exercice de puissance en début de séance jambes/full body
    if (q.targetBody === "performance" && (key.startsWith("FB") || key.startsWith("LO") || key === "LEGS")) {
      slots = [s(`${key}-pw`, "power", "secondary"), ...slots];
    }
    const prescribed: PrescribedExercise[] = [];
    for (const slot of slots) {
      if (prescribed.length >= maxEx) break;
      const exercise = pickExercise(slot.pattern, slot.role, ctx, usage, usedToday);
      if (!exercise) continue;
      usedToday.add(exercise.id);
      usage.set(exercise.id, (usage.get(exercise.id) ?? 0) + 1);
      const sch = schemeFor(q.goal, q.level, slot.role);
      let sets = Math.max(2, Math.round(baseSets(q.level, slot.role) * factor));
      let repRange = sch.reps;
      let rir = slot.role === "accessory" && q.goal !== "strength" ? Math.max(0, rir0 - 1) : rir0;
      let notes: string | undefined;
      if (exercise.pattern === "conditioning") {
        sets = 1;
        repRange = exercise.id === "zone2_cardio" ? [25, 40] : [16, 24];
        rir = 0;
        notes = exercise.id === "zone2_cardio" ? "Durée en minutes, intensité conversationnelle." : "Durée totale en minutes, échauffement inclus.";
        if (q.sessionMinutes <= 30) repRange = [15, 25];
      } else if (exercise.loadType === "time") {
        repRange = [20, 45];
        notes = "Durée en secondes par série.";
      } else if (exercise.pattern === "power") {
        repRange = [3, 5];
        sets = 3;
        rir = 3;
        notes = "Explosif, qualité maximale, arrête avant la fatigue.";
      } else if (exercise.loadType === "bodyweight" && q.location === "home_bodyweight" && slot.role !== "accessory") {
        repRange = q.goal === "strength" ? [5, 10] : [8, 20];
        notes = "Si tu dépasses le haut de la fourchette, passe à une variante plus difficile ou ralentis la descente (3-4 s).";
      }
      prescribed.push({ slotId: slot.id, exerciseId: exercise.id, pattern: exercise.pattern, role: slot.role, sets, repRange, rir, restSec: exercise.pattern === "conditioning" ? 0 : sch.rest, notes });
    }

    const day: WorkoutDay = { id: key, name: tpl.name, focus: tpl.focus, exercises: prescribed, estimatedMinutes: 0, conditioning: tpl.conditioning ? "Séance cardio" : undefined };

    // Ajustement au temps disponible : on retire d'abord des séries d'accessoires, puis des accessoires
    const budget = q.sessionMinutes;
    let guard = 0;
    while (dayMinutes(day, cfg, budget, byId) > budget && guard++ < 40) {
      const acc = [...day.exercises].reverse().find((p) => p.role === "accessory" && p.sets > 2);
      if (acc) {
        acc.sets--;
        continue;
      }
      const sec = [...day.exercises].reverse().find((p) => p.role === "secondary" && p.sets > 2);
      const lastAcc = [...day.exercises].reverse().find((p) => p.role === "accessory");
      if (lastAcc && day.exercises.length > 3) {
        day.exercises = day.exercises.filter((p) => p !== lastAcc);
        continue;
      }
      if (sec) {
        sec.sets--;
        continue;
      }
      const main = day.exercises.find((p) => p.role === "main" && p.sets > 2);
      if (main) {
        main.sets--;
        continue;
      }
      // Réduction des temps de repos en dernier recours
      day.exercises.forEach((p) => (p.restSec = Math.max(60, p.restSec - 15)));
    }
    day.estimatedMinutes = Math.round(dayMinutes(day, cfg, budget, byId));
    return day;
  });

  // Équilibrage : ajoute des séries là où le volume est sous la cible et où le temps le permet
  const volumeTarget = cfg.training.weeklySetsPerMuscle[q.level].map((v) => Math.round(v * factor)) as [number, number];
  const keyMuscles: Muscle[] = ["chest", "lats", "upper_back", "quads", "hamstrings", "glutes", "side_delts"];
  if (q.goal !== "endurance") {
    for (let pass = 0; pass < 3; pass++) {
      const vol = weeklyVolume(days, weeklyCount, byId);
      for (const m of keyMuscles) {
        if ((vol[m] ?? 0) >= volumeTarget[0]) continue;
        for (const d of days) {
          const p = d.exercises.find((x) => byId.get(x.exerciseId)?.primary.includes(m) && x.sets < 5);
          if (!p) continue;
          p.sets++;
          if (dayMinutes(d, cfg, q.sessionMinutes, byId) > q.sessionMinutes + 3) p.sets--;
          else d.estimatedMinutes = Math.round(dayMinutes(d, cfg, q.sessionMinutes, byId));
        }
      }
    }
  }

  const scheduleMode = q.structure === "flexible" ? "flexible" : "fixed";
  const schedule = layoutSchedule(split.days, q.trainingDays);

  const rationale = [split.why, ...reasons];
  if (q.injuries.length) rationale.push("Exercices sollicitant les zones douloureuses exclus et remplacés par des alternatives.");
  if (scheduleMode === "flexible")
    rationale.push(`Planning flexible : pas de jours imposés. Fais simplement la séance suivante de la rotation quand tu peux (objectif ${q.daysPerWeek} séances par semaine, idéalement pas plus de 2 jours d'affilée).`);
  if (q.location === "gym" && q.equipmentPref === "machines") rationale.push("Préférence machines guidées et poulies : sécurisant, facile à charger seul et très efficace pour l'hypertrophie.");
  if (q.location === "gym" && q.equipmentPref === "free") rationale.push("Préférence poids libres : barres et haltères privilégiés, machines en complément.");
  if (q.excludedExercises?.length) rationale.push(`${q.excludedExercises.length} exercice(s) exclu(s) à ta demande et remplacé(s) par des équivalents.`);
  if (q.location !== "gym") rationale.push(q.location === "home_bodyweight" ? "Entraînement au poids du corps : progression par variantes plus difficiles, tempo et répétitions." : "Entraînement à domicile avec le matériel disponible.");

  return {
    splitId: split.id,
    splitName: split.name,
    rationale,
    daysPerWeek: q.daysPerWeek,
    days,
    weeklySchedule: schedule,
    scheduleMode,
    rotation: [...split.days],
    weeklyVolume: weeklyVolume(days, weeklyCount, byId),
    volumeTarget,
    mesocycleWeeks: cfg.training.mesocycleWeeks,
    progressionModel:
      "Double progression : atteins le haut de la fourchette de répétitions sur toutes les séries au RIR indiqué, puis augmente la charge (≈ +2,5 % haut du corps, +5 % bas du corps). RIR dégressif sur 4 semaines puis semaine de décharge (volume −40 %).",
    generatedAt: now.toISOString(),
  };
}

/** Remplace l'exercice d'un créneau (même logique de prescription). */
export function swapExercise(program: TrainingProgram, dayId: string, slotId: string, newExerciseId: string): TrainingProgram {
  return {
    ...program,
    days: program.days.map((d) =>
      d.id !== dayId ? d : { ...d, exercises: d.exercises.map((p) => (p.slotId === slotId ? { ...p, exerciseId: newExerciseId } : p)) },
    ),
  };
}
