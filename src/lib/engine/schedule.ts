import type { TrainingProgram, WorkoutDay, WorkoutSessionLog } from "@/lib/types";
import { daysBetween, toISODate } from "./adaptation";
import { layoutSchedule, normalizeDays } from "./training";

// Planification des séances : jours fixes (modifiables) ou rotation flexible.

export const WEEKDAY_LONG = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

export function scheduleMode(program: TrainingProgram): "fixed" | "flexible" {
  return program.scheduleMode ?? "fixed";
}

/** Ordre des séances (programmes anciens : déduit du planning hebdomadaire). */
export function rotationOf(program: TrainingProgram): string[] {
  if (program.rotation?.length) return program.rotation;
  return program.weeklySchedule.filter((x): x is string => !!x);
}

/** Jours actuellement utilisés par le planning (0 = lundi). */
export function scheduledDays(program: TrainingProgram): number[] {
  return program.weeklySchedule.map((id, i) => (id ? i : -1)).filter((i) => i >= 0);
}

/** Replace les séances sur d'autres jours, sans régénérer le programme. Le nombre de jours doit correspondre. */
export function withTrainingDays(program: TrainingProgram, days: number[], mode: "fixed" | "flexible" = scheduleMode(program)): TrainingProgram {
  const rotation = rotationOf(program);
  const chosen = normalizeDays(days);
  return { ...program, scheduleMode: mode, rotation, weeklySchedule: layoutSchedule(rotation, chosen.length === rotation.length ? chosen : undefined) };
}

export function weekStartISO(today: Date): string {
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return toISODate(monday);
}

/** Séance « en plus » (rappel, cardio, full body ponctuel) : hors rotation. */
export function isExtraDayId(id: string | undefined): boolean {
  return !!id && (id.startsWith("XTRA_") || id.startsWith("COND_X_"));
}

/** Séances en plus présentes dans le programme (récurrentes + ponctuelles de la semaine). */
export function extraDays(program: TrainingProgram): WorkoutDay[] {
  return program.days.filter((d) => d.extra || isExtraDayId(d.id));
}

/** Séances visées cette semaine : programme + séances en plus. */
export function weeklyTarget(program: TrainingProgram): number {
  return program.daysPerWeek + extraDays(program).length;
}

/** Séances visées sur une semaine type (sans les séances ponctuelles), pour les moyennes glissantes. */
export function recurringTarget(program: TrainingProgram): number {
  return program.daysPerWeek + extraDays(program).filter((d) => !d.extra?.once).length;
}

/** Séances distinctes : une séance en plus le même jour qu'une séance du programme compte à part. */
export function countSessions(workouts: WorkoutSessionLog[]): number {
  return new Set(workouts.map((w) => (isExtraDayId(w.dayId) ? `${w.date}|${w.dayId}` : w.date))).size;
}

/** Nombre de séances dans la semaine courante (lundi → dimanche). */
export function sessionsThisWeek(workouts: WorkoutSessionLog[], today = new Date()): number {
  const start = weekStartISO(today);
  return countSessions(workouts.filter((w) => daysBetween(start, w.date) >= 0 && daysBetween(start, w.date) < 7));
}

export interface NextSession {
  mode: "fixed" | "flexible";
  day?: WorkoutDay;
  /** Une séance est prévue (fixe) ou conseillée (flexible) aujourd'hui. */
  today: boolean;
  doneToday: boolean;
  doneThisWeek: number;
  target: number;
  /** Libellé court : « Aujourd'hui », « Jeudi », « Quand tu peux »… */
  when: string;
  /** Explication en une phrase. */
  hint: string;
  /** Mode flexible : position de la prochaine séance dans la rotation. */
  rotationIndex?: number;
  /** Séances en plus de la semaine, faites ou non. */
  extras: { day: WorkoutDay; done: boolean }[];
}

/** Prochaine séance à faire selon le mode de planification. */
export function nextSession(program: TrainingProgram, workouts: WorkoutSessionLog[], now = new Date()): NextSession {
  const today = toISODate(now);
  const weekday = (now.getDay() + 6) % 7;
  const doneToday = workouts.some((w) => w.date === today && !isExtraDayId(w.dayId));
  const doneThisWeek = sessionsThisWeek(workouts, now);
  const target = weeklyTarget(program);
  const start = weekStartISO(now);
  const extras = extraDays(program).map((day) => ({ day, done: workouts.some((w) => w.dayId === day.id && daysBetween(start, w.date) >= 0 && daysBetween(start, w.date) < 7) }));
  const byId = (id: string | null | undefined) => program.days.find((d) => d.id === id);
  const mode = scheduleMode(program);

  if (mode === "flexible") {
    const rotation = rotationOf(program);
    const since = program.generatedAt.slice(0, 10);
    const logs = workouts.filter((w) => w.date >= since && rotation.includes(w.dayId)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    let idx = 0;
    const last = logs.at(-1);
    if (last && rotation.length) {
      // Position attendue d'après le nombre de séances ; corrigée si la personne a fait une autre séance.
      const p = logs.length % rotation.length;
      idx = rotation[(p - 1 + rotation.length) % rotation.length] === last.dayId ? p : (rotation.indexOf(last.dayId) + 1) % rotation.length;
    }
    // Si une séance a déjà été faite aujourd'hui, on affiche celle-ci comme faite.
    const todayLog = workouts.find((w) => w.date === today && rotation.includes(w.dayId));
    const day = doneToday && todayLog ? byId(todayLog.dayId) : byId(rotation[idx]);
    const reached = doneThisWeek >= target;
    return {
      mode,
      extras,
      day,
      rotationIndex: idx,
      today: !doneToday && !reached,
      doneToday,
      doneThisWeek,
      target,
      when: doneToday ? "Faite aujourd'hui" : reached ? "Objectif atteint" : "Quand tu peux",
      hint: doneToday
        ? "Bien joué. La suivante de la rotation t'attend à ta prochaine dispo."
        : reached
          ? `${doneThisWeek}/${target} séances cette semaine : objectif atteint. Une séance de plus reste possible si tu es en forme.`
          : `${doneThisWeek}/${target} séances cette semaine. Fais-la dès que tu as un créneau, sans culpabiliser si ce n'est pas aujourd'hui.`,
    };
  }

  const planned = byId(program.weeklySchedule[weekday]);
  if (planned) {
    return { mode, extras, day: planned, today: !doneToday, doneToday, doneThisWeek, target, when: doneToday ? "Faite aujourd'hui" : "Aujourd'hui", hint: doneToday ? "Séance du jour enregistrée." : "Séance prévue aujourd'hui." };
  }
  for (let i = 1; i <= 7; i++) {
    const d = byId(program.weeklySchedule[(weekday + i) % 7]);
    if (d) {
      const label = i === 1 ? "Demain" : WEEKDAY_LONG[(weekday + i) % 7].replace(/^./, (c) => c.toUpperCase());
      return { mode, extras, day: d, today: false, doneToday, doneThisWeek, target, when: label, hint: "Aujourd'hui : repos ou activité légère (marche, mobilité)." };
    }
  }
  return { mode, extras, today: false, doneToday, doneThisWeek, target, when: "—", hint: "Aucune séance planifiée." };
}
