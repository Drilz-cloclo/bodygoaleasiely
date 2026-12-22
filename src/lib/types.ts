// Types métier partagés de BodyGoalEasily.
// Toute la logique de calcul (src/lib/engine) consomme ces types : aucune dépendance à React ou à Supabase.

export type Sex = "male" | "female";
export type Level = "beginner" | "intermediate" | "advanced";
export type Goal = "muscle_gain" | "fat_loss" | "recomposition" | "strength" | "endurance";
export type TrainingLocation = "gym" | "home_equipment" | "home_bodyweight";
export type DailyActivity = "very_sedentary" | "low" | "moderate" | "very_active";
export type StepsRange = "lt5k" | "5to8k" | "8to12k" | "gt12k";
export type JobType = "sedentary" | "standing" | "physical";
export type ScheduleType = "regular" | "early" | "shift" | "night" | "irregular";
export type Budget = "low" | "medium" | "flexible";
export type CookingPref = "quick" | "elaborate";
export type VarietyPref = "repeat" | "vary";
export type Diet = "omnivore" | "vegetarian" | "vegan" | "pescatarian" | "halal" | "no_pork";
export type Allergen = "gluten" | "lactose" | "nuts" | "peanuts" | "eggs" | "fish" | "shellfish" | "soy";
export type CoachTone = "encouraging" | "demanding";
export type StructurePref = "structured" | "flexible";
export type EquipmentPref = "machines" | "free" | "mixed";
export type MuscleGroup = "chest" | "back" | "shoulders" | "arms" | "legs" | "glutes" | "abs";
export type TrainingYears = "none" | "lt1" | "1to3" | "3to5" | "gt5";
export type InjuryArea = "shoulder" | "knee" | "lower_back" | "wrist_elbow" | "hip" | "neck" | "ankle";
export type MedicalFlag =
  | "pregnancy"
  | "cardiac"
  | "hypertension"
  | "diabetes"
  | "eating_disorder_history"
  | "recent_surgery"
  | "other";
export type BodyFatMethod = "dexa" | "calipers" | "impedance" | "navy";

export type CurrentBodyId =
  | "very_lean"
  | "lean_athletic"
  | "athletic_muscular"
  | "average"
  | "slightly_overweight"
  | "overweight"
  | "heavy"
  | "very_heavy"
  | "unknown";

export type TargetBodyId =
  | "slim_toned"
  | "athletic"
  | "muscular"
  | "very_muscular"
  | "shredded"
  | "bodybuilding"
  | "performance";

/** Séance ajoutée en plus du programme : rappel ciblé, cardio ou séance complète ponctuelle. */
export type ExtraSessionKind = "booster" | "cardio" | "full";
export type CardioType = "walk" | "run" | "bike" | "swim" | "rowing" | "hiit" | "sport" | "elliptical";
export type CardioIntensity = "light" | "moderate" | "hard";
export interface ExtraSession {
  id: string;
  kind: ExtraSessionKind;
  minutes: 20 | 30 | 45 | 60 | 90;
  cardio?: CardioType;
  intensity?: CardioIntensity;
  /** Groupes travaillés par une séance de rappel. */
  focus?: MuscleGroup[];
  /** Jour prévu (0 = lundi … 6 = dimanche), facultatif. */
  weekday?: number;
  /** Lundi (AAAA-MM-JJ) de la semaine concernée : séance ponctuelle. Absent = chaque semaine. */
  once?: string;
}

export interface Questionnaire {
  // Étape 1 — profil
  firstName: string;
  birthDate: string; // AAAA-MM-JJ
  sex: Sex;
  heightCm: number;
  weightKg: number;
  // Étapes 2-3 — physiques
  currentBody: CurrentBodyId;
  targetBody: TargetBodyId;
  // Étape 4 — expérience
  level: Level;
  trainingYears: TrainingYears;
  daysPerWeek: 2 | 3 | 4 | 5 | 6;
  sessionMinutes: 30 | 45 | 60 | 90;
  location: TrainingLocation;
  goal: Goal;
  // Étape 5 — mode de vie
  dailyActivity: DailyActivity;
  steps: StepsRange;
  sleepHours: number;
  jobType: JobType;
  schedule: ScheduleType;
  // Étape 6 — alimentation
  mealsPerDay: 2 | 3 | 4 | 5;
  /** Objectifs de macronutriments choisis par la personne (g / jour) ; les calories en découlent, dans les garde-fous. */
  macroTargets?: { proteinG?: number; carbsG?: number; fatG?: number };
  allergies: Allergen[];
  diet: Diet;
  dislikes: string[]; // identifiants d'aliments
  budget: Budget;
  cooking: CookingPref;
  variety: VarietyPref;
  // Étape 7 — motivation
  motivations: string[];
  obstacle: string;
  demotivator: string;
  coachTone: CoachTone;
  reminders: boolean;
  structure: StructurePref;
  /** Jours d'entraînement choisis (0 = lundi … 6 = dimanche), mode « cadre précis ». */
  trainingDays?: number[];
  /** Préférence de matériel en salle. */
  equipmentPref?: EquipmentPref;
  /** Exercices que la personne ne veut pas faire (exclus de la sélection). */
  excludedExercises?: string[];
  /** Exercices ajoutés à la main dans une séance (identifiant de séance du programme : CHEST_BI, UP_A…). */
  addedExercises?: AddedExercise[];
  /** Organisation choisie (identifiant du catalogue de splits) ; absent = recommandation du moteur. */
  splitPref?: string;
  /** Points faibles : plus de volume et de fréquence. */
  priorityMuscles?: MuscleGroup[];
  /** Points forts : volume d'entretien. */
  maintainMuscles?: MuscleGroup[];
  /** Gainage / abdos ajoutés à chaque séance. */
  absEverySession?: boolean;
  /** Séances en plus du programme (chaque semaine ou ponctuelles). */
  extraSessions?: ExtraSession[];
  /** Informations libres transmises au moteur d'ajustement et au coach IA. */
  extraNotes?: string;
  // Étape 8 — sécurité
  injuries: InjuryArea[];
  medical: MedicalFlag[];
  medicalNotes?: string;
  // Facultatif
  measuredBodyFat?: number;
  bodyFatMethod?: BodyFatMethod;
  waistCm?: number;
  neckCm?: number;
  hipCm?: number;
}

/* ----------------------------- Contenu (admin) ----------------------------- */

export interface PhysicalModel {
  id: CurrentBodyId | TargetBodyId;
  kind: "current" | "target";
  sex: Sex;
  label: string;
  description: string;
  bodyFatRange: [number, number]; // repère visuel uniquement
  muscle: number; // 0..1 — paramètre de rendu et de faisabilité
  imageUrl?: string; // rendu 3D importé via l'admin (remplace le rendu procédural)
  // Pour les cibles : années d'entraînement régulier généralement nécessaires [min, max]
  trainingYearsNeeded?: [number, number];
}

export type MovementPattern =
  | "squat"
  | "hinge"
  | "lunge"
  | "horizontal_push"
  | "vertical_push"
  | "horizontal_pull"
  | "vertical_pull"
  | "chest_iso"
  | "side_delt"
  | "rear_delt"
  | "biceps"
  | "triceps"
  | "quad_iso"
  | "hamstring_iso"
  | "glute"
  | "calves"
  | "core"
  | "conditioning"
  | "power";

export type Muscle =
  | "chest"
  | "lats"
  | "upper_back"
  | "traps"
  | "front_delts"
  | "side_delts"
  | "rear_delts"
  | "biceps"
  | "triceps"
  | "forearms"
  | "abs"
  | "obliques"
  | "lower_back"
  | "glutes"
  | "quads"
  | "hamstrings"
  | "adductors"
  | "calves"
  | "cardio";

export type Equipment =
  | "barbell"
  | "dumbbell"
  | "machine"
  | "cable"
  | "bench"
  | "pullup_bar"
  | "band"
  | "kettlebell"
  | "bodyweight"
  | "cardio_machine";

export interface Exercise {
  id: string;
  name: string;
  pattern: MovementPattern;
  primary: Muscle[];
  secondary: Muscle[];
  equipment: Equipment[]; // tout le matériel requis
  difficulty: 1 | 2 | 3;
  compound: boolean;
  loadType: "external" | "bodyweight" | "time";
  instructions: string[];
  tips: string[];
  contraindications: InjuryArea[];
  mediaUrl?: string; // illustration ou vidéo sous licence, ajoutée par l'admin
}

export type FoodCategory = "protein" | "starch" | "fat" | "vegetable" | "fruit" | "dairy" | "other";
export type MacroRole = "P" | "C" | "F" | "V" | "X";
export type AnimalSource = "none" | "meat" | "pork" | "poultry" | "fish" | "shellfish" | "egg" | "dairy";

export interface Food {
  id: string;
  name: string;
  category: FoodCategory;
  role: MacroRole; // rôle principal pour le remplacement intelligent
  kcal: number; // pour 100 g
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  animal: AnimalSource;
  allergens: Allergen[];
  halal?: boolean; // viande certifiée halal possible
  pricePerKg: number; // € — estimation indicative
  unitGrams?: number; // poids d'une portion unitaire (ex. œuf ≈ 60 g)
  unitLabel?: string;
  source: string;
  custom?: boolean;
}

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export interface RecipeIngredient {
  foodId: string;
  grams: number;
  role: MacroRole; // groupe de mise à l'échelle
}

export interface Recipe {
  id: string;
  name: string;
  mealTypes: MealType[];
  prepMinutes: number;
  ingredients: RecipeIngredient[];
  steps: string[];
  tags: string[];
  custom?: boolean;
}

export interface ScientificReference {
  id: string;
  title: string;
  authors: string;
  year: number;
  source: string;
  url?: string;
  usedFor: string;
}

/* ------------------------------ Résultats moteur ----------------------------- */

export type Confidence = "high" | "medium" | "low";

export interface BodyCompositionEstimate {
  bodyFatPct: number;
  rangePct: [number, number];
  leanMassKg: number;
  confidence: Confidence;
  method: string;
  details: string[];
  bmi: number;
  katchReliable: boolean;
}

export type Phase = "cut" | "lean_bulk" | "recomp" | "maintenance";

export interface EnergyEstimate {
  bmrMifflin: number;
  bmrKatch?: number;
  bmrUsed: number;
  bmrFormula: "mifflin_st_jeor" | "katch_mcardle";
  palNonExercise: number;
  exerciseKcalPerDay: number;
  /** Dépense hebdomadaire des séances en plus récurrentes (incluse dans exerciseKcalPerDay). */
  extraKcalPerWeek?: number;
  tdee: number;
  tdeeRange: [number, number];
}

export interface NutritionTargets {
  phase: Phase;
  calories: number;
  adjustmentKcal: number; // négatif = déficit
  adjustmentPct: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  fiberG: number;
  waterMl: number;
  waterMlTrainingDay: number;
  referenceWeightKg: number;
  expectedWeeklyChangeKg: [number, number];
  floorApplied: boolean;
  /** Présent si les macros viennent d'objectifs choisis : explications et garde-fous appliqués. */
  customMacros?: string[];
}

export interface StrategyDecision {
  phase: Phase;
  rationale: string[];
  warnings: string[];
}

export interface TimelinePhase {
  label: string;
  weeks: [number, number];
  description: string;
}

export interface TimelineEstimate {
  phases: TimelinePhase[];
  totalWeeks: [number, number];
  feasibility: "realistic" | "ambitious" | "long_term";
  notes: string[];
  targetBodyFat: [number, number];
}

export interface SafetyAssessment {
  level: "ok" | "caution" | "consult";
  alerts: string[];
}

export interface AddedExercise {
  day: string;
  exerciseId: string;
}

export interface PrescribedExercise {
  slotId: string;
  exerciseId: string;
  pattern: MovementPattern;
  role: "main" | "secondary" | "accessory";
  sets: number;
  repRange: [number, number];
  rir: number;
  restSec: number;
  notes?: string;
  /** Ajouté à la main par la personne : conservé quand la séance est raccourcie. */
  added?: boolean;
}

export interface WorkoutDay {
  id: string;
  name: string;
  focus: string;
  exercises: PrescribedExercise[];
  estimatedMinutes: number;
  conditioning?: string;
  /** Séance ajoutée en plus de l'organisation (hors rotation) : référence de la séance en plus. */
  extra?: { id: string; kind: ExtraSessionKind; once?: string; weekday?: number };
}

export interface TrainingProgram {
  splitId: string;
  /** Famille du catalogue (full_body, upper_lower, ppl…). */
  splitFamily?: string;
  splitName: string;
  rationale: string[];
  daysPerWeek: number;
  days: WorkoutDay[];
  weeklySchedule: (string | null)[]; // 7 jours, id de séance ou null (repos)
  /** fixed : jours fixes ; flexible : la séance suivante de la rotation, quand la personne peut. */
  scheduleMode?: "fixed" | "flexible";
  /** Ordre des séances dans la semaine (rotation en mode flexible). */
  rotation?: string[];
  weeklyVolume: Partial<Record<Muscle, number>>;
  volumeTarget: [number, number];
  mesocycleWeeks: number;
  progressionModel: string;
  generatedAt: string;
}

export interface MealItem {
  foodId: string;
  grams: number;
}

export interface PlannedMeal {
  id: string;
  type: MealType;
  label: string;
  recipeId: string;
  items: MealItem[];
}

export interface DayMealPlan {
  day: number; // 0 = lundi
  meals: PlannedMeal[];
}

export interface MealPlan {
  days: DayMealPlan[];
  generatedAt: string;
  notes: string[];
}

export interface GeneratedPlan {
  version: string;
  createdAt: string;
  age: number;
  composition: BodyCompositionEstimate;
  energy: EnergyEstimate;
  strategy: StrategyDecision;
  nutrition: NutritionTargets;
  stepsTarget: number;
  timeline: TimelineEstimate;
  safety: SafetyAssessment;
  training: TrainingProgram;
  assumptions: string[];
  limits: string[];
}

/* -------------------------------- Journaux -------------------------------- */

export interface ProgressLog {
  id: string;
  date: string; // AAAA-MM-JJ
  weightKg?: number;
  steps?: number;
  sleepHours?: number;
  energy?: number; // 1..5
  mood?: number; // 1..5
  waistCm?: number;
  note?: string;
}

export interface WorkoutSetLog {
  exerciseId: string;
  setIndex: number;
  weightKg: number;
  reps: number;
  rir?: number;
  completed: boolean;
}

export interface WorkoutSessionLog {
  id: string;
  date: string;
  dayId: string;
  dayName: string;
  durationMin?: number;
  readiness?: { sleep: number; soreness: number; energy: number };
  sets: WorkoutSetLog[];
  notes?: string;
}

export interface FoodLogEntry {
  id: string;
  date: string;
  meal: MealType;
  foodId: string;
  grams: number;
  foodSnapshot?: Pick<Food, "name" | "kcal" | "protein" | "carbs" | "fat" | "fiber">;
}

export interface MotivationLog {
  id: string;
  date: string;
  kind: "checkin" | "challenge_done" | "goal_adjusted" | "badge";
  value?: number;
  note?: string;
}

export interface ProgressPhoto {
  id: string;
  date: string;
  pose: "front" | "side" | "back";
  url: string; // data: URL (mode local) ou URL signée (Supabase Storage)
  path?: string;
}

export interface Recommendation {
  id: string;
  date: string;
  kind: "calories" | "training" | "steps" | "motivation";
  title: string;
  body: string;
  status: "pending" | "applied" | "dismissed";
  payload?: Record<string, number>;
}

export type Tier = "free" | "premium" | "elite";

export interface UserProfile {
  id: string;
  displayName: string;
  tier: Tier;
  role: "user" | "admin";
  consentHealthData: boolean;
  consentPhotos: boolean;
  createdAt: string;
}

export interface UserData {
  profile: UserProfile | null;
  questionnaire: Questionnaire | null;
  plan: GeneratedPlan | null;
  planValidated: boolean;
  mealPlan: MealPlan | null;
  progress: ProgressLog[];
  workouts: WorkoutSessionLog[];
  foodLogs: FoodLogEntry[];
  motivation: MotivationLog[];
  photos: ProgressPhoto[];
  recommendations: Recommendation[];
  exerciseSwaps: Record<string, string>; // slotKey -> exerciseId
  calorieOverride?: number; // calories appliquées après recalibrage
}
