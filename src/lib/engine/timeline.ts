import type {
  BodyCompositionEstimate,
  NutritionTargets,
  PhysicalModel,
  Questionnaire,
  SafetyAssessment,
  TimelineEstimate,
  TimelinePhase,
  TrainingYears,
} from "@/lib/types";
import type { EngineConfig } from "./config";
import { bmi } from "./body";
import { findModel } from "@/data/physicalModels";

const YEARS_CREDIT: Record<TrainingYears, number> = { none: 0, lt1: 0.5, "1to3": 2, "3to5": 4, gt5: 6 };
const LEVEL_CAP = { beginner: 1, intermediate: 3, advanced: 6 } as const;

/**
 * Fourchette de temps prudente. Hypothèses : masse maigre stable pendant la perte de graisse,
 * adhérence de 65 à 100 %, plateaux et pauses inclus dans la borne haute.
 * Ce n'est jamais une promesse : la génétique, le sommeil, le stress et la régularité modifient fortement le résultat.
 */
export function estimateTimeline(
  q: Questionnaire,
  age: number,
  comp: BodyCompositionEstimate,
  nutrition: NutritionTargets,
  models: PhysicalModel[],
  cfg: EngineConfig,
): TimelineEstimate {
  const target = findModel(models, q.targetBody, q.sex, "target");
  const current = q.currentBody !== "unknown" ? findModel(models, q.currentBody, q.sex, "current") : undefined;
  const targetBf: [number, number] = target ? target.bodyFatRange : [15, 20];
  const phases: TimelinePhase[] = [];
  const notes: string[] = [];

  // --- Phase perte de graisse
  let fatWeeks: [number, number] = [0, 0];
  const targetMid = (targetBf[0] + targetBf[1]) / 2;
  if (comp.bodyFatPct > targetBf[1]) {
    const targetWeight = comp.leanMassKg / (1 - targetMid / 100);
    const fatToLose = Math.max(0, q.weightKg - targetWeight);
    let rate = Math.abs(Math.min(0, (nutrition.adjustmentKcal * 7) / cfg.goals.kcalPerKg));
    if (rate < 0.15) rate = Math.max(0.25, q.weightKg * 0.005); // phase de déficit ultérieure, ~0,5 %/sem.
    fatWeeks = [Math.max(4, Math.round(fatToLose / rate)), Math.max(6, Math.round((fatToLose / (rate * 0.65)) * 1.1))];
    phases.push({
      label: "Perte de graisse",
      weeks: fatWeeks,
      description: `Environ ${Math.round(fatToLose)} kg de graisse à perdre pour approcher ${targetBf[0]}-${targetBf[1]} % (estimation). Rythme prudent de ${(rate).toFixed(2)} kg/semaine.`,
    });
  }

  // --- Phase développement musculaire
  let muscleWeeks: [number, number] = [0, 0];
  const curMuscle = current?.muscle ?? 0.35;
  if (target?.trainingYearsNeeded && target.muscle - curMuscle > 0.1) {
    const credit = Math.min(YEARS_CREDIT[q.trainingYears], LEVEL_CAP[q.level]);
    let lo = Math.max(0.25, target.trainingYearsNeeded[0] - credit);
    let hi = Math.max(0.5, target.trainingYearsNeeded[1] - credit);
    const ageF = age > 55 ? 1.3 : age > 40 ? 1.15 : 1;
    // Fréquence effective : une séance de rappel récurrente compte pour une demi-séance, une séance complète pour une.
    const extra = (q.extraSessions ?? []).filter((e) => !e.once).reduce((n, e) => n + (e.kind === "full" ? 1 : e.kind === "booster" ? 0.5 : 0), 0);
    const freq = q.daysPerWeek + extra;
    const freqF = freq <= 2 ? 1.3 : freq < 3 ? 1.2 : freq < 4 ? 1.1 : freq < 5 ? 1 : 0.95;
    lo *= ageF * freqF;
    hi *= ageF * freqF;
    muscleWeeks = [Math.round(lo * 52), Math.round(hi * 52)];
    phases.push({
      label: "Développement musculaire",
      weeks: muscleWeeks,
      description: "Gain musculaire progressif : rapide la première année, puis de plus en plus lent. Forte variabilité génétique.",
    });
  }

  if (phases.length === 0) {
    phases.push({ label: "Consolidation", weeks: [8, 16], description: "Ton physique est déjà proche de l'objectif : on consolide force, définition et habitudes." });
  }

  let total: [number, number];
  if (fatWeeks[1] > 0 && muscleWeeks[1] > 0) {
    // Les deux phases se chevauchent en partie (recomposition chez le débutant)
    total = [Math.max(fatWeeks[0], muscleWeeks[0]), Math.round(fatWeeks[1] + muscleWeeks[1] * 0.6)];
  } else {
    total = [Math.max(...phases.map((p) => p.weeks[0])), Math.max(...phases.map((p) => p.weeks[1]))];
  }

  const feasibility: TimelineEstimate["feasibility"] = total[1] > 156 ? "long_term" : total[1] > 52 ? "ambitious" : "realistic";

  notes.push("Fourchette prudente, pas une promesse : la régularité, le sommeil, le stress et la génétique font varier fortement les résultats.");
  if (q.targetBody === "bodybuilding") notes.push("Un physique de compétition demande de nombreuses années et dépend largement de la génétique ; il n'est pas atteignable par tout le monde de façon naturelle.");
  if (q.targetBody === "shredded") notes.push("Un niveau très sec est difficile et peu souhaitable à maintenir toute l'année (énergie, hormones, sommeil). À envisager sur une période limitée.");
  if (q.sex === "female" && targetBf[0] < 16) notes.push("Une masse grasse très basse chez la femme peut perturber le cycle menstruel : surveille les signaux et parles-en à un professionnel de santé.");
  if (comp.confidence === "low") notes.push("La masse grasse de départ est peu précise : la durée sera réajustée avec tes données réelles après quelques semaines.");
  if (age > 50 && (q.targetBody === "very_muscular" || q.targetBody === "bodybuilding")) notes.push("Après 50 ans, la prise de muscle reste possible mais plus lente : la régularité et la récupération priment.");

  return { phases, totalWeeks: total, feasibility, notes, targetBodyFat: targetBf };
}

export function assessSafety(q: Questionnaire, age: number): SafetyAssessment {
  const alerts: string[] = [];
  let level: SafetyAssessment["level"] = "ok";
  const consult = (msg: string) => {
    alerts.push(msg);
    level = "consult";
  };
  const caution = (msg: string) => {
    alerts.push(msg);
    if (level === "ok") level = "caution";
  };
  const m = new Set(q.medical);
  if (m.has("pregnancy")) consult("Grossesse ou post-partum : aucun déficit calorique n'est appliqué. Fais valider ton activité par ta sage-femme ou ton médecin.");
  if (m.has("cardiac")) consult("Antécédent cardiaque : un avis médical est indispensable avant de commencer un programme d'entraînement.");
  if (m.has("hypertension")) caution("Hypertension : évite de bloquer ta respiration pendant l'effort et demande un avis médical avant les charges lourdes.");
  if (m.has("diabetes")) consult("Diabète : toute modification de l'alimentation ou de l'activité doit être coordonnée avec ton médecin (risque d'hypoglycémie).");
  if (m.has("eating_disorder_history")) consult("Antécédent de trouble du comportement alimentaire : le déficit est limité et le suivi des calories peut être désactivé. Un accompagnement par un professionnel est recommandé.");
  if (m.has("recent_surgery")) consult("Chirurgie récente : attends le feu vert de ton chirurgien ou médecin avant de reprendre l'entraînement.");
  if (m.has("other")) caution("Tu as signalé une autre condition médicale : demande l'avis d'un professionnel de santé avant de commencer.");
  if (q.injuries.length) caution("Douleurs ou blessures signalées : les exercices concernés sont exclus ou remplacés. En cas de douleur persistante, consulte un professionnel de santé (médecin, kinésithérapeute).");
  if (age >= 65) caution("Après 65 ans, un bilan médical avant un programme intense est recommandé.");
  const b = bmi(q.weightKg, q.heightCm);
  if (b >= 35) caution("IMC élevé : privilégie les activités à faible impact (marche, vélo, natation) pour protéger tes articulations.");
  if (b < 18.5) {
    if (q.goal === "fat_loss") consult("Ton IMC est inférieur à 18,5 : une perte de poids n'est pas recommandée. Le programme vise le maintien ou la prise de muscle.");
    else caution("IMC inférieur à 18,5 : veille à couvrir largement tes besoins énergétiques.");
  }
  if (q.sleepHours < 6) caution("Moins de 6 h de sommeil : la récupération et la gestion de l'appétit sont plus difficiles ; le volume d'entraînement est réduit.");
  return { level, alerts };
}
