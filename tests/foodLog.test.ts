import { describe, expect, test } from "vitest";
import { draftTotals, parseFoodLog } from "@/lib/engine";
import { FOODS } from "@/data/foods";

const parse = (t: string) => parseFoodLog(t, FOODS);

describe("journal alimentaire en langage naturel", () => {
  test("étiquette pour 100 g + tableau « en tout »", () => {
    const r = parse(`j'ai mangé 500g de piémontaise avec les infos nutritionnelles juste là :  149 kcal · 11 g de lipides · 7,9 g de glucides · 3,7 g de protéines. et 2 yaourt de 200g lidl avec pour info nutritionnelle : en tout les 400g c'était : Nutriment\tTotal
Calories\t≈ 268 kcal
Protéines\t51,2 g
Glucides\t≈ 12,8 g
Lipides\t≈ 2 g`);
    expect(r.intent).toBe(true);
    expect(r.items).toHaveLength(2);
    const [a, b] = r.items;
    expect(a.name).toBe("Piémontaise");
    expect(a.basis).toBe("per100");
    expect(draftTotals(a)).toEqual({ kcal: 745, protein: 18.5, carbs: 39.5, fat: 55 });
    expect(b.grams).toBe(400);
    expect(b.basis).toBe("total");
    expect(draftTotals(b)).toEqual({ kcal: 268, protein: 51.2, carbs: 12.8, fat: 2 });
  });

  test("aliments de la base, repas et portions types", () => {
    const r = parse("ce midi j'ai mangé 150 g de riz et 200g de poulet");
    expect(r.meal).toBe("lunch");
    expect(r.items.map((i) => [i.source, i.grams])).toEqual([["database", 150], ["database", 200]]);
    const e = parse("j'ai mangé 2 oeufs et une banane ce matin");
    expect(e.meal).toBe("breakfast");
    expect(e.items.every((i) => i.source === "database" && i.gramsEstimated)).toBe(true);
  });

  test("valeurs par unité, total sans poids, hier", () => {
    const b = parse("j'ai mangé 3 barres protéinées, 200 kcal par barre");
    expect(draftTotals(b.items[0])?.kcal).toBe(600);
    expect(draftTotals(parse("j'ai mangé une pizza, 900 kcal en tout").items[0])?.kcal).toBe(900);
    const h = parse("hier soir j'ai bu 33 cl de coca");
    expect(h.dayOffset).toBe(-1);
    expect(h.items[0]).toMatchObject({ grams: 330, source: "missing" });
  });

  test("« ajoute ça à ma nutrition » renvoie au repas précédent", () => {
    const r = parse("donc ajoute ça à ma nutrition aujourd'hui");
    expect(r).toMatchObject({ intent: true, refersToPrevious: true, items: [] });
  });

  test("les demandes d'ajustement ne sont pas prises pour un repas", () => {
    for (const t of ["je ne mange pas de viande", "ajoute une séance", "j'ai pris 2 kg", "ajoute un repas par jour", "j'ai tout le temps faim", "ajoute 200 calories", "3 repas par jour"])
      expect(parse(t).items, t).toHaveLength(0);
  });
});
