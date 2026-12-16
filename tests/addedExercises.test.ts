import { describe, expect, it } from "vitest";
import { applyAdjustments, detectProgramDay, exerciseGroup, generateTrainingProgram, norm, parseCommand } from "@/lib/engine";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import type { Questionnaire } from "@/lib/types";
import { cfg, makeQ, TODAY } from "./fixtures";

const base: Partial<Questionnaire> = { location: "gym", level: "intermediate", daysPerWeek: 4, splitPref: "chest_bi_back_tri", sessionMinutes: 60 };
const gen = (q: Partial<Questionnaire>) => generateTrainingProgram(makeQ({ ...base, ...q }), 30, false, EXERCISES, cfg, TODAY);
const byId = new Map(EXERCISES.map((e) => [e.id, e]));
const day = (p: ReturnType<typeof gen>, id: string) => p.days.find((d) => d.id === id)!;

describe("exercices ajoutés à la main", () => {
  it("ajoute l'exercice dans la séance choisie, marqué et conservé", () => {
    const before = gen({});
    const pick = EXERCISES.find((e) => e.id === "machine_preacher_curl")!;
    expect(day(before, "CHEST_BI").exercises.some((p) => p.exerciseId === pick.id)).toBe(false);
    const after = gen({ addedExercises: [{ day: "CHEST_BI", exerciseId: pick.id }] });
    const p = day(after, "CHEST_BI").exercises.find((x) => x.exerciseId === pick.id);
    expect(p?.added).toBe(true);
    expect(p?.role).toBe("accessory");
    expect(after.rationale.join(" ")).toMatch(/Exercices ajoutés par toi : Curl pupitre machine \(Pectoraux & Biceps\)/);
  });

  it("la séance tient toujours dans le temps : ce sont les autres compléments qui s'allègent", () => {
    const extra = ["machine_preacher_curl", "cable_curl", "db_curl"].map((id) => ({ day: "CHEST_BI", exerciseId: id }));
    for (const minutes of [45, 60] as const) {
      const before = day(gen({ sessionMinutes: minutes }), "CHEST_BI");
      const after = day(gen({ sessionMinutes: minutes, addedExercises: extra }), "CHEST_BI");
      expect(after.estimatedMinutes).toBeLessThanOrEqual(minutes + 3);
      // Les exercices ajoutés sont tous là
      for (const a of extra) expect(after.exercises.some((p) => p.exerciseId === a.exerciseId && p.added)).toBe(true);
      // Les séries des autres biceps baissent ou des compléments sont retirés
      const others = (d: typeof before) => d.exercises.filter((p) => !p.added).reduce((n, p) => n + p.sets, 0);
      expect(others(after)).toBeLessThan(others(before));
    }
  });

  it("ne retire jamais le seul exercice d'un groupe musculaire pour faire de la place", () => {
    const groups = (d: { exercises: { exerciseId: string }[] }) => new Set(d.exercises.map((p) => exerciseGroup(byId.get(p.exerciseId)!)));
    const cases = [
      { minutes: 30, adds: ["band_leg_curl"] },
      { minutes: 45, adds: ["band_leg_curl", "band_curl"] },
      { minutes: 45, adds: ["band_leg_curl", "band_curl", "band_lateral_raise"] },
    ] as const;
    for (const c of cases) {
      const home: Partial<Questionnaire> = { location: "home_equipment", daysPerWeek: 3, splitPref: undefined, sessionMinutes: c.minutes, goal: "muscle_gain", structure: "flexible" };
      const first = gen(home).days[0];
      const d = day(gen({ ...home, addedExercises: c.adds.map((id) => ({ day: first.id, exerciseId: id })) }), first.id);
      for (const id of c.adds) expect(d.exercises.some((p) => p.exerciseId === id && p.added)).toBe(true);
      // Le dos (et tout groupe déjà présent) reste travaillé dans la séance
      for (const g of groups(first)) expect(groups(d).has(g)).toBe(true);
      expect(d.estimatedMinutes).toBeLessThanOrEqual(c.minutes + 3);
    }
  });

  it("le volume hebdomadaire du muscle reste raisonnable", () => {
    const extra = ["machine_preacher_curl", "cable_curl"].map((id) => ({ day: "BACK_TRI", exerciseId: id }));
    const after = gen({ addedExercises: extra });
    expect(after.weeklyVolume.biceps ?? 0).toBeLessThanOrEqual(after.volumeTarget[1] + 2 + 3);
  });

  it("un exercice ajouté à une séance qui n'existe plus est déplacé dans une séance du même muscle", () => {
    const after = gen({ splitPref: "ppl", daysPerWeek: 3, addedExercises: [{ day: "CHEST_BI", exerciseId: "machine_preacher_curl" }] });
    const host = after.days.find((d) => d.exercises.some((p) => p.exerciseId === "machine_preacher_curl"));
    expect(host?.id).toBe("PULL");
    expect(after.rationale.join(" ")).toMatch(/déplacé dans la séance « Pull/);
  });

  it("un exercice incompatible (matériel, douleur, exclusion) est mis de côté", () => {
    const home = gen({ location: "home_bodyweight", addedExercises: [{ day: "CHEST_BI", exerciseId: "machine_preacher_curl" }] });
    expect(home.days.some((d) => d.exercises.some((p) => p.exerciseId === "machine_preacher_curl"))).toBe(false);
    expect(home.rationale.join(" ")).toMatch(/mis de côté/);
  });

  it("sans ajout, le programme est identique (aucun effet de bord)", () => {
    expect(JSON.stringify(gen({ addedExercises: [] }).days)).toBe(JSON.stringify(gen({}).days));
  });
});

describe("ajout par la fenêtre Ajuster", () => {
  const q = makeQ(base);
  const program = generateTrainingProgram(q, 30, false, EXERCISES, cfg, TODAY);
  const ctx = { exercises: EXERCISES, foods: FOODS, program, questionnaire: q };

  it("repère la séance visée", () => {
    expect(detectProgramDay(norm("à la séance pecs"), program)).toBe("CHEST_BI");
    expect(detectProgramDay(norm("dans ma séance dos"), program)).toBe("BACK_TRI");
    expect(detectProgramDay(norm("pour le jour jambes"), program)).toBe("LEGS");
  });

  it("« rajoute du curl pupitre à la séance pecs » ajoute l'exercice à cette séance", () => {
    const r = parseCommand("rajoute du curl pupitre machine à la séance pecs", ctx);
    const a = r.actions.find((x) => x.type === "add_exercises");
    expect(a).toEqual({ type: "add_exercises", ids: ["machine_preacher_curl"], text: "CHEST_BI" });
    const res = applyAdjustments(q, r.actions, ctx);
    expect(res.questionnaire.addedExercises).toEqual([{ day: "CHEST_BI", exerciseId: "machine_preacher_curl" }]);
    expect(res.changes.join(" ")).toMatch(/Curl pupitre machine ajouté à la séance « Pectoraux & Biceps »/);
  });

  it("sans séance précisée, choisit celle qui travaille déjà ce muscle", () => {
    const res = applyAdjustments(q, [{ type: "add_exercises", ids: ["machine_preacher_curl"] }], ctx);
    const target = res.questionnaire.addedExercises![0].day;
    const g = (id: string) => byId.get(id)!.pattern;
    expect(program.days.find((d) => d.id === target)!.exercises.some((p) => g(p.exerciseId) === "biceps")).toBe(true);
  });

  it("« enlève » un exercice ajouté retire l'ajout au lieu de l'exclure", () => {
    const q2 = { ...q, addedExercises: [{ day: "CHEST_BI", exerciseId: "machine_preacher_curl" }] };
    const r = parseCommand("enlève le curl pupitre machine", { ...ctx, questionnaire: q2 });
    const res = applyAdjustments(q2, r.actions, ctx);
    expect(res.questionnaire.addedExercises).toEqual([]);
    expect(res.questionnaire.excludedExercises ?? []).not.toContain("machine_preacher_curl");
  });
});
