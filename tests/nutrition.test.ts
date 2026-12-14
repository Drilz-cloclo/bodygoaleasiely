import { describe, expect, it } from "vitest";
import {
  ageFromBirthDate,
  bmi,
  computeNutritionTargets,
  decideStrategy,
  deurenbergBodyFat,
  estimateBodyComposition,
  estimateEnergy,
  generatePlan,
  katchMcArdle,
  mergeConfig,
  mifflinStJeor,
  navyBodyFat,
  nonExercisePal,
  PlanInputError,
  referenceWeight,
} from "@/lib/engine";
import { cfg, content, makeQ, TODAY } from "./fixtures";

const models = content.models;

describe("formules de base", () => {
  it("Mifflin-St Jeor homme et femme", () => {
    expect(mifflinStJeor("male", 80, 180, 30)).toBeCloseTo(1780, 5);
    expect(mifflinStJeor("female", 60, 165, 25)).toBeCloseTo(1345.25, 5);
  });
  it("Katch-McArdle", () => {
    expect(katchMcArdle(60)).toBeCloseTo(1666, 5);
  });
  it("IMC et Deurenberg", () => {
    expect(bmi(80, 180)).toBeCloseTo(24.69, 2);
    expect(deurenbergBodyFat(bmi(80, 180), 30, "male")).toBeCloseTo(20.33, 1);
  });
  it("Méthode US Navy (homme)", () => {
    expect(navyBodyFat("male", 180, 85, 38)).toBeCloseTo(16.1, 0);
    expect(navyBodyFat("male", 180, 30, 38)).toBeNull();
    expect(navyBodyFat("female", 165, 75, 33)).toBeNull(); // tour de hanches requis
  });
  it("âge calculé automatiquement", () => {
    expect(ageFromBirthDate("1996-06-01", TODAY)).toBe(30);
    expect(ageFromBirthDate("1996-12-15", TODAY)).toBe(29);
  });
});

describe("composition corporelle", () => {
  it("priorité à une mesure fiable (DEXA) et active Katch-McArdle", () => {
    const c = estimateBodyComposition(makeQ({ measuredBodyFat: 18, bodyFatMethod: "dexa" }), 30, models, cfg);
    expect(c.bodyFatPct).toBe(18);
    expect(c.confidence).toBe("high");
    expect(c.katchReliable).toBe(true);
    const e = estimateEnergy(makeQ(), 30, c, cfg);
    expect(e.bmrFormula).toBe("katch_mcardle");
  });
  it("l'impédancemètre n'active pas Katch-McArdle", () => {
    const c = estimateBodyComposition(makeQ({ measuredBodyFat: 18, bodyFatMethod: "impedance" }), 30, models, cfg);
    expect(c.katchReliable).toBe(false);
  });
  it("la silhouette n'est jamais utilisée seule (combinée à l'IMC)", () => {
    const c = estimateBodyComposition(makeQ({ currentBody: "average" }), 30, models, cfg);
    // silhouette 17-22 → 19,5 ; IMC → 20,33 ; 0,6 × 19,5 + 0,4 × 20,33 = 19,83
    expect(c.bodyFatPct).toBeCloseTo(19.8, 1);
    expect(c.method).toBe("Silhouette + IMC");
    expect(c.katchReliable).toBe(false);
  });
  it("« Je ne sais pas » → IMC seul, confiance faible", () => {
    const c = estimateBodyComposition(makeQ({ currentBody: "unknown" }), 30, models, cfg);
    expect(c.confidence).toBe("low");
  });
});

describe("dépense et cibles", () => {
  it("facteur d'activité hors sport", () => {
    expect(nonExercisePal(makeQ(), cfg)).toBeCloseTo(1.35, 5);
    expect(nonExercisePal(makeQ({ dailyActivity: "very_active", steps: "gt12k", jobType: "physical" }), cfg)).toBeCloseTo(1.625, 5);
  });
  it("TDEE = BMR × PAL + dépense des séances", () => {
    const q = makeQ();
    const c = estimateBodyComposition(q, 30, models, cfg);
    const e = estimateEnergy(q, 30, c, cfg);
    expect(e.bmrUsed).toBe(1780);
    expect(e.tdee).toBeGreaterThan(e.bmrUsed * 1.35);
    expect(e.tdeeRange[0]).toBeLessThan(e.tdee);
  });

  const targetsFor = (over = {}) => {
    const q = makeQ(over);
    const c = estimateBodyComposition(q, 30, models, cfg);
    const e = estimateEnergy(q, 30, c, cfg);
    const s = decideStrategy(q, c, models, cfg);
    return { q, c, e, s, t: computeNutritionTargets(q, c, e, s, cfg) };
  };

  it("perte de graisse : déficit modéré (≤ 25 %), macros cohérentes avec les calories", () => {
    const { t, e } = targetsFor();
    expect(t.phase).toBe("cut");
    expect(t.adjustmentKcal).toBeLessThan(0);
    expect(Math.abs(t.adjustmentKcal) / e.tdee).toBeLessThanOrEqual(0.25);
    const sum = t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9;
    expect(Math.abs(sum - t.calories)).toBeLessThan(15);
    expect(t.proteinG).toBe(160); // 2,0 g/kg × 80 kg
    expect(t.fiberG).toBeGreaterThanOrEqual(25);
  });
  it("prise de muscle : surplus positif si masse grasse raisonnable", () => {
    const { t, s } = targetsFor({ goal: "muscle_gain", currentBody: "lean_athletic", weightKg: 72 });
    expect(s.phase).toBe("lean_bulk");
    expect(t.adjustmentKcal).toBeGreaterThan(0);
  });
  it("prise de muscle avec masse grasse élevée → recomposition expliquée", () => {
    const { s } = targetsFor({ goal: "muscle_gain", currentBody: "overweight", weightKg: 100 });
    expect(s.phase).toBe("recomp");
    expect(s.rationale.join(" ")).toMatch(/recomposition/);
  });
  it("perte de graisse déjà très sec → maintien + avertissement", () => {
    const { s } = targetsFor({ currentBody: "very_lean", weightKg: 66, measuredBodyFat: 7, bodyFatMethod: "dexa" });
    expect(s.phase).toBe("maintenance");
    expect(s.warnings.length).toBeGreaterThan(0);
  });
  it("plancher de sécurité : jamais sous le métabolisme de base ni sous 1 200 kcal (F)", () => {
    const { t, e } = targetsFor({ sex: "female", heightCm: 152, weightKg: 47, currentBody: "average", dailyActivity: "very_sedentary", steps: "lt5k", daysPerWeek: 2, sessionMinutes: 30 });
    expect(t.calories).toBeGreaterThanOrEqual(1200);
    expect(t.calories).toBeGreaterThanOrEqual(e.bmrUsed);
  });
  it("protéines calculées sur un poids ajusté en cas d'IMC élevé", () => {
    const rw = referenceWeight(130, 175, cfg);
    expect(rw).toBeLessThan(130);
    expect(rw).toBeCloseTo(25 * 1.75 ** 2 + 0.25 * (130 - 25 * 1.75 ** 2), 5);
    const { t } = targetsFor({ weightKg: 130, heightCm: 175, currentBody: "heavy" });
    expect(t.proteinG).toBeLessThan(2.0 * 130);
  });
  it("endurance : glucides ≥ 4 g/kg lorsque c'est possible", () => {
    const { t, q } = targetsFor({ goal: "endurance", currentBody: "lean_athletic", weightKg: 70, daysPerWeek: 5 });
    expect(t.carbsG).toBeGreaterThanOrEqual(4 * q.weightKg - 1);
  });
  it("la configuration admin surcharge les paramètres", () => {
    const custom = mergeConfig({ macros: { proteinPerKg: { cut: 2.2 } } });
    expect(custom.macros.proteinPerKg.cut).toBe(2.2);
    expect(custom.macros.proteinPerKg.lean_bulk).toBe(cfg.macros.proteinPerKg.lean_bulk);
  });
});

describe("plan complet et sécurité", () => {
  it("refuse les mineurs", () => {
    expect(() => generatePlan(makeQ({ birthDate: "2010-01-01" }), content, cfg, TODAY)).toThrow(PlanInputError);
  });
  it("grossesse : aucun déficit", () => {
    const p = generatePlan(makeQ({ sex: "female", heightCm: 165, weightKg: 70, medical: ["pregnancy"] }), content, cfg, TODAY);
    expect(p.nutrition.adjustmentKcal).toBeGreaterThanOrEqual(-5); // arrondi à 10 kcal
    expect(p.nutrition.phase).toBe("maintenance");
    expect(p.safety.level).toBe("consult");
  });
  it("antécédent de TCA : déficit limité à 10 %", () => {
    const p = generatePlan(makeQ({ weightKg: 100, currentBody: "overweight", medical: ["eating_disorder_history"] }), content, cfg, TODAY);
    expect(p.nutrition.adjustmentPct).toBeGreaterThanOrEqual(-10.5);
  });
  it("IMC < 18,5 et objectif perte de graisse : pas de déficit", () => {
    const p = generatePlan(makeQ({ weightKg: 56, currentBody: "very_lean" }), content, cfg, TODAY);
    expect(p.nutrition.adjustmentKcal).toBeGreaterThanOrEqual(0);
    expect(p.safety.alerts.join(" ")).toMatch(/18,5/);
  });
  it("délai présenté comme une fourchette prudente, faisabilité long terme pour le bodybuilding", () => {
    const p = generatePlan(makeQ({ targetBody: "bodybuilding", level: "beginner", trainingYears: "none" }), content, cfg, TODAY);
    expect(p.timeline.totalWeeks[1]).toBeGreaterThan(p.timeline.totalWeeks[0]);
    expect(p.timeline.feasibility).toBe("long_term");
    expect(p.timeline.notes.join(" ")).toMatch(/génétique/);
  });
  it("le plan expose hypothèses et limites", () => {
    const p = generatePlan(makeQ(), content, cfg, TODAY);
    expect(p.assumptions.length).toBeGreaterThan(3);
    expect(p.limits.join(" ")).toMatch(/estimations/);
    expect(p.age).toBe(30);
  });
});

describe("calorieBounds", async () => {
  const { calorieBounds, generatePlan, DEFAULT_ENGINE_CONFIG } = await import("@/lib/engine");
  const { PHYSICAL_MODELS } = await import("@/data/physicalModels");
  const { EXERCISES } = await import("@/data/exercises");
  const content = { models: PHYSICAL_MODELS, exercises: EXERCISES };
  it("ne descend jamais sous le métabolisme de base ni le minimum par sexe", () => {
    const q = makeQ({ sex: "female", weightKg: 52, heightCm: 160 });
    const plan = generatePlan(q, content, DEFAULT_ENGINE_CONFIG, TODAY);
    const b = calorieBounds(q, plan, DEFAULT_ENGINE_CONFIG);
    expect(b.min).toBeGreaterThanOrEqual(1200);
    expect(b.min).toBeGreaterThanOrEqual(plan.energy.bmrUsed);
    expect(b.max).toBeGreaterThan(b.min);
  });
  it("limite le déficit à 10 % en cas d'antécédent de TCA et l'interdit en cas de grossesse", () => {
    const qa = makeQ({ medical: ["eating_disorder_history"], currentBody: "overweight", goal: "fat_loss" });
    const pa = generatePlan(qa, content, DEFAULT_ENGINE_CONFIG, TODAY);
    expect(calorieBounds(qa, pa, DEFAULT_ENGINE_CONFIG).min).toBeGreaterThanOrEqual(Math.round(pa.energy.tdee * 0.9) - 10);
    const qp = makeQ({ sex: "female", medical: ["pregnancy"] });
    const pp = generatePlan(qp, content, DEFAULT_ENGINE_CONFIG, TODAY);
    expect(calorieBounds(qp, pp, DEFAULT_ENGINE_CONFIG).min).toBeGreaterThanOrEqual(pp.energy.tdee - 10);
  });
});
