import { describe, expect, it } from "vitest";
import {
  extraKcalPerWeek,
  extraSessionKcal,
  generatePlan,
  onceExtraKcalByDay,
  pruneExpiredExtras,
  weekBalance,
  weekMondayISO,
} from "@/lib/engine";
import { FOOD_BY_ID } from "@/data/foods";
import { EXERCISES } from "@/data/exercises";
import type { ExtraSession, Questionnaire } from "@/lib/types";
import { cfg, content, makeQ, TODAY } from "./fixtures";

const WEEK = weekMondayISO(TODAY); // lundi 14/12/2026
const plan = (over: Partial<Questionnaire> = {}) => generatePlan(makeQ(over), content, cfg, TODAY);
const cardio: ExtraSession = { id: "c1", kind: "cardio", minutes: 45, cardio: "run", intensity: "moderate" };
const booster: ExtraSession = { id: "b1", kind: "booster", minutes: 30, focus: ["chest", "arms"] };
const byId = new Map(EXERCISES.map((e) => [e.id, e]));

describe("séances en plus", () => {
  it("calcule la dépense d'une séance selon type, durée, intensité et poids", () => {
    const run = extraSessionKcal(cardio, 80, cfg, "fat_loss");
    const walk = extraSessionKcal({ ...cardio, cardio: "walk" }, 80, cfg, "fat_loss");
    const hard = extraSessionKcal({ ...cardio, intensity: "hard" }, 80, cfg, "fat_loss");
    const heavier = extraSessionKcal(cardio, 100, cfg, "fat_loss");
    expect(run).toBeGreaterThan(300);
    expect(run).toBeLessThan(600);
    expect(walk).toBeLessThan(run);
    expect(hard).toBeGreaterThan(run);
    expect(heavier).toBeGreaterThan(run);
    expect(extraSessionKcal(booster, 80, cfg, "fat_loss")).toBeGreaterThan(50);
  });

  it("une séance récurrente augmente la dépense et donc les calories", () => {
    const base = plan();
    const more = plan({ extraSessions: [cardio] });
    expect(extraKcalPerWeek(makeQ({ extraSessions: [cardio] }), cfg)).toBeGreaterThan(300);
    expect(more.energy.tdee).toBeGreaterThan(base.energy.tdee);
    expect(more.nutrition.calories).toBeGreaterThan(base.nutrition.calories);
    expect(more.energy.extraKcalPerWeek).toBeGreaterThan(0);
  });

  it("une séance ponctuelle ne change pas les calories de base", () => {
    const base = plan();
    const once = plan({ extraSessions: [{ ...cardio, once: WEEK }] });
    expect(once.energy.tdee).toBe(base.energy.tdee);
    expect(once.nutrition.calories).toBe(base.nutrition.calories);
  });

  it("le rappel ciblé apparaît hors rotation et ajoute du volume sur ses muscles", () => {
    const base = plan();
    const more = plan({ extraSessions: [booster] });
    const day = more.training.days.find((d) => d.id === "XTRA_b1");
    expect(day).toBeDefined();
    expect(day!.extra?.kind).toBe("booster");
    expect(day!.estimatedMinutes).toBeLessThanOrEqual(33);
    expect(day!.exercises.some((p) => byId.get(p.exerciseId)?.primary.includes("chest"))).toBe(true);
    expect(more.training.rotation).toEqual(base.training.rotation);
    expect(more.training.weeklyVolume.chest).toBeGreaterThan(base.training.weeklyVolume.chest ?? 0);
    expect(more.training.rationale.join(" ")).toMatch(/Séances en plus/);
  });

  it("la séance cardio en plus est une séance simple en minutes", () => {
    const d = plan({ extraSessions: [cardio] }).training.days.find((x) => x.id === "COND_X_c1")!;
    expect(d.name).toMatch(/Cardio/);
    expect(d.exercises).toHaveLength(1);
    expect(d.exercises[0].repRange).toEqual([45, 45]);
    expect(byId.has(d.exercises[0].exerciseId)).toBe(true);
  });

  it("une séance ponctuelle n'existe que pendant sa semaine", () => {
    const once = { ...booster, once: WEEK };
    expect(plan({ extraSessions: [once] }).training.days.some((d) => d.id === "XTRA_b1")).toBe(true);
    const nextWeek = new Date("2026-12-22T12:00:00");
    const later = generatePlan(makeQ({ extraSessions: [once] }), content, cfg, nextWeek);
    expect(later.training.days.some((d) => d.id === "XTRA_b1")).toBe(false);
  });

  it("une séance de muscu en plus chaque semaine raccourcit l'estimation du délai", () => {
    const over = { goal: "muscle_gain" as const, daysPerWeek: 3 as const };
    const base = plan(over).timeline.totalWeeks;
    const more = plan({ ...over, extraSessions: [{ ...booster, kind: "full", minutes: 60 }, { ...booster, id: "b2" }] }).timeline.totalWeeks;
    expect(more[1]).toBeLessThanOrEqual(base[1]);
    expect(more[0] + more[1]).toBeLessThan(base[0] + base[1]);
  });

  it("répartit la dépense des séances ponctuelles par jour et retire les séances passées", () => {
    const q = makeQ({ extraSessions: [{ ...cardio, once: WEEK, weekday: 2 }, { ...booster, once: "2026-12-07" }, booster] });
    const byDay = onceExtraKcalByDay(q, cfg, TODAY);
    expect(byDay[2]).toBeGreaterThan(300);
    expect(byDay.filter((k) => k > 0)).toHaveLength(1);
    const pruned = pruneExpiredExtras(q, TODAY)!;
    expect(pruned.extraSessions!.map((e) => e.id)).toEqual(["c1", "b1"]);
    expect(pruneExpiredExtras(pruned, TODAY)).toBeNull();
  });

  it("l'équilibre de la semaine ajoute la dépense des séances ponctuelles", () => {
    const p = plan();
    const wednesday = new Date("2026-12-16T09:00:00");
    const extra = [0, 0, 0, 0, 400, 0, 0]; // vendredi
    const without = weekBalance(p.nutrition, makeQ(), [], FOOD_BY_ID, { now: wednesday });
    const withExtra = weekBalance(p.nutrition, makeQ(), [], FOOD_BY_ID, { now: wednesday, extraKcal: extra });
    expect(withExtra.extraKcal).toBe(400);
    expect(withExtra.recommended.kcal).toBeGreaterThan(without.recommended.kcal);
    expect(withExtra.messages.join(" ")).toMatch(/Séance en plus cette semaine/);
  });
});
