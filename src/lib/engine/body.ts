import type { BodyCompositionEstimate, PhysicalModel, Questionnaire, Sex } from "@/lib/types";
import type { EngineConfig } from "./config";
import { findModel } from "@/data/physicalModels";

export function ageFromBirthDate(birthDate: string, today: Date = new Date()): number {
  const b = new Date(birthDate + "T00:00:00");
  if (Number.isNaN(b.getTime())) return NaN;
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return age;
}

export function bmi(weightKg: number, heightCm: number): number {
  const h = heightCm / 100;
  return weightKg / (h * h);
}

/** Deurenberg 1991 : MG% = 1,20 × IMC + 0,23 × âge − 10,8 × sexe(H=1) − 5,4 */
export function deurenbergBodyFat(bmiValue: number, age: number, sex: Sex): number {
  return 1.2 * bmiValue + 0.23 * age - 10.8 * (sex === "male" ? 1 : 0) - 5.4;
}

/** Méthode US Navy (Hodgdon & Beckett 1984), mesures en cm. */
export function navyBodyFat(sex: Sex, heightCm: number, waistCm: number, neckCm: number, hipCm?: number): number | null {
  if (sex === "male") {
    if (waistCm - neckCm <= 0) return null;
    return 495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450;
  }
  if (!hipCm || waistCm + hipCm - neckCm <= 0) return null;
  return 495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.221 * Math.log10(heightCm)) - 450;
}

const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v));
const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Estimation de la composition corporelle.
 * Priorité : mesure déclarée fiable > méthode Navy > combinaison silhouette + IMC > IMC seul.
 * La silhouette n'est JAMAIS utilisée seule : c'est un repère visuel.
 */
export function estimateBodyComposition(q: Questionnaire, age: number, models: PhysicalModel[], cfg: EngineConfig): BodyCompositionEstimate {
  const b = bmi(q.weightKg, q.heightCm);
  const bmiBf = deurenbergBodyFat(b, age, q.sex);
  const details: string[] = [`IMC ${round1(b)} → estimation Deurenberg ${round1(bmiBf)} %`];
  const finish = (bf: number, range: [number, number], confidence: BodyCompositionEstimate["confidence"], method: string, katchReliable: boolean): BodyCompositionEstimate => {
    const v = clamp(bf, cfg.bodyComposition.clamp);
    return {
      bodyFatPct: round1(v),
      rangePct: [round1(clamp(range[0], cfg.bodyComposition.clamp)), round1(clamp(range[1], cfg.bodyComposition.clamp))],
      leanMassKg: round1(q.weightKg * (1 - v / 100)),
      confidence,
      method,
      details,
      bmi: round1(b),
      katchReliable,
    };
  };

  // 1) Mesure déclarée
  if (q.measuredBodyFat && q.measuredBodyFat > 3 && q.measuredBodyFat < 65 && q.bodyFatMethod && q.bodyFatMethod !== "navy") {
    const reliable = q.bodyFatMethod === "dexa" || q.bodyFatMethod === "calipers";
    const err = q.bodyFatMethod === "dexa" ? 2 : q.bodyFatMethod === "calipers" ? 3.5 : 5;
    details.push(`Mesure déclarée (${q.bodyFatMethod}) : ${q.measuredBodyFat} % (±${err})`);
    return finish(q.measuredBodyFat, [q.measuredBodyFat - err, q.measuredBodyFat + err], reliable ? "high" : "medium", `Mesure ${q.bodyFatMethod}`, reliable);
  }

  // 2) Méthode Navy si mensurations
  if (q.waistCm && q.neckCm) {
    const navy = navyBodyFat(q.sex, q.heightCm, q.waistCm, q.neckCm, q.hipCm);
    if (navy !== null && Number.isFinite(navy) && navy > 3 && navy < 65) {
      details.push(`Méthode US Navy : ${round1(navy)} % (±3,5)`);
      return finish(navy, [navy - 3.5, navy + 3.5], "medium", "Mensurations (US Navy)", true);
    }
  }

  // 3) Silhouette + IMC
  const model = q.currentBody !== "unknown" ? findModel(models, q.currentBody, q.sex, "current") : undefined;
  if (model) {
    const [lo, hi] = model.bodyFatRange;
    const mid = (lo + hi) / 2;
    const w = model.muscle >= 0.75 ? cfg.bodyComposition.silhouetteWeightMuscular : cfg.bodyComposition.silhouetteWeight;
    const combined = w * mid + (1 - w) * bmiBf;
    details.push(`Silhouette « ${model.label} » : repère ${lo}-${hi} % (poids ${Math.round(w * 100)} %)`);
    const disagreement = Math.abs(mid - bmiBf);
    if (disagreement > 8) details.push("Écart important entre silhouette et IMC : estimation peu précise, à affiner avec des mensurations.");
    const spread = Math.max((hi - lo) / 2 + 2, disagreement / 2);
    return finish(combined, [combined - spread, combined + spread], disagreement > 8 ? "low" : "medium", "Silhouette + IMC", false);
  }

  // 4) IMC seul
  details.push("Silhouette non renseignée : estimation par l'IMC uniquement (peu précise chez les personnes musclées).");
  return finish(bmiBf, [bmiBf - 5, bmiBf + 5], "low", "IMC (Deurenberg)", false);
}
