"use client";

// Définition déclarative des écrans du questionnaire : une question par écran,
// conditions d'affichage, validation et passage automatique pour les choix uniques.

import {
  Armchair,
  Baby,
  Bike,
  Building2,
  CalendarClock,
  Clock,
  Dumbbell,
  Flame,
  Footprints,
  HardHat,
  Heart,
  Home,
  Moon,
  Mountain,
  PersonStanding,
  Repeat,
  Shuffle,
  Sparkles,
  Sun,
  Timer,
  TrendingDown,
  TrendingUp,
  Trophy,
  Utensils,
  Wallet,
  Zap,
} from "lucide-react";
import type { Questionnaire } from "@/lib/types";
import { ALLERGEN_LABEL, DIET_LABEL, GOAL_LABEL, INJURY_LABEL, LEVEL_LABEL, LOCATION_LABEL, MEDICAL_LABEL } from "@/lib/labels";
import type { Opt } from "./fields";

export type Draft = Partial<Questionnaire>;

export type ScreenKind =
  | { type: "text"; field: "firstName"; placeholder: string }
  | { type: "date"; field: "birthDate" }
  | { type: "number"; field: "heightCm" | "weightKg"; min: number; max: number; step: number; unit: string; placeholder: string }
  | { type: "slider"; field: "sleepHours"; min: number; max: number; step: number; unit: string }
  | { type: "choice"; field: keyof Questionnaire; options: (d: Draft) => Opt<string | number>[]; columns?: 1 | 2 | 3 }
  | { type: "multi"; field: "allergies" | "motivations" | "injuries" | "medical" | "priorityMuscles" | "maintainMuscles"; options: (d: Draft) => Opt<string>[]; noneLabel?: string }
  | { type: "currentBody" }
  | { type: "targetBody" }
  | { type: "measurements" }
  | { type: "dislikes" }
  | { type: "weekdays" }
  | { type: "notes" }
  | { type: "consent" };

export interface Screen {
  id: string;
  section: string;
  title: (d: Draft) => string;
  subtitle?: string;
  kind: ScreenKind;
  optional?: boolean;
  when?: (d: Draft) => boolean;
}

export const SECTIONS = ["Profil", "Physique actuel", "Objectif", "Expérience", "Mode de vie", "Alimentation", "Motivation", "Sécurité"];

const yes = (d: Draft) => d.firstName ? `, ${d.firstName}` : "";

const MUSCLE_GROUP_OPTIONS: Opt<string>[] = [
  { value: "chest", label: "Pectoraux" },
  { value: "back", label: "Dos" },
  { value: "shoulders", label: "Épaules" },
  { value: "arms", label: "Bras" },
  { value: "legs", label: "Jambes" },
  { value: "glutes", label: "Fessiers" },
  { value: "abs", label: "Abdos" },
];

export const SCREENS: Screen[] = [
  // 1 — Profil
  { id: "firstName", section: "Profil", title: () => "Comment veux-tu qu'on t'appelle ?", subtitle: "Prénom ou pseudo, c'est toi qui choisis.", kind: { type: "text", field: "firstName", placeholder: "Ex. Alex" } },
  { id: "birthDate", section: "Profil", title: (d) => `Ta date de naissance${yes(d)} ?`, subtitle: "L'âge entre dans le calcul du métabolisme de base.", kind: { type: "date", field: "birthDate" } },
  {
    id: "sex", section: "Profil", title: () => "Ton sexe physiologique", subtitle: "Utilisé uniquement par les formules métaboliques et les repères visuels.",
    kind: { type: "choice", field: "sex", options: () => [
      { value: "male", label: "Homme", icon: <PersonStanding /> },
      { value: "female", label: "Femme", icon: <PersonStanding /> },
    ] },
  },
  { id: "heightCm", section: "Profil", title: () => "Ta taille", kind: { type: "number", field: "heightCm", min: 120, max: 230, step: 1, unit: "cm", placeholder: "170" } },
  { id: "weightKg", section: "Profil", title: () => "Ton poids actuel", subtitle: "Une valeur approximative suffit, tu l'affineras ensuite.", kind: { type: "number", field: "weightKg", min: 35, max: 300, step: 0.5, unit: "kg", placeholder: "70" } },

  // 2 — Physique actuel
  { id: "currentBody", section: "Physique actuel", title: () => "Quelle silhouette te ressemble le plus aujourd'hui ?", subtitle: "Un repère visuel, pas une mesure. Choisis la plus proche ou « Je ne sais pas ».", kind: { type: "currentBody" } },
  { id: "measurements", section: "Physique actuel", title: () => "Des mesures plus précises ? (facultatif)", subtitle: "Elles améliorent l'estimation, mais tu peux passer cette étape.", kind: { type: "measurements" }, optional: true },

  // 3 — Objectif
  { id: "targetBody", section: "Objectif", title: () => "Quel physique vises-tu ?", subtitle: "Tu pourras le modifier à tout moment.", kind: { type: "targetBody" } },
  {
    id: "goal", section: "Objectif", title: () => "Ta priorité pour les prochains mois", subtitle: "Le moteur vérifiera la stratégie la plus adaptée à ton profil.",
    kind: { type: "choice", field: "goal", options: () => [
      { value: "fat_loss", label: GOAL_LABEL.fat_loss, hint: "Affiner la silhouette", icon: <TrendingDown /> },
      { value: "muscle_gain", label: GOAL_LABEL.muscle_gain, hint: "Construire du muscle", icon: <TrendingUp /> },
      { value: "recomposition", label: GOAL_LABEL.recomposition, hint: "Perdre du gras et gagner du muscle", icon: <Repeat /> },
      { value: "strength", label: GOAL_LABEL.strength, hint: "Soulever plus lourd", icon: <Dumbbell /> },
      { value: "endurance", label: GOAL_LABEL.endurance, hint: "Cardio et condition physique", icon: <Bike /> },
    ] },
  },

  // 4 — Expérience
  {
    id: "level", section: "Expérience", title: () => "Ton niveau en musculation",
    kind: { type: "choice", field: "level", columns: 1, options: () => [
      { value: "beginner", label: LEVEL_LABEL.beginner, hint: "Je découvre ou je reprends après une longue pause", icon: <Sparkles /> },
      { value: "intermediate", label: LEVEL_LABEL.intermediate, hint: "Je connais les mouvements de base et je m'entraîne régulièrement", icon: <Zap /> },
      { value: "advanced", label: LEVEL_LABEL.advanced, hint: "Plusieurs années de pratique structurée, progression lente", icon: <Trophy /> },
    ] },
  },
  {
    id: "trainingYears", section: "Expérience", title: () => "Depuis combien de temps t'entraînes-tu régulièrement ?",
    kind: { type: "choice", field: "trainingYears", columns: 1, options: (d) => {
      const all: Opt<string>[] = [
        { value: "none", label: "Jamais ou presque" },
        { value: "lt1", label: "Moins d'un an" },
        { value: "1to3", label: "1 à 3 ans" },
        { value: "3to5", label: "3 à 5 ans" },
        { value: "gt5", label: "Plus de 5 ans" },
      ];
      if (d.level === "beginner") return all.slice(0, 3);
      if (d.level === "advanced") return all.slice(2);
      return all.slice(1);
    } },
  },
  {
    id: "daysPerWeek", section: "Expérience", title: () => "Combien de séances par semaine, de façon réaliste ?", subtitle: "Mieux vaut 3 séances tenues que 5 abandonnées.",
    kind: { type: "choice", field: "daysPerWeek", columns: 3, options: () => [2, 3, 4, 5, 6].map((n) => ({ value: n, label: `${n} jours`, icon: <CalendarClock /> })) },
  },
  {
    id: "sessionMinutes", section: "Expérience", title: () => "Combien de temps par séance ?",
    kind: { type: "choice", field: "sessionMinutes", columns: 2, options: () => [30, 45, 60, 90].map((n) => ({ value: n, label: `${n} minutes`, icon: <Timer /> })) },
  },
  {
    id: "location", section: "Expérience", title: () => "Où t'entraînes-tu ?",
    kind: { type: "choice", field: "location", columns: 1, options: () => [
      { value: "gym", label: LOCATION_LABEL.gym, hint: "Barres, machines, poulies, haltères", icon: <Building2 /> },
      { value: "home_equipment", label: LOCATION_LABEL.home_equipment, hint: "Haltères, élastiques, banc ou barre de traction", icon: <Home /> },
      { value: "home_bodyweight", label: LOCATION_LABEL.home_bodyweight, hint: "Uniquement le poids du corps", icon: <PersonStanding /> },
    ] },
  },
  {
    id: "equipmentPref", section: "Expérience", title: () => "En salle, tu préfères…", subtitle: "Toutes les machines classiques d'une grande salle sont prises en compte (tirages, presses, Smith, poulies…).",
    when: (d) => d.location === "gym",
    kind: { type: "choice", field: "equipmentPref", columns: 1, options: () => [
      { value: "machines", label: "Les machines guidées et poulies", hint: "Tirage vertical/horizontal, développé guidé, presse… rassurant et simple à charger seul", icon: <Building2 /> },
      { value: "free", label: "Les poids libres", hint: "Barres et haltères en priorité", icon: <Dumbbell /> },
      { value: "mixed", label: "Un mélange des deux", hint: "Le meilleur exercice selon le muscle", icon: <Shuffle /> },
    ] },
  },
  {
    id: "priorityMuscles", section: "Expérience", title: () => "As-tu des points faibles à rattraper ?", subtitle: "Facultatif. Ces muscles recevront plus de séries et plus de fréquence.",
    when: (d) => d.level !== "beginner" && d.goal !== "endurance",
    kind: { type: "multi", field: "priorityMuscles", noneLabel: "Aucun", options: () => MUSCLE_GROUP_OPTIONS },
    optional: true,
  },
  {
    id: "maintainMuscles", section: "Expérience", title: () => "Et des points forts ?", subtitle: "Facultatif. Volume d'entretien : pas de 2e séance dédiée, le temps gagné va à tes points faibles.",
    when: (d) => d.level !== "beginner" && d.goal !== "endurance",
    kind: { type: "multi", field: "maintainMuscles", noneLabel: "Aucun", options: (d) => MUSCLE_GROUP_OPTIONS.filter((o) => !(d.priorityMuscles ?? []).includes(o.value as never)) },
    optional: true,
  },

  // 5 — Mode de vie
  {
    id: "dailyActivity", section: "Mode de vie", title: () => "En dehors du sport, ta journée type est…",
    kind: { type: "choice", field: "dailyActivity", columns: 1, options: () => [
      { value: "very_sedentary", label: "Très sédentaire", hint: "Presque toujours assis(e), peu de déplacements", icon: <Armchair /> },
      { value: "low", label: "Peu active", hint: "Quelques déplacements à pied", icon: <Footprints /> },
      { value: "moderate", label: "Modérément active", hint: "Souvent debout ou en mouvement", icon: <PersonStanding /> },
      { value: "very_active", label: "Très active", hint: "En mouvement la majeure partie de la journée", icon: <Flame /> },
    ] },
  },
  {
    id: "steps", section: "Mode de vie", title: () => "Combien de pas par jour, à peu près ?", subtitle: "Regarde ton téléphone ou ta montre si tu as un doute.",
    kind: { type: "choice", field: "steps", columns: 2, options: () => [
      { value: "lt5k", label: "Moins de 5 000" },
      { value: "5to8k", label: "5 000 à 8 000" },
      { value: "8to12k", label: "8 000 à 12 000" },
      { value: "gt12k", label: "Plus de 12 000" },
    ].map((o) => ({ ...o, icon: <Footprints /> })) },
  },
  {
    id: "jobType", section: "Mode de vie", title: () => "Ton activité professionnelle",
    kind: { type: "choice", field: "jobType", columns: 1, options: () => [
      { value: "sedentary", label: "Plutôt assise", hint: "Bureau, télétravail, conduite", icon: <Armchair /> },
      { value: "standing", label: "Debout", hint: "Commerce, enseignement, soins", icon: <PersonStanding /> },
      { value: "physical", label: "Physique", hint: "Chantier, manutention, livraison", icon: <HardHat /> },
    ] },
  },
  { id: "sleepHours", section: "Mode de vie", title: () => "Combien d'heures dors-tu en moyenne ?", subtitle: "Le sommeil influence la récupération et l'appétit.", kind: { type: "slider", field: "sleepHours", min: 4, max: 10, step: 0.5, unit: "h" } },
  {
    id: "schedule", section: "Mode de vie", title: () => "Tes horaires",
    kind: { type: "choice", field: "schedule", columns: 2, options: () => [
      { value: "regular", label: "Réguliers", hint: "Journée classique", icon: <Sun /> },
      { value: "early", label: "Matinaux", hint: "Lever très tôt", icon: <Clock /> },
      { value: "shift", label: "En équipes", hint: "Horaires qui tournent", icon: <Shuffle /> },
      { value: "night", label: "De nuit", icon: <Moon /> },
      { value: "irregular", label: "Irréguliers", hint: "Ça change tout le temps", icon: <CalendarClock /> },
    ] },
  },

  // 6 — Alimentation
  {
    id: "mealsPerDay", section: "Alimentation", title: () => "Combien de repas par jour te conviennent ?",
    kind: { type: "choice", field: "mealsPerDay", columns: 2, options: () => [2, 3, 4, 5].map((n) => ({ value: n, label: `${n} repas`, hint: n >= 4 ? "Avec collation(s)" : undefined, icon: <Utensils /> })) },
  },
  {
    id: "diet", section: "Alimentation", title: () => "Ton régime alimentaire",
    kind: { type: "choice", field: "diet", columns: 2, options: () => (Object.keys(DIET_LABEL) as (keyof typeof DIET_LABEL)[]).map((k) => ({ value: k, label: DIET_LABEL[k] })) },
  },
  {
    id: "allergies", section: "Alimentation", title: () => "Des allergies ou intolérances ?", subtitle: "Les aliments concernés seront exclus des menus.",
    kind: { type: "multi", field: "allergies", noneLabel: "Aucune", options: () => (Object.keys(ALLERGEN_LABEL) as (keyof typeof ALLERGEN_LABEL)[]).map((k) => ({ value: k, label: ALLERGEN_LABEL[k] })) },
  },
  { id: "dislikes", section: "Alimentation", title: () => "Des aliments que tu n'aimes pas ?", subtitle: "Ils seront remplacés par des équivalents nutritionnels.", kind: { type: "dislikes" }, optional: true },
  {
    id: "budget", section: "Alimentation", title: () => "Ton budget courses",
    kind: { type: "choice", field: "budget", columns: 1, options: () => [
      { value: "low", label: "Serré", hint: "Privilégier les aliments les moins chers", icon: <Wallet /> },
      { value: "medium", label: "Moyen", hint: "Bon équilibre prix / variété", icon: <Wallet /> },
      { value: "flexible", label: "Flexible", hint: "Le prix n'est pas un critère", icon: <Wallet /> },
    ] },
  },
  {
    id: "cooking", section: "Alimentation", title: () => "En cuisine, tu préfères…",
    kind: { type: "choice", field: "cooking", options: () => [
      { value: "quick", label: "Rapide", hint: "Moins de 20 minutes", icon: <Timer /> },
      { value: "elaborate", label: "Élaboré", hint: "J'aime cuisiner", icon: <Utensils /> },
    ] },
  },
  {
    id: "variety", section: "Alimentation", title: () => "Et pour les menus ?",
    kind: { type: "choice", field: "variety", options: () => [
      { value: "repeat", label: "Répéter les mêmes repas", hint: "Simple, rapide à préparer", icon: <Repeat /> },
      { value: "vary", label: "Varier souvent", hint: "Des recettes différentes chaque jour", icon: <Shuffle /> },
    ] },
  },

  // 7 — Motivation
  {
    id: "motivations", section: "Motivation", title: () => "Pourquoi veux-tu changer ?", subtitle: "Plusieurs réponses possibles.",
    kind: { type: "multi", field: "motivations", options: () => [
      { value: "health", label: "Ma santé" },
      { value: "confidence", label: "Confiance en moi" },
      { value: "appearance", label: "Mon apparence" },
      { value: "energy", label: "Plus d'énergie" },
      { value: "performance", label: "Performance sportive" },
      { value: "event", label: "Un événement à venir" },
      { value: "mental", label: "Mon moral" },
    ] },
  },
  {
    id: "obstacle", section: "Motivation", title: () => "Ton principal obstacle jusqu'ici ?",
    kind: { type: "choice", field: "obstacle", columns: 2, options: () => [
      { value: "time", label: "Le manque de temps", icon: <Clock /> },
      { value: "motivation", label: "La motivation qui retombe", icon: <TrendingDown /> },
      { value: "knowledge", label: "Ne pas savoir quoi faire", icon: <Sparkles /> },
      { value: "food", label: "L'alimentation", icon: <Utensils /> },
      { value: "results", label: "Pas de résultats visibles", icon: <Mountain /> },
      { value: "injury", label: "Douleurs ou blessures", icon: <Heart /> },
    ] },
  },
  {
    id: "demotivator", section: "Motivation", title: () => "Qu'est-ce qui te démotive le plus ?",
    kind: { type: "choice", field: "demotivator", columns: 2, options: () => [
      { value: "plateau", label: "Stagner sur la balance" },
      { value: "boredom", label: "La routine, l'ennui" },
      { value: "strict", label: "Des règles trop strictes" },
      { value: "fatigue", label: "La fatigue" },
      { value: "comparison", label: "Me comparer aux autres" },
      { value: "missed", label: "Rater une séance" },
    ] },
  },
  {
    id: "coachTone", section: "Motivation", title: () => "Quel style de coach te convient ?",
    kind: { type: "choice", field: "coachTone", options: () => [
      { value: "encouraging", label: "Encourageant", hint: "Bienveillant, positif", icon: <Heart /> },
      { value: "demanding", label: "Exigeant", hint: "Direct, orienté résultats", icon: <Flame /> },
    ] },
  },
  {
    id: "structure", section: "Motivation", title: () => "Tu fonctionnes plutôt…",
    kind: { type: "choice", field: "structure", options: () => [
      { value: "structured", label: "Avec un cadre précis", hint: "Mêmes jours d'entraînement chaque semaine", icon: <CalendarClock /> },
      { value: "flexible", label: "Avec de la souplesse", hint: "Mes jours changent d'une semaine à l'autre : je fais la séance suivante quand je peux", icon: <Shuffle /> },
    ] },
  },
  {
    id: "trainingDays", section: "Motivation", title: (d) => `Quels jours t'entraînes-tu ? (${d.daysPerWeek ?? "?"} jours)`, subtitle: "Modifiable à tout moment depuis l'onglet Entraînement.",
    when: (d) => d.structure === "structured",
    kind: { type: "weekdays" }, optional: true,
  },
  {
    id: "reminders", section: "Motivation", title: () => "Veux-tu des rappels ?", subtitle: "Notifications de séance et de pesée. Modifiable à tout moment.",
    kind: { type: "choice", field: "reminders", options: () => [
      { value: "yes", label: "Oui, volontiers" },
      { value: "no", label: "Non merci" },
    ] },
  },

  // 8 — Sécurité
  {
    id: "injuries", section: "Sécurité", title: () => "As-tu des douleurs ou blessures actuelles ?", subtitle: "Les exercices à risque pour ces zones seront évités.",
    kind: { type: "multi", field: "injuries", noneLabel: "Aucune", options: () => (Object.keys(INJURY_LABEL) as (keyof typeof INJURY_LABEL)[]).map((k) => ({ value: k, label: INJURY_LABEL[k] })) },
  },
  {
    id: "medical", section: "Sécurité", title: () => "Une situation de santé à prendre en compte ?", subtitle: "Ces informations rendent le plan plus prudent. Elles ne servent jamais à poser un diagnostic.",
    kind: { type: "multi", field: "medical", noneLabel: "Aucune", options: (d) =>
      (Object.keys(MEDICAL_LABEL) as (keyof typeof MEDICAL_LABEL)[])
        .filter((k) => k !== "pregnancy" || d.sex === "female")
        .map((k) => ({ value: k, label: MEDICAL_LABEL[k], icon: k === "pregnancy" ? <Baby /> : undefined })) },
  },
  { id: "extraNotes", section: "Sécurité", title: () => "Autre chose à savoir ?", subtitle: "Facultatif. Contraintes d'horaires, machines indisponibles, préférences… Ces infos sont prises en compte par l'ajustement IA.", kind: { type: "notes" }, optional: true },
  { id: "consent", section: "Sécurité", title: () => "Dernière étape : ton accord", kind: { type: "consent" } },
];

/** Valeur de `reminders` stockée en booléen mais affichée en oui/non. */
export function readField(d: Draft, field: keyof Questionnaire): string | number | undefined {
  const v = d[field];
  if (field === "reminders") return v === undefined ? undefined : v ? "yes" : "no";
  return v as string | number | undefined;
}

export function writeField(d: Draft, field: keyof Questionnaire, v: string | number): Draft {
  if (field === "reminders") return { ...d, reminders: v === "yes" };
  return { ...d, [field]: v };
}
