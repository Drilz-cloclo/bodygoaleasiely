// Paramètres du moteur algorithmique. Chaque valeur est documentée dans ALGORITHM_RULES.md
// avec ses références. Les administrateurs peuvent les ajuster depuis /admin (règles algorithmiques)
// sans modifier le code : la configuration est fusionnée avec ces valeurs par défaut.

export const DEFAULT_ENGINE_CONFIG = {
  version: "1.0.0",
  bodyComposition: {
    // Poids de la silhouette vs IMC (Deurenberg) dans l'estimation combinée
    silhouetteWeight: 0.6,
    silhouetteWeightMuscular: 0.8, // l'IMC surestime la masse grasse des profils musclés
    clamp: [4, 60] as [number, number],
  },
  energy: {
    palDeclared: { very_sedentary: 1.2, low: 1.3, moderate: 1.4, very_active: 1.55 },
    palSteps: { lt5k: 1.2, "5to8k": 1.3, "8to12k": 1.4, gt12k: 1.5 },
    jobBonus: { sedentary: 0, standing: 0.05, physical: 0.1 },
    palCap: 1.7,
    // MET nets (MET - 1, le métabolisme de repos étant déjà compté) — Compendium 2011
    netMet: { strength: 3.5, endurance: 5.5 },
    tdeeUncertaintyPct: 10,
  },
  goals: {
    cutDeficitPct: { high: 0.22, normal: 0.2, lean: 0.15 },
    maxWeeklyLossPct: { high: 1.0, normal: 0.75, lean: 0.5 },
    surplusPct: { beginner: 0.1, intermediate: 0.07, advanced: 0.05 },
    recompDeficitPct: { high: 0.12, normal: 0.05, lean: 0 },
    minKcal: { male: 1500, female: 1200 },
    kcalPerKg: 7700,
  },
  // Seuils de masse grasse (%) par sexe
  bfThresholds: {
    male: { lean: 12, high: 25, bulkMax: 20, veryLean: 9 },
    female: { lean: 20, high: 33, bulkMax: 30, veryLean: 17 },
  },
  macros: {
    proteinPerKg: { cut: 2.0, cutLean: 2.3, lean_bulk: 1.8, recomp: 2.0, maintenance: 1.8, endurance: 1.6 },
    fatPct: { cut: 0.25, recomp: 0.27, lean_bulk: 0.27, maintenance: 0.28 },
    fatMinPerKg: { male: 0.6, female: 0.7 },
    fatMaxPct: 0.35,
    enduranceCarbMinPerKg: 4,
    fiberPer1000Kcal: 14,
    fiberMin: 25,
    waterMlPerKg: 35,
    waterMlPerTrainingHour: 500,
    // Au-delà de cet IMC, les protéines sont calculées sur un poids ajusté
    adjustedWeightBmi: 27,
  },
  steps: {
    targets: { lt5k: 6000, "5to8k": 8000, "8to12k": 10000, gt12k: 12000 },
    cutBonus: 1000,
  },
  training: {
    weeklySetsPerMuscle: { beginner: [8, 12], intermediate: [10, 16], advanced: [12, 20] } as Record<string, [number, number]>,
    setSeconds: 45, // durée moyenne d'une série
    warmupMinutes: { 30: 4, 45: 6, 60: 8, 90: 10 } as Record<number, number>,
    maxExercises: { 30: 4, 45: 5, 60: 6, 90: 8 } as Record<number, number>,
    mesocycleWeeks: 5,
    rirByWeek: { beginner: [3, 3, 2, 2, 4], intermediate: [3, 2, 2, 1, 4], advanced: [2, 2, 1, 1, 4] } as Record<string, number[]>,
    deloadVolumeFactor: 0.6,
    lowSleepHours: 6,
    lowSleepVolumeFactor: 0.85,
    olderAgeVolumeFactor: 0.9, // > 55 ans
  },
  adaptation: {
    minDaysWeight: 14,
    minDaysIntake: 10,
    maxStepKcal: 200,
    cutMinLossPctPerWeek: 0.25,
    cutMaxLossPctPerWeek: 1.1,
    bulkMinGainPctPerWeek: 0.1,
    bulkMaxGainPctPerWeek: { beginner: 0.5, intermediate: 0.35, advanced: 0.25 },
  },
};

export type EngineConfig = typeof DEFAULT_ENGINE_CONFIG;

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : DeepPartial<T[K]>) : T[K] };

export function mergeConfig(overrides?: DeepPartial<EngineConfig> | null): EngineConfig {
  if (!overrides) return DEFAULT_ENGINE_CONFIG;
  const merge = (base: unknown, over: unknown): unknown => {
    if (over === undefined || over === null) return base;
    if (typeof base !== "object" || base === null || Array.isArray(base)) return over;
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
      out[k] = merge((base as Record<string, unknown>)[k], v);
    }
    return out;
  };
  return merge(DEFAULT_ENGINE_CONFIG, overrides) as EngineConfig;
}

export type { DeepPartial };
