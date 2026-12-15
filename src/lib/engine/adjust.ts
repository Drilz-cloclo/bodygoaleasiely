import type { Allergen, Diet, EquipmentPref, Exercise, Food, Goal, InjuryArea, Questionnaire, TrainingLocation, TrainingProgram } from "@/lib/types";
import { WEEK_LAYOUT, normalizeDays } from "./training";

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
  "add_note",
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

/** Action « à plat » (même forme que l'outil du modèle de langage). */
export interface AdjustAction {
  type: ActionType;
  /** Texte : mode, préférence, lieu, régime, objectif, note. */
  text?: string | null;
  /** Nombre : séances, minutes, repas, calories, pas, delta de calories. */
  number?: number | null;
  /** Jours (0 = lundi … 6 = dimanche). */
  days?: number[] | null;
  /** Identifiants : exercices, aliments, allergènes, zones douloureuses. */
  ids?: string[] | null;
}

export interface AdjustContext {
  exercises: Exercise[];
  foods: Food[];
  program?: TrainingProgram;
  currentCalories?: number;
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
const GOAL_FR: Record<Goal, string> = { muscle_gain: "prise de muscle", fat_loss: "perte de graisse", recomposition: "recomposition", strength: "force", endurance: "endurance" };
const MINUTES = [30, 45, 60, 90] as const;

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
  for (const a of ordered) {
    if (!a || !ACTION_TYPES.includes(a.type)) continue;
    switch (a.type) {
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
      case "exclude_exercises":
      case "include_exercises": {
        const ids = (a.ids ?? []).filter((id) => exById.has(id));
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
  [/(bas du dos|lombaire|dos)/, "lower_back"],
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

export interface ParseResult {
  actions: AdjustAction[];
  understood: boolean;
}

/** Interprète une demande en français sans modèle de langage (repli gratuit et hors ligne). */
export function parseCommand(text: string, ctx: AdjustContext & { questionnaire: Questionnaire }): ParseResult {
  const t = norm(text);
  const actions: AdjustAction[] = [];
  const q = ctx.questionnaire;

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
  if (mentioned.length && !flexible) {
    const negative = /(pas (le |la |les )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|week)|sauf|jamais|indisponible|impossible|ne peux pas|peux pas|pas dispo|travaille le|bosse le)/.test(t);
    if (negative) actions.push({ type: "avoid_training_days", days: normalizeDays(mentioned) });
    else if (mentioned.length >= 2) actions.push({ type: "set_training_days", days: normalizeDays(mentioned) });
  }

  // --- Volume
  const sessions = t.match(/(\d)\s*(seances?|fois|entrainements?|jours?)\s*(par|\/|a la|chaque)\s*semaine/) ?? t.match(/(\d)\s*seances?\b/);
  if (sessions && !actions.some((a) => a.type === "set_training_days")) actions.push({ type: "set_sessions_per_week", number: Number(sessions[1]) });
  const hm = t.match(/\b(1|une) ?h(eure)?s? ?(et demi(e)?|30)\b/);
  const min = t.match(/(\d{2,3})\s*(min|minutes|mn)\b/);
  if (hm) actions.push({ type: "set_session_minutes", number: 90 });
  else if (min) actions.push({ type: "set_session_minutes", number: Number(min[1]) });
  else if (/\b(1|une) ?h(eure)?\b/.test(t) && /seance|entrainement|duree|temps/.test(t)) actions.push({ type: "set_session_minutes", number: 60 });
  else if (/seances? (plus )?courtes?|moins de temps|pas le temps/.test(t)) actions.push({ type: "set_session_minutes", number: Math.max(30, q.sessionMinutes - 15) });

  // --- Matériel
  if (/(machines?|guide(e|s)?|smith|poulies?)/.test(t) && /(plus de|prefere|privilegie|que des|uniquement|surtout|davantage|j'aime|aime bien|mets?)/.test(t) && !/(pas de|sans|moins de|deteste|aime pas|n'aime pas)\s+(les )?machines?/.test(t))
    actions.push({ type: "set_equipment_pref", text: "machines" });
  else if (/(poids libres?|halteres|barres?\b)/.test(t) && /(plus de|prefere|privilegie|que des|uniquement|surtout)/.test(t)) actions.push({ type: "set_equipment_pref", text: "free" });
  if (/(a la maison|chez moi|a domicile)/.test(t) && !mentioned.length) actions.push({ type: "set_location", text: /(sans materiel|poids du corps|rien chez moi|pas de materiel)/.test(t) ? "home_bodyweight" : "home_equipment" });
  else if (q.location !== "gym" && /(je (vais|m'entraine|suis|reprends|retourne|passe)|inscrit|abonne|maintenant|desormais)[^.]*\b(a la salle|en salle|salle de sport|salle de fitness)/.test(t)) actions.push({ type: "set_location", text: "gym" });

  // --- Douleurs
  if (/(j'ai |)mal (a|au|aux|a la|a l')|douleur|blesse|tendinite|gene (a|au)/.test(t) && !/plus mal|n'ai plus/.test(t)) {
    const ids = INJURY_WORDS.filter(([re]) => re.test(t)).map(([, id]) => id);
    if (ids.length) actions.push({ type: "add_injuries", ids: [...new Set(ids)] });
  } else if (/(plus mal|n'ai plus mal|gueri|retabli)/.test(t)) {
    const ids = INJURY_WORDS.filter(([re]) => re.test(t)).map(([, id]) => id);
    if (ids.length) actions.push({ type: "remove_injuries", ids: [...new Set(ids)] });
  }

  // --- Régime, allergies, repas
  if (/(vegan|vegetalien)/.test(t)) actions.push({ type: "set_diet", text: "vegan" });
  else if (/vegetarien/.test(t)) actions.push({ type: "set_diet", text: "vegetarian" });
  else if (/pescetarien|pesco/.test(t)) actions.push({ type: "set_diet", text: "pescatarian" });
  else if (/halal/.test(t)) actions.push({ type: "set_diet", text: "halal" });
  else if (/(sans porc|pas de porc|pas le porc)/.test(t)) actions.push({ type: "set_diet", text: "no_pork" });
  else if (/(je mange de tout|omnivore)/.test(t)) actions.push({ type: "set_diet", text: "omnivore" });
  if (/(allergi|intoleran|sans gluten|sans lactose)/.test(t)) {
    const ids = ALLERGEN_WORDS.filter(([re]) => re.test(t)).map(([, id]) => id);
    if (ids.length) actions.push({ type: "add_allergies", ids: [...new Set(ids)] });
  }
  const meals = t.match(/(\d)\s*(repas|prises alimentaires)/);
  if (meals) actions.push({ type: "set_meals_per_day", number: Number(meals[1]) });

  // --- Calories et pas
  const kcal = t.match(/(\d{3,4})\s*(kcal|calories|cal\b)/);
  if (kcal) actions.push({ type: "set_calories", number: Number(kcal[1]) });
  else if (/(calories? (auto|automatique|par defaut)|reinitialise.*calories)/.test(t)) actions.push({ type: "reset_calories" });
  else if (/(j'ai (tout le temps |toujours |trop |tres )?faim|affame|plus de calories|mange pas assez|trop dur.*(regime|diete))/.test(t)) actions.push({ type: "adjust_calories", number: 150 });
  else if (/(moins de calories|je mange trop|trop de calories|pas faim|trop a manger)/.test(t)) actions.push({ type: "adjust_calories", number: -150 });
  const steps = t.match(/(\d{1,2})[ .]?(\d{3})\s*pas\b/) ?? t.match(/(\d{1,2})\s*k\s*pas\b/);
  if (steps) actions.push({ type: "set_steps", number: steps[2] ? Number(steps[1] + steps[2]) : Number(steps[1]) * 1000 });

  // --- Exercices et aliments refusés / remis (analyse par proposition : « je n'aime pas X et Y, mais j'aime Z »)
  const negVerb = /^(?:je n'aime pas|j'aime pas|j'aime vraiment pas|je deteste|deteste|enleve|retire|supprime|remplace|plus de|pas de|sans|je ne veux (?:pas|plus)|je veux (?:pas|plus)|je (?:ne )?supporte pas|marre d[eu']s?|evite)\s+/;
  const posVerb = /^(?:remets?|rajoute|ajoute|j'aime bien|j'adore|je veux bien|tu peux remettre)\s+/;
  const inProgram = new Set(ctx.program?.days.flatMap((d) => d.exercises.map((x) => x.exerciseId)) ?? []);
  let polarity: boolean | null = null;
  for (const raw of t.split(/[,;.!?]|\bet\b|\bmais\b|\bni\b|\bou\b/)) {
    let clause = raw.trim();
    // Cherche un verbe de refus / d'ajout n'importe où dans la proposition
    const neg = clause.match(new RegExp(negVerb.source.slice(1)));
    const pos = clause.match(new RegExp(posVerb.source.slice(1)));
    if (neg) {
      polarity = true;
      clause = clause.slice((neg.index ?? 0) + neg[0].length);
    } else if (pos) {
      polarity = false;
      clause = clause.slice((pos.index ?? 0) + pos[0].length);
    } else if (polarity === null || clause.split(" ").length > 5) {
      continue;
    }
    const phrase = clause.replace(/^(?:les |le |la |l'|du |de la |des |d')/, "").trim();
    if (!phrase || /^(machines?|calories?|temps|seances?|jours?|repas|salle)\b/.test(phrase)) continue;
    const exs = matchByName(phrase, ctx.exercises);
    const exIds = (exs.some((e) => inProgram.has(e.id)) ? exs.filter((e) => inProgram.has(e.id)) : exs.slice(0, 3)).map((e) => e.id);
    const foods = matchByName(phrase, ctx.foods).map((f) => f.id);
    if (exIds.length && (!foods.length || exIds.length <= foods.length)) actions.push({ type: polarity ? "exclude_exercises" : "include_exercises", ids: exIds });
    else if (foods.length) actions.push({ type: polarity ? "dislike_foods" : "like_foods", ids: foods });
  }

  // Dédoublonnage (même type → dernière occurrence, sauf listes cumulées)
  const merged: AdjustAction[] = [];
  for (const a of actions) {
    const prev = merged.find((x) => x.type === a.type);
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
    injuries: q.injuries,
    mealsPerDay: q.mealsPerDay,
    caloriesPerDay: calories,
    stepsTarget,
    notes: q.extraNotes ?? "",
    program: program?.days.map((d) => ({ id: d.id, name: d.name, exercises: d.exercises.map((x) => x.exerciseId) })) ?? [],
  };
}
