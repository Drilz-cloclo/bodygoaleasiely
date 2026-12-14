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
  return enforceSafety(merge(DEFAULT_ENGINE_CONFIG, overrides) as EngineConfig);
}

/**
 * Garde-fous non administrables : même une configuration modifiée ne peut pas produire
 * de régime extrême. Les valeurs hors bornes sont ramenées dans les limites.
 */
export const SAFETY_LIMITS = {
  minKcalFloor: { male: 1500, female: 1200 },
  maxDeficitPct: 0.25,
  maxWeeklyLossPct: 1.0,
  maxSurplusPct: 0.15,
  proteinPerKg: [1.2, 2.5] as [number, number],
  fatMinPerKgFloor: 0.5,
  fatPctRange: [0.2, 0.4] as [number, number],
};

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const mapValues = <T extends Record<string, number>>(o: T, f: (v: number) => number): T =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)])) as T;

export function enforceSafety(c: EngineConfig): EngineConfig {
  const L = SAFETY_LIMITS;
  return {
    ...c,
    goals: {
      ...c.goals,
      cutDeficitPct: mapValues(c.goals.cutDeficitPct, (v) => clamp(v, 0, L.maxDeficitPct)),
      recompDeficitPct: mapValues(c.goals.recompDeficitPct, (v) => clamp(v, 0, L.maxDeficitPct)),
      maxWeeklyLossPct: mapValues(c.goals.maxWeeklyLossPct, (v) => clamp(v, 0.1, L.maxWeeklyLossPct)),
      surplusPct: mapValues(c.goals.surplusPct, (v) => clamp(v, 0, L.maxSurplusPct)),
      minKcal: {
        male: Math.max(L.minKcalFloor.male, c.goals.minKcal.male || 0),
        female: Math.max(L.minKcalFloor.female, c.goals.minKcal.female || 0),
      },
    },
    macros: {
      ...c.macros,
      proteinPerKg: mapValues(c.macros.proteinPerKg, (v) => clamp(v, ...L.proteinPerKg)),
      fatPct: mapValues(c.macros.fatPct, (v) => clamp(v, ...L.fatPctRange)),
      fatMinPerKg: mapValues(c.macros.fatMinPerKg, (v) => Math.max(L.fatMinPerKgFloor, v || 0)),
    },
  };
}

/**
 * Valide une surcharge de règles saisie dans l'administration :
 * clés inconnues, types différents des valeurs par défaut, valeurs hors garde-fous.
 */
export function validateRules(overrides: unknown): string[] {
  const errors: string[] = [];
  if (overrides === null) return errors;
  if (typeof overrides !== "object" || Array.isArray(overrides)) return ["La configuration doit être un objet JSON."];
  const walk = (base: unknown, over: unknown, path: string) => {
    if (over === undefined) return;
    if (base === undefined) {
      errors.push(`Clé inconnue : ${path}`);
      return;
    }
    if (Array.isArray(base)) {
      if (!Array.isArray(over)) errors.push(`${path} doit être une liste.`);
      return;
    }
    if (typeof base === "object" && base !== null) {
      if (typeof over !== "object" || over === null || Array.isArray(over)) {
        errors.push(`${path} doit être un objet.`);
        return;
      }
      const baseObj = base as Record<string, unknown>;
      // Les tables indexées par des nombres (ex. minutes) acceptent de nouvelles clés
      const open = Object.keys(baseObj).every((k) => /^\d+$/.test(k));
      for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
        if (open && !(k in baseObj)) continue;
        walk(baseObj[k], v, path ? `${path}.${k}` : k);
      }
      return;
    }
    if (typeof base !== typeof over) errors.push(`${path} doit être de type ${typeof base}.`);
  };
  walk(DEFAULT_ENGINE_CONFIG, overrides, "");
  if (errors.length) return errors;
  const merged = (() => {
    const m = (base: unknown, over: unknown): unknown => {
      if (over === undefined || over === null || typeof base !== "object" || base === null || Array.isArray(base)) return over ?? base;
      const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
      for (const [k, v] of Object.entries(over as Record<string, unknown>)) out[k] = m((base as Record<string, unknown>)[k], v);
      return out;
    };
    return m(DEFAULT_ENGINE_CONFIG, overrides) as EngineConfig;
  })();
  const safe = enforceSafety(merged);
  const diff = (a: unknown, b: unknown, path: string) => {
    if (typeof a === "number" && typeof b === "number") {
      if (a !== b) errors.push(`${path} = ${a} est hors des garde-fous (ramené à ${b}).`);
      return;
    }
    if (a && b && typeof a === "object" && typeof b === "object") {
      for (const k of Object.keys(b as object)) diff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], path ? `${path}.${k}` : k);
    }
  };
  diff({ goals: merged.goals, macros: merged.macros }, { goals: safe.goals, macros: safe.macros }, "");
  return errors;
}

export type { DeepPartial };
