import { describe, expect, it } from "vitest";
import { applyAdjustments, generatePlan, generateTrainingProgram, parseCommand, redistributeDays } from "@/lib/engine";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import { cfg, content, makeQ, TODAY } from "./fixtures";

const q = makeQ({ structure: "structured", daysPerWeek: 4 });
const program = generateTrainingProgram(q, 30, true, EXERCISES, cfg, TODAY);
const ctx = { exercises: EXERCISES, foods: FOODS, program, currentCalories: 2200, questionnaire: q };
const run = (text: string) => {
  const p = parseCommand(text, ctx);
  return { ...p, res: applyAdjustments(q, p.actions, ctx) };
};

describe("analyseur de demandes (sans IA)", () => {
  it("planning qui change chaque semaine → flexible", () => {
    const r = run("je ne peux pas aller à la salle tout le temps le même jour chaque semaine, ça change");
    expect(r.res.questionnaire.structure).toBe("flexible");
  });
  it("jours précis", () => {
    const r = run("je peux m'entraîner lundi, mercredi et samedi");
    expect(r.res.questionnaire.trainingDays).toEqual([0, 2, 5]);
    expect(r.res.questionnaire.daysPerWeek).toBe(3);
  });
  it("jour impossible → redistribution", () => {
    const r = run("je ne peux pas le mardi");
    expect(r.res.questionnaire.trainingDays).not.toContain(1);
    expect(r.res.questionnaire.trainingDays).toHaveLength(4);
  });
  it("machines, durée, séances", () => {
    const r = run("je préfère les machines, séances de 45 min, 3 séances par semaine");
    expect(r.res.questionnaire.equipmentPref).toBe("machines");
    expect(r.res.questionnaire.sessionMinutes).toBe(45);
    expect(r.res.questionnaire.daysPerWeek).toBe(3);
  });
  it("aliments et exercices refusés", () => {
    const r = run("je n'aime pas le brocoli et le saumon, mais j'aime bien les amandes");
    expect(r.res.questionnaire.dislikes).toEqual(expect.arrayContaining(["broccoli", "salmon"]));
    const r2 = run("enlève le soulevé de terre");
    expect(r2.res.questionnaire.excludedExercises?.length).toBeGreaterThan(0);
  });
  it("faim → calories augmentées, bornées", () => {
    const r = run("j'ai tout le temps faim");
    expect(r.res.calories).toBe(2350);
  });
  it("douleur → zone protégée", () => {
    const r = run("j'ai mal à l'épaule");
    expect(r.res.questionnaire.injuries).toContain("shoulder");
  });
  it.each([
    "Les jambes c'est mon point fort, mes points faibles : dos et pecs",
    "Je préfère pecs-biceps / dos-triceps / jambes / épaules avec abdos à chaque séance",
    "Mes jours de salle changent chaque semaine",
    "Je peux y aller lundi, mercredi et samedi",
    "Je préfère les machines",
    "Je n'aime pas le brocoli ni le saumon",
    "Séances de 45 min",
    "J'ai tout le temps faim",
  ])("suggestion comprise : %s", (text) => {
    const p = parseCommand(text, ctx);
    expect(p.understood).toBe(true);
    expect(p.actions.some((a) => a.type === "add_note" || a.type === "exclude_exercises" && /pec|dos/.test(text))).toBe(false);
  });
  it("passage en salle puis préférence machines dans la même phrase", () => {
    const home = makeQ({ location: "home_equipment" });
    const p = parseCommand("je m'entraîne à la salle maintenant, je préfère les machines", { ...ctx, questionnaire: home });
    const res = applyAdjustments(home, p.actions, ctx);
    expect(res.questionnaire.location).toBe("gym");
    expect(res.questionnaire.equipmentPref).toBe("machines");
  });
  it("nom exact d'exercice → uniquement cet exercice", () => {
    const home = makeQ({ location: "home_equipment" });
    const p = parseCommand("je n'aime pas le soulevé de terre", { ...ctx, program: undefined, questionnaire: home });
    expect(p.actions[0].ids).toEqual(["deadlift"]);
  });
  it("phrase non comprise → aucune action", () => {
    expect(run("bonjour").understood).toBe(false);
  });
});

describe("validation des actions (IA)", () => {
  it("ignore les identifiants inconnus et borne les valeurs", () => {
    const res = applyAdjustments(q, [
      { type: "exclude_exercises", ids: ["inexistant"] },
      { type: "set_sessions_per_week", number: 9 },
      { type: "set_calories", number: 300 },
      { type: "set_diet", text: "carnivore" },
    ], ctx);
    expect(res.questionnaire.excludedExercises ?? []).toEqual([]);
    expect(res.questionnaire.daysPerWeek).toBe(6);
    expect(res.calories).toBeUndefined();
    expect(res.questionnaire.diet).toBe("omnivore");
  });
  it("le plan régénéré respecte les garde-fous", () => {
    const res = applyAdjustments(q, [{ type: "set_calories", number: 900 }], ctx);
    // 900 kcal est refusé dès la validation (< 800 ignoré, sinon borné par rebuildPlan)
    const plan = generatePlan(res.questionnaire, content, cfg, TODAY);
    expect(plan.nutrition.calories).toBeGreaterThanOrEqual(1500);
  });
  it("redistribue en gardant des repos", () => {
    const d = redistributeDays([0, 1, 3, 4], [1], 4);
    expect(d).toHaveLength(4);
    expect(d).not.toContain(1);
    expect(redistributeDays([0, 2, 4], [0, 2], 3)).toHaveLength(3);
  });
});
