"use client";

import { clearLocalAppKeys } from "@/lib/utils";
import type { ProgressPhoto, UserData } from "@/lib/types";
import { uid } from "@/lib/utils";
import { EMPTY_USER_DATA, type ContentData, type ContentKind, type ContentRepository, type Repository, type SessionUser } from "./repository";
import { photoStore } from "./photoStore";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import { RECIPES } from "@/data/recipes";
import { PHYSICAL_MODELS } from "@/data/physicalModels";
import { REFERENCES } from "@/data/references";

// Mode local : toutes les données restent dans le navigateur (localStorage + IndexedDB).
// Aucune donnée n'est envoyée à un serveur, sauf les questions posées au coach IA si une clé est configurée.

const K_SESSION = "bge.v1.session";
const K_DATA = "bge.v1.data";
const K_CONTENT = "bge.v1.content";

const read = <T>(k: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));

type StoredData = Omit<UserData, "photos"> & { photos: Omit<ProgressPhoto, "url">[] };

export class LocalRepository implements Repository {
  mode = "local" as const;

  private data(): StoredData {
    return { ...EMPTY_USER_DATA, ...read<Partial<StoredData>>(K_DATA, {}) } as StoredData;
  }
  private save(mut: (d: StoredData) => void) {
    const d = this.data();
    mut(d);
    write(K_DATA, d);
  }

  async getSessionUser(): Promise<SessionUser | null> {
    return read<SessionUser | null>(K_SESSION, null);
  }
  async signUp(): Promise<{ needsConfirmation: boolean }> {
    throw new Error("Inscription par e-mail indisponible en mode local : configurez Supabase (voir README).");
  }
  async signIn(): Promise<void> {
    throw new Error("Connexion par e-mail indisponible en mode local : configurez Supabase (voir README).");
  }
  async createLocalAccount(displayName: string) {
    const existing = await this.getSessionUser();
    const user: SessionUser = existing ?? { id: uid(), displayName };
    write(K_SESSION, user);
    this.save((d) => {
      if (!d.profile) d.profile = { id: user.id, displayName, tier: "free", role: "admin", consentHealthData: false, consentPhotos: false, createdAt: new Date().toISOString() };
    });
  }
  async signOut() {
    localStorage.removeItem(K_SESSION);
  }

  async load(): Promise<UserData> {
    const d = this.data();
    const photos: ProgressPhoto[] = [];
    for (const p of d.photos) {
      try {
        const blob = await photoStore.get(p.id);
        if (blob) photos.push({ ...p, url: URL.createObjectURL(blob) });
      } catch {
        /* IndexedDB indisponible (navigation privée) */
      }
    }
    return { ...d, photos };
  }
  async saveProfile(p: UserData["profile"]) {
    this.save((d) => (d.profile = p));
  }
  async saveQuestionnaire(q: NonNullable<UserData["questionnaire"]>) {
    this.save((d) => (d.questionnaire = q));
  }
  async savePlan(plan: NonNullable<UserData["plan"]>, validated: boolean, calorieOverride: number | undefined, swaps: Record<string, string>) {
    this.save((d) => {
      d.plan = plan;
      d.planValidated = validated;
      d.calorieOverride = calorieOverride;
      d.exerciseSwaps = swaps;
    });
  }
  async saveMealPlan(mp: NonNullable<UserData["mealPlan"]>) {
    this.save((d) => (d.mealPlan = mp));
  }
  async upsertProgress(log: UserData["progress"][number]) {
    this.save((d) => {
      const i = d.progress.findIndex((p) => p.date === log.date);
      if (i >= 0) d.progress[i] = { ...d.progress[i], ...log, id: d.progress[i].id };
      else d.progress.push(log);
    });
  }
  async deleteProgress(id: string) {
    this.save((d) => (d.progress = d.progress.filter((p) => p.id !== id)));
  }
  async addWorkout(w: UserData["workouts"][number]) {
    this.save((d) => d.workouts.push(w));
  }
  async deleteWorkout(id: string) {
    this.save((d) => (d.workouts = d.workouts.filter((w) => w.id !== id)));
  }
  async addFoodLog(e: UserData["foodLogs"][number]) {
    this.save((d) => d.foodLogs.push(e));
  }
  async deleteFoodLog(id: string) {
    this.save((d) => (d.foodLogs = d.foodLogs.filter((f) => f.id !== id)));
  }
  async addMotivation(m: UserData["motivation"][number]) {
    this.save((d) => d.motivation.push(m));
  }
  async saveRecommendation(r: UserData["recommendations"][number]) {
    this.save((d) => {
      const i = d.recommendations.findIndex((x) => x.id === r.id);
      if (i >= 0) d.recommendations[i] = r;
      else d.recommendations.push(r);
    });
  }
  async addPhoto(file: Blob, date: string, pose: ProgressPhoto["pose"]): Promise<ProgressPhoto> {
    const id = uid();
    await photoStore.put(id, file);
    const meta = { id, date, pose };
    this.save((d) => d.photos.push(meta));
    return { ...meta, url: URL.createObjectURL(file) };
  }
  async deletePhoto(p: ProgressPhoto) {
    await photoStore.delete(p.id);
    this.save((d) => (d.photos = d.photos.filter((x) => x.id !== p.id)));
  }
  async recordConsent(kind: string, granted: boolean) {
    this.save((d) => d.motivation.push({ id: uid(), date: new Date().toISOString().slice(0, 10), kind: "checkin", note: `consent:${kind}:${granted}` }));
  }
  async exportAll() {
    const d = this.data();
    return { exportedAt: new Date().toISOString(), mode: "local", session: read(K_SESSION, null), ...d, photos: d.photos.map((p) => ({ ...p, note: "Fichier image conservé dans le navigateur (IndexedDB)" })) };
  }
  async deleteAccount() {
    // Mode local : un seul utilisateur par navigateur → on efface toutes les clés de l'application
    // (données, session, contenus et aliments personnels, brouillons, conversation du coach, rappels).
    clearLocalAppKeys();
    try {
      await photoStore.clear();
    } catch {
      /* rien */
    }
  }
}

type LocalContent = Partial<Omit<ContentData, "rules">> & { rules?: ContentData["rules"] };

export class LocalContentRepository implements ContentRepository {
  async load(): Promise<ContentData> {
    const c = read<LocalContent>(K_CONTENT, {});
    return {
      exercises: c.exercises ?? EXERCISES,
      foods: c.foods ?? FOODS,
      recipes: c.recipes ?? RECIPES,
      models: c.models ?? PHYSICAL_MODELS,
      references: c.references ?? REFERENCES,
      rules: c.rules ?? null,
    };
  }
  async upsert<K extends ContentKind>(kind: K, item: ContentData[K][number]) {
    const current = await this.load();
    const list = [...(current[kind] as ContentData[K])] as ContentData[K][number][];
    const key = (x: ContentData[K][number]) => ("sex" in (x as object) ? `${(x as { id: string }).id}:${(x as { sex: string }).sex}` : (x as { id: string }).id);
    const i = list.findIndex((x) => key(x) === key(item));
    if (i >= 0) list[i] = item;
    else list.push(item);
    const c = read<LocalContent>(K_CONTENT, {});
    write(K_CONTENT, { ...c, [kind]: list });
  }
  async remove(kind: ContentKind, id: string, sex?: string) {
    const current = await this.load();
    const list = (current[kind] as { id: string; sex?: string }[]).filter((x) => !(x.id === id && (!sex || x.sex === sex)));
    const c = read<LocalContent>(K_CONTENT, {});
    write(K_CONTENT, { ...c, [kind]: list });
  }
  async saveRules(rules: ContentData["rules"]) {
    const c = read<LocalContent>(K_CONTENT, {});
    write(K_CONTENT, { ...c, rules });
  }
}
