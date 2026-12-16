"use client";

import type { ProgressPhoto, UserData } from "@/lib/types";
import { uid } from "@/lib/utils";
import { photoStore } from "./photoStore";
import type { Repository } from "./repository";

// Récupération des données créées en mode local (avant l'ouverture des comptes) dans un compte en ligne.
// Les données locales ne sont jamais envoyées sans action de l'utilisateur ; elles restent sur l'appareil après l'import.

const K_DATA = "bge.v1.data";
const K_DONE = "bge.v1.localImport";

type StoredData = Omit<UserData, "photos"> & { photos: Omit<ProgressPhoto, "url">[] };

export interface LocalSnapshotSummary {
  firstName: string;
  planDate: string | null;
  workouts: number;
  weighIns: number;
  foodLogs: number;
  photos: number;
}

function readStored(): StoredData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(K_DATA);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<StoredData>;
    if (!d.questionnaire) return null;
    return {
      profile: d.profile ?? null,
      questionnaire: d.questionnaire,
      plan: d.plan ?? null,
      planValidated: !!d.planValidated,
      calorieOverride: d.calorieOverride,
      exerciseSwaps: d.exerciseSwaps ?? {},
      mealPlan: d.mealPlan ?? null,
      progress: d.progress ?? [],
      workouts: d.workouts ?? [],
      foodLogs: d.foodLogs ?? [],
      motivation: d.motivation ?? [],
      recommendations: d.recommendations ?? [],
      photos: d.photos ?? [],
    };
  } catch {
    return null;
  }
}

/** Données locales importables dans le compte `userId`, ou null (rien à importer, déjà importé ou refusé). */
export function localSnapshotFor(userId: string): LocalSnapshotSummary | null {
  try {
    const done = JSON.parse(localStorage.getItem(K_DONE) ?? "[]") as string[];
    if (done.includes(userId)) return null;
  } catch {
    /* marqueur illisible : on propose l'import */
  }
  const d = readStored();
  if (!d || !d.questionnaire) return null;
  return {
    firstName: d.questionnaire.firstName || d.profile?.displayName || "",
    planDate: d.plan?.createdAt ?? null,
    workouts: d.workouts.length,
    weighIns: d.progress.filter((p) => p.weightKg !== undefined).length,
    foodLogs: d.foodLogs.length,
    photos: d.photos.length,
  };
}

/** Ne plus proposer l'import pour ce compte (après import ou refus). */
export function markLocalImportDone(userId: string) {
  try {
    const done = JSON.parse(localStorage.getItem(K_DONE) ?? "[]") as string[];
    if (!done.includes(userId)) localStorage.setItem(K_DONE, JSON.stringify([...done, userId]));
  } catch {
    localStorage.setItem(K_DONE, JSON.stringify([userId]));
  }
}

export interface ImportReport {
  imported: string[];
  skipped: number;
}

/**
 * Copie les données locales dans le compte connecté via le dépôt (Supabase).
 * Chaque élément est importé séparément : une ligne refusée (valeur hors limites…) n'empêche pas le reste.
 */
export async function importLocalData(repo: Repository, profile: UserData["profile"]): Promise<ImportReport> {
  const d = readStored();
  if (!d || !d.questionnaire) return { imported: [], skipped: 0 };
  const imported: string[] = [];
  let skipped = 0;
  const attempt = async (fn: () => Promise<void>) => {
    try {
      await fn();
      return true;
    } catch {
      skipped++;
      return false;
    }
  };

  // Profil du compte : relu si l'écran ne l'a pas encore chargé.
  const cloud = profile ?? (await repo.load().then((x) => x.profile).catch(() => null));
  if (cloud && d.profile) {
    await attempt(() =>
      repo.saveProfile({
        ...cloud,
        displayName: cloud.displayName || d.profile!.displayName,
        consentHealthData: cloud.consentHealthData || d.profile!.consentHealthData,
        consentPhotos: cloud.consentPhotos || d.profile!.consentPhotos,
      }),
    );
    if (d.profile.consentHealthData) await attempt(() => repo.recordConsent("health_data", true));
    if (d.profile.consentPhotos) await attempt(() => repo.recordConsent("photos", true));
  }

  await repo.saveQuestionnaire(d.questionnaire);
  imported.push("questionnaire");
  if (d.plan) {
    await repo.savePlan(d.plan, d.planValidated, d.calorieOverride, d.exerciseSwaps ?? {});
    imported.push("programme");
  }
  if (d.mealPlan && (await attempt(() => repo.saveMealPlan(d.mealPlan!)))) imported.push("menus");

  let n = 0;
  for (const p of d.progress) if (await attempt(() => repo.upsertProgress(p))) n++;
  if (n) imported.push(`${n} suivi${n > 1 ? "s" : ""} quotidien${n > 1 ? "s" : ""}`);

  n = 0;
  for (const w of [...d.workouts].sort((a, b) => a.date.localeCompare(b.date))) if (await attempt(() => repo.addWorkout(w))) n++;
  if (n) imported.push(`${n} séance${n > 1 ? "s" : ""}`);

  n = 0;
  // Nouvel identifiant : le même appareil peut importer dans plusieurs comptes.
  for (const f of d.foodLogs) if (await attempt(() => repo.addFoodLog({ ...f, id: uid() }))) n++;
  if (n) imported.push(`${n} aliment${n > 1 ? "s" : ""} journalisé${n > 1 ? "s" : ""}`);

  for (const m of d.motivation) await attempt(() => repo.addMotivation(m));
  for (const r of d.recommendations) await attempt(() => repo.saveRecommendation(r));

  n = 0;
  for (const p of d.photos) {
    const ok = await attempt(async () => {
      const blob = await photoStore.get(p.id);
      if (!blob) throw new Error("photo absente");
      await repo.addPhoto(blob, p.date, p.pose);
    });
    if (ok) n++;
  }
  if (n) imported.push(`${n} photo${n > 1 ? "s" : ""}`);

  return { imported, skipped };
}
