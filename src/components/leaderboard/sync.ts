"use client";

import { useEffect, useMemo, useRef } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { entryFromScore, weeklyScore, type WeeklyScore } from "@/lib/engine";
import { leaderboardAvailable, upsertMyEntry } from "@/lib/services/leaderboard";

// Profil public mis en cache sur l'appareil, pour mettre à jour le score en arrière-plan
// sans relire le serveur. La source de vérité reste la ligne du serveur.
const PROFILE_KEY = "bge.lb.profile";

export interface LbProfile {
  pseudonym: string;
  avatar: string;
}

export function readLbProfile(): LbProfile | null {
  try {
    const v = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
    return v && typeof v.pseudonym === "string" && typeof v.avatar === "string" ? v : null;
  } catch {
    return null;
  }
}
export function writeLbProfile(p: LbProfile | null) {
  if (p) localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  else localStorage.removeItem(PROFILE_KEY);
}

/** Score de la semaine, recalculé quand l'activité change. */
export function useWeeklyScore(): WeeklyScore | null {
  const { data, foodsById } = useApp();
  return useMemo(() => {
    if (!data.plan || !data.questionnaire) return null;
    return weeklyScore({ progress: data.progress, workouts: data.workouts, foodLogs: data.foodLogs }, data.plan, data.questionnaire, foodsById, new Date());
  }, [data.plan, data.questionnaire, data.progress, data.workouts, data.foodLogs, foodsById]);
}

/** Envoie le score au classement (si la personne y participe) quelques secondes après chaque changement. */
export function useLeaderboardSync() {
  const { mode, user } = useApp();
  const score = useWeeklyScore();
  const last = useRef<string>("");
  useEffect(() => {
    if (mode !== "supabase" || !user || !score || !leaderboardAvailable()) return;
    const profile = readLbProfile();
    if (!profile) return;
    const entry = entryFromScore(score, profile.pseudonym, profile.avatar);
    const sig = JSON.stringify(entry);
    if (sig === last.current) return;
    const t = setTimeout(() => {
      upsertMyEntry(entry)
        .then(() => (last.current = sig))
        .catch(() => undefined); // nouvel essai au prochain changement
    }, 3000);
    return () => clearTimeout(t);
  }, [mode, user, score]);
}
