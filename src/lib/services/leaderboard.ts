"use client";

import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import type { LeaderboardEntry } from "@/lib/engine";

// Classement : table `leaderboard_entries` (voir supabase/migrations/20261216120000_leaderboard.sql).
// Lecture réservée aux personnes connectées ; chacun n'écrit que sa propre ligne (RLS).
// Aucune donnée corporelle ni de santé n'est envoyée : seulement des points et des compteurs.

const TABLE = "leaderboard_entries";
const COLUMNS = "user_id,pseudonym,avatar,week_start,week_points,goals_done,goals_total,sessions_week,streak,xp,level,badges,updated_at";

export const leaderboardAvailable = () => isSupabaseConfigured();

async function currentUserId(): Promise<string | null> {
  const { data } = await getSupabase().auth.getUser();
  return data.user?.id ?? null;
}

export async function fetchLeaderboard(limit = 200): Promise<{ me: string | null; entries: LeaderboardEntry[] }> {
  const me = await currentUserId();
  if (!me) return { me: null, entries: [] };
  const { data, error } = await getSupabase().from(TABLE).select(COLUMNS).order("week_start", { ascending: false }).order("week_points", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return { me, entries: (data ?? []) as LeaderboardEntry[] };
}

function friendly(message: string): string {
  if (/leaderboard_pseudonym_unique|duplicate key/i.test(message)) return "Ce pseudonyme est déjà pris : choisis-en un autre.";
  if (/check constraint/i.test(message)) return "Valeurs refusées par le serveur.";
  return message;
}

export async function upsertMyEntry(entry: Omit<LeaderboardEntry, "user_id">): Promise<void> {
  const me = await currentUserId();
  if (!me) throw new Error("Connecte-toi pour participer au classement.");
  const { error } = await getSupabase().from(TABLE).upsert({ ...entry, user_id: me }, { onConflict: "user_id" });
  if (error) throw new Error(friendly(error.message));
}

/** Quitter le classement : la ligne est supprimée du serveur. */
export async function leaveLeaderboard(): Promise<void> {
  const me = await currentUserId();
  if (!me) return;
  const { error } = await getSupabase().from(TABLE).delete().eq("user_id", me);
  if (error) throw new Error(error.message);
}

export async function fetchMyEntry(): Promise<LeaderboardEntry | null> {
  const me = await currentUserId();
  if (!me) return null;
  const { data, error } = await getSupabase().from(TABLE).select(COLUMNS).eq("user_id", me).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as LeaderboardEntry | null) ?? null;
}
