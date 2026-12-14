import type {
  Exercise,
  Food,
  FoodLogEntry,
  GeneratedPlan,
  MealPlan,
  MotivationLog,
  PhysicalModel,
  ProgressLog,
  ProgressPhoto,
  Questionnaire,
  Recipe,
  Recommendation,
  ScientificReference,
  UserData,
  UserProfile,
  WorkoutSessionLog,
} from "@/lib/types";
import type { DeepPartial, EngineConfig } from "@/lib/engine/config";

export interface SessionUser {
  id: string;
  email?: string;
  displayName?: string;
}

/** Accès aux données personnelles. Deux implémentations : navigateur (local) et Supabase. */
export interface Repository {
  mode: "local" | "supabase";
  getSessionUser(): Promise<SessionUser | null>;
  signUp(email: string, password: string, displayName: string): Promise<{ needsConfirmation: boolean }>;
  signIn(email: string, password: string): Promise<void>;
  createLocalAccount(displayName: string): Promise<void>;
  signOut(): Promise<void>;
  load(): Promise<UserData>;
  saveProfile(p: UserProfile): Promise<void>;
  saveQuestionnaire(q: Questionnaire): Promise<void>;
  savePlan(plan: GeneratedPlan, validated: boolean, calorieOverride: number | undefined, swaps: Record<string, string>): Promise<void>;
  saveMealPlan(mp: MealPlan): Promise<void>;
  upsertProgress(log: ProgressLog): Promise<void>;
  deleteProgress(id: string): Promise<void>;
  addWorkout(w: WorkoutSessionLog): Promise<void>;
  deleteWorkout(id: string): Promise<void>;
  addFoodLog(e: FoodLogEntry): Promise<void>;
  deleteFoodLog(id: string): Promise<void>;
  addMotivation(m: MotivationLog): Promise<void>;
  saveRecommendation(r: Recommendation): Promise<void>;
  addPhoto(file: Blob, date: string, pose: ProgressPhoto["pose"]): Promise<ProgressPhoto>;
  deletePhoto(p: ProgressPhoto): Promise<void>;
  recordConsent(kind: "health_data" | "photos" | "terms" | "reminders", granted: boolean): Promise<void>;
  exportAll(): Promise<Record<string, unknown>>;
  deleteAccount(): Promise<void>;
}

export interface ContentData {
  exercises: Exercise[];
  foods: Food[];
  recipes: Recipe[];
  models: PhysicalModel[];
  references: ScientificReference[];
  rules: DeepPartial<EngineConfig> | null;
}

export type ContentKind = "exercises" | "foods" | "recipes" | "models" | "references";

/** Contenus administrables (et aliments / recettes personnels). */
export interface ContentRepository {
  load(userId: string | null): Promise<ContentData>;
  upsert<K extends ContentKind>(kind: K, item: ContentData[K][number], ownerId?: string | null): Promise<void>;
  remove(kind: ContentKind, id: string, sex?: string): Promise<void>;
  saveRules(rules: DeepPartial<EngineConfig> | null): Promise<void>;
  listUsers?(): Promise<{ id: string; displayName: string; tier: string; role: string; createdAt: string }[]>;
  setUserTier?(userId: string, tier: string): Promise<void>;
}

export const EMPTY_USER_DATA: UserData = {
  profile: null,
  questionnaire: null,
  plan: null,
  planValidated: false,
  mealPlan: null,
  progress: [],
  workouts: [],
  foodLogs: [],
  motivation: [],
  photos: [],
  recommendations: [],
  exerciseSwaps: {},
};
