import type {
  CardioIntensity,
  Equipment,
  EquipmentPref,
  Exercise,
  ExtraSession,
  Goal,
  InjuryArea,
  Level,
  MovementPattern,
  Muscle,
  MuscleGroup,
  PrescribedExercise,
  Questionnaire,
  TrainingLocation,
  TrainingProgram,
  WorkoutDay,
} from "@/lib/types";
import type { EngineConfig } from "./config";
import { CARDIO_FR, INTENSITY_FR, weekMondayISO } from "./energy";

type Role = PrescribedExercise["role"];
interface Slot {
  id: string;
  pattern: MovementPattern;
  role: Role;
  /** Créneau ajouté pour un point faible ou les abdos : protégé lors de l'ajustement au temps. */
  priority?: boolean;
}
interface DayTemplate {
  key: string;
  name: string;
  focus: string;
  slots: Slot[];
  conditioning?: boolean;
  /** Groupes musculaires travaillés par la séance. */
  groups: MuscleGroup[];
  /** Groupes qui définissent la séance (une séance « jambes » = legs). */
  major: MuscleGroup[];
}

const s = (id: string, pattern: MovementPattern, role: Role, priority?: boolean): Slot => ({ id, pattern, role, priority });
const UPPER: MuscleGroup[] = ["chest", "back", "shoulders", "arms"];
const ALL: MuscleGroup[] = ["chest", "back", "shoulders", "arms", "legs", "glutes", "abs"];

const T: Record<string, DayTemplate> = {
  FB_A: { key: "FB_A", name: "Full Body A", focus: "Corps entier — dominante squat et poussée", groups: ALL, major: [], slots: [s("a1", "squat", "main"), s("a2", "horizontal_push", "main"), s("a3", "horizontal_pull", "secondary"), s("a4", "hinge", "secondary"), s("a5", "side_delt", "accessory"), s("a6", "core", "accessory"), s("a7", "biceps", "accessory"), s("a8", "calves", "accessory")] },
  FB_B: { key: "FB_B", name: "Full Body B", focus: "Corps entier — dominante charnière et tirage", groups: ALL, major: [], slots: [s("b1", "hinge", "main"), s("b2", "vertical_pull", "main"), s("b3", "horizontal_push", "secondary"), s("b4", "lunge", "secondary"), s("b5", "rear_delt", "accessory"), s("b6", "triceps", "accessory"), s("b7", "core", "accessory"), s("b8", "hamstring_iso", "accessory")] },
  FB_C: { key: "FB_C", name: "Full Body C", focus: "Corps entier — épaules, fessiers et bras", groups: ALL, major: [], slots: [s("c1", "squat", "main"), s("c2", "vertical_push", "main"), s("c3", "horizontal_pull", "secondary"), s("c4", "glute", "secondary"), s("c5", "chest_iso", "accessory"), s("c6", "biceps", "accessory"), s("c7", "side_delt", "accessory"), s("c8", "core", "accessory")] },
  UP_A: { key: "UP_A", name: "Haut du corps A", focus: "Pectoraux, dos, épaules, bras", groups: UPPER, major: ["chest", "back"], slots: [s("ua1", "horizontal_push", "main"), s("ua2", "horizontal_pull", "main"), s("ua3", "vertical_push", "secondary"), s("ua4", "vertical_pull", "secondary"), s("ua5", "side_delt", "accessory"), s("ua6", "biceps", "accessory"), s("ua7", "triceps", "accessory"), s("ua8", "rear_delt", "accessory")] },
  LO_A: { key: "LO_A", name: "Bas du corps A", focus: "Quadriceps, fessiers, ischios", groups: ["legs", "glutes", "abs"], major: ["legs"], slots: [s("la1", "squat", "main"), s("la2", "hinge", "secondary"), s("la3", "lunge", "secondary"), s("la4", "hamstring_iso", "accessory"), s("la5", "quad_iso", "accessory"), s("la6", "calves", "accessory"), s("la7", "core", "accessory"), s("la8", "glute", "accessory")] },
  UP_B: { key: "UP_B", name: "Haut du corps B", focus: "Dos, pectoraux, épaules, bras", groups: UPPER, major: ["chest", "back"], slots: [s("ub1", "vertical_pull", "main"), s("ub2", "horizontal_push", "main"), s("ub3", "horizontal_pull", "secondary"), s("ub4", "chest_iso", "accessory"), s("ub5", "side_delt", "accessory"), s("ub6", "triceps", "accessory"), s("ub7", "biceps", "accessory"), s("ub8", "rear_delt", "accessory")] },
  LO_B: { key: "LO_B", name: "Bas du corps B", focus: "Ischios, fessiers, quadriceps", groups: ["legs", "glutes", "abs"], major: ["legs"], slots: [s("lb1", "hinge", "main"), s("lb2", "squat", "secondary"), s("lb3", "glute", "secondary"), s("lb4", "lunge", "accessory"), s("lb5", "hamstring_iso", "accessory"), s("lb6", "calves", "accessory"), s("lb7", "core", "accessory"), s("lb8", "quad_iso", "accessory")] },
  PUSH: { key: "PUSH", name: "Push", focus: "Pectoraux, épaules, triceps", groups: ["chest", "shoulders", "arms"], major: ["chest"], slots: [s("pu1", "horizontal_push", "main"), s("pu2", "vertical_push", "secondary"), s("pu3", "horizontal_push", "secondary"), s("pu4", "side_delt", "accessory"), s("pu5", "chest_iso", "accessory"), s("pu6", "triceps", "accessory"), s("pu7", "side_delt", "accessory"), s("pu8", "triceps", "accessory")] },
  PULL: { key: "PULL", name: "Pull", focus: "Dos, arrière d'épaules, biceps", groups: ["back", "shoulders", "arms"], major: ["back"], slots: [s("pl1", "vertical_pull", "main"), s("pl2", "horizontal_pull", "main"), s("pl3", "horizontal_pull", "secondary"), s("pl4", "rear_delt", "accessory"), s("pl5", "biceps", "accessory"), s("pl6", "vertical_pull", "accessory"), s("pl7", "biceps", "accessory"), s("pl8", "core", "accessory")] },
  LEGS: { key: "LEGS", name: "Jambes", focus: "Jambes complètes et gainage", groups: ["legs", "glutes", "abs"], major: ["legs"], slots: [s("lg1", "squat", "main"), s("lg2", "hinge", "secondary"), s("lg3", "lunge", "secondary"), s("lg4", "quad_iso", "accessory"), s("lg5", "hamstring_iso", "accessory"), s("lg6", "calves", "accessory"), s("lg7", "glute", "accessory"), s("lg8", "core", "accessory")] },
  CHEST_BACK: { key: "CHEST_BACK", name: "Pectoraux & Dos", focus: "Pectoraux et dos (antagonistes)", groups: ["chest", "back"], major: ["chest", "back"], slots: [s("cb1", "horizontal_push", "main"), s("cb2", "horizontal_pull", "main"), s("cb3", "horizontal_push", "secondary"), s("cb4", "vertical_pull", "secondary"), s("cb5", "chest_iso", "accessory"), s("cb6", "horizontal_pull", "accessory"), s("cb7", "vertical_pull", "accessory"), s("cb8", "core", "accessory")] },
  SHOULDERS_ARMS: { key: "SHOULDERS_ARMS", name: "Épaules & Bras", focus: "Épaules, biceps, triceps", groups: ["shoulders", "arms"], major: ["shoulders", "arms"], slots: [s("sa1", "vertical_push", "main"), s("sa2", "side_delt", "secondary"), s("sa3", "biceps", "secondary"), s("sa4", "triceps", "secondary"), s("sa5", "rear_delt", "accessory"), s("sa6", "biceps", "accessory"), s("sa7", "triceps", "accessory"), s("sa8", "side_delt", "accessory")] },
  CHEST_BI: { key: "CHEST_BI", name: "Pectoraux & Biceps", focus: "Pectoraux (développés + isolation) puis biceps", groups: ["chest", "arms"], major: ["chest"], slots: [s("cx1", "horizontal_push", "main"), s("cx2", "horizontal_push", "secondary"), s("cx3", "chest_iso", "secondary"), s("cx4", "biceps", "secondary"), s("cx5", "chest_iso", "accessory"), s("cx6", "biceps", "accessory"), s("cx7", "horizontal_push", "accessory"), s("cx8", "biceps", "accessory")] },
  BACK_TRI: { key: "BACK_TRI", name: "Dos & Triceps", focus: "Dos (largeur + épaisseur) puis triceps", groups: ["back", "arms"], major: ["back"], slots: [s("bt1", "vertical_pull", "main"), s("bt2", "horizontal_pull", "main"), s("bt3", "horizontal_pull", "secondary"), s("bt4", "triceps", "secondary"), s("bt5", "vertical_pull", "accessory"), s("bt6", "triceps", "accessory"), s("bt7", "rear_delt", "accessory"), s("bt8", "triceps", "accessory")] },
  SHOULDERS: { key: "SHOULDERS", name: "Épaules", focus: "Épaules complètes (avant, côté, arrière)", groups: ["shoulders", "abs"], major: ["shoulders"], slots: [s("sh1", "vertical_push", "main"), s("sh2", "side_delt", "secondary"), s("sh3", "rear_delt", "secondary"), s("sh4", "vertical_push", "accessory"), s("sh5", "side_delt", "accessory"), s("sh6", "rear_delt", "accessory"), s("sh7", "core", "accessory"), s("sh8", "core", "accessory")] },
  CHEST: { key: "CHEST", name: "Pectoraux", focus: "Pectoraux : haut, milieu, isolation", groups: ["chest", "arms"], major: ["chest"], slots: [s("ch1", "horizontal_push", "main"), s("ch2", "horizontal_push", "secondary"), s("ch3", "horizontal_push", "secondary"), s("ch4", "chest_iso", "accessory"), s("ch5", "chest_iso", "accessory"), s("ch6", "triceps", "accessory"), s("ch7", "core", "accessory")] },
  BACK: { key: "BACK", name: "Dos", focus: "Dos : largeur, épaisseur, lombaires", groups: ["back"], major: ["back"], slots: [s("bk1", "vertical_pull", "main"), s("bk2", "horizontal_pull", "main"), s("bk3", "horizontal_pull", "secondary"), s("bk4", "vertical_pull", "secondary"), s("bk5", "rear_delt", "accessory"), s("bk6", "hinge", "accessory"), s("bk7", "biceps", "accessory"), s("bk8", "core", "accessory")] },
  ARMS: { key: "ARMS", name: "Bras", focus: "Biceps, triceps, avant-bras", groups: ["arms", "abs"], major: ["arms"], slots: [s("ar1", "triceps", "secondary"), s("ar2", "biceps", "secondary"), s("ar3", "triceps", "secondary"), s("ar4", "biceps", "secondary"), s("ar5", "triceps", "accessory"), s("ar6", "biceps", "accessory"), s("ar7", "core", "accessory")] },
  COND_Z2: { key: "COND_Z2", name: "Cardio zone 2", focus: "Endurance fondamentale", conditioning: true, groups: ["abs"], major: [], slots: [s("z1", "conditioning", "main"), s("z2", "core", "accessory"), s("z3", "core", "accessory")] },
  COND_INT: { key: "COND_INT", name: "Intervalles", focus: "Capacité cardio et puissance", conditioning: true, groups: ["abs"], major: [], slots: [s("i1", "conditioning", "main"), s("i2", "power", "secondary"), s("i3", "core", "accessory")] },
};

/* ------------------------------ Groupes musculaires ------------------------------ */

export const MUSCLE_GROUPS: MuscleGroup[] = ["chest", "back", "shoulders", "arms", "legs", "glutes", "abs"];
export const MUSCLE_GROUP_FR: Record<MuscleGroup, string> = { chest: "pectoraux", back: "dos", shoulders: "épaules", arms: "bras", legs: "jambes", glutes: "fessiers", abs: "abdos" };
export const GROUP_MUSCLES: Record<MuscleGroup, Muscle[]> = {
  chest: ["chest"],
  back: ["lats", "upper_back"],
  shoulders: ["front_delts", "side_delts", "rear_delts"],
  arms: ["biceps", "triceps"],
  legs: ["quads", "hamstrings", "calves"],
  glutes: ["glutes"],
  abs: ["abs", "obliques"],
};
const PATTERN_GROUP: Partial<Record<MovementPattern, MuscleGroup>> = {
  horizontal_push: "chest",
  chest_iso: "chest",
  vertical_pull: "back",
  horizontal_pull: "back",
  vertical_push: "shoulders",
  side_delt: "shoulders",
  rear_delt: "shoulders",
  biceps: "arms",
  triceps: "arms",
  squat: "legs",
  lunge: "legs",
  quad_iso: "legs",
  hamstring_iso: "legs",
  calves: "legs",
  hinge: "legs",
  glute: "glutes",
  core: "abs",
};
/** Créneaux d'un groupe, du plus important au complément. */
const GROUP_SLOTS: Record<MuscleGroup, [MovementPattern, Role][]> = {
  chest: [["horizontal_push", "main"], ["horizontal_push", "secondary"], ["chest_iso", "accessory"]],
  back: [["vertical_pull", "main"], ["horizontal_pull", "secondary"], ["horizontal_pull", "accessory"]],
  shoulders: [["vertical_push", "main"], ["side_delt", "secondary"], ["rear_delt", "accessory"]],
  arms: [["biceps", "secondary"], ["triceps", "secondary"], ["biceps", "accessory"]],
  legs: [["squat", "main"], ["hamstring_iso", "secondary"], ["quad_iso", "accessory"]],
  glutes: [["glute", "main"], ["hinge", "secondary"], ["lunge", "accessory"]],
  abs: [["core", "accessory"], ["core", "accessory"]],
};

const cleanGroups = (g?: MuscleGroup[]) => Array.from(new Set((g ?? []).filter((x) => MUSCLE_GROUPS.includes(x))));
/** Groupe musculaire principal d'un exercice (d'après son schéma de mouvement). */
export const exerciseGroup = (e: Pick<Exercise, "pattern">): MuscleGroup | undefined => PATTERN_GROUP[e.pattern];

export const groupList = (g: MuscleGroup[]) => {
  const names = g.map((x) => MUSCLE_GROUP_FR[x]);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}` : (names[0] ?? "");
};
const capital = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** Séance dédiée aux points faibles (ex. « Dos & Pectoraux »). */
/** Séance de rappel courte sur 1 à 3 groupes (en plus du programme). */
function boosterTemplate(key: string, groups: MuscleGroup[]): DayTemplate {
  const tpl = priorityTemplate(groups);
  const gs = groups.filter((g) => g !== "abs").slice(0, 3);
  const title = gs.length ? gs.map((g) => capital(MUSCLE_GROUP_FR[g])).join(" & ") : "Abdos";
  const slots = gs.length ? tpl.slots : [s("xa1", "core", "secondary"), s("xa2", "core", "accessory"), s("xa3", "core", "accessory")];
  return { ...tpl, key, name: `Rappel : ${title}`, focus: `Séance courte en plus pour ${gs.length ? groupList(gs) : "les abdos"}`, slots: slots.map((sl) => ({ ...sl, id: `${key}-${sl.id}` })) };
}

const INTENSITY_HINT: Record<CardioIntensity, string> = {
  light: "tu peux parler sans effort",
  moderate: "tu peux parler en phrases courtes",
  hard: "parler devient difficile",
};

/** Séance cardio en plus : une seule « série » dont la durée est en minutes. */
function cardioExtraDay(e: ExtraSession, equipment: string[]): WorkoutDay {
  const type = e.cardio ?? "walk";
  const intensity = e.intensity ?? "moderate";
  const exerciseId = type === "hiit" ? (equipment.includes("cardio_machine") ? "intervals_bike" : "burpee") : type === "rowing" && equipment.includes("cardio_machine") ? "rower_intervals" : "zone2_cardio";
  const key = `COND_X_${e.id}`;
  return {
    id: key,
    name: `Cardio : ${CARDIO_FR[type]}`,
    focus: `${e.minutes} min · intensité ${INTENSITY_FR[intensity]}`,
    exercises: [
      {
        slotId: `${key}-c`,
        exerciseId,
        pattern: "conditioning",
        role: "main",
        sets: 1,
        repRange: [e.minutes, e.minutes],
        rir: 0,
        restSec: 0,
        notes: `${CARDIO_FR[type]} : ${e.minutes} min, intensité ${INTENSITY_FR[intensity]} (${INTENSITY_HINT[intensity]}). Échauffement de 5 min inclus.`,
      },
    ],
    estimatedMinutes: e.minutes,
    conditioning: `${CARDIO_FR[type]} en plus de ton programme`,
    extra: { id: e.id, kind: "cardio", once: e.once, weekday: e.weekday },
  };
}

function priorityTemplate(groups: MuscleGroup[]): DayTemplate {
  const gs = groups.filter((g) => g !== "abs").slice(0, 3);
  const slots: Slot[] = [];
  for (let i = 0; i < 3; i++) gs.forEach((g, gi) => GROUP_SLOTS[g][i] && slots.push(s(`pr${gi}${i}`, GROUP_SLOTS[g][i][0], gs.length > 2 && i === 0 && gi === 2 ? "secondary" : GROUP_SLOTS[g][i][1], true)));
  slots.push(s("pr-core", "core", "accessory"));
  const title = gs.map((g) => capital(MUSCLE_GROUP_FR[g])).join(" & ");
  return { key: "PRIO", name: `${title} (points faibles)`, focus: `Séance de rappel pour tes points faibles : ${groupList(gs)}`, groups: [...gs, "abs"], major: gs, slots };
}

/* ------------------------------ Catalogue des splits ------------------------------ */

export interface SplitCatalogEntry {
  id: string;
  name: string;
  description: string;
  /** Programmes reconnus dont l'organisation s'inspire. */
  inspiration: string;
  /** Fréquence par muscle et compromis, dit honnêtement. */
  note: string;
  minDays: number;
  maxDays: number;
  base: string[];
}

export const SPLIT_CATALOG: SplitCatalogEntry[] = [
  { id: "full_body", name: "Full Body", description: "Tout le corps à chaque séance.", inspiration: "Programmes full body 3 jours (type 5×5 / débutant-intermédiaire).", note: "Chaque muscle 2-3×/semaine : idéal avec peu de séances ou un emploi du temps irrégulier.", minDays: 2, maxDays: 4, base: ["FB_A", "FB_B", "FB_C"] },
  { id: "upper_lower", name: "Haut / Bas", description: "Alterne haut du corps et bas du corps.", inspiration: "Programmes haut/bas force + hypertrophie (type PHUL).", note: "Chaque muscle 2×/semaine : un des meilleurs compromis efficacité / récupération.", minDays: 2, maxDays: 6, base: ["UP_A", "LO_A", "UP_B", "LO_B"] },
  { id: "ppl", name: "Push / Pull / Legs", description: "Poussée (pecs, épaules, triceps) / Tirage (dos, biceps) / Jambes.", inspiration: "Le PPL classique sur 3 ou 6 jours.", note: "6 séances = chaque muscle 2×/semaine ; sur 3 séances, 1×/semaine avec plus de volume par séance.", minDays: 3, maxDays: 6, base: ["PUSH", "PULL", "LEGS"] },
  { id: "ulppl", name: "Haut / Bas + PPL", description: "Haut, Bas, puis Push, Pull, Legs.", inspiration: "Hybride 5 jours très utilisé en hypertrophie (type PHAT simplifié).", note: "Chaque muscle ~2×/semaine avec plus de volume qu'en haut/bas.", minDays: 5, maxDays: 5, base: ["UP_A", "LO_A", "PUSH", "PULL", "LEGS"] },
  { id: "arnold", name: "Arnold split", description: "Pecs & Dos / Épaules & Bras / Jambes.", inspiration: "L'organisation popularisée par les culturistes des années 70.", note: "Supersets antagonistes possibles ; 2×/semaine sur 6 séances.", minDays: 3, maxDays: 6, base: ["CHEST_BACK", "SHOULDERS_ARMS", "LEGS"] },
  { id: "chest_bi_back_tri", name: "Pecs-Biceps / Dos-Triceps / Jambes / Épaules", description: "Chaque gros muscle a sa séance, les bras sont travaillés avec leur antagoniste.", inspiration: "Split 4 jours classique de salle (« pecs-bi / dos-tri »).", note: "Chaque muscle 1×/semaine avec beaucoup de volume par séance ; les séances en plus répètent tes points faibles.", minDays: 4, maxDays: 6, base: ["CHEST_BI", "BACK_TRI", "LEGS", "SHOULDERS"] },
  { id: "bro_split", name: "Un muscle par jour", description: "Pecs / Dos / Épaules / Jambes / Bras.", inspiration: "Le « bro split » 5 jours des salles de musculation.", note: "1×/semaine par muscle : un peu moins optimal en fréquence, compensé par le volume par séance.", minDays: 5, maxDays: 6, base: ["CHEST", "BACK", "SHOULDERS", "LEGS", "ARMS"] },
  { id: "endurance_hybrid", name: "Hybride force-endurance", description: "Renforcement complet alterné avec cardio zone 2 et intervalles.", inspiration: "Programmes hybrides pour sportifs d'endurance.", note: "Pour l'endurance ou la forme générale ; moins de volume de musculation.", minDays: 2, maxDays: 6, base: ["FB_A", "COND_Z2", "FB_B", "COND_INT", "FB_C", "COND_Z2"] },
];
const CATALOG = new Map(SPLIT_CATALOG.map((c) => [c.id, c]));

interface SplitDef {
  id: string;
  /** Identifiant du catalogue (pour le choix dans l'interface). */
  family: string;
  name: string;
  days: string[];
  why: string;
}

/** Recommandation automatique selon jours disponibles, niveau, objectif et physique visé. */
function recommendedSplit(q: Questionnaire): SplitDef {
  const d = q.daysPerWeek;
  const advancedAesthetic = q.level === "advanced" && ["very_muscular", "bodybuilding", "muscular"].includes(q.targetBody);
  if (q.goal === "endurance") {
    const seq = ["FB_A", "COND_Z2", "FB_B", "COND_INT", "FB_C", "COND_Z2"].slice(0, d);
    if (d === 2) seq.splice(0, 2, "FB_A", "FB_B");
    return { id: "endurance_hybrid", family: "endurance_hybrid", name: "Hybride force-endurance", days: seq, why: "Objectif endurance : séances de renforcement complet alternées avec du cardio en zone 2 et des intervalles." };
  }
  if (d === 2) return { id: "full_body", family: "full_body", name: "Full Body", days: ["FB_A", "FB_B"], why: "2 séances : le full body permet de travailler chaque muscle 2 fois par semaine." };
  if (d === 3) return { id: "full_body", family: "full_body", name: "Full Body", days: ["FB_A", "FB_B", "FB_C"], why: "3 séances : full body pour une fréquence élevée par muscle et une récupération simple." };
  if (d === 4) {
    if (q.goal === "strength") return { id: "upper_lower_strength", family: "upper_lower", name: "Upper / Lower force", days: ["UP_A", "LO_A", "UP_B", "LO_B"], why: "Force : 4 séances haut/bas centrées sur les mouvements de base lourds." };
    return { id: "upper_lower", family: "upper_lower", name: "Upper / Lower", days: ["UP_A", "LO_A", "UP_B", "LO_B"], why: "4 séances : haut/bas du corps, chaque muscle 2 fois par semaine avec un volume confortable." };
  }
  if (d === 5) {
    if (q.level === "beginner") return { id: "upper_lower_fb", family: "upper_lower", name: "Upper / Lower + Full Body", days: ["UP_A", "LO_A", "FB_C", "UP_B", "LO_B"], why: "5 séances débutant : haut/bas complété d'un full body pour apprendre les mouvements sans surcharge." };
    return { id: "ulppl", family: "ulppl", name: "Upper / Lower / Push / Pull / Legs", days: ["UP_A", "LO_A", "PUSH", "PULL", "LEGS"], why: "5 séances : combinaison haut/bas et PPL, fréquence ~2× par muscle avec plus de volume." };
  }
  if (q.level === "beginner") return { id: "upper_lower_6", family: "upper_lower", name: "Upper / Lower ×3", days: ["UP_A", "LO_A", "UP_B", "LO_B", "UP_A", "LO_A"], why: "6 séances débutant : haut/bas avec un volume par séance limité pour bien récupérer." };
  if (advancedAesthetic) return { id: "arnold", family: "arnold", name: "Arnold Split", days: ["CHEST_BACK", "SHOULDERS_ARMS", "LEGS", "CHEST_BACK", "SHOULDERS_ARMS", "LEGS"], why: "Niveau avancé et objectif esthétique : Arnold split (pectoraux/dos, épaules/bras, jambes) deux fois par semaine." };
  return { id: "ppl", family: "ppl", name: "Push / Pull / Legs", days: ["PUSH", "PULL", "LEGS", "PUSH", "PULL", "LEGS"], why: "6 séances : Push/Pull/Legs deux fois par semaine." };
}

/** Score d'une séance pour les points faibles (pour choisir les séances répétées). */
function priorityScore(key: string, priority: MuscleGroup[], maintain: MuscleGroup[]) {
  const t = T[key];
  return t.major.filter((g) => priority.includes(g)).length * 3 + t.groups.filter((g) => priority.includes(g)).length - t.major.filter((g) => maintain.includes(g)).length * 4;
}

/** Construit la rotation d'un split du catalogue pour d séances (séances en plus = points faibles d'abord). */
function buildFromCatalog(c: SplitCatalogEntry, d: number, priority: MuscleGroup[], maintain: MuscleGroup[]): string[] {
  if (c.id === "endurance_hybrid") {
    const seq = c.base.slice(0, d);
    if (d === 2) seq.splice(0, 2, "FB_A", "FB_B");
    return seq;
  }
  if (c.id === "upper_lower") {
    if (d === 2) return ["UP_A", "LO_A"];
    if (d === 3) return ["UP_A", "LO_A", "FB_C"];
    if (d === 5) return ["UP_A", "LO_A", "FB_C", "UP_B", "LO_B"];
    if (d === 6) return ["UP_A", "LO_A", "UP_B", "LO_B", "UP_A", "LO_A"];
    return [...c.base];
  }
  if (c.id === "full_body") return Array.from({ length: d }, (_, i) => c.base[i % c.base.length]);
  if (d <= c.base.length) return c.base.slice(0, d);
  const extras = [...c.base].sort((a, b) => priorityScore(b, priority, maintain) - priorityScore(a, priority, maintain) || c.base.indexOf(a) - c.base.indexOf(b));
  const out = [...c.base];
  for (let i = 0; out.length < d; i++) out.push(extras[i % extras.length]);
  return out;
}

export interface SplitOption {
  id: string;
  name: string;
  description: string;
  inspiration: string;
  note: string;
  minDays: number;
  maxDays: number;
  compatible: boolean;
  recommended: boolean;
  selected: boolean;
  /** Noms des séances de la semaine, dans l'ordre. */
  preview: string[];
}

/** Organisations possibles pour ce profil (plusieurs mènent au même objectif). */
export function splitOptions(q: Questionnaire): SplitOption[] {
  const rec = recommendedSplit(q).family;
  const current = chooseSplit(q).family;
  const showEndurance = q.goal === "endurance" || q.targetBody === "performance" || q.splitPref === "endurance_hybrid";
  return SPLIT_CATALOG.filter((c) => c.id !== "endurance_hybrid" || showEndurance).map((c) => {
    const compatible = q.daysPerWeek >= c.minDays && q.daysPerWeek <= c.maxDays;
    const d = compatible ? q.daysPerWeek : Math.min(c.maxDays, Math.max(c.minDays, q.daysPerWeek));
    return {
      id: c.id,
      name: c.name,
      description: c.description,
      inspiration: c.inspiration,
      note: c.note,
      minDays: c.minDays,
      maxDays: c.maxDays,
      compatible,
      recommended: c.id === rec,
      selected: c.id === current,
      preview: buildFromCatalog(c, d, cleanGroups(q.priorityMuscles), cleanGroups(q.maintainMuscles)).map((k) => T[k].name),
    };
  });
}

/** Split retenu : choix de la personne s'il est compatible, sinon recommandation ; puis points faibles / forts. */
export function chooseSplit(q: Questionnaire): SplitDef & { notes: string[] } {
  const priority = cleanGroups(q.priorityMuscles);
  const maintain = cleanGroups(q.maintainMuscles).filter((g) => !priority.includes(g));
  const notes: string[] = [];
  let split: SplitDef = recommendedSplit(q);
  const pref = q.splitPref ? CATALOG.get(q.splitPref) : undefined;
  if (pref && pref.id !== split.family) {
    if (q.daysPerWeek >= pref.minDays && q.daysPerWeek <= pref.maxDays) {
      split = { id: pref.id, family: pref.id, name: pref.name, days: buildFromCatalog(pref, q.daysPerWeek, priority, maintain), why: `Organisation choisie : ${pref.name}. ${pref.note}` };
    } else {
      notes.push(`${pref.name} demande ${pref.minDays === pref.maxDays ? pref.minDays : `${pref.minDays} à ${pref.maxDays}`} séances par semaine : organisation recommandée utilisée à la place.`);
    }
  }

  // Point fort sur 2 séances ou plus : la dernière devient une séance points faibles.
  const days = [...split.days];
  if (maintain.length && split.family !== "full_body" && split.family !== "endurance_hybrid") {
    const isMaint = (k: string) => T[k].major.length > 0 && T[k].major.every((g) => maintain.includes(g));
    const idx = days.map((k, i) => (isMaint(k) ? i : -1)).filter((i) => i >= 0);
    if (idx.length >= 2) {
      const pool = priority.length ? priority : (["chest", "back", "shoulders", "arms", "legs", "glutes"] as MuscleGroup[]).filter((g) => !maintain.includes(g)).slice(0, 2);
      const replaced = T[days[idx[idx.length - 1]]].name;
      days[idx[idx.length - 1]] = "PRIO";
      notes.push(`${capital(groupList(maintain))} = point fort : la 2e séance « ${replaced} » est remplacée par une séance ${groupList(pool.filter((g) => g !== "abs"))}. Une séance par semaine suffit à entretenir un point fort.`);
    }
  }
  return { ...split, days, notes };
}

/** Noms des séances de la semaine, telles que le moteur les organiserait pour ce profil. */
export function previewWeek(q: Questionnaire): string[] {
  const split = chooseSplit(q);
  return split.days.map((k) => {
    if (k !== "PRIO") return T[k].name;
    const priority = cleanGroups(q.priorityMuscles);
    const maintain = cleanGroups(q.maintainMuscles).filter((g) => !priority.includes(g));
    const pool = priority.length ? priority : (["chest", "back", "shoulders", "arms", "legs", "glutes"] as MuscleGroup[]).filter((g) => !maintain.includes(g)).slice(0, 2);
    return priorityTemplate(pool).name;
  });
}

export const WEEK_LAYOUT: Record<number, number[]> = {
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 3, 4, 5],
  6: [0, 1, 2, 4, 5, 6],
};

export const LOCATION_EQUIPMENT: Record<TrainingLocation, Equipment[]> = {
  gym: ["barbell", "dumbbell", "machine", "cable", "bench", "pullup_bar", "band", "kettlebell", "bodyweight", "cardio_machine"],
  home_equipment: ["dumbbell", "band", "pullup_bar", "bench", "kettlebell", "bodyweight"],
  home_bodyweight: ["bodyweight"],
};

/** Valide une liste de jours (0 = lundi … 6 = dimanche) : uniques, triés, dans la semaine. */
export function normalizeDays(days: number[] | undefined): number[] {
  return Array.from(new Set((days ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort((a, b) => a - b);
}

/**
 * Place les séances de la rotation sur la semaine : sur les jours choisis s'ils sont
 * en nombre suffisant, sinon selon une répartition par défaut (repos intercalés).
 */
export function layoutSchedule(rotation: string[], trainingDays?: number[]): (string | null)[] {
  const schedule: (string | null)[] = Array(7).fill(null);
  const chosen = normalizeDays(trainingDays);
  const days = chosen.length === rotation.length ? chosen : (WEEK_LAYOUT[rotation.length] ?? WEEK_LAYOUT[3]).slice(0, rotation.length);
  days.forEach((dayIdx, i) => (schedule[dayIdx] = rotation[i]));
  return schedule;
}

const FALLBACK: Partial<Record<MovementPattern, MovementPattern[]>> = {
  vertical_pull: ["horizontal_pull"],
  horizontal_pull: ["vertical_pull"],
  quad_iso: ["lunge", "squat"],
  hamstring_iso: ["hinge"],
  chest_iso: ["horizontal_push"],
  side_delt: ["vertical_push"],
  rear_delt: ["horizontal_pull"],
  glute: ["hinge", "lunge"],
  vertical_push: ["horizontal_push"],
  power: ["conditioning", "core"],
  conditioning: ["core"],
  hinge: ["glute"],
  squat: ["lunge"],
  lunge: ["squat"],
};

const LEVEL_MAX_DIFF: Record<Level, number> = { beginner: 2, intermediate: 3, advanced: 3 };
const LEVEL_IDEAL_DIFF: Record<Level, number> = { beginner: 1, intermediate: 2, advanced: 3 };

export interface SelectionContext {
  exercises: Exercise[];
  equipment: Equipment[];
  injuries: InjuryArea[];
  level: Level;
  goal: Goal;
  excluded?: string[];
  pref?: EquipmentPref;
}

export function candidatesFor(pattern: MovementPattern, ctx: SelectionContext, ignoreDifficulty = false): Exercise[] {
  return ctx.exercises.filter(
    (e) =>
      e.pattern === pattern &&
      e.equipment.every((eq) => ctx.equipment.includes(eq)) &&
      (ignoreDifficulty || e.difficulty <= LEVEL_MAX_DIFF[ctx.level]) &&
      !e.contraindications.some((c) => ctx.injuries.includes(c)) &&
      !(ctx.excluded ?? []).includes(e.id),
  );
}

function scoreExercise(e: Exercise, role: Role, ctx: SelectionContext, usage: Map<string, number>): number {
  let score = 0;
  score -= Math.abs(e.difficulty - LEVEL_IDEAL_DIFF[ctx.level]) * 2;
  if (role === "main" && e.compound) score += 3;
  const guided = e.equipment.includes("machine") || e.equipment.includes("cable");
  const free = e.equipment.includes("barbell") || e.equipment.includes("dumbbell") || e.equipment.includes("kettlebell");
  if (ctx.pref === "machines") {
    if (guided) score += 4;
    else if (free) score -= 2;
  } else if (ctx.pref === "free") {
    if (free) score += 3;
    else if (guided) score -= 2;
  }
  if (role === "main" && e.equipment.includes("barbell") && ctx.pref !== "machines" && (ctx.goal === "strength" || ctx.level !== "beginner")) score += 3;
  if (role === "main" && ctx.level === "beginner" && (e.equipment.includes("machine") || e.equipment.includes("dumbbell"))) score += 2;
  if (role === "accessory" && !e.compound) score += 1;
  // En salle : élastiques et variantes au poids du corps seulement en dépannage (sauf gainage, tractions, dips).
  if (ctx.equipment.includes("machine")) {
    if (e.equipment.includes("band")) score -= 4;
    else if (e.equipment.every((x) => x === "bodyweight") && e.pattern !== "core" && e.pattern !== "power" && e.pattern !== "conditioning") score -= 3;
  }
  if (e.loadType === "time" && e.pattern !== "conditioning" && e.pattern !== "core") score -= 2;
  // Variation : pénalise les exercices déjà utilisés dans la semaine
  score -= (usage.get(e.id) ?? 0) * 4;
  return score;
}

export function pickExercise(pattern: MovementPattern, role: Role, ctx: SelectionContext, usage: Map<string, number>, usedToday: Set<string>): Exercise | null {
  const patterns = [pattern, ...(FALLBACK[pattern] ?? [])];
  for (const p of patterns) {
    let cands = candidatesFor(p, ctx).filter((e) => !usedToday.has(e.id));
    if (!cands.length) cands = candidatesFor(p, ctx, true).filter((e) => !usedToday.has(e.id));
    if (cands.length) {
      cands.sort((a, b) => scoreExercise(b, role, ctx, usage) - scoreExercise(a, role, ctx, usage) || a.id.localeCompare(b.id));
      return cands[0];
    }
  }
  return null;
}

export function alternativesFor(exercise: Exercise, ctx: SelectionContext): Exercise[] {
  const same = candidatesFor(exercise.pattern, ctx, true).filter((e) => e.id !== exercise.id);
  const fb = (FALLBACK[exercise.pattern] ?? []).flatMap((p) => candidatesFor(p, ctx, true));
  const seen = new Set<string>();
  return [...same, ...fb].filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
}

interface Scheme {
  reps: [number, number];
  rest: number;
}

export function schemeFor(goal: Goal, level: Level, role: Role): Scheme {
  if (goal === "strength") {
    if (role === "main") return { reps: level === "beginner" ? [5, 8] : [3, 5], rest: 210 };
    if (role === "secondary") return { reps: [5, 8], rest: 150 };
    return { reps: [8, 12], rest: 90 };
  }
  if (goal === "endurance") {
    if (role === "main") return { reps: [10, 15], rest: 75 };
    if (role === "secondary") return { reps: [12, 15], rest: 60 };
    return { reps: [15, 20], rest: 45 };
  }
  // hypertrophie / perte de graisse / recomposition
  if (role === "main") return { reps: level === "beginner" ? [8, 12] : [6, 10], rest: 150 };
  if (role === "secondary") return { reps: [8, 12], rest: 120 };
  return { reps: [10, 15], rest: 75 };
}

function baseSets(level: Level, role: Role): number {
  if (level === "beginner") return role === "accessory" ? 2 : 3;
  if (role === "main") return 4;
  return 3;
}

export function recoveryFactor(q: Questionnaire, age: number, phaseIsCut: boolean, cfg: EngineConfig): { factor: number; reasons: string[] } {
  let factor = 1;
  const reasons: string[] = [];
  if (q.sleepHours < cfg.training.lowSleepHours) {
    factor *= cfg.training.lowSleepVolumeFactor;
    reasons.push(`Sommeil < ${cfg.training.lowSleepHours} h : volume réduit de ${Math.round((1 - cfg.training.lowSleepVolumeFactor) * 100)} %.`);
  }
  if (age > 55) {
    factor *= cfg.training.olderAgeVolumeFactor;
    reasons.push("Âge > 55 ans : volume légèrement réduit, récupération prioritaire.");
  }
  if (phaseIsCut) {
    factor *= 0.95;
    reasons.push("Déficit calorique : volume légèrement réduit pour préserver la récupération.");
  }
  if (q.jobType === "physical") {
    factor *= 0.95;
    reasons.push("Travail physique : volume ajusté à la fatigue quotidienne.");
  }
  return { factor, reasons };
}

export function exerciseMinutes(p: Pick<PrescribedExercise, "sets" | "restSec">, cfg: EngineConfig, exercise?: Exercise): number {
  if (exercise?.pattern === "conditioning") return p.sets * 1 + 0; // la durée est portée par les "répétitions" (minutes)
  return (p.sets * (cfg.training.setSeconds + p.restSec) + 60) / 60;
}

function dayMinutes(day: WorkoutDay, cfg: EngineConfig, sessionMinutes: number, byId: Map<string, Exercise>): number {
  const warm = cfg.training.warmupMinutes[sessionMinutes] ?? 6;
  return (
    warm +
    day.exercises.reduce((acc, p) => {
      const ex = byId.get(p.exerciseId);
      if (ex?.pattern === "conditioning") return acc + p.repRange[1];
      return acc + exerciseMinutes(p, cfg, ex);
    }, 0)
  );
}

export function weeklyVolume(days: WorkoutDay[], weeklyCount: Record<string, number>, byId: Map<string, Exercise>): Partial<Record<Muscle, number>> {
  const vol: Partial<Record<Muscle, number>> = {};
  for (const d of days) {
    const times = weeklyCount[d.id] ?? 1;
    for (const p of d.exercises) {
      const ex = byId.get(p.exerciseId);
      if (!ex || ex.pattern === "conditioning") continue;
      for (const m of ex.primary) vol[m] = (vol[m] ?? 0) + p.sets * times;
      for (const m of ex.secondary) vol[m] = (vol[m] ?? 0) + p.sets * 0.5 * times;
    }
  }
  for (const k of Object.keys(vol) as Muscle[]) vol[k] = Math.round((vol[k] ?? 0) * 10) / 10;
  return vol;
}

export function generateTrainingProgram(q: Questionnaire, age: number, phaseIsCut: boolean, exercises: Exercise[], cfg: EngineConfig, now = new Date()): TrainingProgram {
  const split = chooseSplit(q);
  const priority = cleanGroups(q.priorityMuscles);
  const maintain = cleanGroups(q.maintainMuscles).filter((g) => !priority.includes(g));
  const priorityMuscles = new Set(priority.flatMap((g) => GROUP_MUSCLES[g]));
  const maintainMuscles = new Set(maintain.flatMap((g) => GROUP_MUSCLES[g]));
  const tpls: Record<string, DayTemplate> = { ...T };
  if (split.days.includes("PRIO")) {
    const pool = priority.length ? priority : (["chest", "back", "shoulders", "arms", "legs", "glutes"] as MuscleGroup[]).filter((g) => !maintain.includes(g)).slice(0, 2);
    tpls.PRIO = priorityTemplate(pool);
  }
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const groupOfEx = (id: string): MuscleGroup | undefined => {
    const e = byId.get(id);
    return e ? PATTERN_GROUP[e.pattern] : undefined;
  };
  const isPriorityEx = (p: PrescribedExercise) => p.slotId.includes("-abs") || (byId.get(p.exerciseId)?.primary.some((m) => priorityMuscles.has(m)) ?? false);
  const ctx: SelectionContext = { exercises, equipment: LOCATION_EQUIPMENT[q.location], injuries: q.injuries, level: q.level, goal: q.goal, excluded: q.excludedExercises, pref: q.location === "gym" ? q.equipmentPref : undefined };
  const { factor, reasons } = recoveryFactor(q, age, phaseIsCut, cfg);
  const rir0 = cfg.training.rirByWeek[q.level][0];
  const maxExFor = (minutes: number) => cfg.training.maxExercises[minutes] ?? (minutes <= 20 ? 3 : minutes <= 30 ? 4 : 6);
  const usage = new Map<string, number>();

  // Jours uniques (un modèle répété ne génère qu'une séance)
  const uniqueKeys = Array.from(new Set(split.days));
  const weeklyCount: Record<string, number> = {};
  for (const k of split.days) weeklyCount[k] = (weeklyCount[k] ?? 0) + 1;

  // Exercices ajoutés à la main : rattachés à leur séance (ou à la séance la plus proche si l'organisation a changé).
  const addedByDay = new Map<string, Exercise[]>();
  const addedNotes: string[] = [];
  const addedSkipped: string[] = [];
  for (const a of q.addedExercises ?? []) {
    const ex = byId.get(a.exerciseId);
    if (!ex) continue;
    const blocked =
      (q.excludedExercises ?? []).includes(ex.id) ||
      ex.contraindications.some((c) => q.injuries.includes(c)) ||
      !ex.equipment.every((eq) => ctx.equipment.includes(eq));
    if (blocked) {
      addedSkipped.push(ex.name);
      continue;
    }
    let key = a.day;
    if (!uniqueKeys.includes(key)) {
      const g = PATTERN_GROUP[ex.pattern];
      const lifting = uniqueKeys.filter((k) => !tpls[k].conditioning);
      key =
        lifting.find((k) => tpls[k].slots.some((sl) => sl.pattern === ex.pattern)) ??
        lifting.find((k) => g !== undefined && tpls[k].major.includes(g)) ??
        lifting.find((k) => g !== undefined && tpls[k].groups.includes(g)) ??
        lifting[0] ??
        uniqueKeys[0];
      addedNotes.push(`${ex.name} déplacé dans la séance « ${tpls[key].name} » (l'organisation de la semaine a changé).`);
    }
    const list = addedByDay.get(key) ?? [];
    if (!list.some((x) => x.id === ex.id)) addedByDay.set(key, [...list, ex]);
  }
  const isAdded = (p: PrescribedExercise) => p.added === true;
  const isProtected = (p: PrescribedExercise) => isAdded(p) || isPriorityEx(p);

  const buildDay = (key: string, budgetMin: number): WorkoutDay => {
    const tpl = tpls[key];
    const maxEx = maxExFor(budgetMin);
    const usedToday = new Set<string>();
    let slots = [...tpl.slots];
    if (!tpl.conditioning && key !== "PRIO" && !key.startsWith("XTRA_")) {
      // Points forts : on garde les mouvements principaux, on retire les compléments.
      slots = slots.filter((sl) => !(sl.role === "accessory" && maintain.includes(PATTERN_GROUP[sl.pattern] as MuscleGroup)));
      // Points faibles travaillés dans cette séance : un exercice de plus, placé avant les compléments.
      // Bras : biceps et triceps en alternance d'une séance à l'autre.
      const dayIdx = Math.max(0, uniqueKeys.indexOf(key));
      const pattern = (g: MuscleGroup) => (g === "arms" ? (["biceps", "triceps"] as const)[dayIdx % 2] : GROUP_SLOTS[g][2][0]);
      const extra = priority.filter((g) => g !== "abs" && tpl.groups.includes(g) && !(tpl.major.length === 1 && tpl.major[0] === g)).slice(0, 2).map((g, i) => s(`${key}-pf${i}`, pattern(g), "accessory", true));
      if (extra.length) {
        // Toujours dans la limite d'exercices de la séance (sinon le point faible serait coupé en premier).
        const at = slots.findIndex((sl) => sl.role === "accessory");
        slots.splice(Math.min(at < 0 ? slots.length : at, Math.max(2, maxEx - extra.length)), 0, ...extra);
      }
    }
    // Objectif performance : ajout d'un exercice de puissance en début de séance jambes/full body
    if (q.targetBody === "performance" && (key.startsWith("FB") || key.startsWith("LO") || key === "LEGS")) {
      slots = [s(`${key}-pw`, "power", "secondary"), ...slots];
    }
    const prescribed: PrescribedExercise[] = [];
    for (const slot of slots) {
      if (prescribed.length >= maxEx) break;
      const exercise = pickExercise(slot.pattern, slot.role, ctx, usage, usedToday);
      if (!exercise) continue;
      usedToday.add(exercise.id);
      usage.set(exercise.id, (usage.get(exercise.id) ?? 0) + 1);
      const sch = schemeFor(q.goal, q.level, slot.role);
      let sets = Math.max(2, Math.round(baseSets(q.level, slot.role) * factor));
      const g = PATTERN_GROUP[exercise.pattern];
      if (g && priority.includes(g) && slot.role !== "main") sets = Math.min(4, sets + 1);
      else if (g && maintain.includes(g)) sets = Math.max(2, sets - 1);
      let repRange = sch.reps;
      let rir = slot.role === "accessory" && q.goal !== "strength" ? Math.max(0, rir0 - 1) : rir0;
      let notes: string | undefined;
      if (exercise.pattern === "conditioning") {
        sets = 1;
        repRange = exercise.id === "zone2_cardio" ? [25, 40] : [16, 24];
        rir = 0;
        notes = exercise.id === "zone2_cardio" ? "Durée en minutes, intensité conversationnelle." : "Durée totale en minutes, échauffement inclus.";
        if (q.sessionMinutes <= 30) repRange = [15, 25];
      } else if (exercise.loadType === "time") {
        repRange = [20, 45];
        notes = "Durée en secondes par série.";
      } else if (exercise.pattern === "power") {
        repRange = [3, 5];
        sets = 3;
        rir = 3;
        notes = "Explosif, qualité maximale, arrête avant la fatigue.";
      } else if (exercise.loadType === "bodyweight" && q.location === "home_bodyweight" && slot.role !== "accessory") {
        repRange = q.goal === "strength" ? [5, 10] : [8, 20];
        notes = "Si tu dépasses le haut de la fourchette, passe à une variante plus difficile ou ralentis la descente (3-4 s).";
      }
      prescribed.push({ slotId: slot.id, exerciseId: exercise.id, pattern: exercise.pattern, role: slot.role, sets, repRange, rir, restSec: exercise.pattern === "conditioning" ? 0 : sch.rest, notes });
    }

    // Exercices ajoutés : polyarticulaires après les mouvements principaux, isolation avant le gainage.
    // Les compléments du même muscle perdent une série pour garder un volume raisonnable.
    for (const ex of addedByDay.get(key) ?? []) {
      const existing = prescribed.find((p) => p.exerciseId === ex.id);
      if (existing) {
        existing.added = true;
        continue;
      }
      const role: Role = ex.compound ? "secondary" : "accessory";
      const sch = schemeFor(q.goal, q.level, role);
      const sets = Math.max(2, Math.round(baseSets(q.level, role) * factor));
      let repRange: [number, number] = sch.reps;
      let notes: string | undefined;
      if (ex.loadType === "time") {
        repRange = [20, 45];
        notes = "Durée en secondes par série.";
      } else if (ex.pattern === "conditioning") {
        repRange = [15, 25];
        notes = "Durée en minutes.";
      }
      const rir = role === "accessory" && q.goal !== "strength" ? Math.max(0, rir0 - 1) : rir0;
      const item: PrescribedExercise = { slotId: `${key}-add-${ex.id}`, exerciseId: ex.id, pattern: ex.pattern, role, sets: ex.pattern === "conditioning" ? 1 : sets, repRange, rir, restSec: ex.pattern === "conditioning" ? 0 : sch.rest, notes, added: true };
      for (const p of prescribed) {
        if (p.role === "main" || isPriorityEx(p) || p.sets <= 2) continue;
        const other = byId.get(p.exerciseId);
        if (other?.primary.some((m) => ex.primary.includes(m))) p.sets--;
      }
      const at = role === "secondary" ? prescribed.findIndex((p) => p.role === "accessory") : prescribed.findIndex((p) => p.pattern === "core" && !p.added);
      prescribed.splice(at < 0 ? prescribed.length : at, 0, item);
      usedToday.add(ex.id);
      usage.set(ex.id, (usage.get(ex.id) ?? 0) + 1);
    }

    // Abdos à chaque séance : un exercice de gainage en fin de séance s'il n'y en a pas déjà.
    const wantsAbs = q.absEverySession || priority.includes("abs");
    if (wantsAbs && !tpl.conditioning) {
      const coreCount = prescribed.filter((p) => p.pattern === "core").length;
      const need = priority.includes("abs") ? 2 : 1;
      for (let i = coreCount; i < need; i++) {
        const ex = pickExercise("core", "accessory", ctx, usage, usedToday);
        if (!ex) break;
        usedToday.add(ex.id);
        usage.set(ex.id, (usage.get(ex.id) ?? 0) + 1);
        const sch = schemeFor(q.goal, q.level, "accessory");
        prescribed.push({ slotId: i ? `${key}-abs-${i}` : `${key}-abs`, exerciseId: ex.id, pattern: ex.pattern, role: "accessory", sets: priority.includes("abs") ? 3 : 2, repRange: ex.loadType === "time" ? [20, 45] : [10, 20], rir: Math.max(0, rir0 - 1), restSec: 45, notes: ex.loadType === "time" ? "Durée en secondes par série." : undefined });
      }
    }

    const focus = wantsAbs && !tpl.conditioning && !/abdo|gainage/i.test(tpl.focus) ? `${tpl.focus} + abdos` : tpl.focus;
    const day: WorkoutDay = { id: key, name: tpl.name, focus, exercises: prescribed, estimatedMinutes: 0, conditioning: tpl.conditioning ? "Séance cardio" : undefined };

    // Ajustement au temps disponible : on retire d'abord des séries d'accessoires, puis des accessoires
    const budget = budgetMin;
    let guard = 0;
    // Les points faibles et les abdos demandés sont réduits en dernier.
    // Les exercices ajoutés à la main ne sont jamais retirés, et perdent des séries en tout dernier.
    const last = (pred: (p: PrescribedExercise) => boolean) => {
      const rev = [...day.exercises].reverse();
      return rev.find((p) => pred(p) && !isProtected(p)) ?? rev.find((p) => pred(p) && !isAdded(p)) ?? rev.find(pred);
    };
    const dec = (p?: PrescribedExercise) => (p ? (p.sets--, true) : false);
    const drop = (p: PrescribedExercise | undefined, min: number) => {
      if (!p || isAdded(p) || day.exercises.length <= min) return false;
      day.exercises = day.exercises.filter((x) => x !== p);
      return true;
    };
    const base = (p: PrescribedExercise) => (p.role === "main" ? 4 : 3);
    const coveredElsewhere = (p: PrescribedExercise) => day.exercises.some((x) => x !== p && PATTERN_GROUP[x.pattern] === PATTERN_GROUP[p.pattern]);
    while (dayMinutes(day, cfg, budget, byId) > budget && guard++ < 60) {
      const steps: (() => boolean)[] = [
        () => dec(last((p) => p.role === "accessory" && p.sets > 2 && !isProtected(p))),
        () => dec(last((p) => p.role !== "accessory" && p.sets > base(p) && !isAdded(p))),
        () => drop(last((p) => p.role === "accessory" && !isProtected(p)), 4),
        () => dec(last((p) => p.role === "secondary" && p.sets > 2 && !isProtected(p))),
        () => dec(last((p) => p.role !== "main" && p.sets > 2 && !isAdded(p))),
        () => drop(last((p) => p.role === "accessory" && !isProtected(p)), 3),
        // Place pour un exercice ajouté ou un point faible : les principaux passent de 4 à 3 séries, puis on retire
        // un secondaire dont le groupe musculaire reste travaillé dans la séance (jamais le seul exercice du dos, par ex.).
        () => day.exercises.some(isProtected) && dec(last((p) => p.role === "main" && p.sets > 3)),
        () => day.exercises.some(isProtected) && drop(last((p) => p.role === "secondary" && !isProtected(p) && coveredElsewhere(p)), 3),
        // Séance très courte avec un point faible : les principaux descendent à 2 séries avant de couper le point faible.
        () => day.exercises.some(isProtected) && dec(last((p) => p.role === "main" && p.sets > 2)),
        () => day.exercises.some(isProtected) && dec(last((p) => p.role === "secondary" && p.sets > 2 && !isProtected(p))),
        () => {
          // Un point faible n'est retiré que si la séance garde au moins 4 exercices (comme sans priorité).
          const p = last((x) => x.role === "accessory" && !isAdded(x));
          return drop(p, p && isProtected(p) ? 4 : 3);
        },
        () => dec(last((p) => p.role === "main" && p.sets > 2)),
        () => dec(last((p) => isAdded(p) && p.sets > 2)),
      ];
      if (steps.some((step) => step())) continue;
      // Réduction des temps de repos en dernier recours
      day.exercises.forEach((p) => (p.restSec = Math.max(60, p.restSec - 15)));
    }
    day.estimatedMinutes = Math.round(dayMinutes(day, cfg, budget, byId));
    return day;
  };
  const days: WorkoutDay[] = uniqueKeys.map((key) => buildDay(key, q.sessionMinutes));

  // Équilibrage : ajoute des séries là où le volume est sous la cible et où le temps le permet
  const volumeTarget = cfg.training.weeklySetsPerMuscle[q.level].map((v) => Math.round(v * factor)) as [number, number];
  const keyMuscles: Muscle[] = Array.from(new Set<Muscle>([...priorityMuscles, "chest", "lats", "upper_back", "quads", "hamstrings", "glutes", "side_delts"])).filter((m) => !maintainMuscles.has(m) && m !== "obliques" && m !== "front_delts");
  if (q.goal !== "endurance") {
    for (let pass = 0; pass < (priority.length ? 4 : 3); pass++) {
      const vol = weeklyVolume(days, weeklyCount, byId);
      for (const m of keyMuscles) {
        const target = priorityMuscles.has(m) ? (m === "abs" ? volumeTarget[0] : volumeTarget[1]) : volumeTarget[0];
        if ((vol[m] ?? 0) >= target) continue;
        for (const d of days) {
          const p = d.exercises.find((x) => byId.get(x.exerciseId)?.primary.includes(m) && x.sets < 5);
          if (!p) continue;
          p.sets++;
          if (dayMinutes(d, cfg, q.sessionMinutes, byId) > q.sessionMinutes + 3) p.sets--;
          else d.estimatedMinutes = Math.round(dayMinutes(d, cfg, q.sessionMinutes, byId));
        }
      }
    }
  }

  // Exercices ajoutés : si un muscle dépasse nettement le volume utile, on retire des séries ailleurs
  // (compléments non prioritaires du même muscle), sans jamais toucher aux exercices ajoutés.
  const addedIds = new Set([...addedByDay.values()].flat().map((e) => e.id));
  if (addedIds.size) {
    const touched = new Set<Muscle>([...addedIds].flatMap((id) => byId.get(id)?.primary ?? []));
    for (let guardVol = 0; guardVol < 30; guardVol++) {
      const vol = weeklyVolume(days, weeklyCount, byId);
      const over = [...touched].find((m) => (vol[m] ?? 0) > volumeTarget[1] + 2);
      if (!over) break;
      const candidates = days
        .flatMap((d) => d.exercises.map((p) => ({ d, p })))
        .filter(({ p }) => !isAdded(p) && p.role !== "main" && !isPriorityEx(p) && p.sets > 2 && byId.get(p.exerciseId)?.primary.includes(over))
        .sort((a, b) => b.p.sets - a.p.sets);
      if (!candidates.length) break;
      candidates[0].p.sets--;
      candidates[0].d.estimatedMinutes = Math.round(dayMinutes(candidates[0].d, cfg, q.sessionMinutes, byId));
    }
  }

  // Séances en plus : ajoutées après l'équilibrage, hors rotation (elles ne décalent pas les séances du programme).
  // Les récurrentes comptent dans le volume hebdomadaire ; les ponctuelles n'existent que pendant leur semaine.
  const thisWeek = weekMondayISO(now);
  const extraNotes: string[] = [];
  for (const e of q.extraSessions ?? []) {
    if (e.once && e.once !== thisWeek) continue;
    const when = e.once ? "cette semaine" : "chaque semaine";
    if (e.kind === "cardio") {
      const day = cardioExtraDay(e, ctx.equipment);
      days.push(day);
      extraNotes.push(`${day.name} (${e.minutes} min, intensité ${INTENSITY_FR[e.intensity ?? "moderate"]}) ${when}.`);
      continue;
    }
    const key = `XTRA_${e.id}`;
    const groups = cleanGroups(e.focus).length ? cleanGroups(e.focus) : priority.length ? priority : (["chest", "back"] as MuscleGroup[]);
    tpls[key] = e.kind === "full" ? { ...T.FB_C, key, name: "Séance en plus : Full Body", focus: "Corps entier, en plus de ton programme" } : boosterTemplate(key, groups);
    const day = buildDay(key, e.minutes);
    day.extra = { id: e.id, kind: e.kind, once: e.once, weekday: e.weekday };
    days.push(day);
    if (!e.once) weeklyCount[key] = 1;
    extraNotes.push(`${day.name} (${e.minutes} min) ${when}${e.kind === "booster" ? " : séries en plus sur ces muscles, comptées dans ton volume" : ""}.`);
  }

  const scheduleMode = q.structure === "flexible" ? "flexible" : "fixed";
  const schedule = layoutSchedule(split.days, q.trainingDays);

  const rationale = [split.why, ...split.notes, ...reasons];
  if (priority.length)
    rationale.push(`Points faibles prioritaires (${groupList(priority)}) : séries en plus, un exercice supplémentaire dans les séances concernées et volume visé en haut de fourchette. Ils sont protégés quand la séance doit tenir dans le temps.`);
  if (maintain.length) rationale.push(`Points forts en entretien (${groupList(maintain)}) : mouvements principaux conservés, compléments retirés. Le volume d'entretien suffit à garder tes acquis.`);
  if (q.absEverySession) rationale.push("Abdos / gainage à la fin de chaque séance (2 séries, quelques minutes).");
  if (q.injuries.length) rationale.push("Exercices sollicitant les zones douloureuses exclus et remplacés par des alternatives.");
  if (scheduleMode === "flexible")
    rationale.push(`Planning flexible : pas de jours imposés. Fais simplement la séance suivante de la rotation quand tu peux (objectif ${q.daysPerWeek} séances par semaine, idéalement pas plus de 2 jours d'affilée).`);
  if (q.location === "gym" && q.equipmentPref === "machines") rationale.push("Préférence machines guidées et poulies : sécurisant, facile à charger seul et très efficace pour l'hypertrophie.");
  if (q.location === "gym" && q.equipmentPref === "free") rationale.push("Préférence poids libres : barres et haltères privilégiés, machines en complément.");
  if (addedIds.size) {
    const names = days.flatMap((d) => d.exercises.filter(isAdded).map((p) => `${byId.get(p.exerciseId)?.name ?? p.exerciseId} (${d.name})`));
    rationale.push(`Exercices ajoutés par toi : ${names.join(", ")}. Ils sont conservés quand la séance doit tenir dans le temps ; les compléments qui travaillent les mêmes muscles ont été allégés pour garder un volume efficace.`);
  }
  if (extraNotes.length) rationale.push(`Séances en plus de ton organisation : ${extraNotes.join(" ")} Leur dépense est ajoutée à tes calories et leur volume au suivi de la semaine.`);
  rationale.push(...addedNotes);
  if (addedSkipped.length) rationale.push(`Exercice(s) ajouté(s) mis de côté (matériel, douleur ou exclusion) : ${addedSkipped.join(", ")}.`);
  if (q.excludedExercises?.length) rationale.push(`${q.excludedExercises.length} exercice(s) exclu(s) à ta demande et remplacé(s) par des équivalents.`);
  if (q.location !== "gym") rationale.push(q.location === "home_bodyweight" ? "Entraînement au poids du corps : progression par variantes plus difficiles, tempo et répétitions." : "Entraînement à domicile avec le matériel disponible.");

  return {
    splitId: split.id,
    splitFamily: split.family,
    splitName: split.name,
    rationale,
    daysPerWeek: q.daysPerWeek,
    days,
    weeklySchedule: schedule,
    scheduleMode,
    rotation: [...split.days],
    weeklyVolume: weeklyVolume(days, weeklyCount, byId),
    volumeTarget,
    mesocycleWeeks: cfg.training.mesocycleWeeks,
    progressionModel:
      "Double progression : atteins le haut de la fourchette de répétitions sur toutes les séries au RIR indiqué, puis augmente la charge (≈ +2,5 % haut du corps, +5 % bas du corps). RIR dégressif sur 4 semaines puis semaine de décharge (volume −40 %).",
    generatedAt: now.toISOString(),
  };
}

/** Remplace l'exercice d'un créneau (même logique de prescription). */
export function swapExercise(program: TrainingProgram, dayId: string, slotId: string, newExerciseId: string): TrainingProgram {
  return {
    ...program,
    days: program.days.map((d) =>
      d.id !== dayId ? d : { ...d, exercises: d.exercises.map((p) => (p.slotId === slotId ? { ...p, exerciseId: newExerciseId } : p)) },
    ),
  };
}
