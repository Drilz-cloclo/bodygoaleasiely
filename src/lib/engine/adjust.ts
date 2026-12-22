import type { Allergen, Budget, CardioType, DailyActivity, Diet, EquipmentPref, Exercise, ExtraSession, Food, Goal, InjuryArea, JobType, Level, MuscleGroup, Questionnaire, TrainingLocation, TrainingProgram } from "@/lib/types";
import { CARDIO_FR, weekMondayISO } from "./energy";
import { MUSCLE_GROUPS, SPLIT_CATALOG, WEEK_LAYOUT, exerciseGroup, groupList, normalizeDays } from "./training";

// Ajustements instantanés : le modèle de langage (ou l'analyseur à règles, sans clé d'API)
// propose des actions ; elles sont validées ici puis appliquées par le moteur, qui garde
// ses garde-fous (calories bornées, exercices compatibles avec le matériel et les douleurs).

export const ACTION_TYPES = [
  "set_schedule_mode",
  "set_training_days",
  "avoid_training_days",
  "set_sessions_per_week",
  "set_session_minutes",
  "set_equipment_pref",
  "set_location",
  "exclude_exercises",
  "include_exercises",
  "add_exercises",
  "remove_added_exercises",
  "dislike_foods",
  "like_foods",
  "set_diet",
  "add_allergies",
  "remove_allergies",
  "set_meals_per_day",
  "set_calories",
  "adjust_calories",
  "reset_calories",
  "set_steps",
  "add_injuries",
  "remove_injuries",
  "set_goal",
  "set_split",
  "add_priority_muscles",
  "add_maintain_muscles",
  "clear_muscle_priorities",
  "set_abs_every_session",
  "add_extra_session",
  "remove_extra_sessions",
  "set_level",
  "set_macro",
  "adjust_macro",
  "reset_macros",
  "set_profile",
  "add_note",
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

/** Action « à plat » (même forme que l'outil du modèle de langage). */
export interface AdjustAction {
  type: ActionType;
  /** Texte : mode, préférence, lieu, régime, objectif, organisation (split), note. */
  text?: string | null;
  /** Nombre : séances, minutes, repas, calories, pas, delta de calories, 1/0 (abdos à chaque séance). */
  number?: number | null;
  /** Jours (0 = lundi … 6 = dimanche). */
  days?: number[] | null;
  /** Identifiants : exercices, aliments, allergènes, zones douloureuses, groupes musculaires. */
  ids?: string[] | null;
}

export interface AdjustContext {
  exercises: Exercise[];
  foods: Food[];
  program?: TrainingProgram;
  currentCalories?: number;
  /** Macros actuelles du plan (g / jour), pour les demandes relatives (« enlève 20 g de lipides »). */
  currentMacros?: { proteinG: number; carbsG: number; fatG: number };
}

export interface AdjustResult {
  questionnaire: Questionnaire;
  calories?: number | null;
  stepsTarget?: number;
  changes: string[];
  ignored: string[];
}

const DAY_NAMES = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const DIETS: Diet[] = ["omnivore", "vegetarian", "vegan", "pescatarian", "halal", "no_pork"];
const DIET_FR: Record<Diet, string> = { omnivore: "omnivore", vegetarian: "végétarien", vegan: "végétalien", pescatarian: "pescétarien", halal: "halal", no_pork: "sans porc" };
const ALLERGENS: Allergen[] = ["gluten", "lactose", "nuts", "peanuts", "eggs", "fish", "shellfish", "soy"];
const ALLERGEN_FR: Record<Allergen, string> = { gluten: "gluten", lactose: "lactose", nuts: "fruits à coque", peanuts: "arachides", eggs: "œufs", fish: "poisson", shellfish: "crustacés", soy: "soja" };
const INJURIES: InjuryArea[] = ["shoulder", "knee", "lower_back", "wrist_elbow", "hip", "neck", "ankle"];
const INJURY_FR: Record<InjuryArea, string> = { shoulder: "épaule", knee: "genou", lower_back: "bas du dos", wrist_elbow: "poignet / coude", hip: "hanche", neck: "cou", ankle: "cheville" };
const LOCATIONS: TrainingLocation[] = ["gym", "home_equipment", "home_bodyweight"];
const LOCATION_FR: Record<TrainingLocation, string> = { gym: "en salle", home_equipment: "à la maison avec matériel", home_bodyweight: "à la maison sans matériel" };
const PREFS: EquipmentPref[] = ["machines", "free", "mixed"];
const PREF_FR: Record<EquipmentPref, string> = { machines: "machines guidées et poulies", free: "poids libres", mixed: "mélange machines / poids libres" };
const GOALS: Goal[] = ["muscle_gain", "fat_loss", "recomposition", "strength", "endurance"];
const MACRO_KEY = { protein: "proteinG", carbs: "carbsG", fat: "fatG" } as const;
const MACRO_FR = { protein: "Protéines", carbs: "Glucides", fat: "Lipides" } as const;
const ACTIVITY_FR: Record<DailyActivity, string> = { very_sedentary: "très sédentaire", low: "peu actif", moderate: "modérément actif", very_active: "très actif" };
const JOB_FR: Record<JobType, string> = { sedentary: "travail assis", standing: "travail debout", physical: "travail physique" };
const BUDGET_FR: Record<Budget, string> = { low: "petit budget", medium: "budget moyen", flexible: "budget flexible" };
const PROFILE_ENUMS: Record<string, readonly string[]> = {
  dailyActivity: ["very_sedentary", "low", "moderate", "very_active"],
  jobType: ["sedentary", "standing", "physical"],
  budget: ["low", "medium", "flexible"],
  cooking: ["quick", "elaborate"],
  variety: ["repeat", "vary"],
  coachTone: ["encouraging", "demanding"],
};
const GOAL_FR: Record<Goal, string> = { muscle_gain: "prise de muscle", fat_loss: "perte de graisse", recomposition: "recomposition", strength: "force", endurance: "endurance" };
const MINUTES = [30, 45, 60, 90] as const;
const EXTRA_MINUTES = [20, 30, 45, 60, 90] as const;
const CARDIO_TYPES: CardioType[] = ["walk", "run", "bike", "swim", "rowing", "hiit", "sport", "elliptical"];
const LEVELS: Level[] = ["beginner", "intermediate", "advanced"];
const LEVEL_FR: Record<Level, string> = { beginner: "débutant", intermediate: "intermédiaire", advanced: "avancé" };
const GROUP_FR: Record<MuscleGroup, string> = { chest: "pecs", back: "dos", shoulders: "épaules", arms: "bras", legs: "jambes", glutes: "fessiers", abs: "abdos" };

const dayList = (days: number[]) => days.map((d) => DAY_NAMES[d]).join(", ");
const clampInt = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

/** Garde un nombre de séances en évitant certains jours, avec des repos intercalés si possible. */
export function redistributeDays(current: number[], avoid: number[], count: number): number[] {
  const free = [0, 1, 2, 3, 4, 5, 6].filter((d) => !avoid.includes(d));
  const keep = current.filter((d) => free.includes(d));
  const out = [...keep];
  // Ajoute les jours libres les plus éloignés des jours déjà retenus.
  while (out.length < count && out.length < free.length) {
    const cand = free.filter((d) => !out.includes(d));
    cand.sort((a, b) => minGap(b, out) - minGap(a, out) || a - b);
    out.push(cand[0]);
  }
  return normalizeDays(out.slice(0, count));
}
function minGap(d: number, set: number[]) {
  if (!set.length) return 7;
  return Math.min(...set.map((x) => Math.min(Math.abs(x - d), 7 - Math.abs(x - d))));
}

export function applyAdjustments(q0: Questionnaire, actions: AdjustAction[], ctx: AdjustContext): AdjustResult {
  let q: Questionnaire = { ...q0 };
  const changes: string[] = [];
  const ignored: string[] = [];
  let calories: number | null | undefined;
  let stepsTarget: number | undefined;
  const exById = new Map(ctx.exercises.map((e) => [e.id, e]));
  const foodById = new Map(ctx.foods.map((f) => [f.id, f]));
  const currentDays = () =>
    q.trainingDays?.length === q.daysPerWeek ? q.trainingDays : ctx.program ? ctx.program.weeklySchedule.map((x, i) => (x ? i : -1)).filter((i) => i >= 0) : WEEK_LAYOUT[q.daysPerWeek];

  // Le lieu et le mode de planification d'abord : les autres actions en dépendent.
  const first: ActionType[] = ["set_location", "set_schedule_mode"];
  const ordered = [...actions.slice(0, 12)].sort((x, y) => Number(first.includes(y?.type)) - Number(first.includes(x?.type)));
  const clearMacros = () => {
    if (q.macroTargets) {
      changes.push("Objectifs de macros personnalisés remplacés par le calcul automatique.");
      q = { ...q, macroTargets: undefined };
    }
  };
  for (const a of ordered) {
    if (!a || !ACTION_TYPES.includes(a.type)) continue;
    if (a.type === "set_calories" || a.type === "adjust_calories" || a.type === "reset_calories" || a.type === "set_goal" || a.type === "reset_macros") clearMacros();
    switch (a.type) {
      case "set_macro":
      case "adjust_macro": {
        const m = a.text as keyof typeof MACRO_KEY;
        if (!(m in MACRO_KEY) || typeof a.number !== "number") break;
        const key = MACRO_KEY[m];
        const cur = q.macroTargets?.[key] ?? ctx.currentMacros?.[key];
        const value = a.type === "set_macro" ? a.number : cur !== undefined ? cur + a.number : undefined;
        if (value === undefined || value <= 0 || value > 1500) {
          ignored.push(`${MACRO_FR[m]} : valeur impossible à appliquer.`);
          break;
        }
        const v = Math.round(value);
        q = { ...q, macroTargets: { ...q.macroTargets, [key]: v } };
        changes.push(`${MACRO_FR[m]} : ${cur !== undefined && cur !== v ? `${cur} → ` : ""}${v} g par jour.`);
        break;
      }
      case "set_schedule_mode": {
        const mode = a.text === "flexible" ? "flexible" : a.text === "fixed" ? "structured" : null;
        if (!mode) break;
        if (q.structure !== mode) changes.push(mode === "flexible" ? "Planning flexible : plus de jours imposés, tu fais la séance suivante quand tu peux." : "Retour à des jours fixes chaque semaine.");
        q = { ...q, structure: mode };
        break;
      }
      case "set_training_days": {
        const days = normalizeDays(a.days ?? []);
        if (days.length < 2 || days.length > 6) {
          ignored.push("Jours d'entraînement : choisis entre 2 et 6 jours.");
          break;
        }
        q = { ...q, structure: "structured", trainingDays: days, daysPerWeek: days.length as Questionnaire["daysPerWeek"] };
        changes.push(`Séances placées le ${dayList(days)} (${days.length} par semaine).`);
        break;
      }
      case "avoid_training_days": {
        const avoid = normalizeDays(a.days ?? []);
        if (!avoid.length) break;
        if (q.structure === "flexible") {
          changes.push(`Noté : pas de séance le ${dayList(avoid)}. En mode flexible, fais simplement la séance suivante un autre jour.`);
          q = { ...q, extraNotes: appendNote(q.extraNotes, `Indisponible le ${dayList(avoid)}.`) };
          break;
        }
        const count = Math.min(q.daysPerWeek, 7 - avoid.length);
        if (count < 2) {
          ignored.push("Il resterait moins de 2 jours disponibles : passe plutôt en planning flexible.");
          break;
        }
        const days = redistributeDays(currentDays(), avoid, count);
        q = { ...q, structure: "structured", trainingDays: days, daysPerWeek: days.length as Questionnaire["daysPerWeek"] };
        changes.push(`Plus de séance le ${dayList(avoid)} : séances le ${dayList(days)}.`);
        break;
      }
      case "set_sessions_per_week": {
        if (typeof a.number !== "number") break;
        const n = clampInt(a.number, 2, 6) as Questionnaire["daysPerWeek"];
        if (n !== a.number) ignored.push("Le programme accepte de 2 à 6 séances par semaine.");
        if (n !== q.daysPerWeek) {
          const days = q.structure === "structured" ? redistributeDays(currentDays(), [], n) : undefined;
          q = { ...q, daysPerWeek: n, trainingDays: days };
          changes.push(`${n} séances par semaine${days ? ` (${dayList(days)})` : ""} : le programme est recalculé.`);
        }
        break;
      }
      case "set_session_minutes": {
        if (typeof a.number !== "number") break;
        const m = MINUTES.reduce((best, x) => (Math.abs(x - a.number!) < Math.abs(best - a.number!) ? x : best), 60 as (typeof MINUTES)[number]);
        if (m !== q.sessionMinutes) changes.push(`Séances d'environ ${m} minutes.`);
        q = { ...q, sessionMinutes: m };
        break;
      }
      case "set_equipment_pref": {
        const p = a.text as EquipmentPref;
        if (!PREFS.includes(p)) break;
        if (q.location !== "gym") {
          ignored.push("Ton programme est prévu à la maison : la préférence machines / poids libres s'applique en salle. Dis par exemple « je vais à la salle » pour passer en salle.");
          break;
        }
        if (q.equipmentPref !== p) changes.push(`Exercices choisis en priorité : ${PREF_FR[p]}.`);
        q = { ...q, equipmentPref: p };
        break;
      }
      case "set_location": {
        const l = a.text as TrainingLocation;
        if (!LOCATIONS.includes(l)) break;
        if (q.location !== l) changes.push(`Entraînement ${LOCATION_FR[l]} : exercices adaptés au matériel.`);
        q = { ...q, location: l };
        break;
      }
      case "add_exercises": {
        const ids = (a.ids ?? []).filter((id) => exById.has(id));
        const lifting = ctx.program?.days.filter((d) => !d.conditioning) ?? [];
        if (!ids.length || !lifting.length) break;
        const added = [...(q.addedExercises ?? [])];
        const excluded = new Set(q.excludedExercises ?? []);
        for (const id of ids.slice(0, 4)) {
          const ex = exById.get(id)!;
          const day = lifting.find((d) => d.id === a.text) ?? bestDayFor(ex, lifting, exById);
          if (day.exercises.some((x) => x.exerciseId === id) && !added.some((x) => x.exerciseId === id && x.day === day.id)) {
            ignored.push(`${ex.name} est déjà dans la séance « ${day.name} ».`);
            continue;
          }
          excluded.delete(id);
          if (!added.some((x) => x.exerciseId === id && x.day === day.id)) added.push({ day: day.id, exerciseId: id });
          changes.push(`${ex.name} ajouté à la séance « ${day.name} » : la séance et le volume de la semaine sont réajustés.`);
        }
        q = { ...q, addedExercises: added, excludedExercises: [...excluded] };
        break;
      }
      case "remove_added_exercises": {
        const ids = new Set((a.ids ?? []).filter((id) => exById.has(id)));
        const before = q.addedExercises ?? [];
        const after = before.filter((x) => !ids.has(x.exerciseId) || (a.text && x.day !== a.text));
        if (after.length === before.length) break;
        q = { ...q, addedExercises: after };
        const names = [...new Set(before.filter((x) => !after.includes(x)).map((x) => exById.get(x.exerciseId)!.name))].join(", ");
        changes.push(`Retiré de ton programme : ${names}. La séance retrouve son volume d'origine.`);
        break;
      }
      case "exclude_exercises":
      case "include_exercises": {
        let ids = (a.ids ?? []).filter((id) => exById.has(id));
        // Un exercice ajouté à la main qu'on enlève : on retire simplement l'ajout.
        if (a.type === "exclude_exercises" && q.addedExercises?.length) {
          const addedIds = new Set(q.addedExercises.map((x) => x.exerciseId));
          const removed = ids.filter((id) => addedIds.has(id));
          if (removed.length) {
            q = { ...q, addedExercises: q.addedExercises.filter((x) => !removed.includes(x.exerciseId)) };
            changes.push(`Retiré de ton programme : ${removed.map((id) => exById.get(id)!.name).join(", ")}.`);
            ids = ids.filter((id) => !addedIds.has(id));
          }
        }
        if (!ids.length) break;
        const set = new Set(q.excludedExercises ?? []);
        ids.forEach((id) => (a.type === "exclude_exercises" ? set.add(id) : set.delete(id)));
        q = { ...q, excludedExercises: [...set] };
        const names = ids.map((id) => exById.get(id)!.name).join(", ");
        changes.push(a.type === "exclude_exercises" ? `Exercice(s) retiré(s) et remplacé(s) : ${names}.` : `Exercice(s) de nouveau autorisé(s) : ${names}.`);
        break;
      }
      case "dislike_foods":
      case "like_foods": {
        const ids = (a.ids ?? []).filter((id) => foodById.has(id));
        if (!ids.length) break;
        const set = new Set(q.dislikes);
        ids.forEach((id) => (a.type === "dislike_foods" ? set.add(id) : set.delete(id)));
        q = { ...q, dislikes: [...set] };
        const names = ids.map((id) => foodById.get(id)!.name).join(", ");
        changes.push(a.type === "dislike_foods" ? `Retiré de tes listes : ${names}.` : `De retour dans tes listes : ${names}.`);
        break;
      }
      case "set_diet": {
        const d = a.text as Diet;
        if (!DIETS.includes(d)) break;
        if (q.diet !== d) changes.push(`Régime : ${DIET_FR[d]}.`);
        q = { ...q, diet: d };
        break;
      }
      case "add_allergies":
      case "remove_allergies": {
        const ids = (a.ids ?? []).filter((x): x is Allergen => ALLERGENS.includes(x as Allergen));
        if (!ids.length) break;
        const set = new Set(q.allergies);
        ids.forEach((id) => (a.type === "add_allergies" ? set.add(id) : set.delete(id)));
        q = { ...q, allergies: [...set] };
        changes.push(`${a.type === "add_allergies" ? "Exclu" : "De nouveau autorisé"} : ${ids.map((i) => ALLERGEN_FR[i]).join(", ")}.`);
        break;
      }
      case "set_meals_per_day": {
        if (typeof a.number !== "number") break;
        const n = clampInt(a.number, 2, 5) as Questionnaire["mealsPerDay"];
        if (n !== q.mealsPerDay) changes.push(`${n} prises alimentaires par jour.`);
        q = { ...q, mealsPerDay: n };
        break;
      }
      case "set_calories": {
        if (typeof a.number !== "number" || a.number < 800 || a.number > 6000) break;
        calories = Math.round(a.number / 10) * 10;
        changes.push(`Objectif calorique demandé : ${calories} kcal (borné par les garde-fous de santé).`);
        break;
      }
      case "adjust_calories": {
        if (typeof a.number !== "number" || !ctx.currentCalories) break;
        const delta = clampInt(a.number, -300, 300);
        calories = Math.round((ctx.currentCalories + delta) / 10) * 10;
        changes.push(`Calories ${delta > 0 ? "augmentées" : "réduites"} de ${Math.abs(delta)} kcal (≈ ${calories} kcal, dans les limites de sécurité).`);
        break;
      }
      case "reset_macros":
        break;
      case "set_profile": {
        const field = a.text ?? "";
        if (field === "weightKg" || field === "heightCm" || field === "sleepHours") {
          const [lo, hi] = field === "weightKg" ? [35, 250] : field === "heightCm" ? [130, 220] : [3, 12];
          if (typeof a.number !== "number" || a.number < lo || a.number > hi) {
            ignored.push(field === "weightKg" ? "Poids non pris en compte : indique-le en kilos (ex. « je pèse 78 kg »)." : field === "heightCm" ? "Taille non prise en compte : indique-la en centimètres (ex. « je mesure 178 cm »)." : "Durée de sommeil non prise en compte (entre 3 et 12 h).");
            break;
          }
          const v = Math.round(a.number * 10) / 10;
          const old = q[field];
          if (old === v) break;
          q = { ...q, [field]: v };
          changes.push(
            field === "weightKg"
              ? `Poids : ${old} → ${v} kg (calories, macros et délais recalculés).`
              : field === "heightCm"
                ? `Taille : ${old} → ${v} cm (calculs mis à jour).`
                : `Sommeil : ${v} h par nuit${v < 7 ? " (moins de 7 h freine la récupération : le volume en tient compte)" : ""}.`,
          );
          break;
        }
        const value = a.ids?.[0];
        if (!(field in PROFILE_ENUMS) || !value || !PROFILE_ENUMS[field].includes(value)) break;
        if ((q as unknown as Record<string, unknown>)[field] === value) break;
        q = { ...q, [field]: value } as Questionnaire;
        const label =
          field === "dailyActivity"
            ? `Activité au quotidien : ${ACTIVITY_FR[value as DailyActivity]} (dépense recalculée).`
            : field === "jobType"
              ? `Travail : ${JOB_FR[value as JobType]} (dépense recalculée).`
              : field === "budget"
                ? `Alimentation : ${BUDGET_FR[value as Budget]} (aliments et menus adaptés).`
                : field === "cooking"
                  ? `Recettes : ${value === "quick" ? "rapides à préparer" : "plus élaborées"}.`
                  : field === "variety"
                    ? `Menus : ${value === "repeat" ? "simples et répétés" : "plus variés"}.`
                    : `Ton du coach : ${value === "demanding" ? "exigeant" : "encourageant"}.`;
        changes.push(label);
        break;
      }
      case "reset_calories":
        calories = null;
        changes.push("Calories recalculées automatiquement par le moteur.");
        break;
      case "set_steps": {
        if (typeof a.number !== "number") break;
        stepsTarget = clampInt(a.number, 3000, 20000);
        changes.push(`Objectif de pas : ${stepsTarget.toLocaleString("fr-FR")} par jour.`);
        break;
      }
      case "add_injuries":
      case "remove_injuries": {
        const ids = (a.ids ?? []).filter((x): x is InjuryArea => INJURIES.includes(x as InjuryArea));
        if (!ids.length) break;
        const set = new Set(q.injuries);
        ids.forEach((id) => (a.type === "add_injuries" ? set.add(id) : set.delete(id)));
        q = { ...q, injuries: [...set] };
        changes.push(
          a.type === "add_injuries"
            ? `Zone sensible prise en compte (${ids.map((i) => INJURY_FR[i]).join(", ")}) : exercices à risque remplacés. Si la douleur persiste, consulte un professionnel de santé.`
            : `Zone(s) de nouveau sollicitée(s) : ${ids.map((i) => INJURY_FR[i]).join(", ")}. Reprends progressivement.`,
        );
        break;
      }
      case "set_goal": {
        const g = a.text as Goal;
        if (!GOALS.includes(g)) break;
        if (q.goal !== g) changes.push(`Objectif : ${GOAL_FR[g]} (calories et programme recalculés).`);
        q = { ...q, goal: g };
        break;
      }
      case "set_split": {
        const id = (a.text ?? "").trim();
        if (id === "auto") {
          if (q.splitPref) changes.push("Organisation : retour à la recommandation du moteur.");
          q = { ...q, splitPref: undefined };
          break;
        }
        const c = SPLIT_CATALOG.find((x) => x.id === id);
        if (!c) break;
        let note = "";
        if (q.daysPerWeek < c.minDays || q.daysPerWeek > c.maxDays) {
          const n = clampInt(q.daysPerWeek, c.minDays, c.maxDays) as Questionnaire["daysPerWeek"];
          const days = q.structure === "structured" ? redistributeDays(currentDays(), [], n) : undefined;
          q = { ...q, daysPerWeek: n, trainingDays: days };
          note = ` Ce découpage demande ${n} séances par semaine${days ? ` (${dayList(days)})` : ""}.`;
        }
        if (q.splitPref !== c.id || note) changes.push(`Organisation : ${c.name}.${note}`);
        q = { ...q, splitPref: c.id };
        break;
      }
      case "add_priority_muscles":
      case "add_maintain_muscles": {
        const ids = (a.ids ?? []).filter((x): x is MuscleGroup => MUSCLE_GROUPS.includes(x as MuscleGroup));
        if (!ids.length) break;
        const prio = new Set(q.priorityMuscles ?? []);
        const maint = new Set(q.maintainMuscles ?? []);
        for (const g of ids) {
          if (a.type === "add_priority_muscles") (prio.add(g), maint.delete(g));
          else (maint.add(g), prio.delete(g));
        }
        q = { ...q, priorityMuscles: [...prio], maintainMuscles: [...maint] };
        changes.push(
          a.type === "add_priority_muscles"
            ? `Points faibles prioritaires : ${groupList(ids)} (plus de séries, plus de fréquence).`
            : `Point(s) fort(s) en entretien : ${groupList(ids)} (moins de volume, une séance par semaine suffit).`,
        );
        break;
      }
      case "clear_muscle_priorities":
        if (q.priorityMuscles?.length || q.maintainMuscles?.length) changes.push("Priorités musculaires retirées : volume équilibré sur tout le corps.");
        q = { ...q, priorityMuscles: [], maintainMuscles: [] };
        break;
      case "set_abs_every_session": {
        const on = a.number !== 0;
        if (Boolean(q.absEverySession) !== on) changes.push(on ? "Abdos / gainage ajoutés à la fin de chaque séance." : "Abdos à chaque séance retirés (le gainage reste dans certaines séances).");
        q = { ...q, absEverySession: on };
        break;
      }
      case "add_extra_session": {
        const kind = a.text === "cardio" || a.text === "booster" || a.text === "full" ? a.text : null;
        if (!kind) break;
        const list = q.extraSessions ?? [];
        if (list.length >= 4) {
          ignored.push("Tu as déjà 4 séances en plus : retire-en une dans Entraînement avant d'en ajouter.");
          break;
        }
        const ids = a.ids ?? [];
        const minutes = EXTRA_MINUTES.reduce((best, x) => (Math.abs(x - (a.number ?? (kind === "booster" ? 30 : 45))) < Math.abs(best - (a.number ?? (kind === "booster" ? 30 : 45))) ? x : best), 30 as ExtraSession["minutes"]);
        const weekday = a.days?.length === 1 && a.days[0] >= 0 && a.days[0] <= 6 ? a.days[0] : undefined;
        const once = ids.includes("once") ? weekMondayISO(new Date()) : undefined;
        const extra: ExtraSession = { id: `x${Date.now().toString(36)}${list.length}`, kind, minutes };
        if (kind === "cardio") {
          extra.cardio = (ids.find((x) => CARDIO_TYPES.includes(x as CardioType)) as CardioType | undefined) ?? "bike";
          extra.intensity = ids.includes("hard") ? "hard" : ids.includes("light") ? "light" : "moderate";
        }
        if (kind === "booster") {
          const focus = ids.filter((x): x is MuscleGroup => (MUSCLE_GROUPS as readonly string[]).includes(x)).slice(0, 3);
          if (!focus.length) {
            ignored.push("Séance de rappel : précise le ou les muscles à travailler (ex. « une séance de rappel bras »).");
            break;
          }
          extra.focus = focus;
        }
        if (weekday !== undefined) extra.weekday = weekday;
        if (once) extra.once = once;
        q = { ...q, extraSessions: [...list, extra] };
        const what = kind === "cardio" ? `cardio (${CARDIO_FR[extra.cardio!]}, ${minutes} min)` : kind === "booster" ? `rappel ${extra.focus!.map((g) => GROUP_FR[g]).join(" + ")} (${minutes} min)` : `séance complète (${minutes} min)`;
        changes.push(`Séance en plus ${once ? "cette semaine" : "chaque semaine"} : ${what}${weekday !== undefined ? ` le ${DAY_NAMES[weekday]}` : ""}. Calories${once ? " de la semaine" : ""}, volume et délai estimé recalculés.`);
        break;
      }
      case "remove_extra_sessions": {
        const list = q.extraSessions ?? [];
        const kinds = (a.ids ?? []).filter((x) => x === "cardio" || x === "booster" || x === "full");
        const keep = kinds.length ? list.filter((e) => !kinds.includes(e.kind)) : [];
        if (keep.length === list.length) {
          if (list.length === 0) ignored.push("Tu n'as pas de séance en plus à retirer.");
          break;
        }
        q = { ...q, extraSessions: keep };
        changes.push(`${list.length - keep.length} séance${list.length - keep.length > 1 ? "s" : ""} en plus retirée${list.length - keep.length > 1 ? "s" : ""} : calories et programme recalculés.`);
        break;
      }
      case "set_level": {
        const i = LEVELS.indexOf(q.level);
        const target = a.text === "up" ? LEVELS[Math.min(2, i + 1)] : a.text === "down" ? LEVELS[Math.max(0, i - 1)] : LEVELS.includes(a.text as Level) ? (a.text as Level) : null;
        if (!target) break;
        if (target === q.level) {
          if (a.text === "down" && q.sessionMinutes > 30) {
            const m = MINUTES[Math.max(0, MINUTES.indexOf(q.sessionMinutes) - 1)];
            q = { ...q, sessionMinutes: m };
            changes.push(`Programme allégé : séances d'environ ${m} minutes, avec moins de séries.`);
          } else ignored.push(a.text === "up" ? "Ton programme est déjà au niveau le plus exigeant : ajoute plutôt une séance ou des minutes." : "Ton programme est déjà au niveau le plus doux.");
          break;
        }
        q = { ...q, level: target };
        changes.push(`Programme ${LEVELS.indexOf(target) > i ? "plus exigeant" : "allégé"} : niveau ${LEVEL_FR[target]} (séries, volume et charges conseillées recalculés).`);
        break;
      }
      case "add_note": {
        const t = (a.text ?? "").trim();
        if (!t) break;
        q = { ...q, extraNotes: appendNote(q.extraNotes, t) };
        changes.push(`Noté dans ton profil : « ${t.slice(0, 120)} ».`);
        break;
      }
    }
  }
  return { questionnaire: q, calories, stepsTarget, changes, ignored };
}

/** Séance la plus adaptée à un exercice : celle qui travaille déjà le plus son groupe musculaire. */
function bestDayFor(ex: Exercise, days: TrainingProgram["days"], exById: Map<string, Exercise>) {
  const g = exerciseGroup(ex);
  const score = (d: TrainingProgram["days"][number]) =>
    d.exercises.filter((p) => {
      const other = exById.get(p.exerciseId);
      return other && g !== undefined && exerciseGroup(other) === g;
    }).length;
  return [...days].sort((x, y) => score(y) - score(x) || x.exercises.length - y.exercises.length)[0];
}

/** Séance visée dans une phrase : « à la séance pecs », « le jeudi », « dans mon jour dos ». */
export function detectProgramDay(t: string, program: TrainingProgram | undefined): string | null {
  if (!program) return null;
  const lifting = program.days.filter((d) => !d.conditioning);
  const wd = t.match(/\b(?:le|les|chaque|ce|du|au) (lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?\b/);
  if (wd && program.scheduleMode !== "flexible") {
    const id = program.weeklySchedule[DAY_NAMES.indexOf(wd[1])];
    if (id && lifting.some((d) => d.id === id)) return id;
  }
  const m = t.match(/\b(?:seance|jour|entrainement|session)s? (?:de |du |des |d')?((?:[a-z&/+-]+ ?){1,4})/);
  if (!m) return null;
  const SYN: [RegExp, string][] = [
    [/\bpecs?\b/g, "pectoraux"],
    [/\blegs?\b/g, "jambes"],
    [/\bepaule\b/g, "epaules"],
    [/\bhaut\b/g, "haut du corps"],
    [/\bbas\b/g, "bas du corps"],
  ];
  let words = m[1];
  for (const [re, rep] of SYN) words = words.replace(re, rep);
  const tokens = words.split(/[^a-z]+/).filter((w) => w.length > 2 && !STOP.has(w) && !/^(seance|jour|ajoute|rajoute)$/.test(w));
  let best: { id: string; score: number } | null = null;
  for (const d of lifting) {
    const name = norm(`${d.name} ${d.focus}`);
    const score = tokens.filter((w) => name.includes(w.replace(/s$/, ""))).length;
    if (score > 0 && (!best || score > best.score)) best = { id: d.id, score };
  }
  return best?.id ?? null;
}

function appendNote(prev: string | undefined, note: string) {
  const lines = (prev ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.includes(note)) lines.push(note);
  return lines.join("\n").slice(-800);
}

/* -------------------------- Analyseur à règles (FR) -------------------------- */

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const STOP = new Set(["le", "la", "les", "l", "de", "du", "des", "d", "un", "une", "au", "aux", "a", "et", "en", "avec", "plus", "trop", "vraiment", "bien", "pas", "ca", "ce", "cet", "cette", "mon", "ma", "mes", "the"]);

function matchByName<T extends { id: string; name: string }>(phrase: string, items: T[]): T[] {
  const words = norm(phrase)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => w.replace(/s$/, ""));
  if (!words.length) return [];
  const exact = items.filter((it) => norm(it.name) === norm(phrase));
  if (exact.length) return exact;
  return items.filter((it) => {
    const n = norm(it.name).replace(/s\b/g, "");
    return words.every((w) => n.includes(w));
  });
}

const INJURY_WORDS: [RegExp, InjuryArea][] = [
  [/epaule/, "shoulder"],
  [/genou/, "knee"],
  [/(bas du dos|lombaire|dos|sciatique|lumbago|hernie)/, "lower_back"],
  [/(poignet|coude)/, "wrist_elbow"],
  [/hanche/, "hip"],
  [/(nuque|cou\b|cervical)/, "neck"],
  [/cheville/, "ankle"],
];
const ALLERGEN_WORDS: [RegExp, Allergen][] = [
  [/gluten/, "gluten"],
  [/lactose|produits? laitiers?/, "lactose"],
  [/fruits? a coque|noix|amande|noisette|cajou/, "nuts"],
  [/arachide|cacahuete/, "peanuts"],
  [/oeuf/, "eggs"],
  [/poisson/, "fish"],
  [/crustace|fruits de mer|crevette/, "shellfish"],
  [/soja/, "soy"],
];

/* ---------------------- Organisation et priorités musculaires ---------------------- */

const SPLIT_PATTERNS: [RegExp, string][] = [
  [/pecs?\W+(et\W+)?biceps?\W+(\w+\W+){0,3}dos\W+(et\W+)?triceps?|dos\W+(et\W+)?triceps?\W+(\w+\W+){0,3}pecs?\W+(et\W+)?biceps?/g, "chest_bi_back_tri"],
  [/(upper ?\/? ?lower|haut ?\/? ?bas)\W+(\w+\W+){0,2}(ppl|push)/g, "ulppl"],
  [/\b(ppl|push ?\/? ?pull ?\/? ?legs?)\b/g, "ppl"],
  [/\b(upper ?\/? ?lower|haut ?\/? ?bas|haut du corps ?\/? ?bas du corps|half ?body)\b/g, "upper_lower"],
  [/\b(full ?body|corps entier|fullbody)\b/g, "full_body"],
  [/\barnold\b/g, "arnold"],
  [/(bro ?split|un muscle par (jour|seance)|1 muscle par (jour|seance)|split classique)/g, "bro_split"],
];
const PREFERENCE_CUE = /(j'aime|j'adore|je prefere|je veux|je voudrais|j'aimerais|moi|mets?(-| )moi|passe(-| )?moi|fais(-| )moi|plutot|je fais|je suis en)[^.!?]{0,25}$/;

/** Découpage demandé (« je préfère le PPL », « moi j'aime pecs-biceps / dos-triceps… »). */
export function detectSplit(t: string): string | null {
  if (/(split|organisation|programme) (recommande|par defaut|automatique)/.test(t)) return "auto";
  const hits: { id: string; index: number; cue: boolean }[] = [];
  const taken: [number, number][] = [];
  for (const [re, id] of SPLIT_PATTERNS) {
    for (const m of t.matchAll(re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (taken.some(([a, b]) => start < b && end > a)) continue;
      taken.push([start, end]);
      hits.push({ id, index: start, cue: PREFERENCE_CUE.test(t.slice(Math.max(0, start - 40), start)) });
    }
  }
  if (!hits.length) return null;
  const cued = hits.filter((h) => h.cue);
  if (cued.length) return cued[cued.length - 1].id;
  // Plusieurs noms cités sans préférence claire (« genre PPL, upper lower… ») : on ne change rien.
  return new Set(hits.map((h) => h.id)).size === 1 ? hits[0].id : null;
}

const GROUP_WORDS: [RegExp, MuscleGroup][] = [
  [/\b(pecs?|pectoraux|poitrine)\b/g, "chest"],
  [/\b(dos|dorsaux|lats?)\b/g, "back"],
  [/\b(epaules?|deltoides?|delts?)\b/g, "shoulders"],
  [/\b(bras|biceps|triceps)\b/g, "arms"],
  [/\b(jambes?|cuisses?|quadri\w*|ischio\w*|mollets?|legs?)\b/g, "legs"],
  [/\b(fessiers?|fesses?|glutes?)\b/g, "glutes"],
  [/\b(abdos?|abdominaux|sangle abdominale)\b/g, "abs"],
];
// Indices : faible = à prioriser, fort = à entretenir. « before » : le muscle peut être cité avant (« les jambes, c'est mon point fort »).
const CUES: { re: RegExp; kind: "weak" | "strong"; before: boolean; onlyBefore?: boolean }[] = [
  { re: /points? faibles?|en retard|a la traine|(mon|mes) retard/g, kind: "weak", before: true },
  { re: /prioris\w*|priorite (aux?|sur)|insist\w* sur|developp\w*|ameliorer|faire progresser|remplac\w* (par|avec)|mets? plus de|plus de (volume|seances?|travail|series) (pour|sur|de|du|des|en)?|je veux plus de|rajoute\w* (des seances? |du |de la )?/g, kind: "weak", before: false },
  { re: /trop (petits?|petites?|faibles?|fins?|fines?|maigres?)|pas assez (developpes?|muscles?|gros(ses)?|larges?)|(sont|est) (petits?|petites?|faibles?|fins?|plats?)|ne (grossissent|poussent|progressent) pas|ne (grossit|pousse|progresse) pas/g, kind: "weak", before: true, onlyBefore: true },
  { re: /\b(petits?|petites?|faibles?) (?=(pecs?|pectoraux|dos|epaules?|bras|biceps|triceps|jambes?|cuisses?|mollets?|fessiers?|fesses?|abdos?))|plus gros(ses)?|plus larges?|plus muscle\w*|plus dessine\w*|bosser|travailler (plus |davantage |surtout )?|muscler|renforcer|grossir|gonfler|faire pousser|faire grossir/g, kind: "weak", before: false },
  { re: /points? forts?|deja (tres |bien |assez )?(developpes?|muscles?|gros(ses)?)|en avance/g, kind: "strong", before: true },
  { re: /(deux|2) seances? (de |d')?|(trop|moins) (de |d')(seances? (de |d')?|volume (pour |sur |de |en )?|series (pour |sur |de |en )?)?|pas besoin de (travailler )?(autant )?(de |les )?/g, kind: "strong", before: false },
];

/** Points faibles / forts cités près d'un indice (« mon point fort », « mes points faibles (dos / pec) »). */
export function detectPriorities(t: string): { priority: MuscleGroup[]; maintain: MuscleGroup[] } {
  const mentions: { g: MuscleGroup; start: number; end: number }[] = [];
  for (const [re, g] of GROUP_WORDS) {
    for (const m of t.matchAll(re)) {
      const start = m.index ?? 0;
      if (g === "back" && /(bas du|mal au|mal du|douleur au|du) $/.test(t.slice(Math.max(0, start - 8), start))) continue;
      mentions.push({ g, start, end: start + m[0].length });
    }
  }
  mentions.sort((a, b) => a.start - b.start);
  const cues: { kind: "weak" | "strong"; before: boolean; onlyBefore?: boolean; start: number; end: number }[] = [];
  for (const c of CUES) for (const m of t.matchAll(c.re)) cues.push({ kind: c.kind, before: c.before, onlyBefore: c.onlyBefore, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  cues.sort((a, b) => a.start - b.start);
  const priority = new Set<MuscleGroup>();
  const maintain = new Set<MuscleGroup>();
  const chain = (list: typeof mentions) => {
    // Garde les mentions qui se suivent (« dos / pec », « dos et pecs », « dos, pecs »).
    const out = list.slice(0, 1);
    for (let i = 1; i < list.length; i++) {
      const gap = t.slice(list[i - 1].end, list[i].start);
      if (!/^([\s/,+&()-]|\b(et|ou|les|le|la|l'|des|du|mes|mon|ma|aussi|puis)\b)*$/.test(gap)) break;
      out.push(list[i]);
    }
    return out;
  };
  for (const c of cues) {
    const nextCue = cues.find((x) => x.start >= c.end);
    const after = mentions.filter((m) => m.start >= c.end && m.start - c.end <= 30 && (!nextCue || m.start < nextCue.start) && !/[.!?]/.test(t.slice(c.end, m.start)));
    let picked = c.onlyBefore ? [] : chain(after);
    if (!picked.length && c.before) {
      const prevCue = [...cues].reverse().find((x) => x.end <= c.start);
      const before = mentions.filter((m) => m.end <= c.start && c.start - m.end <= 60 && (!prevCue || m.start >= prevCue.end || prevCue.kind === c.kind) && !/[.!?]/.test(t.slice(m.end, c.start)));
      picked = chain(before.reverse()).reverse();
    }
    for (const m of picked) (c.kind === "weak" ? priority : maintain).add(m.g);
  }
  for (const g of priority) maintain.delete(g);
  return { priority: [...priority], maintain: [...maintain] };
}


const NUM_WORDS: [RegExp, string][] = [[/\bdeux\b/g, "2"], [/\btrois\b/g, "3"], [/\bquatre\b/g, "4"], [/\bcinq\b/g, "5"], [/\bsix\b/g, "6"]];
const numberWords = (t: string) => NUM_WORDS.reduce((acc, [re, d]) => acc.replace(re, d), t);

// Activités cardio et sports (pour « plus de cardio », « je fais du vélo le mercredi »…).
const CARDIO_WORDS: [RegExp, CardioType][] = [
  [/\b(velo|vtt|spinning|cyclisme)\b/, "bike"],
  [/\b(course a pied|course(?!s)|courir|footing|jogging|running|run)\b/, "run"],
  [/\b(natation|nager|piscine)\b/, "swim"],
  [/\brameur\b/, "rowing"],
  [/\belliptique\b/, "elliptical"],
  [/\b(hiit|fractionne|tabata)\b/, "hiit"],
  [/\b(marche rapide|marcher|randonnee|rando|balade)\b/, "walk"],
  [/\b(foot|football|basket|tennis|padel|squash|boxe|rugby|handball|volley|danse|escalade|judo|karate|mma|crossfit|arts? martia\w*)\b/, "sport"],
];
const CARDIO_ANY = /\bcardio\b|\b(velo|vtt|spinning|cyclisme|course a pied|course(?!s)|courir|footing|jogging|running|natation|nager|piscine|rameur|elliptique|hiit|fractionne|tabata|marche rapide|marcher|randonnee|rando|balade|foot|football|basket|tennis|padel|squash|boxe|rugby|handball|volley|danse|escalade|judo|karate|mma|crossfit)\b/;
const GROUP_TOKEN = /^(pecs?|pectoraux|poitrine|dos|dorsaux|lats?|epaules?|deltoides?|delts?|bras|biceps|triceps|jambes?|cuisses?|quadri\w*|ischio\w*|mollets?|legs?|fessiers?|fesses?|glutes?|abdos?|abdominaux)$/;
const FILLER = new Set([...STOP, "gros", "grosses", "petit", "petits", "aussi", "encore", "sont", "est", "j'ai", "trop", "faible", "faibles"]);
/** La proposition ne contient que des noms de muscles (« plus de bras ») : ce n'est pas un exercice à retirer. */
const onlyMuscles = (phrase: string) => {
  const w = phrase.split(/[^a-z']+/).filter((x) => x && !FILLER.has(x));
  return w.length > 0 && w.every((x) => GROUP_TOKEN.test(x));
};

export interface ParseResult {
  actions: AdjustAction[];
  understood: boolean;
}

/** Interprète une demande en français sans modèle de langage (repli gratuit et hors ligne). */
export function parseCommand(text: string, ctx: AdjustContext & { questionnaire: Questionnaire }): ParseResult {
  const t = numberWords(norm(text));
  const actions: AdjustAction[] = [];
  const q = ctx.questionnaire;

  // --- Cardio et sports à côté : séance en plus (et non retrait de l'exercice cardio)
  const cardioMention = CARDIO_ANY.test(t);
  const cardioNeg = /(pas de|sans|enleve\w*|retire\w*|supprime\w*|deteste|n'aime pas|aime pas|stop|arrete\w*|moins de)\s+(le |du |la |les |l')?(cardio|velo|course|natation|rameur|elliptique|hiit|footing)|(ne|n')\s*(\w+\s+)?plus (de |d')?(cardio|velo|course|natation|rameur)/.test(t);
  const cardioPos = cardioMention && !cardioNeg && /(plus de|ajout|rajout|je fais|je fait|je vais|je pratique|j'ai |en plus|aussi|davantage|un peu|du |de la |seance|faire|pratique|veux|voudrais|aimerais|inclu|mets?\b|mettre)/.test(t);
  let cardioMinutes: number | null = null;
  const timeRe = /(\d{2,3})\s*(min|minutes|mn)\b|\b(1|une) ?h(eure)?\b/;

  // --- Planning
  const flexible = /(flexible|souple|pas (toujours )?les memes jours|jamais les memes jours|jours? differents?|ca (change|varie)|(chang|vari)\w* (chaque|toutes les|d'une|selon les?) semaine|varie selon|pas (de|d'horaires?) fixes?|quand je peux|au feeling|horaires? (decales?|variables?)|planning variable|emploi du temps (change|variable))/.test(t);
  const fixed = /(jours? fixes?|cadre precis|toujours les memes jours|memes jours chaque semaine)/.test(t);
  if (flexible) actions.push({ type: "set_schedule_mode", text: "flexible" });
  else if (fixed) actions.push({ type: "set_schedule_mode", text: "fixed" });

  const mentioned: number[] = [];
  DAY_NAMES.forEach((d, i) => {
    if (new RegExp(`\\b${d}s?\\b`).test(t)) mentioned.push(i);
  });
  if (/\bweek-?end\b/.test(t)) mentioned.push(5, 6);
  if (cardioPos) {
    const m = t.match(timeRe);
    if (m) cardioMinutes = m[1] ? Number(m[1]) : 60;
    const type = CARDIO_WORDS.find(([re]) => re.test(t))?.[1] ?? "bike";
    const ids: string[] = [type];
    if (/(intense|soutenu|a fond|fractionne|hiit|tabata)/.test(t)) ids.push("hard");
    else if (/(leger|tranquille|doux|facile|zone 2|balade)/.test(t)) ids.push("light");
    if (/(cette semaine|ponctuel|exceptionnel|juste une fois|une seule fois)/.test(t)) ids.push("once");
    const minutes = cardioMinutes ?? (type === "sport" ? 60 : type === "walk" ? 45 : 30);
    const days = [...new Set(mentioned)].slice(0, 3);
    if (days.length) for (const d of days) actions.push({ type: "add_extra_session", text: "cardio", number: minutes, ids, days: [d] });
    else actions.push({ type: "add_extra_session", text: "cardio", number: minutes, ids });
  } else if (cardioNeg && (q.extraSessions ?? []).some((e) => e.kind === "cardio")) actions.push({ type: "remove_extra_sessions", ids: ["cardio"] });

  if (mentioned.length && !flexible && !cardioPos) {
    const negative = /(pas (le |la |les )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|week)|sauf|jamais|indisponible|impossible|ne peux pas|peux pas|pas dispo|travaille le|bosse le)/.test(t);
    if (negative) actions.push({ type: "avoid_training_days", days: normalizeDays(mentioned) });
    else if (mentioned.length >= 2) actions.push({ type: "set_training_days", days: normalizeDays(mentioned) });
  }

  // --- Volume
  const sessions =
    t.match(/(\d)\s*(seances?|fois|entrainements?|jours?)\s*(par|\/|a la|chaque)\s*semaine/) ??
    t.match(/(\d)\s*seances?\b(?!\s*(de |d')?(jambes?|pecs?|pectoraux|dos|bras|epaules?|abdos?|fessiers?|haut|bas|legs?|push|pull|full|cardio|rappel))/) ??
    (/(entrain|salle|muscu|sport|seance|programme)/.test(t) && !/par jour/.test(t) && !cardioPos ? t.match(/\b(\d)\s*(jours|fois)\b/) : null);
  const groupsInText = GROUP_WORDS.flatMap(([re, g]) => (t.match(new RegExp(re.source)) ? [g] : []));
  const addOne = /\b(rajout|ajout|refai|mets?|mettre)\w* (encore )?une (autre )?seance|une seance (de plus|en plus|supplementaire)|seance supplementaire|une de plus|(faire|veux|voudrais|aimerais) (faire )?(encore )?une (autre )?seance (de plus|en plus|par semaine)/.test(t);
  const separateLegs = /(seance|journee|jour) (de |des |pour les )?jambes? (separee|a part|dediee|seule)|jambes? (a part|separement|dans une seance a part)/.test(t);
  if (separateLegs) {
    if ((ctx.program?.splitId ?? "full_body") === "full_body") actions.push({ type: "set_split", text: "upper_lower" });
    else actions.push({ type: "add_note", text: "Souhaite une séance jambes dédiée." });
  }
  const removeOne = /\b(enlev|retir|supprim|vir)\w* une seance|\b(enlev|retir|supprim|vir)\w* (les|la|mes|ma) seances? en plus|une seance (de moins|en moins)|moins de seances|une de moins/.test(t);
  if (sessions && !actions.some((a) => a.type === "set_training_days")) actions.push({ type: "set_sessions_per_week", number: Number(sessions[1]) });
  else if (addOne && !cardioPos) {
    const once = /(cette semaine|ponctuel|exceptionnel|juste une fois)/.test(t);
    const rappel = /rappel|petite seance|courte|seance de (\w+ )?(bras|pecs?|dos|epaules?|abdos?|fessiers?|jambes?|mollets?|biceps|triceps)/.test(t);
    if (groupsInText.length && rappel) actions.push({ type: "add_extra_session", text: "booster", number: 30, ids: [...[...new Set(groupsInText)].slice(0, 3), ...(once ? ["once"] : [])] });
    else if (once) actions.push({ type: "add_extra_session", text: "full", number: q.sessionMinutes, ids: ["once"] });
    else actions.push({ type: "set_sessions_per_week", number: Math.min(6, q.daysPerWeek + 1) });
  } else if (removeOne) {
    if (/en plus/.test(t) && (q.extraSessions ?? []).length) actions.push({ type: "remove_extra_sessions", ids: ["cardio", "booster", "full"] });
    else actions.push({ type: "set_sessions_per_week", number: Math.max(2, q.daysPerWeek - 1) });
  }
  const hm = t.match(/\b(1|une) ?h(eure)?s? ?(et demi(e)?|30)\b/);
  const min = t.match(/(\d{2,3})\s*(min|minutes|mn)\b/);
  const stepUp = MINUTES[Math.min(3, MINUTES.indexOf(q.sessionMinutes) + 1)];
  if (cardioMinutes !== null) {
    /* les minutes citées concernent le cardio */
  } else if (hm) actions.push({ type: "set_session_minutes", number: 90 });
  else if (/demi ?-?heure/.test(t)) actions.push({ type: "set_session_minutes", number: 30 });
  else if (/3 quarts? d'heure|trois quarts? d'heure/.test(t)) actions.push({ type: "set_session_minutes", number: 45 });
  else if (min) actions.push({ type: "set_session_minutes", number: Number(min[1]) });
  else if (/seances? (plus )?longues?|plus longtemps|davantage de temps|j'ai (plus de|du) temps( en plus)?\b(?! le)/.test(t) && !/(n'ai|j'ai) plus le temps/.test(t)) actions.push({ type: "set_session_minutes", number: stepUp });
  else if (/\b(1|une) ?h(eure)?\b/.test(t) && /seance|entrainement|duree|temps/.test(t)) actions.push({ type: "set_session_minutes", number: 60 });
  else if (/seances? (plus )?courtes?|moins de temps|pas le temps|plus le temps|peu de temps|pas beaucoup de temps|pressee?|vite fait/.test(t)) actions.push({ type: "set_session_minutes", number: Math.max(30, q.sessionMinutes - 15) });

  // --- Matériel
  if (/(machines?|guide(e|s)?|smith|poulies?)/.test(t) && /(plus de|prefere|privilegie|que des|uniquement|surtout|davantage|j'aime|aime bien|mets?)/.test(t) && !/(pas de|sans|moins de|deteste|aime pas|n'aime pas)\s+(les )?machines?/.test(t))
    actions.push({ type: "set_equipment_pref", text: "machines" });
  else if (/(poids libres?|halteres|barres?\b)/.test(t) && /(plus de|prefere|privilegie|que des|uniquement|surtout)/.test(t)) actions.push({ type: "set_equipment_pref", text: "free" });
  if (/((pas de|aucun|sans|n'ai pas de|ai pas de) (materiel|equipement|halteres?|salle)|rien (a la maison|chez moi)|(qu'au|au) poids du corps|que le poids du corps)/.test(t) && !/salle de sport/.test(t)) actions.push({ type: "set_location", text: "home_bodyweight" });
  else if (/(a la maison|chez moi|a domicile)/.test(t) && !mentioned.length) actions.push({ type: "set_location", text: /(sans materiel|poids du corps|rien chez moi|pas de materiel)/.test(t) ? "home_bodyweight" : "home_equipment" });
  else if (q.location !== "gym" && /(je (vais|m'entraine|suis|reprends|retourne|passe)|inscrit|abonne|maintenant|desormais)[^.]*\b(a la salle|en salle|salle de sport|salle de fitness)/.test(t)) actions.push({ type: "set_location", text: "gym" });

  // --- Douleurs
  if (/(j'ai |)mal (a|au|aux|a la|a l')|douleur|douloureu|blesse|tendinite|entorse|sciatique|lumbago|hernie|gene (a|au)|(me|m'en) (fait|font|faisait) mal|fait mal|me lance|(un|une) (pepin|souci|probleme) (a|au|aux|a la|a l')/.test(t) && !/plus mal|n'ai plus/.test(t)) {
    const ids = INJURY_WORDS.filter(([re]) => re.test(t)).map(([, id]) => id);
    if (ids.length) actions.push({ type: "add_injuries", ids: [...new Set(ids)] });
  } else if (/(plus mal|n'ai plus mal|gueri|retabli)/.test(t)) {
    const ids = INJURY_WORDS.filter(([re]) => re.test(t)).map(([, id]) => id);
    if (ids.length) actions.push({ type: "remove_injuries", ids: [...new Set(ids)] });
  }

  // --- Régime, allergies, repas
  const noMeat = /((ne |n')?(mange|manges|mangeons) (pas|plus|jamais|aucune?) (de |d')?viande|sans viande|pas de viande|plus de viande|arrete la viande)/.test(t);
  if (/(vegan|vegetalien|rien d'origine animale|aucun produit animal|pas de produits? animaux)/.test(t)) actions.push({ type: "set_diet", text: "vegan" });
  else if (/(vegetarien|\bvege\b|\bveggie\b)/.test(t) || noMeat) actions.push({ type: "set_diet", text: "vegetarian" });
  else if (/pescetarien|pesco/.test(t)) actions.push({ type: "set_diet", text: "pescatarian" });
  else if (/halal/.test(t)) actions.push({ type: "set_diet", text: "halal" });
  else if (/(sans porc|pas de porc|pas le porc)/.test(t)) actions.push({ type: "set_diet", text: "no_pork" });
  else if (/(je mange de tout|omnivore)/.test(t)) actions.push({ type: "set_diet", text: "omnivore" });
  if (/(allergi|intoleran|sans gluten|sans lactose)/.test(t)) {
    const ids = ALLERGEN_WORDS.filter(([re]) => re.test(t)).map(([, id]) => id);
    if (ids.length) actions.push({ type: "add_allergies", ids: [...new Set(ids)] });
  }
  const meals = t.match(/(\d)\s*(repas|prises alimentaires)/) ?? (/(mange|manger|repas)/.test(t) ? t.match(/(\d)\s*fois (par|chaque|dans la) jour/) : null);
  if (meals) actions.push({ type: "set_meals_per_day", number: Number(meals[1]) });
  else if (/(pas (de |le )?petit[ -]?dej|saute\w* le petit[ -]?dej|jeune intermittent|jeune le matin|pas faim le matin|mange pas le matin)/.test(t)) {
    actions.push({ type: "add_note", text: "Pas de petit-déjeuner (jeûne le matin)." });
    if (q.mealsPerDay > 3) actions.push({ type: "set_meals_per_day", number: 3 });
  }

  // --- Profil : poids, taille, sommeil, activité, travail, budget, cuisine, variété, ton du coach
  const prof = (field: string, v: number | string) => actions.push(typeof v === "number" ? { type: "set_profile", text: field, number: v } : { type: "set_profile", text: field, ids: [v] });
  const w = t.match(/(?:je pese|je fais|mon poids(?: actuel)?(?: est| fait)?(?: de| a)?|poids(?: actuel)? ?:?|je suis a|je suis passe a|je suis descendu a|je suis monte a)\s*(\d{2,3}(?:[.,]\d)?)\s*(?:kg|kilos?)\b/);
  const wDelta = t.match(/\bj'ai (perdu|pris|repris)\s*(\d{1,2}(?:[.,]\d)?)\s*(?:kg|kilos?)\b/);
  if (w) prof("weightKg", Number(w[1].replace(",", ".")));
  else if (wDelta) prof("weightKg", q.weightKg + (wDelta[1] === "perdu" ? -1 : 1) * Number(wDelta[2].replace(",", ".")));
  const h = t.match(/(?:je mesure|ma taille(?: est| fait)?(?: de)?|taille ?:?|je fais)\s*(?:(1)\s*(?:m|[.,])\s*(\d{2})|(\d{3})\s*cm)/);
  if (h) prof("heightCm", h[3] ? Number(h[3]) : 100 + Number(h[2]));
  const sl = t.match(/(?:je dors|je dors en moyenne|sommeil(?: de)?|dormir)\s*(?:environ\s*)?(\d{1,2}(?:[.,]5)?)\s*(?:h|heures?)\b/);
  if (sl) prof("sleepHours", Number(sl[1].replace(",", ".")));
  if (/(tres sedentaire|je ne bouge (presque )?pas|je bouge tres peu)/.test(t)) prof("dailyActivity", "very_sedentary");
  else if (/(je suis|plutot|au quotidien|journee).{0,15}(peu actif|peu active|sedentaire)/.test(t)) prof("dailyActivity", "low");
  else if (/(moderement|moyennement|assez) actif|(moderement|moyennement|assez) active/.test(t)) prof("dailyActivity", "moderate");
  else if (/(tres actif|tres active|je bouge beaucoup|toujours en mouvement)/.test(t)) prof("dailyActivity", "very_active");
  if (/(je travaille assis|travail (de bureau|assis)|(boulot|job|metier) (de bureau|assis)|au bureau toute la journee)/.test(t)) prof("jobType", "sedentary");
  else if (/(je travaille debout|travail debout|(boulot|job|metier) debout|debout toute la journee)/.test(t)) prof("jobType", "standing");
  else if (/((travail|boulot|job|metier) (physique|manuel)|je travaille sur (un )?chantier|manutention|je porte des charges au travail)/.test(t)) prof("jobType", "physical");
  if (/(petit budget|budget (serre|limite|faible|petit|reduit)|manger pas cher|moins cher|economiser sur (la bouffe|les courses|l'alimentation))/.test(t)) prof("budget", "low");
  else if (/budget (moyen|normal)/.test(t)) prof("budget", "medium");
  else if (/(budget (flexible|large|illimite|confortable)|le prix (n'est pas|importe peu))/.test(t)) prof("budget", "flexible");
  if (/(recettes? (rapides?|simples?)|cuisine rapide|pas le temps de cuisiner|cuisiner vite|repas rapides?)/.test(t)) prof("cooking", "quick");
  else if (/(j'aime cuisiner|recettes? (elaborees?|plus travaillees?)|cuisine elaboree)/.test(t)) prof("cooking", "elaborate");
  if (/(toujours les memes (repas|plats)|memes repas|repeter (les|mes) repas|repas repetitifs?)/.test(t)) prof("variety", "repeat");
  else if (/(varier|plus de variete|plus varies?).{0,20}(repas|menus|plats|manger|alimentation)|(repas|menus|plats).{0,20}(varies|variete|varier)/.test(t)) prof("variety", "vary");
  if (/(coach|ton|motivation).{0,15}(exigeant|strict|cash|sans pitie|dur\b)/.test(t)) prof("coachTone", "demanding");
  else if (/(coach|ton|motivation).{0,15}(encourageant|doux|bienveillant|gentil|positif)/.test(t)) prof("coachTone", "encouraging");

  // --- Macros (« arriver à 277 g de glucides et enlever 20 g de lipides »)
  const MACRO_W = "(proteines?|prot\\b|glucides?|carbs?|hydrates? de carbone|lipides?|graisses?|matieres? grasses)";
  const macroOf = (w: string): "protein" | "carbs" | "fat" => (/^prot/.test(w) ? "protein" : /^(gluc|carb|hydrat)/.test(w) ? "carbs" : "fat");
  const DOWN = /(enlev|retir|baiss|redui|diminu|coup|supprim|retranch|perdre|descend)\w*\s+(?:de\s+|d'environ\s+|environ\s+|encore\s+)?$|(?:^|\s)-\s*$/;
  const UP = /(ajout|rajout|augment|monte|gagne|rehauss)\w*\s+(?:de\s+|encore\s+)?$|(?:^|\s)\+\s*$/;
  const macroSeen = new Set<string>();
  const pushMacro = (m: "protein" | "carbs" | "fat", n: number, delta: -1 | 0 | 1) => {
    if (macroSeen.has(m) || !(n > 0)) return;
    macroSeen.add(m);
    actions.push(delta ? { type: "adjust_macro", text: m, number: delta * n } : { type: "set_macro", text: m, number: n });
  };
  for (const m of t.matchAll(new RegExp(`(\\d{1,3}(?:[.,]\\d)?)\\s*g(?:r|rammes?)?\\s*(?:de\\s+|d')?(?:mes\\s+|les\\s+)?${MACRO_W}(\\s+en (?:moins|plus|trop|de moins|de plus))?`, "g"))) {
    const before = t.slice(Math.max(0, (m.index ?? 0) - 30), m.index);
    const n = Number(m[1].replace(",", "."));
    const delta = /moins|trop/.test(m[3] ?? "") || DOWN.test(before) ? -1 : /plus/.test(m[3] ?? "") || UP.test(before) ? 1 : 0;
    pushMacro(macroOf(m[2]), n, delta);
  }
  for (const m of t.matchAll(new RegExp(`(baiss|redui|diminu|enlev|retir|augment|monte|rehauss)\\w*\\s+(?:les |mes |me |ma )?${MACRO_W}\\s+de\\s+(\\d{1,3})\\s*g`, "g")))
    pushMacro(macroOf(m[2]), Number(m[3]), /^(augment|monte|rehauss)/.test(m[1]) ? 1 : -1);
  for (const m of t.matchAll(new RegExp(`${MACRO_W}\\s*(?:a|:|=)\\s*(\\d{2,3})\\s*g`, "g"))) pushMacro(macroOf(m[1]), Number(m[2]), 0);
  if (/(macros?|glucides|lipides|proteines).{0,30}(auto|automatique|par defaut|d'origine|de base)|reinitialise.{0,20}macros/.test(t)) actions.push({ type: "reset_macros" });

  // --- Calories et pas
  const kcal = macroSeen.size ? null : t.match(/(\d{3,4})\s*(kcal|calories|cal\b)/);
  if (kcal) actions.push({ type: "set_calories", number: Number(kcal[1]) });
  else if (/(calories? (auto|automatique|par defaut)|reinitialise.*calories)/.test(t)) actions.push({ type: "reset_calories" });
  else if (/(j'ai (tout le temps |toujours |trop |tres )?faim|affame|plus de calories|mange pas assez|trop dur.*(regime|diete))/.test(t)) actions.push({ type: "adjust_calories", number: 150 });
  else if (/(moins de calories|je mange trop|trop de calories|pas faim|trop a manger)/.test(t)) actions.push({ type: "adjust_calories", number: -150 });
  const steps = t.match(/(\d{1,2})[ .]?(\d{3})\s*pas\b/) ?? t.match(/(\d{1,2})\s*k\s*pas\b/);
  if (steps) actions.push({ type: "set_steps", number: steps[2] ? Number(steps[1] + steps[2]) : Number(steps[1]) * 1000 });

  // --- Objectif
  const wantsLoss = /(perdre (du |de la |des |mon |ma )?(poids|gras|graisse|ventre|bide|kilos?|\d+ ?kg)|maigrir|mincir|\bsecher\b|\bseche\b|seche (pour|avant|cet)|affiner|me dessiner|perte de (poids|gras)|degraisser)/.test(t) && !/(pas|sans) (perdre|maigrir)/.test(t);
  const wantsGain = /(prise de masse|prendre (de la |du )?(masse|muscle|poids)|grossir\b(?! (les|mes|le|la))|gagner (du |de la )?(muscle|masse)|plus muscle|me muscler(?! (les|mes|le|la|l'))|devenir plus (gros|costaud|baraque)|etre plus (gros|costaud|baraque))/.test(t) && !/(pas|sans) prendre (de |du )?(poids|gras)$/.test(t);
  if (wantsLoss && wantsGain) actions.push({ type: "set_goal", text: "recomposition" });
  else if (/recompo/.test(t)) actions.push({ type: "set_goal", text: "recomposition" });
  else if (wantsLoss) actions.push({ type: "set_goal", text: "fat_loss" });
  else if (wantsGain) actions.push({ type: "set_goal", text: "muscle_gain" });
  else if (/(etre plus fort|devenir plus fort|plus de force|gagner (en|de la) force|\bforce\b (max|pure)|soulever plus lourd|powerlifting|charges? plus lourdes?)/.test(t)) actions.push({ type: "set_goal", text: "strength" });
  else if (/(endurance|marathon|semi-?marathon|\btrail\b|10 ?km|triathlon)/.test(t)) actions.push({ type: "set_goal", text: "endurance" });

  // --- Niveau (exigence du programme)
  if (/\b(je suis|niveau) (debutant|novice)|je debute|je commence (la muscu|le sport|a peine)/.test(t)) actions.push({ type: "set_level", text: "beginner" });
  else if (/\b(je suis|niveau) (avance|confirme|experimente)\b/.test(t)) actions.push({ type: "set_level", text: "advanced" });
  else if (/\b(je suis|niveau) (intermediaire|moyen)\b/.test(t)) actions.push({ type: "set_level", text: "intermediate" });
  else if (/(plus dur|plus intense|plus difficile|trop facile|trop simple|pas assez (dur|intense|difficile)|plus hardcore|pousser plus|me pousser|je stagne|plus de difficulte|plus exigeant)/.test(t) && !/(trop|pas) (plus )?dur/.test(t.replace(/pas assez dur/, ""))) actions.push({ type: "set_level", text: "up" });
  else if (/(trop dur|trop difficile|trop intense|trop exigeant|epuise|creve|claque|trop fatigu|je n'en peux plus|j'en peux plus|j'arrive pas a (suivre|tenir|finir)|je reprends|reprise|apres une (pause|blessure|coupure|longue)|moins intense|plus leger|plus facile|plus doux|allege)/.test(t) && !/(regime|diete|faim|manger|calories)/.test(t))
    actions.push({ type: "set_level", text: "down" });

  // --- Organisation (split), points faibles / forts, abdos
  const split = detectSplit(t);
  if (split) actions.push({ type: "set_split", text: split });
  const pr = detectPriorities(t);
  const boosted = actions.find((a) => a.type === "add_extra_session" && a.text === "booster")?.ids ?? [];
  pr.priority = pr.priority.filter((g) => !boosted.includes(g));
  if (pr.priority.length) actions.push({ type: "add_priority_muscles", ids: pr.priority });
  if (pr.maintain.length) actions.push({ type: "add_maintain_muscles", ids: pr.maintain });
  if (/(plus de|sans|retire\w*|enleve\w*|pas d'?) ?(les )?abdos (a|en fin de) chaque seance/.test(t)) actions.push({ type: "set_abs_every_session", number: 0 });
  else if (/(abdos?|abdominaux|gainage)\W+(\w+\W+){0,2}(a|en fin de|apres|pendant) (chaque|toutes? les?) (seances?|entrainements?)|(abdos?|abdominaux) tous les jours|chaque seance (avec|\+) (des )?abdos/.test(t))
    actions.push({ type: "set_abs_every_session", number: 1 });
  if (/(equilibre|pas de|plus de|sans) (point faible|priorit)|(retire|enleve)\w* (les |mes )?priorit/.test(t)) actions.push({ type: "clear_muscle_priorities" });
  const trainingVocab = /\b(pecs?|pectoraux|dos|biceps|triceps|jambes?|epaules?|abdos?|bras|fessiers?|split|ppl|upper|lower|full ?body|seances?)\b/;

  // --- Exercices et aliments refusés / remis (analyse par proposition : « je n'aime pas X et Y, mais j'aime Z »)
  const negVerb = /^(?:je n'aime pas|j'aime pas|j'aime vraiment pas|je deteste|deteste|enleve|retire|supprime|remplace|plus de|pas de|sans|je ne veux (?:pas|plus)|je veux (?:pas|plus)|je (?:ne )?supporte pas|marre d[eu']s?|evite)\s+/;
  const posVerb = /^(?:remets?|rajoute|ajoute|j'aime bien|j'adore|je veux bien|tu peux remettre|tu peux (?:rajouter|ajouter)|(?:je veux|j'aimerais|je voudrais) (?:rajouter|ajouter|faire))\s+/;
  const addVerb = /\b(?:rajoute|ajoute|rajouter|ajouter)\b/;
  const targetDay = detectProgramDay(t, ctx.program);
  const excludedNow = new Set(q.excludedExercises ?? []);
  const inProgram = new Set(ctx.program?.days.flatMap((d) => d.exercises.map((x) => x.exerciseId)) ?? []);
  let polarity: boolean | null = null;
  for (const raw of t.split(/[,;.!?]|\bet\b|\bmais\b|\bni\b|\bou\b/)) {
    let clause = raw.trim();
    // Cherche un verbe de refus / d'ajout n'importe où dans la proposition
    const neg = clause.match(new RegExp(negVerb.source.slice(1)));
    const pos = clause.match(new RegExp(posVerb.source.slice(1)));
    const adding = !neg && !!pos && addVerb.test(pos[0]);
    if (neg) {
      polarity = true;
      clause = clause.slice((neg.index ?? 0) + neg[0].length);
    } else if (pos) {
      polarity = false;
      clause = clause.slice((pos.index ?? 0) + pos[0].length);
    } else if (polarity === null || clause.split(" ").length > 5) {
      continue;
    }
    // « … à la séance pecs », « … le jeudi » : la séance visée n'appartient pas au nom de l'exercice.
    clause = clause.split(/\s(?:a la|au|a|dans (?:la|ma|mon|le)|pour (?:la|ma|le)|sur (?:la|ma|le)|en|le|les|chaque|ce)\s+(?:seances?|jours?|entrainements?|sessions?|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/)[0];
    const phrase = clause.replace(/^(?:les |le |la |l'|du |de la |des |d'|un |une )/, "").trim();
    if (!phrase || /^(machines?|calories?|temps|seances?|jours?|repas|salle|une seance)\b/.test(phrase)) continue;
    // « plus de bras », « plus de cardio », « pas de viande » : déjà traités (priorités, séance en plus, régime).
    if (onlyMuscles(phrase)) continue;
    if (cardioMention && CARDIO_ANY.test(phrase) && !matchByName(phrase, ctx.exercises).some((e) => !/cardio/.test(e.id))) {
      if (cardioPos) continue;
    }
    if (actions.some((a) => a.type === "set_diet") && /\b(viande|porc|poisson|animal|animaux)\b/.test(phrase)) continue;
    // « j'aime bien faire pecs-biceps… » décrit une organisation, pas un exercice.
    if ((split || pr.priority.length || pr.maintain.length) && trainingVocab.test(phrase) && !matchByName(phrase, ctx.exercises).length) continue;
    if (/^faire\b/.test(phrase) && trainingVocab.test(phrase)) continue;
    const exs = matchByName(phrase, ctx.exercises);
    const exIds = (exs.some((e) => inProgram.has(e.id)) ? exs.filter((e) => inProgram.has(e.id)) : exs.slice(0, 3)).map((e) => e.id);
    const foods = matchByName(phrase, ctx.foods).map((f) => f.id);
    if (exIds.length && (!foods.length || exIds.length <= foods.length)) {
      if (adding && !exIds.some((id) => excludedNow.has(id))) {
        // Ajout : un seul exercice, le plus proche du nom donné (pas déjà dans la séance visée si possible).
        const pick = exs.find((e) => !ctx.program?.days.find((d) => d.id === targetDay)?.exercises.some((p) => p.exerciseId === e.id)) ?? exs[0];
        actions.push({ type: "add_exercises", ids: [pick.id], text: targetDay });
      } else actions.push({ type: polarity ? "exclude_exercises" : "include_exercises", ids: exIds });
    }
    else if (foods.length) actions.push({ type: polarity ? "dislike_foods" : "like_foods", ids: foods });
  }

  // Dédoublonnage (même type → dernière occurrence, sauf listes cumulées)
  const merged: AdjustAction[] = [];
  for (const a of actions) {
    const prev = a.type === "add_extra_session" || a.type === "set_profile" || a.type === "set_macro" || a.type === "adjust_macro" ? undefined : merged.find((x) => x.type === a.type);
    if (prev && a.ids && prev.ids) prev.ids = [...new Set([...prev.ids, ...a.ids])];
    else if (prev) Object.assign(prev, a);
    else merged.push({ ...a });
  }
  return { actions: merged, understood: merged.length > 0 };
}

/** Résumé compact de la situation pour le modèle de langage. */
export function adjustContextSummary(q: Questionnaire, program: TrainingProgram | undefined, calories: number, stepsTarget: number) {
  return {
    schedule: {
      mode: program?.scheduleMode ?? (q.structure === "flexible" ? "flexible" : "fixed"),
      days: program ? program.weeklySchedule.map((x, i) => (x ? i : -1)).filter((i) => i >= 0) : q.trainingDays ?? [],
      sessionsPerWeek: q.daysPerWeek,
      sessionMinutes: q.sessionMinutes,
    },
    location: q.location,
    equipmentPref: q.equipmentPref ?? "mixed",
    level: q.level,
    goal: q.goal,
    sex: q.sex,
    diet: q.diet,
    allergies: q.allergies,
    dislikedFoods: q.dislikes,
    excludedExercises: q.excludedExercises ?? [],
    addedExercises: q.addedExercises ?? [],
    injuries: q.injuries,
    mealsPerDay: q.mealsPerDay,
    caloriesPerDay: calories,
    stepsTarget,
    split: { current: program?.splitFamily ?? program?.splitId ?? null, preference: q.splitPref ?? null },
    priorityMuscles: q.priorityMuscles ?? [],
    maintainMuscles: q.maintainMuscles ?? [],
    absEverySession: Boolean(q.absEverySession),
    notes: q.extraNotes ?? "",
    program: program?.days.map((d) => ({ id: d.id, name: d.name, minutes: d.estimatedMinutes, exercises: d.exercises.map((x) => x.exerciseId) })) ?? [],
    rotation: program?.rotation ?? [],
  };
}
