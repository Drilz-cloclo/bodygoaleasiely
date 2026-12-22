/**
 * Couche conversationnelle de la fenêtre « Ajuster » (sans IA) :
 * - menus par thème (programme, nutrition, profil, repas, questions) avec boutons ;
 * - relances quand un sujet est cité sans valeur (« change mes jours » → choix des jours) ;
 * - réponses aux questions sur le plan (« c'est quoi ma séance de demain ? », « il me reste combien ? »).
 * Chaque bouton envoie une phrase que l'analyseur comprend (vérifié par les tests) : aucun bouton inactif.
 */
import type { Exercise, Food, FoodLogEntry, GeneratedPlan, Goal, Level, Questionnaire } from "@/lib/types";
import { foodLogTotals } from "./adaptation";
import { dailyFoodGuide } from "./foodGuide";
import { SPLIT_CATALOG } from "./training";

export type MenuId =
  | "main"
  | "program"
  | "nutrition"
  | "profile"
  | "questions"
  | "meal"
  | "sessions"
  | "days"
  | "duration"
  | "split"
  | "weak"
  | "strong"
  | "level"
  | "place"
  | "extra"
  | "exercises"
  | "pain"
  | "calories"
  | "macros"
  | "meals"
  | "diet"
  | "allergies"
  | "foods"
  | "budget"
  | "weight"
  | "height"
  | "goal"
  | "activity"
  | "sleep"
  | "steps"
  | "coach";

export interface Choice {
  label: string;
  /** Phrase envoyée comme si la personne l'avait écrite. */
  send?: string;
  /** Ouvre un sous-menu. */
  menu?: MenuId;
  /** Lien vers une page de l'application. */
  href?: string;
}

export type Ask =
  | { kind: "choices"; choices: Choice[] }
  | { kind: "multi"; options: { label: string; value: string }[]; template: string; submit: string; min?: number; choices?: Choice[] }
  | { kind: "number"; unit: string; template: string; min: number; max: number; step?: number; placeholder?: string; choices?: Choice[] };

export interface AssistantReply {
  text: string;
  ask?: Ask;
}

export interface AssistantState {
  q: Questionnaire;
  plan: GeneratedPlan;
  foodLogs: FoodLogEntry[];
  foodsById: Map<string, Food>;
  foods: Food[];
  exercises: Exercise[];
  now: Date;
  minKcal?: number;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’`]/g, "'")
    .replace(/œ/g, "oe");

export const DAYS_FR = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const GOAL_LABEL: Record<Goal, string> = { muscle_gain: "prise de muscle", fat_loss: "perte de graisse", recomposition: "recomposition", strength: "force", endurance: "endurance" };
const LEVEL_LABEL: Record<Level, string> = { beginner: "débutant", intermediate: "intermédiaire", advanced: "avancé" };
const fr = (v: number) => Math.round(v).toLocaleString("fr-FR");
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Phrase envoyée pour chaque organisation (comprise par l'analyseur). */
export const SPLIT_PHRASE: Record<string, string> = {
  full_body: "je préfère le full body",
  upper_lower: "je préfère haut / bas",
  ppl: "je préfère le PPL",
  ulppl: "je préfère haut / bas + PPL",
  arnold: "je préfère l'arnold split",
  chest_bi_back_tri: "je préfère pecs-biceps / dos-triceps / jambes / épaules",
  bro_split: "je préfère un muscle par jour",
  endurance_hybrid: "je préfère le programme hybride force-endurance",
};

const MUSCLES = [
  { label: "Pecs", value: "pecs" },
  { label: "Dos", value: "dos" },
  { label: "Épaules", value: "épaules" },
  { label: "Bras", value: "bras" },
  { label: "Jambes", value: "jambes" },
  { label: "Fessiers", value: "fessiers" },
  { label: "Abdos", value: "abdos" },
];

const back = (id: MenuId): Choice => ({ label: "← Retour", menu: id });

/** Contenu d'un menu ou d'une relance. */
export function openMenu(id: MenuId, s: Pick<AssistantState, "q" | "plan" | "exercises">): AssistantReply {
  const { q, plan } = s;
  switch (id) {
    case "main":
      return {
        text: "Que veux-tu faire ? Choisis un thème ou écris librement.",
        ask: {
          kind: "choices",
          choices: [
            { label: "🏋️ Programme", menu: "program" },
            { label: "🥗 Nutrition", menu: "nutrition" },
            { label: "👤 Mon profil", menu: "profile" },
            { label: "🍽️ Noter un repas", menu: "meal" },
            { label: "❓ Questions sur mon plan", menu: "questions" },
          ],
        },
      };
    case "program":
      return {
        text: `Ton programme : ${plan.training.splitName}, ${q.daysPerWeek} séances de ${q.sessionMinutes} min, niveau ${LEVEL_LABEL[q.level]}. Qu'est-ce que tu veux changer ?`,
        ask: {
          kind: "choices",
          choices: [
            { label: "Nombre de séances", menu: "sessions" },
            { label: "Jours d'entraînement", menu: "days" },
            { label: "Durée des séances", menu: "duration" },
            { label: "Organisation (split)", menu: "split" },
            { label: "Points faibles", menu: "weak" },
            { label: "Points forts", menu: "strong" },
            { label: "Intensité / niveau", menu: "level" },
            { label: "Lieu et matériel", menu: "place" },
            { label: "Séance en plus", menu: "extra" },
            { label: "Retirer un exercice", menu: "exercises" },
            { label: "Douleur / gêne", menu: "pain" },
            back("main"),
          ],
        },
      };
    case "nutrition":
      return {
        text: `Ta nutrition : ${fr(plan.nutrition.calories)} kcal, ${plan.nutrition.proteinG} g de protéines, ${plan.nutrition.carbsG} g de glucides, ${plan.nutrition.fatG} g de lipides, ${q.mealsPerDay} repas par jour. Qu'est-ce que tu veux changer ?`,
        ask: {
          kind: "choices",
          choices: [
            { label: "Calories", menu: "calories" },
            { label: "Macros", menu: "macros" },
            { label: "Repas par jour", menu: "meals" },
            { label: "Régime alimentaire", menu: "diet" },
            { label: "Allergies", menu: "allergies" },
            { label: "Aliments que je n'aime pas", menu: "foods" },
            { label: "Budget et cuisine", menu: "budget" },
            { label: "J'ai tout le temps faim", send: "j'ai tout le temps faim" },
            back("main"),
          ],
        },
      };
    case "profile":
      return {
        text: `Ton profil : ${q.weightKg} kg, ${q.heightCm} cm, objectif ${GOAL_LABEL[q.goal]}, sommeil ${q.sleepHours} h. Que veux-tu mettre à jour ?`,
        ask: {
          kind: "choices",
          choices: [
            { label: "Mon poids", menu: "weight" },
            { label: "Ma taille", menu: "height" },
            { label: "Mon objectif", menu: "goal" },
            { label: "Activité et travail", menu: "activity" },
            { label: "Sommeil", menu: "sleep" },
            { label: "Pas par jour", menu: "steps" },
            { label: "Ton du coach", menu: "coach" },
            { label: "Résume mon profil", send: "résume mon profil" },
            back("main"),
          ],
        },
      };
    case "questions":
      return {
        text: "Pose ta question, ou choisis :",
        ask: {
          kind: "choices",
          choices: [
            { label: "Ma séance d'aujourd'hui ?", send: "c'est quoi ma séance d'aujourd'hui ?" },
            { label: "Ma séance de demain ?", send: "c'est quoi ma séance de demain ?" },
            { label: "Ma semaine ?", send: "c'est quoi ma semaine d'entraînement ?" },
            { label: "Il me reste combien à manger ?", send: "il me reste combien à manger aujourd'hui ?" },
            { label: "Que manger ce soir ?", send: "qu'est-ce que je peux manger ce soir ?" },
            { label: "Mes objectifs nutrition ?", send: "combien de calories et de protéines par jour ?" },
            { label: "Quand j'atteins mon objectif ?", send: "quand est-ce que j'atteins mon objectif ?" },
            { label: "Résume mon profil", send: "résume mon profil" },
            back("main"),
          ],
        },
      };
    case "meal":
      return {
        text: "Écris ce que tu as mangé avec les quantités, par exemple « j'ai mangé 150 g de riz et 2 œufs ce midi ». Tu peux coller les valeurs de l'étiquette (pour 100 g ou au total) : je te montre le détail avant de l'ajouter au journal.",
        ask: { kind: "choices", choices: [{ label: "Voir mon journal", href: "/app/nutrition?tab=journal" }, back("main")] },
      };
    case "sessions":
      return {
        text: `Combien de séances par semaine ? (actuellement ${q.daysPerWeek})`,
        ask: { kind: "choices", choices: [...[2, 3, 4, 5, 6].map((n) => ({ label: `${n} séances`, send: `${n} séances par semaine` })), back("program")] },
      };
    case "days":
      return {
        text: "Quels jours peux-tu t'entraîner ? Coche-les puis valide.",
        ask: {
          kind: "multi",
          options: DAYS_FR.map((d) => ({ label: d[0].toUpperCase() + d.slice(1, 3), value: d })),
          template: "je peux m'entraîner {list}",
          submit: "Valider mes jours",
          min: 2,
          choices: [{ label: "Mes jours changent chaque semaine", send: "mes jours de salle changent chaque semaine" }, back("program")],
        },
      };
    case "duration":
      return {
        text: `Combien de temps par séance ? (actuellement ${q.sessionMinutes} min)`,
        ask: { kind: "choices", choices: [...[30, 45, 60, 90].map((n) => ({ label: `${n} min`, send: `séances de ${n} min` })), back("program")] },
      };
    case "split": {
      const choices: Choice[] = SPLIT_CATALOG.filter((c) => c.id !== "endurance_hybrid" || q.goal === "endurance").map((c) => ({
        label: `${c.name}${q.daysPerWeek < c.minDays || q.daysPerWeek > c.maxDays ? ` (${c.minDays === c.maxDays ? c.minDays : `${c.minDays}-${c.maxDays}`} séances)` : ""}`,
        send: SPLIT_PHRASE[c.id],
      }));
      return { text: `Organisation actuelle : ${plan.training.splitName}. Laquelle préfères-tu ?`, ask: { kind: "choices", choices: [...choices, { label: "Celle recommandée", send: "split recommandé" }, back("program")] } };
    }
    case "weak":
      return {
        text: "Quels muscles veux-tu développer en priorité (plus de volume) ?",
        ask: { kind: "multi", options: MUSCLES, template: "mes points faibles : {list}", submit: "Valider", choices: [{ label: "Retirer mes priorités", send: "retire mes priorités musculaires" }, back("program")] },
      };
    case "strong":
      return {
        text: "Quels muscles sont déjà tes points forts (volume d'entretien) ?",
        ask: { kind: "multi", options: MUSCLES, template: "mes points forts : {list}", submit: "Valider", choices: [back("program")] },
      };
    case "level":
      return {
        text: `Niveau actuel : ${LEVEL_LABEL[q.level]}. Comment ajuster ?`,
        ask: {
          kind: "choices",
          choices: [
            { label: "Plus intense", send: "programme plus intense" },
            { label: "Plus léger", send: "c'est trop dur en ce moment" },
            { label: "Débutant", send: "je suis débutant" },
            { label: "Intermédiaire", send: "je suis intermédiaire" },
            { label: "Avancé", send: "je suis avancé" },
            { label: "Abdos à chaque séance", send: "abdos à chaque séance" },
            { label: "Sans abdos à chaque séance", send: "plus d'abdos à chaque séance" },
            back("program"),
          ],
        },
      };
    case "place":
      return {
        text: "Où t'entraînes-tu, et avec quel matériel ?",
        ask: {
          kind: "choices",
          choices: [
            ...(q.location !== "gym" ? [{ label: "À la salle", send: "je vais à la salle maintenant" }] : []),
            ...(q.location !== "home_equipment" ? [{ label: "À la maison avec matériel", send: "je m'entraîne à la maison" }] : []),
            ...(q.location !== "home_bodyweight" ? [{ label: "Sans matériel", send: "je n'ai pas de matériel" }] : []),
            ...(q.location === "gym"
              ? [
                  { label: "Plus de machines", send: "je préfère les machines" },
                  { label: "Plus de poids libres", send: "je préfère les poids libres" },
                ]
              : []),
            back("program"),
          ],
        },
      };
    case "extra":
      return {
        text: "Quelle séance veux-tu ajouter ?",
        ask: {
          kind: "choices",
          choices: [
            { label: "Une séance de plus par semaine", send: "rajoute une séance" },
            { label: "Cardio 30 min le samedi", send: "30 min de course le samedi" },
            { label: "Rappel bras", send: "rajoute une séance de rappel pour les bras" },
            { label: "Rappel jambes", send: "rajoute une séance de rappel pour les jambes" },
            { label: "Séance complète cette semaine", send: "rajoute une séance complète cette semaine" },
            ...((q.extraSessions ?? []).length ? [{ label: "Retirer les séances en plus", send: "enlève la séance en plus" }] : []),
            back("program"),
          ],
        },
      };
    case "exercises": {
      const byId = new Map(s.exercises.map((e) => [e.id, e]));
      const seen = new Set<string>();
      const choices: Choice[] = [];
      for (const d of plan.training.days)
        for (const e of d.exercises) {
          const ex = byId.get(e.exerciseId);
          if (!ex || seen.has(ex.id) || choices.length >= 10) continue;
          seen.add(ex.id);
          choices.push({ label: ex.name, send: `retire ${ex.name}` });
        }
      return { text: "Quel exercice veux-tu retirer ? Il sera remplacé par un équivalent. Tu peux aussi écrire « je n'aime pas le squat ».", ask: { kind: "choices", choices: [...choices, back("program")] } };
    }
    case "pain":
      return {
        text: "Où as-tu mal ? Les exercices à risque seront remplacés. Si la douleur persiste, consulte un professionnel de santé.",
        ask: {
          kind: "multi",
          options: [
            { label: "Épaule", value: "à l'épaule" },
            { label: "Genou", value: "au genou" },
            { label: "Bas du dos", value: "au bas du dos" },
            { label: "Poignet / coude", value: "au poignet" },
            { label: "Hanche", value: "à la hanche" },
            { label: "Cou", value: "au cou" },
            { label: "Cheville", value: "à la cheville" },
          ],
          template: "j'ai mal {list}",
          submit: "Valider",
          choices: [back("program")],
        },
      };
    case "calories":
      return {
        text: `Objectif actuel : ${fr(plan.nutrition.calories)} kcal par jour. Indique un nombre, ou choisis :`,
        ask: {
          kind: "number",
          unit: "kcal",
          template: "{n} kcal par jour",
          min: 1200,
          max: 5000,
          step: 50,
          placeholder: String(plan.nutrition.calories),
          choices: [
            { label: "Un peu plus (+150)", send: "plus de calories" },
            { label: "Un peu moins (−150)", send: "moins de calories" },
            { label: "Calcul automatique", send: "calories automatiques" },
            back("nutrition"),
          ],
        },
      };
    case "macros":
      return {
        text: `Macros actuelles : ${plan.nutrition.proteinG} g de protéines, ${plan.nutrition.carbsG} g de glucides, ${plan.nutrition.fatG} g de lipides. Tu peux aussi écrire « 277 g de glucides et 20 g de lipides en moins ».`,
        ask: {
          kind: "choices",
          choices: [
            { label: "Plus de protéines (+20 g)", send: "augmente les protéines de 20 g" },
            { label: "Moins de glucides (−30 g)", send: "baisse les glucides de 30 g" },
            { label: "Plus de glucides (+30 g)", send: "augmente les glucides de 30 g" },
            { label: "Moins de lipides (−10 g)", send: "baisse les lipides de 10 g" },
            { label: "Macros automatiques", send: "remets les macros automatiques" },
            back("nutrition"),
          ],
        },
      };
    case "meals":
      return {
        text: `Combien de repas par jour ? (actuellement ${q.mealsPerDay})`,
        ask: { kind: "choices", choices: [...[2, 3, 4, 5].map((n) => ({ label: `${n} repas`, send: `${n} repas par jour` })), { label: "Je saute le petit-déj", send: "je ne prends pas de petit-déjeuner" }, back("nutrition")] },
      };
    case "diet":
      return {
        text: "Quel régime alimentaire ?",
        ask: {
          kind: "choices",
          choices: [
            { label: "Je mange de tout", send: "je mange de tout" },
            { label: "Végétarien", send: "je suis végétarien" },
            { label: "Vegan", send: "je suis vegan" },
            { label: "Pescétarien", send: "je suis pescétarien" },
            { label: "Halal", send: "je mange halal" },
            { label: "Sans porc", send: "je ne mange pas de porc" },
            back("nutrition"),
          ],
        },
      };
    case "allergies":
      return {
        text: "À quoi es-tu allergique ou intolérant(e) ? Les aliments concernés seront retirés.",
        ask: {
          kind: "multi",
          options: [
            { label: "Gluten", value: "gluten" },
            { label: "Lactose", value: "lactose" },
            { label: "Fruits à coque", value: "fruits à coque" },
            { label: "Arachides", value: "arachides" },
            { label: "Œufs", value: "oeufs" },
            { label: "Poisson", value: "poisson" },
            { label: "Crustacés", value: "crustacés" },
            { label: "Soja", value: "soja" },
          ],
          template: "je suis allergique : {list}",
          submit: "Valider",
          choices: [back("nutrition")],
        },
      };
    case "foods":
      return {
        text: "Écris les aliments que tu n'aimes pas, par exemple « je n'aime pas le brocoli ni le saumon » : ils disparaissent de tes menus et de ta liste du jour. « En fait j'aime le saumon » les remet.",
        ask: { kind: "choices", choices: [{ label: "Voir les aliments", href: "/app/nutrition?tab=foods" }, back("nutrition")] },
      };
    case "budget":
      return {
        text: "Budget et cuisine :",
        ask: {
          kind: "choices",
          choices: [
            { label: "Petit budget", send: "petit budget pour la nourriture" },
            { label: "Budget moyen", send: "budget moyen" },
            { label: "Budget flexible", send: "budget flexible" },
            { label: "Recettes rapides", send: "je veux des recettes rapides" },
            { label: "Recettes élaborées", send: "j'aime cuisiner des recettes élaborées" },
            { label: "Toujours les mêmes repas", send: "je préfère toujours les mêmes repas" },
            { label: "Varier les repas", send: "je veux varier mes repas" },
            back("nutrition"),
          ],
        },
      };
    case "weight":
      return {
        text: `Poids enregistré : ${q.weightKg} kg. Quel est ton poids actuel ? Calories, macros et délais seront recalculés, et la pesée ajoutée à ton suivi.`,
        ask: { kind: "number", unit: "kg", template: "je pèse {n} kg", min: 35, max: 250, step: 0.1, placeholder: String(q.weightKg), choices: [back("profile")] },
      };
    case "height":
      return {
        text: `Taille enregistrée : ${q.heightCm} cm.`,
        ask: { kind: "number", unit: "cm", template: "je mesure {n} cm", min: 130, max: 220, step: 1, placeholder: String(q.heightCm), choices: [back("profile")] },
      };
    case "goal":
      return {
        text: `Objectif actuel : ${GOAL_LABEL[q.goal]}. Lequel veux-tu ?`,
        ask: {
          kind: "choices",
          choices: [
            { label: "Prendre du muscle", send: "je veux prendre de la masse" },
            { label: "Perdre du gras", send: "je veux perdre du gras" },
            { label: "Recomposition", send: "je veux faire une recomposition" },
            { label: "Être plus fort", send: "je veux être plus fort" },
            { label: "Endurance", send: "je veux travailler mon endurance" },
            back("profile"),
          ],
        },
      };
    case "activity":
      return {
        text: "En dehors du sport, comment est ta journée ?",
        ask: {
          kind: "choices",
          choices: [
            { label: "Très sédentaire", send: "je suis très sédentaire" },
            { label: "Peu actif", send: "au quotidien je suis peu actif" },
            { label: "Modérément actif", send: "je suis modérément actif" },
            { label: "Très actif", send: "je suis très actif" },
            { label: "Travail assis", send: "je travaille assis" },
            { label: "Travail debout", send: "je travaille debout" },
            { label: "Travail physique", send: "j'ai un travail physique" },
            back("profile"),
          ],
        },
      };
    case "sleep":
      return {
        text: `Sommeil enregistré : ${q.sleepHours} h par nuit. Combien d'heures dors-tu en moyenne ?`,
        ask: { kind: "number", unit: "h", template: "je dors {n} h", min: 3, max: 12, step: 0.5, placeholder: String(q.sleepHours), choices: [back("profile")] },
      };
    case "steps":
      return {
        text: `Objectif actuel : ${fr(plan.stepsTarget)} pas par jour.`,
        ask: { kind: "number", unit: "pas", template: "{n} pas par jour", min: 3000, max: 20000, step: 500, placeholder: String(plan.stepsTarget), choices: [back("profile")] },
      };
    case "coach":
      return {
        text: "Quel ton préfères-tu pour le coach ?",
        ask: { kind: "choices", choices: [{ label: "Encourageant", send: "je veux un coach encourageant" }, { label: "Exigeant", send: "je veux un coach exigeant" }, back("profile")] },
      };
  }
}

/** Remplit le modèle d'une relance à choix multiples : « lundi, mercredi et vendredi ». */
export function fillTemplate(template: string, values: string[]): string {
  const list = values.length > 1 ? `${values.slice(0, -1).join(", ")} et ${values[values.length - 1]}` : (values[0] ?? "");
  return template.replace("{list}", list).replace("{n}", list);
}

const CHANGE_WORDS = /(change|modifi|mets|met\b|passe|ajout|rajout|enlev|retir|baiss|augment|remplac|je veux|je voudrais|j'aimerais|je prefere|arriver a|plus de|moins de|je ne peux|je peux|reduis|diminu|regle|ajuste|corrige|mettre a jour|met a jour)/;

/** Sujet cité sans valeur exploitable : la relance adaptée. */
export function clarify(text: string, s: Pick<AssistantState, "q" | "plan" | "exercises">): AssistantReply | null {
  const t = norm(text);
  const topics: [RegExp, MenuId][] = [
    [/\b(jours?|planning)\b/, "days"],
    [/\b(seances?|fois par semaine|entrainements? par semaine)\b.*\b(nombre|combien|moins|plus)\b|\bnombre de seances?\b/, "sessions"],
    [/\b(duree|temps|minutes?|plus long|plus court)\b/, "duration"],
    [/\b(split|organisation|repartition)\b/, "split"],
    [/\bpoints? forts?\b/, "strong"],
    [/\b(points? faibles?|priorit|muscles?)\b/, "weak"],
    [/\b(intensite|difficulte|niveau)\b/, "level"],
    [/\b(lieu|salle|maison|materiel|machines?)\b/, "place"],
    [/\b(seance en plus|seance supplementaire|cardio)\b/, "extra"],
    [/\bexercices?\b/, "exercises"],
    [/\b(douleur|mal|blessure|gene)\b/, "pain"],
    [/\b(calories?|kcal)\b/, "calories"],
    [/\b(macros?|proteines?|glucides?|lipides?)\b/, "macros"],
    [/\brepas\b/, "meals"],
    [/\b(regime|vegetarien|vegan|halal)\b/, "diet"],
    [/\b(allergi|intoleran)/, "allergies"],
    [/\b(aliments?|nourriture)\b/, "foods"],
    [/\b(budget|cuisine|recettes?)\b/, "budget"],
    [/\b(poids|pese|kilos?)\b/, "weight"],
    [/\b(taille|mesure)\b/, "height"],
    [/\b(objectif|but)\b/, "goal"],
    [/\b(activite|travail|boulot|metier|sedentaire)\b/, "activity"],
    [/\b(sommeil|dors|dormir)\b/, "sleep"],
    [/\bpas\b.*\b(jour|objectif)\b/, "steps"],
    [/\b(coach|ton)\b/, "coach"],
    [/\b(nutrition|alimentation|manger|diete)\b/, "nutrition"],
    [/\b(programme|entrainement|muscu|seances?)\b/, "program"],
    [/\bprofil\b/, "profile"],
  ];
  for (const [re, id] of topics) if (re.test(t)) return openMenu(id, s);
  return null;
}

/** Réponse à une question sur le plan, ou null si ce n'est pas une question reconnue. */
export function answerQuestion(text: string, s: AssistantState): AssistantReply | null {
  const t = norm(text).trim();
  if (/^(aide|menu|help|\?|que (peux|sais)[- ]tu faire|tu (peux|sais) faire quoi|qu'est-ce que tu (peux|sais) faire)/.test(t)) return openMenu("main", s);
  const isQuestion = /\?\s*$/.test(t) || /^(combien|quel|quelle|quels|quelles|c'est quoi|c est quoi|qu'est-ce|qu'est ce|quand|pourquoi|comment|est-ce|montre|affiche|rappelle|donne|resume|dis-moi|dis moi|je fais quoi|on fait quoi|il me reste|j'ai droit|je peux manger|que manger|quoi manger)/.test(t);
  if (!isQuestion) return null;
  // Une question qui contient une demande de changement chiffrée est traitée comme un ajustement.
  if (CHANGE_WORDS.test(t) && /\d/.test(t)) return null;

  const { q, plan, now } = s;
  const n = plan.nutrition;
  const weekday = (now.getDay() + 6) % 7;
  const exName = new Map(s.exercises.map((e) => [e.id, e.name]));

  // Profil
  if (/\b(profil|mes infos|mes informations|mes donnees)\b/.test(t))
    return {
      text: [
        `${q.firstName ? `${q.firstName}, ` : ""}${plan.age} ans, ${q.heightCm} cm, ${q.weightKg.toLocaleString("fr-FR")} kg.`,
        `Objectif : ${GOAL_LABEL[q.goal]} · niveau ${LEVEL_LABEL[q.level]}.`,
        `Entraînement : ${q.daysPerWeek} × ${q.sessionMinutes} min, ${q.location === "gym" ? "en salle" : q.location === "home_equipment" ? "à la maison avec matériel" : "sans matériel"}, ${plan.training.splitName}.`,
        `Nutrition : ${fr(n.calories)} kcal · P ${n.proteinG} g · G ${n.carbsG} g · L ${n.fatG} g · ${q.mealsPerDay} repas${q.diet !== "omnivore" ? ` · régime ${q.diet}` : ""}${q.allergies.length ? ` · sans ${q.allergies.join(", ")}` : ""}.`,
        `Sommeil ${q.sleepHours} h · objectif ${fr(plan.stepsTarget)} pas par jour${q.injuries.length ? ` · zones sensibles : ${q.injuries.length}` : ""}.`,
      ].join("\n"),
      ask: { kind: "choices", choices: [{ label: "Modifier mon profil", menu: "profile" }, { label: "Modifier le programme", menu: "program" }, { label: "Modifier la nutrition", menu: "nutrition" }] },
    };

  // Séance d'un jour
  const dayRef = /\bdemain\b/.test(t) ? (weekday + 1) % 7 : /\b(aujourd'hui|ce soir|ce matin|du jour)\b/.test(t) ? weekday : DAYS_FR.findIndex((d) => new RegExp(`\\b${d}\\b`).test(t));
  if (/\b(seance|entrainement|muscu|sport|je fais quoi|on fait quoi|exercices?|travaille)\b/.test(t) && (dayRef >= 0 || /\b(prochaine|suivante)\b/.test(t))) {
    const tr = plan.training;
    const byId = new Map(tr.days.map((d) => [d.id, d]));
    const flexible = tr.scheduleMode === "flexible";
    let day = dayRef >= 0 && !flexible ? byId.get(tr.weeklySchedule[dayRef] ?? "") : undefined;
    let label = dayRef >= 0 ? (dayRef === weekday ? "aujourd'hui" : dayRef === (weekday + 1) % 7 ? "demain" : DAYS_FR[dayRef]) : "";
    let intro = "";
    if (flexible || dayRef < 0) {
      const rot = (tr.rotation ?? tr.days.filter((d) => !d.extra).map((d) => d.id)).map((id) => byId.get(id)).filter(Boolean);
      day = rot[0];
      intro = flexible ? "Tu es en planning souple : fais la séance suivante de ta rotation, quand tu peux. " : "";
      label = "suivante";
    }
    const extras = tr.days.filter((d) => d.extra?.weekday === dayRef);
    if (!day && !extras.length) {
      let next = -1;
      for (let i = 1; i <= 7 && dayRef >= 0; i++) if (tr.weeklySchedule[(dayRef + i) % 7]) { next = (dayRef + i) % 7; break; }
      const nd = next >= 0 ? byId.get(tr.weeklySchedule[next]!) : undefined;
      return {
        text: `Repos ${label === "suivante" ? "" : label} 💤 Récupère bien (marche, sommeil, protéines).${nd ? ` Prochaine séance : ${DAYS_FR[next]}, ${nd.name}.` : ""}`,
        ask: { kind: "choices", choices: [{ label: "Changer mes jours", menu: "days" }, { label: "Voir le programme", href: "/app/training" }] },
      };
    }
    const lines: string[] = [];
    for (const d of [day, ...extras].filter((x): x is NonNullable<typeof x> => Boolean(x))) {
      lines.push(`${d.name} (~${d.estimatedMinutes} min)${d.extra ? " · en plus" : ""}`);
      d.exercises.forEach((e, i) => lines.push(`${i + 1}. ${exName.get(e.exerciseId) ?? e.exerciseId} : ${e.sets} × ${e.repRange[0]}-${e.repRange[1]}, repos ${Math.round(e.restSec / 30) / 2} min`));
      if (d.conditioning) lines.push(`+ ${d.conditioning}`);
    }
    return {
      text: `${intro}Séance ${label} :\n${lines.join("\n")}`,
      ask: { kind: "choices", choices: [{ label: "Lancer / voir la séance", href: "/app/training" }, { label: "Plus court", menu: "duration" }, { label: "Retirer un exercice", menu: "exercises" }] },
    };
  }

  // Semaine / organisation
  if (/\b(semaine|programme|split|organisation|planning)\b/.test(t)) {
    const tr = plan.training;
    const byId = new Map(tr.days.map((d) => [d.id, d]));
    const week =
      tr.scheduleMode === "flexible"
        ? `Rotation (planning souple) : ${(tr.rotation ?? []).map((id) => byId.get(id)?.name).filter(Boolean).join(" → ")}.`
        : tr.weeklySchedule.map((id, i) => `${DAYS_FR[i].slice(0, 3)} : ${id ? byId.get(id)?.name : "repos"}`).join(" · ");
    const extras = tr.days.filter((d) => d.extra);
    return {
      text: `${tr.splitName}, ${tr.daysPerWeek} séances par semaine.\n${week}${extras.length ? `\nEn plus : ${extras.map((d) => `${d.name}${d.extra?.weekday !== undefined ? ` (${DAYS_FR[d.extra.weekday]})` : ""}`).join(", ")}.` : ""}${tr.rationale[0] ? `\nPourquoi : ${tr.rationale[0]}` : ""}`,
      ask: { kind: "choices", choices: [{ label: "Changer l'organisation", menu: "split" }, { label: "Changer les jours", menu: "days" }, { label: "Voir le programme", href: "/app/training" }] },
    };
  }

  // Ce qu'il reste à manger / idées
  const today = iso(now);
  const eaten = foodLogTotals(s.foodLogs.filter((e) => e.date === today), s.foodsById);
  const rest = { kcal: n.calories - eaten.kcal, protein: n.proteinG - eaten.protein, carbs: n.carbsG - eaten.carbs, fat: n.fatG - eaten.fat };
  const remainingLine = `Aujourd'hui : ${fr(eaten.kcal)} / ${fr(n.calories)} kcal · protéines ${eaten.protein} / ${n.proteinG} g · glucides ${eaten.carbs} / ${n.carbsG} g · lipides ${eaten.fat} / ${n.fatG} g.`;
  if (/\b(reste|manger|repas|diner|dejeuner|petit-dej|collation|idee|recette|quoi manger|que manger|j'ai droit)\b/.test(t) && !/\b(par jour|objectif)\b/.test(t)) {
    const lines = [remainingLine];
    if (rest.kcal <= 50) lines.push("Tu as atteint ton objectif du jour : si tu as faim, privilégie des légumes et une source de protéines maigre.");
    else {
      lines.push(`Il te reste ≈ ${fr(rest.kcal)} kcal, dont ${Math.max(0, Math.round(rest.protein))} g de protéines, ${Math.max(0, Math.round(rest.carbs))} g de glucides et ${Math.max(0, Math.round(rest.fat))} g de lipides.`);
      const guide = dailyFoodGuide(n, q, s.foods, { minKcal: s.minKcal });
      const pick = (g: string) => guide.groups.find((x) => x.group === g)?.foods.find((f) => f.top) ?? guide.groups.find((x) => x.group === g)?.foods[0];
      const p = pick("protein");
      const c = pick("carbs");
      const v = pick("veg");
      const idea: string[] = [];
      const per = (f: Food, k: "protein" | "carbs") => (f[k] > 0 ? f[k] / 100 : 0);
      if (p && rest.protein > 8) idea.push(`${fr(Math.min(250, Math.max(60, Math.round((Math.min(rest.protein, 45) / Math.max(0.05, per(p.food, "protein"))) / 10) * 10)))} g de ${p.food.name.toLowerCase()}`);
      if (c && rest.carbs > 15) idea.push(`${fr(Math.min(150, Math.max(30, Math.round((Math.min(rest.carbs, 80) / Math.max(0.05, per(c.food, "carbs"))) / 10) * 10)))} g de ${c.food.name.toLowerCase()}`);
      if (v) idea.push(`des légumes à volonté (${v.food.name.toLowerCase()}…)`);
      if (idea.length) lines.push(`Idée : ${idea.join(" + ")}.`);
    }
    return { text: lines.join("\n"), ask: { kind: "choices", choices: [{ label: "Noter un repas", menu: "meal" }, { label: "Idées de repas", href: "/app/nutrition?tab=today" }, { label: "Ma liste du jour", href: "/app/nutrition?tab=list" }] } };
  }

  // Objectifs nutrition
  if (/\b(calories?|kcal|proteines?|glucides?|lipides?|macros?|eau|boire|nutrition)\b/.test(t)) {
    const why = /\bpourquoi\b/.test(t) ? `\nPourquoi : ${plan.strategy.rationale.slice(0, 2).join(" ")}` : "";
    return {
      text: `Par jour : ${fr(n.calories)} kcal · protéines ${n.proteinG} g · glucides ${n.carbsG} g · lipides ${n.fatG} g · fibres ${n.fiberG} g · eau ≈ ${(n.waterMl / 1000).toLocaleString("fr-FR")} L (${(n.waterMlTrainingDay / 1000).toLocaleString("fr-FR")} L les jours d'entraînement).${n.customMacros ? "\nMacros choisies par toi." : ""}\n${remainingLine}${why}`,
      ask: { kind: "choices", choices: [{ label: "Changer les calories", menu: "calories" }, { label: "Changer les macros", menu: "macros" }, { label: "Il me reste combien ?", send: "il me reste combien à manger aujourd'hui ?" }] },
    };
  }

  // Objectif et délai
  if (/\b(objectif|quand|delai|combien de temps|resultats?|atteindre|atteins)\b/.test(t)) {
    const tl = plan.timeline;
    const [a, b] = tl.totalWeeks;
    const feas = tl.feasibility === "realistic" ? "réaliste" : tl.feasibility === "ambitious" ? "ambitieux" : "à long terme";
    return {
      text: `Objectif : ${GOAL_LABEL[q.goal]}. Estimation prudente : ${a === b ? a : `${a} à ${b}`} semaines (${feas}), si tu restes régulier. ${tl.notes[0] ?? ""}\nCe n'est pas une garantie : sommeil, régularité et génétique changent beaucoup le rythme.`,
      ask: { kind: "choices", choices: [{ label: "Changer d'objectif", menu: "goal" }, { label: "Voir mon plan", href: "/app/plan" }] },
    };
  }

  // Pas, sommeil
  if (/\b(pas|marcher|marche)\b/.test(t)) return { text: `Objectif : ${fr(plan.stepsTarget)} pas par jour.`, ask: { kind: "choices", choices: [{ label: "Changer l'objectif de pas", menu: "steps" }] } };
  if (/\b(sommeil|dormir|dors)\b/.test(t)) return { text: `Sommeil enregistré : ${q.sleepHours} h. Vise 7 à 9 h : c'est là que les muscles récupèrent.`, ask: { kind: "choices", choices: [{ label: "Mettre à jour", menu: "sleep" }] } };
  return null;
}
