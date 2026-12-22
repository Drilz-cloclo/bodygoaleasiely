"use client";

import { effectiveTier } from "@/lib/features";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type {
  FoodLogEntry,
  GeneratedPlan,
  MealPlan,
  ProgressLog,
  ProgressPhoto,
  Questionnaire,
  Recommendation,
  Tier,
  TrainingProgram,
  UserData,
  UserProfile,
  WorkoutSessionLog,
} from "@/lib/types";
import {
  calorieBounds,
  computeNutritionTargets,
  generateMealPlan,
  generatePlan,
  mergeConfig,
  normalizeDays,
  pruneExpiredExtras,
  rebuildPlan,
  withTrainingDays,
  type EngineConfig,
  type RebuildOptions,
} from "@/lib/engine";
import { EMPTY_USER_DATA, type ContentData, type ContentKind, type ContentRepository, type Repository, type SessionUser } from "@/lib/store/repository";
import { LocalContentRepository, LocalRepository } from "@/lib/store/localRepository";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { SupabaseContentRepository, SupabaseRepository } from "@/lib/store/supabaseRepository";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import { RECIPES } from "@/data/recipes";
import { PHYSICAL_MODELS } from "@/data/physicalModels";
import { REFERENCES } from "@/data/references";
import type { Food } from "@/lib/types";
import { todayISO, uid } from "@/lib/utils";

const DEFAULT_CONTENT: ContentData = { exercises: EXERCISES, foods: FOODS, recipes: RECIPES, models: PHYSICAL_MODELS, references: REFERENCES, rules: null };

export interface PlanSnapshot {
  questionnaire: Questionnaire;
  plan: GeneratedPlan;
  planValidated: boolean;
  calorieOverride?: number;
  exerciseSwaps: Record<string, string>;
  mealPlan: MealPlan | null;
}

interface AppState {
  ready: boolean;
  mode: "local" | "supabase";
  user: SessionUser | null;
  data: UserData;
  content: ContentData;
  cfg: EngineConfig;
  foodsById: Map<string, Food>;
  tier: Tier;
  error: string | null;
  repo: Repository;
  contentRepo: ContentRepository;
  refresh(): Promise<void>;
  signOut(): Promise<void>;
  submitQuestionnaire(q: Questionnaire): Promise<GeneratedPlan>;
  validatePlan(): Promise<void>;
  /** Met à jour des réponses (ex. objectif plus réaliste) et régénère le plan sans repasser par la validation. */
  /** Applique un questionnaire modifié. Par défaut, conserve les ajustements déjà faits (voir rebuildPlan). */
  updateQuestionnaire(q: Questionnaire, opts?: RebuildOptions): Promise<GeneratedPlan>;
  /** Restaure un état antérieur (annulation d'un ajustement). */
  restoreSnapshot(snap: PlanSnapshot): Promise<void>;
  /** Change le mode de planification et/ou les jours d'entraînement (0 = lundi). */
  setSchedule(mode: "fixed" | "flexible", days: number[]): Promise<void>;
  patchPlan(patch: Partial<GeneratedPlan>): Promise<void>;
  saveTrainingProgram(program: TrainingProgram, swaps?: Record<string, string>): Promise<void>;
  applyCalories(calories: number | undefined, recommendation?: Recommendation): Promise<void>;
  saveMealPlan(mp: MealPlan): Promise<void>;
  regenerateMealPlan(): Promise<void>;
  logProgress(entry: Omit<ProgressLog, "id"> & { id?: string }): Promise<void>;
  deleteProgress(id: string): Promise<void>;
  addWorkout(w: WorkoutSessionLog): Promise<void>;
  deleteWorkout(id: string): Promise<void>;
  /** Ajoute une entrée au journal et renvoie son identifiant (pour pouvoir l'annuler). */
  addFoodLog(e: Omit<FoodLogEntry, "id">): Promise<string>;
  deleteFoodLog(id: string): Promise<void>;
  addPhoto(file: Blob, date: string, pose: ProgressPhoto["pose"]): Promise<void>;
  deletePhoto(p: ProgressPhoto): Promise<void>;
  saveProfile(p: UserProfile): Promise<void>;
  setLocalTier(t: Tier): Promise<void>;
  saveRecommendation(r: Recommendation): Promise<void>;
  addMotivation(kind: "checkin" | "challenge_done" | "goal_adjusted" | "badge", note?: string, value?: number): Promise<void>;
  upsertContent<K extends ContentKind>(kind: K, item: ContentData[K][number], personal?: boolean): Promise<void>;
  removeContent(kind: ContentKind, id: string, sex?: string): Promise<void>;
  saveRules(rules: ContentData["rules"]): Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const supa = isSupabaseConfigured();
  const repoRef = useRef<Repository | null>(null);
  const contentRef = useRef<ContentRepository | null>(null);
  if (!repoRef.current) {
    if (supa) {
      repoRef.current = new SupabaseRepository();
      contentRef.current = new SupabaseContentRepository();
    } else {
      repoRef.current = new LocalRepository();
      contentRef.current = new LocalContentRepository();
    }
  }
  const repo = repoRef.current!;
  const contentRepo = contentRef.current!;

  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [data, setData] = useState<UserData>(EMPTY_USER_DATA);
  const [content, setContent] = useState<ContentData>(DEFAULT_CONTENT);
  const [error, setError] = useState<string | null>(null);

  const cfg = useMemo(() => mergeConfig(content.rules), [content.rules]);
  const foodsById = useMemo(() => new Map(content.foods.map((f) => [f.id, f])), [content.foods]);

  const refresh = useCallback(async () => {
    try {
      const u = await repo.getSessionUser();
      const [c, d] = await Promise.all([contentRepo.load(u?.id ?? null), u ? repo.load() : Promise.resolve(EMPTY_USER_DATA)]);
      // Utilisateur et données publiés ensemble : sinon un écran voit l'utilisateur sans son programme
      // et le renvoie à tort vers le questionnaire.
      setContent(c);
      setData(d);
      setUser(u);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setReady(true);
    }
  }, [repo, contentRepo]);

  useEffect(() => {
    void refresh();
    if (supa) {
      const sb = getSupabase();
      const { data: sub } = sb.auth.onAuthStateChange((evt) => {
        if (evt === "SIGNED_IN" || evt === "SIGNED_OUT") void refresh();
      });
      return () => sub.subscription.unsubscribe();
    }
  }, [refresh, supa]);

  const patch = (fn: (d: UserData) => UserData) => setData((d) => fn(d));

  const content4plan = useMemo(() => ({ models: content.models, exercises: content.exercises }), [content.models, content.exercises]);

  const value: AppState = {
    ready,
    mode: repo.mode,
    user,
    data,
    content,
    cfg,
    foodsById,
    tier: effectiveTier(data.profile?.tier),
    error,
    repo,
    contentRepo,
    refresh,
    async signOut() {
      await repo.signOut();
      setUser(null);
      setData(EMPTY_USER_DATA);
    },
    async submitQuestionnaire(q) {
      const plan = generatePlan(q, content4plan, cfg);
      await repo.saveQuestionnaire(q);
      await repo.savePlan(plan, false, undefined, {});
      patch((d) => ({ ...d, questionnaire: q, plan, planValidated: false, calorieOverride: undefined, exerciseSwaps: {} }));
      return plan;
    },
    async validatePlan() {
      if (!data.plan || !data.questionnaire) return;
      const mp = generateMealPlan(data.plan.nutrition, data.questionnaire, content.foods, content.recipes);
      await repo.savePlan(data.plan, true, data.calorieOverride, data.exerciseSwaps);
      await repo.saveMealPlan(mp);
      patch((d) => ({ ...d, planValidated: true, mealPlan: mp }));
    },
    async updateQuestionnaire(q, opts) {
      const prev = data.plan ? { plan: data.plan, calorieOverride: data.calorieOverride, swaps: data.exerciseSwaps } : null;
      const next = rebuildPlan(prev, q, content4plan, cfg, opts);
      const mp = generateMealPlan(next.plan.nutrition, q, content.foods, content.recipes);
      await repo.saveQuestionnaire(q);
      await repo.savePlan(next.plan, true, next.calorieOverride, next.swaps);
      await repo.saveMealPlan(mp);
      patch((d) => ({ ...d, questionnaire: q, plan: next.plan, planValidated: true, calorieOverride: next.calorieOverride, exerciseSwaps: next.swaps, mealPlan: mp }));
      return next.plan;
    },
    async restoreSnapshot(snap) {
      await repo.saveQuestionnaire(snap.questionnaire);
      await repo.savePlan(snap.plan, snap.planValidated, snap.calorieOverride, snap.exerciseSwaps);
      if (snap.mealPlan) await repo.saveMealPlan(snap.mealPlan);
      patch((d) => ({ ...d, ...snap, mealPlan: snap.mealPlan ?? d.mealPlan }));
    },
    async setSchedule(mode, days) {
      if (!data.plan || !data.questionnaire) return;
      const chosen = normalizeDays(days);
      const structure = mode === "flexible" ? "flexible" : "structured";
      const count = chosen.length;
      if (mode === "fixed" && count >= 2 && count <= 6 && count !== data.questionnaire.daysPerWeek) {
        // Nombre de séances différent : le programme est recalculé (répartition du volume).
        await value.updateQuestionnaire({ ...data.questionnaire, structure, trainingDays: chosen, daysPerWeek: count as Questionnaire["daysPerWeek"] });
        return;
      }
      const q: Questionnaire = { ...data.questionnaire, structure, trainingDays: mode === "fixed" && count === data.questionnaire.daysPerWeek ? chosen : data.questionnaire.trainingDays };
      const plan = { ...data.plan, training: withTrainingDays(data.plan.training, q.trainingDays ?? [], mode) };
      await repo.saveQuestionnaire(q);
      await repo.savePlan(plan, data.planValidated, data.calorieOverride, data.exerciseSwaps);
      patch((d) => ({ ...d, questionnaire: q, plan }));
    },
    async patchPlan(p) {
      if (!data.plan) return;
      const plan = { ...data.plan, ...p };
      await repo.savePlan(plan, data.planValidated, data.calorieOverride, data.exerciseSwaps);
      patch((d) => ({ ...d, plan }));
    },
    async saveTrainingProgram(program, swaps) {
      if (!data.plan) return;
      const plan = { ...data.plan, training: program };
      const s = swaps ?? data.exerciseSwaps;
      await repo.savePlan(plan, data.planValidated, data.calorieOverride, s);
      patch((d) => ({ ...d, plan, exerciseSwaps: s }));
    },
    async applyCalories(requested, recommendation) {
      if (!data.plan || !data.questionnaire) return;
      // Les garde-fous du moteur s'appliquent aussi aux ajustements manuels.
      const b = calorieBounds(data.questionnaire, data.plan, cfg);
      const calories = requested === undefined ? undefined : Math.min(b.max, Math.max(b.min, Math.round(requested / 10) * 10));
      let nutrition = computeNutritionTargets(data.questionnaire, data.plan.composition, data.plan.energy, data.plan.strategy, cfg, calories);
      if (nutrition.calories < b.min) nutrition = computeNutritionTargets(data.questionnaire, data.plan.composition, data.plan.energy, data.plan.strategy, cfg, b.min);
      const plan = { ...data.plan, nutrition };
      const mp = generateMealPlan(nutrition, data.questionnaire, content.foods, content.recipes);
      await repo.savePlan(plan, data.planValidated, calories, data.exerciseSwaps);
      await repo.saveMealPlan(mp);
      if (recommendation) await repo.saveRecommendation({ ...recommendation, status: "applied" });
      patch((d) => ({
        ...d,
        plan,
        calorieOverride: calories,
        mealPlan: mp,
        recommendations: recommendation ? [...d.recommendations.filter((r) => r.id !== recommendation.id), { ...recommendation, status: "applied" }] : d.recommendations,
      }));
    },
    async saveMealPlan(mp) {
      await repo.saveMealPlan(mp);
      patch((d) => ({ ...d, mealPlan: mp }));
    },
    async regenerateMealPlan() {
      if (!data.plan || !data.questionnaire) return;
      const mp = generateMealPlan(data.plan.nutrition, data.questionnaire, content.foods, content.recipes);
      await repo.saveMealPlan(mp);
      patch((d) => ({ ...d, mealPlan: mp }));
    },
    async logProgress(entry) {
      const existing = data.progress.find((p) => p.date === entry.date);
      const log: ProgressLog = { ...(existing ?? {}), ...entry, id: existing?.id ?? entry.id ?? uid() };
      await repo.upsertProgress(log);
      patch((d) => ({ ...d, progress: [...d.progress.filter((p) => p.date !== log.date), log].sort((a, b) => a.date.localeCompare(b.date)) }));
    },
    async deleteProgress(id) {
      await repo.deleteProgress(id);
      patch((d) => ({ ...d, progress: d.progress.filter((p) => p.id !== id) }));
    },
    async addWorkout(w) {
      await repo.addWorkout(w);
      patch((d) => ({ ...d, workouts: [...d.workouts, w] }));
    },
    async deleteWorkout(id) {
      await repo.deleteWorkout(id);
      patch((d) => ({ ...d, workouts: d.workouts.filter((w) => w.id !== id) }));
    },
    async addFoodLog(e) {
      const f = foodsById.get(e.foodId);
      const entry: FoodLogEntry = { ...e, id: uid(), foodSnapshot: f ? { name: f.name, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber } : e.foodSnapshot };
      await repo.addFoodLog(entry);
      patch((d) => ({ ...d, foodLogs: [...d.foodLogs, entry] }));
      return entry.id;
    },
    async deleteFoodLog(id) {
      await repo.deleteFoodLog(id);
      patch((d) => ({ ...d, foodLogs: d.foodLogs.filter((f) => f.id !== id) }));
    },
    async addPhoto(file, date, pose) {
      const p = await repo.addPhoto(file, date, pose);
      patch((d) => ({ ...d, photos: [...d.photos, p] }));
    },
    async deletePhoto(p) {
      await repo.deletePhoto(p);
      patch((d) => ({ ...d, photos: d.photos.filter((x) => x.id !== p.id) }));
    },
    async saveProfile(p) {
      const prev = data.profile;
      await repo.saveProfile(p);
      if (prev && prev.consentHealthData !== p.consentHealthData) await repo.recordConsent("health_data", p.consentHealthData);
      if (prev && prev.consentPhotos !== p.consentPhotos) await repo.recordConsent("photos", p.consentPhotos);
      patch((d) => ({ ...d, profile: p }));
    },
    async setLocalTier(t) {
      if (repo.mode !== "local" || !data.profile) throw new Error("Le changement de forfait passe par le paiement (Stripe) ou par un administrateur.");
      const p = { ...data.profile, tier: t };
      await repo.saveProfile(p);
      patch((d) => ({ ...d, profile: p }));
    },
    async saveRecommendation(r) {
      await repo.saveRecommendation(r);
      patch((d) => ({ ...d, recommendations: [...d.recommendations.filter((x) => x.id !== r.id), r] }));
    },
    async addMotivation(kind, note, v) {
      const m = { id: uid(), date: todayISO(), kind, note, value: v };
      await repo.addMotivation(m);
      patch((d) => ({ ...d, motivation: [...d.motivation, m] }));
    },
    async upsertContent(kind, item, personal) {
      await contentRepo.upsert(kind, item, personal ? user?.id : null);
      setContent(await contentRepo.load(user?.id ?? null));
    },
    async removeContent(kind, id, sex) {
      await contentRepo.remove(kind, id, sex);
      setContent(await contentRepo.load(user?.id ?? null));
    },
    async saveRules(rules) {
      await contentRepo.saveRules(rules);
      setContent((c) => ({ ...c, rules }));
    },
  };

  // Séances en plus ponctuelles des semaines passées : retirées, et le plan est recalculé sans elles.
  const pruning = useRef(false);
  useEffect(() => {
    const q = data.questionnaire;
    if (!ready || !q || !data.plan || pruning.current) return;
    const pruned = pruneExpiredExtras(q);
    if (!pruned) return;
    pruning.current = true;
    void value.updateQuestionnaire(pruned).finally(() => (pruning.current = false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, data.questionnaire, data.plan]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp doit être utilisé dans <AppProvider>");
  return v;
}
