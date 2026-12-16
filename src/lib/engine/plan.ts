import type { Exercise, GeneratedPlan, PhysicalModel, Questionnaire } from "@/lib/types";
import type { EngineConfig } from "./config";
import { ageFromBirthDate, estimateBodyComposition } from "./body";
import { computeNutritionTargets, decideStrategy, estimateEnergy, stepsTarget } from "./energy";
import { assessSafety, estimateTimeline } from "./timeline";
import { generateTrainingProgram } from "./training";

export interface PlanContent {
  models: PhysicalModel[];
  exercises: Exercise[];
}

export class PlanInputError extends Error {}

export function validateQuestionnaire(q: Questionnaire, today = new Date()): string[] {
  const errors: string[] = [];
  const age = ageFromBirthDate(q.birthDate, today);
  if (!q.firstName?.trim()) errors.push("Prénom ou pseudonyme requis.");
  if (!Number.isFinite(age)) errors.push("Date de naissance invalide.");
  else if (age < 18) errors.push("BodyGoalEasiely est réservé aux adultes (18 ans et plus).");
  else if (age > 100) errors.push("Date de naissance invalide.");
  if (!(q.heightCm >= 120 && q.heightCm <= 230)) errors.push("Taille attendue entre 120 et 230 cm.");
  if (!(q.weightKg >= 35 && q.weightKg <= 300)) errors.push("Poids attendu entre 35 et 300 kg.");
  if (!(q.sleepHours >= 3 && q.sleepHours <= 14)) errors.push("Durée de sommeil attendue entre 3 et 14 h.");
  return errors;
}

/**
 * Point d'entrée du moteur : questionnaire → plan complet.
 * Entièrement déterministe et indépendant de l'IA générative.
 */
export function generatePlan(q: Questionnaire, content: PlanContent, cfg: EngineConfig, today = new Date(), calorieOverride?: number): GeneratedPlan {
  const errors = validateQuestionnaire(q, today);
  if (errors.length) throw new PlanInputError(errors.join(" "));
  const age = ageFromBirthDate(q.birthDate, today);
  const composition = estimateBodyComposition(q, age, content.models, cfg);
  const energy = estimateEnergy(q, age, composition, cfg);
  const strategy = decideStrategy(q, composition, content.models, cfg);

  // Garde-fous de santé qui priment sur l'objectif
  const medical = new Set(q.medical);
  if (medical.has("pregnancy") && strategy.phase !== "maintenance" && strategy.phase !== "lean_bulk") {
    strategy.phase = "maintenance";
    strategy.warnings.push("Grossesse / post-partum : apport au maintien, sans déficit.");
  }
  let nutrition = computeNutritionTargets(q, composition, energy, strategy, cfg, calorieOverride);
  if (medical.has("eating_disorder_history") && nutrition.adjustmentPct < -10) {
    nutrition = computeNutritionTargets(q, composition, energy, strategy, cfg, Math.round(energy.tdee * 0.9));
    strategy.warnings.push("Antécédent de TCA : déficit limité à 10 % maximum.");
  }
  if (q.weightKg / (q.heightCm / 100) ** 2 < 18.5 && strategy.phase === "cut") {
    strategy.phase = "maintenance";
    nutrition = computeNutritionTargets(q, composition, energy, { ...strategy, phase: "maintenance" }, cfg, calorieOverride);
    strategy.warnings.push("IMC < 18,5 : pas de déficit calorique.");
  }

  const timeline = estimateTimeline(q, age, composition, nutrition, content.models, cfg);
  const safety = assessSafety(q, age);
  const training = generateTrainingProgram(q, age, nutrition.phase === "cut", content.exercises, cfg, today);

  const assumptions = [
    `Âge calculé : ${age} ans.`,
    `Métabolisme de base : ${energy.bmrFormula === "katch_mcardle" ? "Katch-McArdle (masse maigre fiable)" : "Mifflin-St Jeor"} ≈ ${energy.bmrUsed} kcal.`,
    `Activité hors sport (déclarée + pas + travail) : facteur ${energy.palNonExercise}.`,
    `Dépense liée aux séances : ≈ ${energy.exerciseKcalPerDay} kcal/jour en moyenne (${q.daysPerWeek} × ${q.sessionMinutes} min${energy.extraKcalPerWeek ? ` + séances en plus ≈ ${energy.extraKcalPerWeek} kcal/semaine` : ""}).`,
    `Masse grasse estimée : ${composition.bodyFatPct} % (${composition.rangePct[0]}-${composition.rangePct[1]} %, confiance ${composition.confidence === "high" ? "élevée" : composition.confidence === "medium" ? "moyenne" : "faible"}) — méthode : ${composition.method}.`,
    `Protéines calculées sur un poids de référence de ${nutrition.referenceWeightKg} kg.`,
    "1 kg de variation de masse corporelle ≈ 7 700 kcal (approximation, voir Hall 2011).",
  ];
  const limits = [
    "Toutes les valeurs sont des estimations : la dépense réelle peut varier de ±10 à 15 % d'une personne à l'autre.",
    "Les silhouettes sont des repères visuels et ne mesurent pas la masse grasse.",
    "Les calories seront recalibrées automatiquement après 2 à 4 semaines de pesées (et idéalement de journal alimentaire).",
    "Ce programme ne remplace pas un avis médical ou diététique personnalisé.",
  ];
  if (nutrition.floorApplied) limits.push("Un plancher de sécurité a été appliqué : les calories ne descendent pas sous ton métabolisme de base estimé.");

  return {
    version: cfg.version,
    createdAt: today.toISOString(),
    age,
    composition,
    energy,
    strategy,
    nutrition,
    stepsTarget: stepsTarget(q, nutrition.phase, cfg),
    timeline,
    safety,
    training,
    assumptions,
    limits,
  };
}

/**
 * Bornes de sécurité pour un ajustement manuel des calories (bilan, recalibrage, paramètres).
 * Reprend les garde-fous de generatePlan : plancher (métabolisme de base / minimum par sexe),
 * déficit limité en cas d'antécédent de TCA, pas de déficit en cas de grossesse ou d'IMC < 18,5.
 */
export function calorieBounds(q: Questionnaire, plan: Pick<GeneratedPlan, "energy">, cfg: EngineConfig): { min: number; max: number } {
  const tdee = plan.energy.tdee;
  let min = Math.max(cfg.goals.minKcal[q.sex], plan.energy.bmrUsed);
  if (q.medical.includes("eating_disorder_history")) min = Math.max(min, tdee * 0.9);
  if (q.medical.includes("pregnancy") || q.weightKg / (q.heightCm / 100) ** 2 < 18.5) min = Math.max(min, tdee);
  const max = Math.max(min, tdee * 1.2);
  return { min: Math.ceil(min / 10) * 10, max: Math.floor(max / 10) * 10 };
}
