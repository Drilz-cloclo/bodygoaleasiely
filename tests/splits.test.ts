import { describe, expect, it } from "vitest";
import { applyAdjustments, chooseSplit, detectPriorities, detectSplit, generateTrainingProgram, norm, parseCommand, previewWeek, splitOptions, SPLIT_CATALOG } from "@/lib/engine";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import type { Questionnaire } from "@/lib/types";
import { cfg, makeQ, TODAY } from "./fixtures";

const gen = (q: Partial<Questionnaire>) => generateTrainingProgram(makeQ({ location: "gym", level: "intermediate", ...q }), 30, false, EXERCISES, cfg, TODAY);
const byId = new Map(EXERCISES.map((e) => [e.id, e]));
const LEG_DAYS = ["LO_A", "LO_B", "LEGS"];

const USER_MESSAGE =
  "tu mas mis deux séance jambes dans la semaine alors que c'est mon point fort j'aimerais changer et remplacer par mes points faible (dos / pec) d'ailleurs le programme sportif proposes en des différents qui peuvent amener au même objectif (genre PPL / upper lower ... / moi j'aime bien faire pecs biceps / dos triceps / jambes / épaules avec abdos à chaque séance, j'aimerais que l'ajustement prenne en compte les modif des gens et ajuste la durée du programme etc.";

describe("catalogue de splits", () => {
  it("propose plusieurs organisations compatibles et une seule recommandée", () => {
    const opts = splitOptions(makeQ({ daysPerWeek: 4, level: "intermediate" }));
    expect(opts.filter((o) => o.compatible).length).toBeGreaterThanOrEqual(4);
    expect(opts.filter((o) => o.recommended)).toHaveLength(1);
    expect(opts.find((o) => o.id === "chest_bi_back_tri")?.preview).toEqual(["Pectoraux & Biceps", "Dos & Triceps", "Jambes", "Épaules"]);
  });
  it("respecte le split choisi s'il est compatible", () => {
    for (const c of SPLIT_CATALOG.filter((x) => x.id !== "endurance_hybrid")) {
      for (let d = c.minDays; d <= c.maxDays; d++) {
        const s = chooseSplit(makeQ({ daysPerWeek: d as Questionnaire["daysPerWeek"], splitPref: c.id }));
        expect(s.family).toBe(c.id);
        expect(s.days).toHaveLength(d);
      }
    }
  });
  it("retombe sur la recommandation si le split demande un autre nombre de séances", () => {
    const s = chooseSplit(makeQ({ daysPerWeek: 3, splitPref: "bro_split" }));
    expect(s.family).toBe("full_body");
    expect(s.notes.join(" ")).toMatch(/demande 5 à 6 séances/);
  });
  it("les séances en plus répètent les points faibles", () => {
    expect(chooseSplit(makeQ({ daysPerWeek: 5, splitPref: "chest_bi_back_tri", priorityMuscles: ["back"] })).days).toEqual(["CHEST_BI", "BACK_TRI", "LEGS", "SHOULDERS", "BACK_TRI"]);
    expect(chooseSplit(makeQ({ daysPerWeek: 4, splitPref: "arnold", priorityMuscles: ["shoulders"] })).days[3]).toBe("SHOULDERS_ARMS");
  });
});

describe("points faibles / points forts", () => {
  it("jambes en point fort : plus qu'une séance jambes, remplacée par une séance points faibles", () => {
    for (const d of [4, 5, 6] as const) {
      const p = gen({ daysPerWeek: d, priorityMuscles: ["back", "chest"], maintainMuscles: ["legs"] });
      const rot = p.rotation ?? [];
      expect(rot.filter((k) => LEG_DAYS.includes(k))).toHaveLength(1);
      expect(rot).toContain("PRIO");
      expect(p.days.find((x) => x.id === "PRIO")?.name).toBe("Dos & Pectoraux (points faibles)");
    }
  });
  it("plus de volume sur les points faibles, moins sur les points forts, durée respectée", () => {
    const base = gen({ daysPerWeek: 4, sessionMinutes: 60 });
    const prio = gen({ daysPerWeek: 4, sessionMinutes: 60, priorityMuscles: ["back", "chest"], maintainMuscles: ["legs"] });
    expect(prio.weeklyVolume.chest ?? 0).toBeGreaterThan(base.weeklyVolume.chest ?? 0);
    expect(prio.weeklyVolume.lats ?? 0).toBeGreaterThan(base.weeklyVolume.lats ?? 0);
    expect(prio.weeklyVolume.quads ?? 0).toBeLessThan(base.weeklyVolume.quads ?? 0);
    expect(prio.weeklyVolume.quads ?? 0).toBeGreaterThan(0);
    for (const d of prio.days) expect(d.estimatedMinutes).toBeLessThanOrEqual(64);
    expect(prio.rationale.join(" ")).toMatch(/Points faibles prioritaires \(dos et pectoraux\)/);
  });
  it("abdos à chaque séance", () => {
    const p = gen({ daysPerWeek: 4, splitPref: "chest_bi_back_tri", absEverySession: true });
    for (const d of p.days) expect(d.exercises.some((x) => byId.get(x.exerciseId)?.pattern === "core")).toBe(true);
  });
  it("en salle, pas d'élastiques quand une machine existe", () => {
    const p = gen({ daysPerWeek: 4 });
    const bands = p.days.flatMap((d) => d.exercises).filter((x) => byId.get(x.exerciseId)?.equipment.includes("band"));
    expect(bands).toHaveLength(0);
  });
});

describe("compréhension des demandes d'organisation", () => {
  it("phrase réelle : point fort jambes, points faibles dos/pecs, split pecs-biceps / dos-triceps, abdos", () => {
    const q = makeQ({ location: "gym", level: "intermediate", daysPerWeek: 5, structure: "structured" });
    const program = generateTrainingProgram(q, 30, false, EXERCISES, cfg, TODAY);
    const ctx = { exercises: EXERCISES, foods: FOODS, program, questionnaire: q };
    const parsed = parseCommand(USER_MESSAGE, ctx);
    const res = applyAdjustments(q, parsed.actions, ctx);
    expect(res.questionnaire.splitPref).toBe("chest_bi_back_tri");
    expect(new Set(res.questionnaire.priorityMuscles)).toEqual(new Set(["back", "chest"]));
    expect(res.questionnaire.maintainMuscles).toEqual(["legs"]);
    expect(res.questionnaire.absEverySession).toBe(true);
    expect(res.questionnaire.excludedExercises ?? []).toEqual([]);
    expect(res.questionnaire.dislikes).toEqual(q.dislikes);
    expect(res.questionnaire.daysPerWeek).toBe(5);
    const week = previewWeek(res.questionnaire);
    expect(week.filter((n) => n === "Jambes")).toHaveLength(1);
    expect(week).toEqual(["Pectoraux & Biceps", "Dos & Triceps", "Jambes", "Épaules", "Pectoraux & Biceps"]);
  });
  it.each([
    ["je préfère le PPL", "ppl"],
    ["passe moi en full body", "full_body"],
    ["moi je fais du haut / bas", "upper_lower"],
    ["mets moi l'arnold split", "arnold"],
    ["je veux un muscle par jour", "bro_split"],
    ["remets l'organisation recommandée", "auto"],
  ])("« %s » → %s", (text, id) => {
    expect(detectSplit(norm(text))).toBe(id);
  });
  it("noms cités comme exemples : pas de changement d'organisation", () => {
    expect(detectSplit(norm("il existe plein de programmes, genre PPL ou upper lower"))).toBeNull();
  });
  it.each([
    ["mes points faibles sont les épaules et les bras", ["shoulders", "arms"], []],
    ["les fessiers c'est mon point faible", ["glutes"], []],
    ["trop de jambes, je veux prioriser le dos", ["back"], ["legs"]],
    ["mes pecs sont en retard", ["chest"], []],
  ])("« %s »", (text, weak, strong) => {
    const r = detectPriorities(norm(text));
    expect(new Set(r.priority)).toEqual(new Set(weak));
    expect(r.maintain).toEqual(strong);
  });
  it("« mal au dos » reste une douleur, pas une priorité", () => {
    expect(detectPriorities(norm("j'ai mal au dos")).priority).toEqual([]);
  });
  it("un split incompatible ajuste le nombre de séances", () => {
    const q = makeQ({ daysPerWeek: 3, structure: "structured", trainingDays: [0, 2, 4] });
    const res = applyAdjustments(q, [{ type: "set_split", text: "bro_split" }], { exercises: EXERCISES, foods: FOODS });
    expect(res.questionnaire.daysPerWeek).toBe(5);
    expect(res.questionnaire.trainingDays).toHaveLength(5);
  });
});
