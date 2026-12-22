"use client";

import { clearLocalAppKeys } from "@/lib/utils";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Exercise,
  Food,
  FoodLogEntry,
  GeneratedPlan,
  MealPlan,
  PhysicalModel,
  ProgressLog,
  ProgressPhoto,
  Questionnaire,
  Recipe,
  ScientificReference,
  UserData,
  UserProfile,
  WorkoutSessionLog,
} from "@/lib/types";
import { uid } from "@/lib/utils";
import { getSupabase } from "@/lib/supabase/client";
import { EMPTY_USER_DATA, type ContentData, type ContentKind, type ContentRepository, type Repository, type SessionUser } from "./repository";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import { RECIPES } from "@/data/recipes";
import { PHYSICAL_MODELS } from "@/data/physicalModels";
import { REFERENCES } from "@/data/references";

const BUCKET = "progress-photos";

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

type Row = Record<string, unknown>;

export class SupabaseRepository implements Repository {
  mode = "supabase" as const;
  private sb: SupabaseClient = getSupabase();
  private programId: string | null = null;
  private mealPlanId: string | null = null;

  private async userId(): Promise<string> {
    const { data } = await this.sb.auth.getUser();
    if (!data.user) throw new Error("Session expirée : reconnecte-toi.");
    return data.user.id;
  }

  async getSessionUser(): Promise<SessionUser | null> {
    const { data } = await this.sb.auth.getUser();
    if (!data.user) return null;
    return { id: data.user.id, email: data.user.email ?? undefined, displayName: (data.user.user_metadata?.display_name as string) ?? undefined };
  }
  async signUp(email: string, password: string, displayName: string) {
    const { data, error } = await this.sb.auth.signUp({ email, password, options: { data: { display_name: displayName }, emailRedirectTo: `${location.origin}/onboarding` } });
    if (error) throw new Error(error.message);
    return { needsConfirmation: !data.session };
  }
  async signIn(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === "Invalid login credentials" ? "E-mail ou mot de passe incorrect." : error.message);
  }
  async createLocalAccount() {
    throw new Error("Mode Supabase actif : crée un compte avec ton e-mail.");
  }
  async signOut() {
    await this.sb.auth.signOut();
  }

  async load(): Promise<UserData> {
    const id = await this.userId();
    const [profile, quest, program, meal, progress, sessions, food, motivation, recos, photos] = await Promise.all([
      this.sb.from("profiles").select("*").eq("id", id).maybeSingle(),
      this.sb.from("questionnaires").select("answers").eq("user_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      this.sb.from("workout_programs").select("*").eq("user_id", id).eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      this.sb.from("meal_plans").select("*").eq("user_id", id).eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      this.sb.from("progress_logs").select("*").eq("user_id", id).order("date"),
      this.sb.from("workout_sessions").select("*, workout_sets(*)").eq("user_id", id).order("date"),
      this.sb.from("food_logs").select("*").eq("user_id", id).order("date"),
      this.sb.from("motivation_logs").select("*").eq("user_id", id),
      this.sb.from("recommendations").select("*").eq("user_id", id),
      this.sb.from("progress_photos").select("*").eq("user_id", id).order("date"),
    ]);
    const p = check(profile) as Row | null;
    const prog = check(program) as Row | null;
    const mp = check(meal) as Row | null;
    this.programId = (prog?.id as string) ?? null;
    this.mealPlanId = (mp?.id as string) ?? null;
    const photoRows = (check(photos) as Row[]) ?? [];
    let signed: { path: string | null; signedUrl: string }[] = [];
    if (photoRows.length) {
      const res = await this.sb.storage.from(BUCKET).createSignedUrls(photoRows.map((r) => r.storage_path as string), 3600);
      signed = (res.data ?? []) as { path: string | null; signedUrl: string }[];
    }
    return {
      ...EMPTY_USER_DATA,
      profile: p
        ? { id: p.id as string, displayName: p.display_name as string, tier: p.tier as UserProfile["tier"], role: p.role as UserProfile["role"], consentHealthData: !!p.consent_health_data, consentPhotos: !!p.consent_photos, createdAt: p.created_at as string }
        : null,
      questionnaire: ((check(quest) as Row | null)?.answers as Questionnaire) ?? null,
      plan: (prog?.plan as GeneratedPlan) ?? null,
      planValidated: !!prog?.validated,
      calorieOverride: (prog?.calorie_override as number) ?? undefined,
      exerciseSwaps: (prog?.exercise_swaps as Record<string, string>) ?? {},
      mealPlan: (mp?.plan as MealPlan) ?? null,
      progress: ((check(progress) as Row[]) ?? []).map((r) => ({
        id: r.id as string, date: r.date as string, weightKg: num(r.weight_kg), steps: num(r.steps), sleepHours: num(r.sleep_hours), energy: num(r.energy), mood: num(r.mood), waistCm: num(r.waist_cm), note: (r.note as string) ?? undefined,
      })),
      workouts: ((check(sessions) as Row[]) ?? []).map((r) => ({
        id: r.id as string, date: r.date as string, dayId: r.day_id as string, dayName: r.day_name as string, durationMin: num(r.duration_min), readiness: (r.readiness as WorkoutSessionLog["readiness"]) ?? undefined, notes: (r.notes as string) ?? undefined,
        sets: ((r.workout_sets as Row[]) ?? []).sort((a, b) => (a.set_index as number) - (b.set_index as number)).map((s) => ({ exerciseId: s.exercise_id as string, setIndex: s.set_index as number, weightKg: Number(s.weight_kg), reps: Number(s.reps), rir: num(s.rir), completed: !!s.completed })),
      })),
      foodLogs: ((check(food) as Row[]) ?? []).map((r) => ({ id: r.id as string, date: r.date as string, meal: r.meal as FoodLogEntry["meal"], foodId: r.food_id as string, grams: Number(r.grams), foodSnapshot: (r.food_snapshot as FoodLogEntry["foodSnapshot"]) ?? undefined })),
      motivation: ((check(motivation) as Row[]) ?? []).map((r) => ({ id: r.id as string, date: r.date as string, kind: r.kind as never, value: num(r.value), note: (r.note as string) ?? undefined })),
      recommendations: ((check(recos) as Row[]) ?? []).map((r) => ({ id: r.id as string, date: r.date as string, kind: r.kind as never, title: r.title as string, body: r.body as string, status: r.status as never, payload: (r.payload as Record<string, number>) ?? undefined })),
      photos: photoRows.map((r) => ({ id: r.id as string, date: r.date as string, pose: r.pose as ProgressPhoto["pose"], path: r.storage_path as string, url: signed.find((s) => s.path === r.storage_path)?.signedUrl ?? "" })),
    };
  }

  async saveProfile(p: UserProfile) {
    check(await this.sb.from("profiles").update({ display_name: p.displayName, consent_health_data: p.consentHealthData, consent_photos: p.consentPhotos }).eq("id", p.id));
  }
  async saveQuestionnaire(q: Questionnaire) {
    const user_id = await this.userId();
    check(await this.sb.from("questionnaires").insert({ user_id, answers: q }));
    check(await this.sb.from("goals").insert({ user_id, current_body: q.currentBody, target_body: q.targetBody, goal: q.goal }));
  }
  async savePlan(plan: GeneratedPlan, validated: boolean, calorieOverride: number | undefined, swaps: Record<string, string>) {
    const user_id = await this.userId();
    const row = { user_id, plan, validated, calorie_override: calorieOverride ?? null, exercise_swaps: swaps, active: true };
    const current = this.programId ? (check(await this.sb.from("workout_programs").select("plan").eq("id", this.programId).maybeSingle()) as Row | null) : null;
    if (current && (current.plan as GeneratedPlan)?.createdAt === plan.createdAt) {
      check(await this.sb.from("workout_programs").update(row).eq("id", this.programId!));
    } else {
      check(await this.sb.from("workout_programs").update({ active: false }).eq("user_id", user_id));
      const ins = check(await this.sb.from("workout_programs").insert(row).select("id").single()) as Row;
      this.programId = ins.id as string;
    }
  }
  async saveMealPlan(mp: MealPlan) {
    const user_id = await this.userId();
    if (this.mealPlanId) {
      check(await this.sb.from("meal_plans").update({ plan: mp }).eq("id", this.mealPlanId));
    } else {
      const ins = check(await this.sb.from("meal_plans").insert({ user_id, plan: mp }).select("id").single()) as Row;
      this.mealPlanId = ins.id as string;
    }
  }
  async upsertProgress(log: ProgressLog) {
    const user_id = await this.userId();
    const row: Row = { user_id, date: log.date };
    const map: [keyof ProgressLog, string][] = [["weightKg", "weight_kg"], ["steps", "steps"], ["sleepHours", "sleep_hours"], ["energy", "energy"], ["mood", "mood"], ["waistCm", "waist_cm"], ["note", "note"]];
    for (const [k, col] of map) if (log[k] !== undefined) row[col] = log[k];
    check(await this.sb.from("progress_logs").upsert(row, { onConflict: "user_id,date" }));
  }
  async deleteProgress(id: string) {
    check(await this.sb.from("progress_logs").delete().eq("id", id));
  }
  async addWorkout(w: WorkoutSessionLog) {
    const user_id = await this.userId();
    const s = check(await this.sb.from("workout_sessions").insert({ user_id, date: w.date, day_id: w.dayId, day_name: w.dayName, duration_min: w.durationMin ?? null, readiness: w.readiness ?? null, notes: w.notes ?? null }).select("id").single()) as Row;
    if (w.sets.length)
      check(await this.sb.from("workout_sets").insert(w.sets.map((x) => ({ session_id: s.id, user_id, exercise_id: x.exerciseId, set_index: x.setIndex, weight_kg: x.weightKg, reps: x.reps, rir: x.rir ?? null, completed: x.completed }))));
  }
  async deleteWorkout(id: string) {
    check(await this.sb.from("workout_sessions").delete().eq("id", id));
  }
  async addFoodLog(e: FoodLogEntry) {
    const user_id = await this.userId();
    check(await this.sb.from("food_logs").insert({ id: e.id, user_id, date: e.date, meal: e.meal, food_id: e.foodId, grams: e.grams, food_snapshot: e.foodSnapshot ?? null }));
  }
  async deleteFoodLog(id: string) {
    check(await this.sb.from("food_logs").delete().eq("id", id));
  }
  async addMotivation(m: UserData["motivation"][number]) {
    const user_id = await this.userId();
    check(await this.sb.from("motivation_logs").insert({ user_id, date: m.date, kind: m.kind, value: m.value ?? null, note: m.note ?? null }));
  }
  async saveRecommendation(r: UserData["recommendations"][number]) {
    const user_id = await this.userId();
    const isUuid = /^[0-9a-f-]{36}$/i.test(r.id);
    check(await this.sb.from("recommendations").upsert({ ...(isUuid ? { id: r.id } : {}), user_id, date: r.date, kind: r.kind, title: r.title, body: r.body, status: r.status, payload: r.payload ?? null }));
  }
  async addPhoto(file: Blob, date: string, pose: ProgressPhoto["pose"]): Promise<ProgressPhoto> {
    const user_id = await this.userId();
    const id = uid();
    const path = `${user_id}/${id}.jpg`;
    const up = await this.sb.storage.from(BUCKET).upload(path, file, { contentType: "image/jpeg", upsert: false });
    if (up.error) throw new Error(up.error.message);
    check(await this.sb.from("progress_photos").insert({ id, user_id, date, pose, storage_path: path }));
    const signed = await this.sb.storage.from(BUCKET).createSignedUrl(path, 3600);
    return { id, date, pose, path, url: signed.data?.signedUrl ?? "" };
  }
  async deletePhoto(p: ProgressPhoto) {
    if (p.path) await this.sb.storage.from(BUCKET).remove([p.path]);
    check(await this.sb.from("progress_photos").delete().eq("id", p.id));
  }
  async recordConsent(kind: "health_data" | "photos" | "terms" | "reminders", granted: boolean) {
    const user_id = await this.userId();
    check(await this.sb.from("consent_events").insert({ user_id, kind, granted }));
  }
  async exportAll() {
    const data = await this.load();
    const user = await this.getSessionUser();
    const leaderboard = user ? (await this.sb.from("leaderboard_entries").select("*").eq("user_id", user.id).maybeSingle()).data : null;
    return { exportedAt: new Date().toISOString(), mode: "supabase", user, leaderboard, ...data, photos: data.photos.map(({ url: _url, ...p }) => ({ ...p, note: "Fichier disponible dans votre espace de stockage privé" })) };
  }
  async deleteAccount() {
    const user_id = await this.userId();
    const files = await this.sb.storage.from(BUCKET).list(user_id);
    if (files.data?.length) await this.sb.storage.from(BUCKET).remove(files.data.map((f) => `${user_id}/${f.name}`));
    await this.sb.from("leaderboard_entries").delete().eq("user_id", user_id);
    const { error } = await this.sb.rpc("delete_my_data");
    if (error) throw new Error(error.message);
    // Suppression du compte d'authentification : route serveur (clé service role, résilie aussi un abonnement Stripe),
    // sinon fonction SQL delete_my_account (l'utilisateur supprime son propre identifiant).
    const { data } = await this.sb.auth.getSession();
    clearLocalAppKeys(user_id);
    let deleted = false;
    try {
      const status = (await fetch("/api/status").then((r) => r.json())) as { supabaseServer?: boolean };
      if (status.supabaseServer) {
        const res = await fetch("/api/account/delete", { method: "POST", headers: { authorization: `Bearer ${data.session?.access_token ?? ""}` } });
        deleted = res.ok;
      }
    } catch {
      /* hors ligne ou route indisponible : on tente la fonction SQL */
    }
    if (!deleted) {
      const { error: rpcError } = await this.sb.rpc("delete_my_account");
      deleted = !rpcError;
    }
    // Le compte n'existe plus côté serveur : on efface seulement la session de cet appareil.
    await this.sb.auth.signOut({ scope: "local" }).catch(() => undefined);
    if (!deleted) {
      throw new Error("Tes données ont été supprimées, mais l'identifiant de connexion n'a pas pu l'être automatiquement. Contacte le support pour finaliser.");
    }
  }
}

const num = (v: unknown) => (v === null || v === undefined ? undefined : Number(v));

/* ------------------------------------------------------------------ */

export class SupabaseContentRepository implements ContentRepository {
  private sb: SupabaseClient = getSupabase();

  async load(): Promise<ContentData> {
    const [ex, fo, re, mo, rf, ru] = await Promise.all([
      this.sb.from("exercises").select("*").eq("active", true),
      this.sb.from("foods").select("*").eq("active", true),
      this.sb.from("recipes").select("*").eq("active", true),
      this.sb.from("physical_models").select("*").eq("active", true),
      this.sb.from("scientific_references").select("*"),
      this.sb.from("engine_rules").select("config").eq("id", "default").maybeSingle(),
    ]);
    const exercises = ((ex.data ?? []) as Row[]).map((r): Exercise => ({
      id: r.id as string, name: r.name as string, pattern: r.pattern as Exercise["pattern"], primary: r.primary_muscles as Exercise["primary"], secondary: r.secondary_muscles as Exercise["secondary"],
      equipment: r.equipment as Exercise["equipment"], difficulty: r.difficulty as Exercise["difficulty"], compound: !!r.compound, loadType: r.load_type as Exercise["loadType"], instructions: r.instructions as string[], tips: r.tips as string[],
      contraindications: r.contraindications as Exercise["contraindications"], mediaUrl: (r.media_url as string) ?? undefined,
    }));
    const foods = ((fo.data ?? []) as Row[]).map((r): Food => ({
      id: r.id as string, name: r.name as string, category: r.category as Food["category"], role: r.role as Food["role"], kcal: Number(r.kcal), protein: Number(r.protein), carbs: Number(r.carbs), fat: Number(r.fat), fiber: Number(r.fiber),
      animal: r.animal as Food["animal"], allergens: r.allergens as Food["allergens"], halal: (r.halal as boolean) ?? undefined, pricePerKg: Number(r.price_per_kg), unitGrams: num(r.unit_grams), unitLabel: (r.unit_label as string) ?? undefined, source: r.source as string, custom: !!r.created_by,
    }));
    const recipes = ((re.data ?? []) as Row[]).map((r): Recipe => ({ id: r.id as string, name: r.name as string, mealTypes: r.meal_types as Recipe["mealTypes"], prepMinutes: r.prep_minutes as number, ingredients: r.ingredients as Recipe["ingredients"], steps: r.steps as string[], tags: r.tags as string[], custom: !!r.created_by }));
    const models = ((mo.data ?? []) as Row[]).map((r): PhysicalModel => ({
      id: r.id as PhysicalModel["id"], sex: r.sex as PhysicalModel["sex"], kind: r.kind as PhysicalModel["kind"], label: r.label as string, description: r.description as string, bodyFatRange: [Number(r.body_fat_min), Number(r.body_fat_max)], muscle: Number(r.muscle),
      imageUrl: (r.image_url as string) ?? undefined, trainingYearsNeeded: r.training_years_min != null ? [Number(r.training_years_min), Number(r.training_years_max)] : undefined,
    }));
    const references = ((rf.data ?? []) as Row[]).map((r): ScientificReference => ({ id: r.id as string, title: r.title as string, authors: r.authors as string, year: r.year as number, source: r.source as string, url: (r.url as string) ?? undefined, usedFor: r.used_for as string }));
    // Base vide (seed non exécuté) → contenus par défaut
    return {
      exercises: exercises.length ? exercises : EXERCISES,
      foods: foods.length ? foods : FOODS,
      recipes: recipes.length ? recipes : RECIPES,
      models: models.length ? models : PHYSICAL_MODELS,
      references: references.length ? references : REFERENCES,
      rules: ((ru.data as Row | null)?.config as ContentData["rules"]) ?? null,
    };
  }

  async upsert<K extends ContentKind>(kind: K, item: ContentData[K][number], ownerId?: string | null) {
    const created_by = ownerId ?? null;
    let res;
    if (kind === "exercises") {
      const e = item as Exercise;
      res = await this.sb.from("exercises").upsert({ id: e.id, name: e.name, pattern: e.pattern, primary_muscles: e.primary, secondary_muscles: e.secondary, equipment: e.equipment, difficulty: e.difficulty, compound: e.compound, load_type: e.loadType, instructions: e.instructions, tips: e.tips, contraindications: e.contraindications, media_url: e.mediaUrl ?? null });
    } else if (kind === "foods") {
      const f = item as Food;
      res = await this.sb.from("foods").upsert({ id: f.id, name: f.name, category: f.category, role: f.role, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber, animal: f.animal, allergens: f.allergens, halal: f.halal ?? null, price_per_kg: f.pricePerKg, unit_grams: f.unitGrams ?? null, unit_label: f.unitLabel ?? null, source: f.source, created_by });
    } else if (kind === "recipes") {
      const r = item as Recipe;
      res = await this.sb.from("recipes").upsert({ id: r.id, name: r.name, meal_types: r.mealTypes, prep_minutes: r.prepMinutes, ingredients: r.ingredients, steps: r.steps, tags: r.tags, created_by });
    } else if (kind === "models") {
      const m = item as PhysicalModel;
      res = await this.sb.from("physical_models").upsert({ id: m.id, sex: m.sex, kind: m.kind, label: m.label, description: m.description, body_fat_min: m.bodyFatRange[0], body_fat_max: m.bodyFatRange[1], muscle: m.muscle, image_url: m.imageUrl ?? null, training_years_min: m.trainingYearsNeeded?.[0] ?? null, training_years_max: m.trainingYearsNeeded?.[1] ?? null });
    } else {
      const r = item as ScientificReference;
      res = await this.sb.from("scientific_references").upsert({ id: r.id, title: r.title, authors: r.authors, year: r.year, source: r.source, url: r.url ?? null, used_for: r.usedFor });
    }
    if (res.error) throw new Error(res.error.message);
  }

  async remove(kind: ContentKind, id: string, sex?: string) {
    const table = { exercises: "exercises", foods: "foods", recipes: "recipes", models: "physical_models", references: "scientific_references" }[kind];
    let q = this.sb.from(table).delete().eq("id", id);
    if (sex) q = q.eq("sex", sex);
    const { error } = await q;
    if (error) throw new Error(error.message);
  }
  async saveRules(rules: ContentData["rules"]) {
    const { data } = await this.sb.auth.getUser();
    const { error } = await this.sb.from("engine_rules").upsert({ id: "default", config: rules ?? {}, updated_at: new Date().toISOString(), updated_by: data.user?.id ?? null });
    if (error) throw new Error(error.message);
  }
  async listUsers() {
    const { data, error } = await this.sb.from("profiles").select("id, display_name, tier, role, created_at").order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({ id: r.id as string, displayName: r.display_name as string, tier: r.tier as string, role: r.role as string, createdAt: r.created_at as string }));
  }
  async setUserTier(userId: string, tier: string) {
    const { error } = await this.sb.from("profiles").update({ tier }).eq("id", userId);
    if (error) throw new Error(error.message);
  }
}
