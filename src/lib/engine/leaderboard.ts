import type { Food, GeneratedPlan, Questionnaire } from "@/lib/types";
import { badges, computeXp, dailyGoals, levelFromXp, streak, weeklyChallenges, type Activity } from "./gamification";
import { sessionsThisWeek, weekStartISO } from "./schedule";

// Classement d'assiduité : des points gagnés en remplissant SES propres objectifs
// (objectifs du jour, défis de la semaine, régularité). Le classement compare la constance,
// jamais le poids, les mesures ou le physique.

export const POINTS = {
  /** Chaque objectif du jour rempli. */
  dailyGoal: 10,
  /** Bonus quand tous les objectifs d'une journée sont remplis. */
  perfectDay: 15,
  /** Chaque défi de la semaine terminé. */
  challenge: 50,
  /** Par jour de série active, plafonné. */
  streakDay: 2,
  streakMax: 30,
} as const;

export interface League {
  id: "bronze" | "silver" | "gold" | "platinum" | "diamond";
  name: string;
  min: number;
  /** Couleur d'accent (classes Tailwind de texte et de fond). */
  tone: string;
  emoji: string;
}

export const LEAGUES: League[] = [
  { id: "bronze", name: "Bronze", min: 0, tone: "text-[#d08a52] bg-[#d08a52]/15 border-[#d08a52]/30", emoji: "🥉" },
  { id: "silver", name: "Argent", min: 120, tone: "text-[#c9d1db] bg-[#c9d1db]/15 border-[#c9d1db]/30", emoji: "🥈" },
  { id: "gold", name: "Or", min: 250, tone: "text-[#f5c542] bg-[#f5c542]/15 border-[#f5c542]/30", emoji: "🥇" },
  { id: "platinum", name: "Platine", min: 400, tone: "text-cyan bg-cyan/15 border-cyan/30", emoji: "💠" },
  { id: "diamond", name: "Diamant", min: 520, tone: "text-violet bg-violet/15 border-violet/30", emoji: "💎" },
];

export function leagueFor(points: number): { league: League; next?: League; toNext: number; progress: number } {
  let i = 0;
  while (i + 1 < LEAGUES.length && points >= LEAGUES[i + 1].min) i++;
  const league = LEAGUES[i];
  const next = LEAGUES[i + 1];
  if (!next) return { league, toNext: 0, progress: 1 };
  return { league, next, toNext: next.min - points, progress: (points - league.min) / (next.min - league.min) };
}

export interface ScoreLine {
  label: string;
  points: number;
}

export interface WeeklyScore {
  weekStart: string;
  points: number;
  goalsDone: number;
  goalsTotal: number;
  /** Part des objectifs remplis (0-1). */
  rate: number;
  sessions: number;
  streak: number;
  xp: number;
  level: number;
  badges: number;
  perfectDays: number;
  breakdown: ScoreLine[];
  /** Points encore disponibles aujourd'hui (objectifs du jour non remplis). */
  todayOpen: { label: string; points: number }[];
}

/** Score de la semaine en cours (lundi → aujourd'hui). */
export function weeklyScore(a: Activity, plan: GeneratedPlan, q: Questionnaire, foods: Map<string, Food>, today = new Date()): WeeklyScore {
  const weekStart = weekStartISO(today);
  const monday = new Date(`${weekStart}T12:00:00`);
  const elapsed = ((today.getDay() + 6) % 7) + 1;

  let goalsDone = 0;
  let goalsTotal = 0;
  let perfectDays = 0;
  let todayOpen: WeeklyScore["todayOpen"] = [];
  for (let i = 0; i < elapsed; i++) {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    // Midi : évite les décalages d'heure d'été ; « aujourd'hui » garde l'heure réelle.
    const at = i === elapsed - 1 ? today : day;
    const goals = dailyGoals(a, plan, foods, at);
    const done = goals.filter((g) => g.done).length;
    goalsDone += done;
    goalsTotal += goals.length;
    if (goals.length && done === goals.length) perfectDays++;
    if (i === elapsed - 1) todayOpen = goals.filter((g) => !g.done).map((g) => ({ label: g.label, points: POINTS.dailyGoal }));
  }

  const challenges = weeklyChallenges(a, plan, q, foods, today);
  const challengesDone = challenges.filter((c) => c.current >= c.target).length;
  goalsDone += challengesDone;
  goalsTotal += challenges.length;

  const st = streak(a, today).days;
  const streakPts = Math.min(POINTS.streakMax, st * POINTS.streakDay);
  const dailyPts = (goalsDone - challengesDone) * POINTS.dailyGoal;
  const breakdown: ScoreLine[] = [
    { label: "Objectifs du jour remplis", points: dailyPts },
    { label: "Journées parfaites", points: perfectDays * POINTS.perfectDay },
    { label: "Défis de la semaine", points: challengesDone * POINTS.challenge },
    { label: `Série de ${st} jour${st > 1 ? "s" : ""}`, points: streakPts },
  ];
  const xp = computeXp(a, plan);
  return {
    weekStart,
    points: breakdown.reduce((s, l) => s + l.points, 0),
    goalsDone,
    goalsTotal,
    rate: goalsTotal ? goalsDone / goalsTotal : 0,
    sessions: sessionsThisWeek(a.workouts, today),
    streak: st,
    xp,
    level: levelFromXp(xp).level,
    badges: badges(a, plan, foods, today).filter((b) => b.earned).length,
    perfectDays,
    breakdown,
    todayOpen,
  };
}

/** Ligne publique du classement (aucune donnée corporelle ni de santé). */
export interface LeaderboardEntry {
  user_id: string;
  pseudonym: string;
  avatar: string;
  week_start: string;
  week_points: number;
  goals_done: number;
  goals_total: number;
  sessions_week: number;
  streak: number;
  xp: number;
  level: number;
  badges: number;
  updated_at?: string;
}

export type LeaderboardSort = "week" | "streak" | "level";

/** Trie les participants ; une ligne d'une semaine passée compte 0 point cette semaine. */
export function rankEntries(entries: LeaderboardEntry[], sort: LeaderboardSort, weekStart: string): (LeaderboardEntry & { rank: number; points: number })[] {
  const withPts = entries.map((e) => ({ ...e, points: e.week_start === weekStart ? e.week_points : 0, sessions_week: e.week_start === weekStart ? e.sessions_week : 0 }));
  const key = (e: (typeof withPts)[number]) => (sort === "week" ? [e.points, e.streak, e.xp] : sort === "streak" ? [e.streak, e.points, e.xp] : [e.xp, e.points, e.streak]);
  withPts.sort((x, y) => {
    const a = key(x);
    const b = key(y);
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i];
    return x.pseudonym.localeCompare(y.pseudonym);
  });
  let rank = 0;
  let prev: number[] | null = null;
  return withPts.map((e, i) => {
    const k = key(e);
    if (!prev || k.some((v, j) => v !== prev![j])) rank = i + 1;
    prev = k;
    return { ...e, rank };
  });
}

/** Les données envoyées au classement, bornées comme en base. */
export function entryFromScore(s: WeeklyScore, pseudonym: string, avatar: string): Omit<LeaderboardEntry, "user_id"> {
  const clamp = (n: number, max: number) => Math.max(0, Math.min(max, Math.round(n)));
  const goalsTotal = clamp(s.goalsTotal, 200);
  return {
    pseudonym: pseudonym.trim(),
    avatar,
    week_start: s.weekStart,
    week_points: clamp(s.points, 2000),
    goals_done: Math.min(clamp(s.goalsDone, 200), goalsTotal),
    goals_total: goalsTotal,
    sessions_week: clamp(s.sessions, 21),
    streak: clamp(s.streak, 3650),
    xp: clamp(s.xp, 10_000_000),
    level: Math.max(1, clamp(s.level, 1000)),
    badges: clamp(s.badges, 200),
  };
}

/** Pseudonyme valide : 2 à 20 caractères, lettres, chiffres, espaces, tirets, points et soulignés. */
export function validPseudonym(p: string): string | null {
  const t = p.trim();
  if (t.length < 2 || t.length > 20) return "Entre 2 et 20 caractères.";
  if (!/^[\p{L}\p{N} ._-]+$/u.test(t)) return "Lettres, chiffres, espaces, points, tirets et soulignés uniquement.";
  if (/@/.test(t)) return "Pas d'adresse e-mail.";
  return null;
}

