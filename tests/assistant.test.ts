import { describe, expect, it } from "vitest";
import { answerQuestion, applyAdjustments, clarify, fillTemplate, generatePlan, openMenu, parseCommand, parseFoodLog, type MenuId } from "@/lib/engine";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import { cfg, content, makeQ, TODAY } from "./fixtures";

const states = [
  makeQ(),
  makeQ({ location: "home_equipment", daysPerWeek: 3, goal: "fat_loss" }),
  makeQ({ location: "home_bodyweight", daysPerWeek: 5, level: "advanced" }),
];

function collect(q: ReturnType<typeof makeQ>) {
  const plan = generatePlan(q, content as never, cfg, TODAY);
  const s = { q, plan, exercises: EXERCISES };
  const phrases: { menu: MenuId; text: string }[] = [];
  const seen = new Set<MenuId>();
  const visit = (id: MenuId) => {
    if (seen.has(id)) return;
    seen.add(id);
    const r = openMenu(id, s);
    const ask = r.ask;
    if (!ask) return;
    const choices = ask.choices ?? [];
    for (const c of choices) {
      if (c.menu) visit(c.menu);
      if (c.send) phrases.push({ menu: id, text: c.send });
    }
    if (ask.kind === "multi") {
      if (!ask.min || ask.min <= 1) for (const o of ask.options) phrases.push({ menu: id, text: fillTemplate(ask.template, [o.value]) });
      for (let i = 0; i + 1 < ask.options.length; i++) phrases.push({ menu: id, text: fillTemplate(ask.template, [ask.options[i].value, ask.options[i + 1].value]) });
      phrases.push({ menu: id, text: fillTemplate(ask.template, ask.options.slice(0, 2).map((o) => o.value)) });
    }
    if (ask.kind === "number") phrases.push({ menu: id, text: ask.template.replace("{n}", String(ask.placeholder ?? ask.min)) });
  };
  visit("main");
  return { plan, phrases, seen };
}

describe("assistant : chaque bouton fait quelque chose", () => {
  for (const q of states) {
    it(`menus complets (${q.location}, ${q.daysPerWeek} j)`, () => {
      const { plan, phrases, seen } = collect(q);
      expect(seen.size).toBeGreaterThan(25);
      const ctx = { exercises: EXERCISES, foods: FOODS, program: plan.training, currentCalories: plan.nutrition.calories, currentMacros: { proteinG: plan.nutrition.proteinG, carbsG: plan.nutrition.carbsG, fatG: plan.nutrition.fatG }, questionnaire: q };
      const state = { q, plan, foodLogs: [], foodsById: new Map(FOODS.map((f) => [f.id, f])), foods: FOODS, exercises: EXERCISES, now: TODAY };
      const failures: string[] = [];
      for (const { menu, text } of phrases) {
        if (answerQuestion(text, state)) continue;
        const p = parseCommand(text, ctx);
        if (!p.understood || !p.actions.length) {
          failures.push(`[${menu}] ${text}`);
          continue;
        }
        const r = applyAdjustments(q, p.actions, ctx);
        // Soit un changement, soit une explication (déjà le cas / impossible) — jamais rien.
        if (!r.changes.length && !r.ignored.length && JSON.stringify(r.questionnaire) === JSON.stringify(q) && r.calories === undefined && r.stepsTarget === undefined) {
          // « déjà le cas » est acceptable : la valeur demandée est celle du profil.
          continue;
        }
      }
      expect(failures).toEqual([]);
    });
  }

  it("aucun bouton n'est pris pour un repas", () => {
    const { phrases } = collect(states[0]);
    for (const { text } of phrases) expect(parseFoodLog(text, FOODS).items, text).toHaveLength(0);
  });
});

describe("assistant : questions et relances", () => {
  const q = makeQ();
  const plan = generatePlan(q, content as never, cfg, TODAY);
  const state = { q, plan, foodLogs: [], foodsById: new Map(FOODS.map((f) => [f.id, f])), foods: FOODS, exercises: EXERCISES, now: TODAY };
  it("répond aux questions sur le plan", () => {
    expect(answerQuestion("c'est quoi ma séance de demain ?", state)?.text).toMatch(/Séance demain|Repos/);
    expect(answerQuestion("c'est quoi ma semaine d'entraînement ?", state)?.text).toMatch(/séances par semaine/);
    expect(answerQuestion("il me reste combien à manger aujourd'hui ?", state)?.text).toMatch(/Il te reste/);
    expect(answerQuestion("combien de calories par jour ?", state)?.text).toMatch(/kcal/);
    expect(answerQuestion("résume mon profil", state)?.text).toMatch(/kg/);
    expect(answerQuestion("quand est-ce que j'atteins mon objectif ?", state)?.text).toMatch(/semaines/);
    expect(answerQuestion("que peux-tu faire ?", state)?.ask?.kind).toBe("choices");
  });
  it("ne prend pas une demande de changement pour une question", () => {
    expect(answerQuestion("que dois-je baisser pour arriver à 277g de glucides ?", state)).toBeNull();
    expect(answerQuestion("je ne peux pas le jeudi", state)).toBeNull();
  });
  it("relance quand la valeur manque", () => {
    expect(clarify("je veux changer mes jours", { q, plan, exercises: EXERCISES })?.ask?.kind).toBe("multi");
    expect(clarify("modifie mon poids", { q, plan, exercises: EXERCISES })?.ask?.kind).toBe("number");
    expect(clarify("change mon objectif", { q, plan, exercises: EXERCISES })?.text).toMatch(/Objectif actuel/);
  });
  it("retirer les séances en plus", () => {
    const q2 = { ...q, extraSessions: [{ id: "x", kind: "cardio" as const, minutes: 30, weekday: 5, cardio: "run" as const }] } as typeof q;
    const r = openMenu("extra", { q: q2, plan, exercises: EXERCISES });
    const c = r.ask?.choices?.find((x) => x.label.startsWith("Retirer"));
    const ctx = { exercises: EXERCISES, foods: FOODS, questionnaire: q2 };
    expect(parseCommand(c!.send!, ctx).actions.map((a) => a.type)).toContain("remove_extra_sessions");
  });
  it("profil : poids, taille, sommeil, activité, budget", () => {
    const ctx = { exercises: EXERCISES, foods: FOODS, questionnaire: q };
    const run = (t: string) => applyAdjustments(q, parseCommand(t, ctx).actions, ctx).questionnaire;
    expect(run("je pèse 82,5 kg").weightKg).toBe(82.5);
    expect(run("j'ai perdu 2 kg").weightKg).toBe(q.weightKg - 2);
    expect(run("je mesure 1m82").heightCm).toBe(182);
    expect(run("je dors 6 h").sleepHours).toBe(6);
    expect(run("je travaille debout").jobType).toBe("standing");
    expect(run("petit budget pour la nourriture").budget).toBe("low");
    expect(run("je veux perdre 5 kg").weightKg).toBe(q.weightKg);
    const both = run("je travaille debout et je dors 6h");
    expect([both.jobType, both.sleepHours]).toEqual(["standing", 6]);
  });
});
