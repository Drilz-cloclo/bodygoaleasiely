import type {
  BodyCompositionEstimate,
  CardioIntensity,
  CardioType,
  ExtraSession,
  EnergyEstimate,
  Level,
  NutritionTargets,
  Phase,
  PhysicalModel,
  Questionnaire,
  Sex,
  StrategyDecision,
} from "@/lib/types";
import type { EngineConfig } from "./config";
import { bmi } from "./body";
import { findModel } from "@/data/physicalModels";

const r = Math.round;

/** Mifflin-St Jeor (1990) : 10P + 6,25T − 5A + 5 (H) / −161 (F) */
export function mifflinStJeor(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
}

/** Katch-McArdle : 370 + 21,6 × masse maigre (kg) */
export function katchMcArdle(leanMassKg: number): number {
  return 370 + 21.6 * leanMassKg;
}

export function nonExercisePal(q: Questionnaire, cfg: EngineConfig): number {
  const e = cfg.energy;
  const declared = e.palDeclared[q.dailyActivity];
  const steps = e.palSteps[q.steps];
  return Math.min(e.palCap, (declared + steps) / 2 + e.jobBonus[q.jobType]);
}

/**
 * MET nets (MET − 1 : la dépense de repos est déjà comptée) pour une intensité modérée,
 * d'après le Compendium of Physical Activities (Ainsworth 2011, mise à jour 2024).
 */
export const CARDIO_NET_MET: Record<CardioType, number> = {
  walk: 3.3, // marche rapide ≈ 5,5-6 km/h
  run: 8.0, // course ≈ 8-9 km/h
  bike: 6.0, // vélo ≈ 20 km/h / vélo d'appartement modéré
  swim: 6.0, // nage crawl modéré
  rowing: 6.0, // rameur modéré
  hiit: 7.0, // intervalles (récupérations incluses)
  sport: 6.0, // sport collectif / raquette en loisir
  elliptical: 4.0,
};
export const INTENSITY_FACTOR: Record<CardioIntensity, number> = { light: 0.75, moderate: 1, hard: 1.3 };
export const CARDIO_FR: Record<CardioType, string> = {
  walk: "Marche rapide",
  run: "Course à pied",
  bike: "Vélo",
  swim: "Natation",
  rowing: "Rameur",
  hiit: "Intervalles (HIIT)",
  sport: "Sport (foot, basket, raquette…)",
  elliptical: "Elliptique",
};
export const INTENSITY_FR: Record<CardioIntensity, string> = { light: "facile", moderate: "modérée", hard: "soutenue" };

/** Dépense estimée d'une séance en plus (kcal), au-delà du métabolisme de repos. */
export function extraSessionKcal(e: ExtraSession, weightKg: number, cfg: EngineConfig, goal?: Questionnaire["goal"]): number {
  const perMinPerMet = (3.5 * weightKg) / 200;
  if (e.kind === "cardio") {
    const met = CARDIO_NET_MET[e.cardio ?? "walk"] * INTENSITY_FACTOR[e.intensity ?? "moderate"];
    return Math.round(met * perMinPerMet * e.minutes * 0.95);
  }
  const met = goal === "endurance" ? cfg.energy.netMet.endurance : cfg.energy.netMet.strength;
  return Math.round(met * perMinPerMet * e.minutes * 0.85);
}

/** Séances en plus récurrentes (les ponctuelles ne modifient pas la moyenne, seulement leur semaine). */
export function recurringExtras(q: Pick<Questionnaire, "extraSessions">): ExtraSession[] {
  return (q.extraSessions ?? []).filter((e) => !e.once);
}

/** Lundi (AAAA-MM-JJ, heure locale) de la semaine d'une date. */
export function weekMondayISO(d: Date): string {
  const m = new Date(d);
  m.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-${String(m.getDate()).padStart(2, "0")}`;
}

/** Dépense des séances ponctuelles de la semaine en cours, par jour (0 = lundi), pour l'équilibre de la semaine. */
export function onceExtraKcalByDay(q: Questionnaire, cfg: EngineConfig, now = new Date()): number[] {
  const out = Array(7).fill(0) as number[];
  const week = weekMondayISO(now);
  const todayIdx = (now.getDay() + 6) % 7;
  for (const e of q.extraSessions ?? []) {
    if (e.once !== week) continue;
    out[e.weekday ?? todayIdx] += extraSessionKcal(e, q.weightKg, cfg, q.goal);
  }
  return out;
}

/** Retire les séances ponctuelles des semaines passées (null si rien à retirer). */
export function pruneExpiredExtras(q: Questionnaire, now = new Date()): Questionnaire | null {
  const week = weekMondayISO(now);
  const list = q.extraSessions ?? [];
  const kept = list.filter((e) => !e.once || e.once >= week);
  return kept.length === list.length ? null : { ...q, extraSessions: kept };
}

export function extraKcalPerWeek(q: Questionnaire, cfg: EngineConfig): number {
  return recurringExtras(q).reduce((s, e) => s + extraSessionKcal(e, q.weightKg, cfg, q.goal), 0);
}

export function exerciseKcalPerDay(q: Questionnaire, cfg: EngineConfig): number {
  const netMet = q.goal === "endurance" ? cfg.energy.netMet.endurance : cfg.energy.netMet.strength;
  // kcal/min = MET × 3,5 × poids / 200 (ACSM) ; séance effective ≈ 85 % de la durée (repos, transitions)
  const perMin = (netMet * 3.5 * q.weightKg) / 200;
  const weekly = perMin * q.sessionMinutes * 0.85 * q.daysPerWeek + extraKcalPerWeek(q, cfg);
  return weekly / 7;
}

export function estimateEnergy(q: Questionnaire, age: number, comp: BodyCompositionEstimate, cfg: EngineConfig): EnergyEstimate {
  const bmrMifflin = mifflinStJeor(q.sex, q.weightKg, q.heightCm, age);
  const bmrKatch = comp.katchReliable ? katchMcArdle(comp.leanMassKg) : undefined;
  const bmrUsed = bmrKatch ?? bmrMifflin;
  const pal = nonExercisePal(q, cfg);
  const ex = exerciseKcalPerDay(q, cfg);
  const tdee = bmrUsed * pal + ex;
  const u = cfg.energy.tdeeUncertaintyPct / 100;
  return {
    bmrMifflin: r(bmrMifflin),
    bmrKatch: bmrKatch ? r(bmrKatch) : undefined,
    bmrUsed: r(bmrUsed),
    bmrFormula: bmrKatch ? "katch_mcardle" : "mifflin_st_jeor",
    palNonExercise: Math.round(pal * 100) / 100,
    exerciseKcalPerDay: r(ex),
    extraKcalPerWeek: recurringExtras(q).length ? extraKcalPerWeek(q, cfg) : undefined,
    tdee: r(tdee),
    tdeeRange: [r(tdee * (1 - u)), r(tdee * (1 + u))],
  };
}

type BfBand = "veryLean" | "lean" | "normal" | "high";

export function bodyFatBand(sex: Sex, bf: number, cfg: EngineConfig): BfBand {
  const t = cfg.bfThresholds[sex];
  if (bf < t.veryLean) return "veryLean";
  if (bf < t.lean) return "lean";
  if (bf >= t.high) return "high";
  return "normal";
}

/**
 * Choix de la phase nutritionnelle à partir de l'objectif déclaré, de la masse grasse estimée
 * et du physique visé. L'objectif de l'utilisateur est respecté sauf s'il est contre-productif ;
 * dans ce cas la décision est expliquée.
 */
export function decideStrategy(q: Questionnaire, comp: BodyCompositionEstimate, models: PhysicalModel[], cfg: EngineConfig): StrategyDecision {
  const t = cfg.bfThresholds[q.sex];
  const bf = comp.bodyFatPct;
  const band = bodyFatBand(q.sex, bf, cfg);
  const target = findModel(models, q.targetBody, q.sex, "target");
  const targetBfHigh = target ? target.bodyFatRange[1] : t.high;
  const rationale: string[] = [];
  const warnings: string[] = [];
  let phase: Phase;

  switch (q.goal) {
    case "fat_loss":
      if (band === "veryLean") {
        phase = "maintenance";
        warnings.push("Ta masse grasse estimée est déjà très basse : un déficit supplémentaire n'est pas recommandé. On vise le maintien et la performance.");
      } else {
        phase = "cut";
        rationale.push("Objectif perte de graisse : déficit calorique modéré pour préserver la masse musculaire.");
      }
      break;
    case "muscle_gain":
      if (bf >= t.bulkMax) {
        phase = "recomp";
        rationale.push(`Masse grasse estimée (${bf} %) au-dessus du seuil de prise de masse (${t.bulkMax} %) : on commence par une recomposition (léger déficit + musculation) avant un surplus.`);
      } else {
        phase = "lean_bulk";
        rationale.push("Objectif prise de muscle : léger surplus calorique pour limiter le gain de graisse.");
      }
      break;
    case "recomposition":
      phase = "recomp";
      rationale.push("Recomposition : apport proche du maintien ou léger déficit, protéines élevées et musculation progressive.");
      break;
    case "strength":
      phase = bf >= t.high ? "recomp" : "maintenance";
      rationale.push(phase === "recomp" ? "Force avec masse grasse élevée : léger déficit compatible avec les progrès de force." : "Force : apport au maintien pour soutenir la récupération.");
      break;
    case "endurance":
      phase = bf >= t.high ? "recomp" : "maintenance";
      rationale.push("Endurance : glucides suffisants pour soutenir l'entraînement.");
      break;
  }

  if (phase !== "cut" && bf > targetBfHigh + 6 && q.goal !== "muscle_gain") {
    rationale.push(`Le physique visé implique une masse grasse plus basse (${target?.bodyFatRange.join("-")} %) : une phase de perte de graisse pourra suivre.`);
  }
  if (band === "veryLean" && q.goal === "muscle_gain") rationale.push("Profil très sec : le surplus favorise les gains musculaires.");
  return { phase, rationale, warnings };
}

/** Poids de référence pour les protéines : poids ajusté au-delà d'un IMC de 27. */
export function referenceWeight(weightKg: number, heightCm: number, cfg: EngineConfig): number {
  const h = heightCm / 100;
  const b = bmi(weightKg, heightCm);
  if (b <= cfg.macros.adjustedWeightBmi) return weightKg;
  const ideal = 25 * h * h;
  return ideal + 0.25 * (weightKg - ideal);
}

export function computeNutritionTargets(
  q: Questionnaire,
  comp: BodyCompositionEstimate,
  energy: EnergyEstimate,
  strategy: StrategyDecision,
  cfg: EngineConfig,
  overrideCalories?: number,
): NutritionTargets {
  const band = bodyFatBand(q.sex, comp.bodyFatPct, cfg);
  const g = cfg.goals;
  const tdee = energy.tdee;
  let adjustment = 0;

  if (strategy.phase === "cut") {
    const key = band === "high" ? "high" : band === "normal" ? "normal" : "lean";
    const pctDeficit = g.cutDeficitPct[key] * tdee;
    const rateCap = ((g.maxWeeklyLossPct[key] / 100) * q.weightKg * g.kcalPerKg) / 7;
    adjustment = -Math.min(pctDeficit, rateCap);
  } else if (strategy.phase === "lean_bulk") {
    adjustment = g.surplusPct[q.level as Level] * tdee;
  } else if (strategy.phase === "recomp") {
    const key = band === "high" ? "high" : band === "normal" ? "normal" : "lean";
    adjustment = -g.recompDeficitPct[key] * tdee;
  }

  let calories = tdee + adjustment;
  const floor = Math.max(g.minKcal[q.sex], energy.bmrUsed);
  let floorApplied = false;
  if (calories < floor) {
    calories = floor;
    floorApplied = true;
  }
  if (overrideCalories && overrideCalories > 0) {
    calories = Math.max(floor, overrideCalories);
  }
  calories = Math.round(calories / 10) * 10;
  adjustment = calories - tdee;

  // Protéines
  const refW = referenceWeight(q.weightKg, q.heightCm, cfg);
  const pk = cfg.macros.proteinPerKg;
  let pPerKg: number;
  if (strategy.phase === "cut") pPerKg = band === "lean" || band === "veryLean" ? pk.cutLean : pk.cut;
  else if (strategy.phase === "lean_bulk") pPerKg = pk.lean_bulk;
  else if (strategy.phase === "recomp") pPerKg = pk.recomp;
  else pPerKg = q.goal === "endurance" ? pk.endurance : pk.maintenance;
  let proteinG = Math.round(pPerKg * refW);

  // Lipides
  const fatPct = cfg.macros.fatPct[strategy.phase];
  const fatMin = cfg.macros.fatMinPerKg[q.sex] * refW;
  let fatG = Math.max(fatMin, (fatPct * calories) / 9);
  fatG = Math.min(fatG, (cfg.macros.fatMaxPct * calories) / 9);

  // Glucides = reste
  let carbsG = (calories - proteinG * 4 - fatG * 9) / 4;
  if (q.goal === "endurance") {
    const minCarbs = cfg.macros.enduranceCarbMinPerKg * q.weightKg;
    if (carbsG < minCarbs) {
      // on réduit les lipides jusqu'au minimum pour libérer des glucides
      const deficitKcal = (minCarbs - carbsG) * 4;
      const newFat = Math.max(fatMin, fatG - deficitKcal / 9);
      carbsG += ((fatG - newFat) * 9) / 4;
      fatG = newFat;
    }
  }
  carbsG = Math.max(0, carbsG);

  // Objectifs de macros choisis (fenêtre « Ajuster ») : ils remplacent le calcul, dans des bornes sûres,
  // et les calories en découlent (jamais sous le plancher de sécurité).
  let customMacros: string[] | undefined;
  const mt = q.macroTargets;
  if (mt && (mt.proteinG || mt.carbsG || mt.fatG)) {
    customMacros = [];
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    if (mt.proteinG) {
      const lo = Math.round(1.2 * refW), hi = Math.round(2.6 * refW);
      proteinG = Math.round(clamp(mt.proteinG, lo, hi));
      if (proteinG !== mt.proteinG) customMacros.push(`Protéines ramenées à ${proteinG} g (repère sûr : ${lo} à ${hi} g par jour).`);
    }
    if (mt.fatG) {
      // Choix explicite : on accepte jusqu'au plancher absolu (0,5 g/kg), plus bas que le repère par défaut.
      const lo = Math.ceil(Math.min(fatMin, 0.5 * refW)), hi = Math.round(2 * q.weightKg);
      fatG = clamp(mt.fatG, lo, hi);
      if (Math.round(fatG) !== mt.fatG) customMacros.push(`Lipides ramenés à ${Math.round(fatG)} g : en dessous de ${lo} g, l'équilibre hormonal peut en pâtir.`);
    }
    if (mt.carbsG) {
      const lo = 130, hi = Math.round(10 * q.weightKg);
      carbsG = clamp(mt.carbsG, lo, hi);
      if (Math.round(carbsG) !== mt.carbsG) customMacros.push(`Glucides ramenés à ${Math.round(carbsG)} g (minimum recommandé : ${lo} g par jour).`);
    }
    const safeFloor = Math.max(floor, q.medical?.includes("eating_disorder_history") ? tdee * 0.9 : 0);
    let kcal = proteinG * 4 + carbsG * 4 + fatG * 9;
    if (kcal < safeFloor) {
      carbsG += (safeFloor - kcal) / 4;
      customMacros.push(`Glucides remontés à ${Math.round(carbsG)} g pour ne pas descendre sous ${Math.round(safeFloor)} kcal (seuil de sécurité).`);
      kcal = safeFloor;
    }
    calories = Math.round(proteinG * 4 + Math.round(carbsG) * 4 + Math.round(fatG) * 9);
    adjustment = calories - tdee;
  }

  const fiberG = Math.max(cfg.macros.fiberMin, Math.round((cfg.macros.fiberPer1000Kcal * calories) / 1000));
  const waterMl = Math.round((cfg.macros.waterMlPerKg * refW) / 50) * 50;
  const waterMlTrainingDay = waterMl + Math.round((cfg.macros.waterMlPerTrainingHour * q.sessionMinutes) / 60 / 50) * 50;

  const weeklyKg = (adjustment * 7) / g.kcalPerKg;
  const expected: [number, number] = weeklyKg < 0
    ? [Math.round(weeklyKg * 100) / 100, Math.round(weeklyKg * 0.6 * 100) / 100]
    : [Math.round(weeklyKg * 0.5 * 100) / 100, Math.round(weeklyKg * 100) / 100];

  return {
    phase: strategy.phase,
    calories,
    adjustmentKcal: Math.round(adjustment),
    adjustmentPct: Math.round((adjustment / tdee) * 1000) / 10,
    proteinG,
    fatG: Math.round(fatG),
    carbsG: Math.round(carbsG),
    fiberG,
    waterMl,
    waterMlTrainingDay,
    referenceWeightKg: Math.round(refW * 10) / 10,
    expectedWeeklyChangeKg: expected,
    floorApplied,
    ...(customMacros ? { customMacros } : {}),
  };
}

export function stepsTarget(q: Questionnaire, phase: Phase, cfg: EngineConfig): number {
  const base = cfg.steps.targets[q.steps];
  return phase === "cut" && q.steps !== "gt12k" ? base + cfg.steps.cutBonus : base;
}
