import { describe, expect, it } from "vitest";
import { DEFAULT_ENGINE_CONFIG, mergeConfig, validateRules } from "@/lib/engine/config";

describe("validateRules / garde-fous", () => {
  it("accepte une surcharge valide", () => {
    expect(validateRules({ goals: { cutDeficitPct: { normal: 0.18 } } })).toEqual([]);
  });
  it("refuse les clés inconnues et les mauvais types", () => {
    expect(validateRules({ foo: 1 })[0]).toMatch(/Clé inconnue/);
    expect(validateRules({ goals: { minKcal: { male: "1500" } } })[0]).toMatch(/type number/);
  });
  it("signale les valeurs dangereuses", () => {
    const e = validateRules({ goals: { minKcal: { female: 800 }, cutDeficitPct: { high: 0.5 } } });
    expect(e.some((x) => x.includes("minKcal.female"))).toBe(true);
    expect(e.some((x) => x.includes("cutDeficitPct.high"))).toBe(true);
  });
  it("mergeConfig ramène les valeurs dangereuses dans les limites", () => {
    const c = mergeConfig({ goals: { minKcal: { male: 900, female: 700 }, cutDeficitPct: { high: 0.6 } }, macros: { proteinPerKg: { cut: 5 } } });
    expect(c.goals.minKcal).toEqual({ male: 1500, female: 1200 });
    expect(c.goals.cutDeficitPct.high).toBe(0.25);
    expect(c.macros.proteinPerKg.cut).toBe(2.5);
  });
  it("la configuration par défaut respecte déjà les garde-fous", () => {
    expect(mergeConfig({})).toEqual(DEFAULT_ENGINE_CONFIG);
  });
});
