import type { Exercise, GeneratedPlan, Questionnaire } from "@/lib/types";
import type { EngineConfig } from "./config";
import { calorieBounds, generatePlan, type PlanContent } from "./plan";
import { candidatesFor, LOCATION_EQUIPMENT, swapExercise } from "./training";

export interface PlanState {
  plan: GeneratedPlan;
  calorieOverride?: number;
  swaps: Record<string, string>;
}

export interface RebuildOptions {
  /** undefined : conserve l'ajustement existant ; null : revient au calcul automatique ; nombre : nouvelle cible. */
  calories?: number | null;
  stepsTarget?: number;
  /** Conserve l'historique du plan (date de création, début du cycle) et les remplacements d'exercices. */
  preserve?: boolean;
  now?: Date;
}

/**
 * Régénère le plan à partir d'un questionnaire modifié, en gardant ce que la personne
 * a déjà ajusté (remplacements d'exercices encore compatibles, calories, cycle en cours).
 * Les garde-fous du moteur s'appliquent toujours.
 */
export function rebuildPlan(prev: PlanState | null, q: Questionnaire, content: PlanContent, cfg: EngineConfig, opts: RebuildOptions = {}): PlanState {
  const now = opts.now ?? new Date();
  const preserve = opts.preserve ?? true;
  let plan = generatePlan(q, content, cfg, now);

  let calorieOverride: number | undefined;
  const requested = opts.calories === undefined ? (preserve ? prev?.calorieOverride : undefined) : (opts.calories ?? undefined);
  if (requested !== undefined) {
    const b = calorieBounds(q, plan, cfg);
    calorieOverride = Math.min(b.max, Math.max(b.min, Math.round(requested / 10) * 10));
    plan = generatePlan(q, content, cfg, now, calorieOverride);
  }

  let swaps: Record<string, string> = {};
  if (preserve && prev) {
    plan = { ...plan, createdAt: prev.plan.createdAt, training: { ...plan.training, generatedAt: prev.plan.training.generatedAt } };
    // Objectif de pas éventuellement ajusté à la main : conservé tant que la phase ne change pas.
    if (prev.plan.nutrition.phase === plan.nutrition.phase) plan.stepsTarget = prev.plan.stepsTarget;
    const byId = new Map<string, Exercise>(content.exercises.map((e) => [e.id, e]));
    const ctx = { exercises: content.exercises, equipment: LOCATION_EQUIPMENT[q.location], injuries: q.injuries, level: q.level, goal: q.goal, excluded: q.excludedExercises };
    for (const [key, exId] of Object.entries(prev.swaps)) {
      const [dayId, slotId] = key.split(":");
      const slot = plan.training.days.find((d) => d.id === dayId)?.exercises.find((p) => p.slotId === slotId);
      const ex = byId.get(exId);
      if (!slot || !ex) continue;
      const allowed = candidatesFor(ex.pattern, ctx, true).some((c) => c.id === exId);
      if (!allowed) continue;
      plan = { ...plan, training: swapExercise(plan.training, dayId, slotId, exId) };
      swaps[key] = exId;
    }
  }
  if (opts.stepsTarget !== undefined) plan.stepsTarget = Math.round(Math.min(20000, Math.max(3000, opts.stepsTarget)) / 500) * 500;
  if (!preserve) swaps = {};
  return { plan, calorieOverride, swaps };
}

