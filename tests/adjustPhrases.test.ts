import { describe, expect, it } from "vitest";
import { applyAdjustments, generateTrainingProgram, parseCommand } from "@/lib/engine";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import { cfg, makeQ, TODAY } from "./fixtures";

const q = makeQ({ structure: "structured", daysPerWeek: 4, goal: "muscle_gain", level: "intermediate", sessionMinutes: 60 });
const program = generateTrainingProgram(q, 30, true, EXERCISES, cfg, TODAY);
const ctx = { exercises: EXERCISES, foods: FOODS, program, currentCalories: 2200, questionnaire: q };
const run = (text: string) => {
  const p = parseCommand(text, ctx);
  return { types: p.actions.map((a) => a.type), actions: p.actions, q: applyAdjustments(q, p.actions, ctx).questionnaire };
};

describe("analyseur : demandes courantes", () => {
  it("nombre de séances dit autrement", () => {
    expect(run("je veux m'entraîner cinq jours").q.daysPerWeek).toBe(5);
    expect(run("rajoute une séance").q.daysPerWeek).toBe(5);
    expect(run("enlève une séance").q.daysPerWeek).toBe(3);
  });
  it("durée", () => {
    expect(run("je n'ai qu'une demi-heure").q.sessionMinutes).toBe(30);
    expect(run("je veux des séances plus longues").q.sessionMinutes).toBe(90);
  });
  it("objectif", () => {
    expect(run("je veux sécher pour l'été").q.goal).toBe("fat_loss");
    expect(run("je veux perdre du gras et prendre du muscle").q.goal).toBe("recomposition");
    expect(run("je veux être plus fort").q.goal).toBe("strength");
  });
  it("niveau", () => {
    expect(run("c'est trop dur, je suis épuisé").q.level).toBe("beginner");
    expect(run("le programme est trop facile").q.level).toBe("advanced");
  });
  it("points faibles formulés naturellement, sans retirer d'exercice", () => {
    for (const [text, g] of [["mes bras sont trop petits", "arms"], ["je veux des plus gros pecs", "chest"], ["je veux plus de bras", "arms"], ["je veux bosser mes fessiers", "glutes"]] as const) {
      const r = run(text);
      expect(r.q.priorityMuscles, text).toContain(g);
      expect(r.types, text).not.toContain("exclude_exercises");
    }
    const r = run("mes pecs ne poussent pas, les jambes c'est mon point fort");
    expect(r.q.priorityMuscles).toContain("chest");
    expect(r.q.priorityMuscles ?? []).not.toContain("legs");
  });
  it("cardio et sport : séance en plus, jamais retirée par erreur", () => {
    const more = run("plus de cardio");
    expect(more.types).not.toContain("exclude_exercises");
    expect(more.q.extraSessions?.[0]?.kind).toBe("cardio");
    const foot = run("je fais du foot le mardi et le jeudi");
    expect(foot.q.extraSessions?.map((e) => e.weekday)).toEqual([1, 3]);
    expect(foot.q.trainingDays).toEqual(q.trainingDays);
    const run20 = run("ajoute 20 min de course le dimanche");
    expect(run20.q.extraSessions?.[0]).toMatchObject({ cardio: "run", minutes: 20, weekday: 6 });
    expect(run20.q.sessionMinutes).toBe(60);
    expect(run("enlève le cardio").q.excludedExercises).toContain("zone2_cardio");
  });
  it("rappel ciblé ponctuel", () => {
    const e = run("rajoute une séance de rappel bras cette semaine").q.extraSessions?.[0];
    expect(e).toMatchObject({ kind: "booster", focus: ["arms"] });
    expect(e?.once).toBeTruthy();
  });
  it("régime, matériel, douleurs", () => {
    expect(run("je ne mange pas de viande").q.diet).toBe("vegetarian");
    expect(run("je n'ai pas de matériel").q.location).toBe("home_bodyweight");
    expect(run("mon épaule me fait mal").q.injuries).toContain("shoulder");
  });
  it("phrase vague : rien n'est inventé", () => {
    expect(parseCommand("ça marche pas trop le programme", ctx).understood).toBe(false);
  });
});

describe("points faibles : effet réel même avec des séances courtes", () => {
  it.each([30, 45, 60] as const)("séances de %i min : plus de séries pour les bras", async (min) => {
    const { GROUP_MUSCLES } = await import("@/lib/engine");
    const base = makeQ({ daysPerWeek: 3, sessionMinutes: min, structure: "flexible", goal: "muscle_gain" });
    const sets = (v: Record<string, number | undefined>) => GROUP_MUSCLES.arms.reduce((n, m) => n + (v[m] ?? 0), 0);
    const a = generateTrainingProgram(base, 30, true, EXERCISES, cfg, TODAY);
    const b = generateTrainingProgram({ ...base, priorityMuscles: ["arms"] }, 30, true, EXERCISES, cfg, TODAY);
    expect(sets(b.weeklyVolume as never)).toBeGreaterThanOrEqual(sets(a.weeklyVolume as never) + 5);
    expect(b.days.every((d) => d.exercises.length >= a.days[0].exercises.length - 1)).toBe(true);
    expect(b.days.every((d) => d.estimatedMinutes <= min + 4)).toBe(true);
  });
});
