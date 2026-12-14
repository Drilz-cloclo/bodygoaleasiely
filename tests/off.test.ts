import { describe, expect, it } from "vitest";
import { mapOffProduct } from "@/lib/services/openFoodFacts";

describe("adaptateur Open Food Facts", () => {
  it("convertit un produit complet", () => {
    const f = mapOffProduct({ code: "123", product_name_fr: "Skyr nature", brands: "Marque A, B", nutriments: { "energy-kcal_100g": 63, proteins_100g: 11, carbohydrates_100g: 4, fat_100g: 0.2 }, allergens_tags: ["en:milk"] });
    expect(f).not.toBeNull();
    expect(f!.name).toBe("Skyr nature (Marque A)");
    expect(f!.role).toBe("P");
    expect(f!.allergens).toEqual(["lactose"]);
  });
  it("convertit les kJ si les kcal manquent", () => {
    const f = mapOffProduct({ code: "1", product_name: "Riz", nutriments: { energy_100g: 1500, proteins_100g: 7, carbohydrates_100g: 78, fat_100g: 1 } });
    expect(f!.kcal).toBe(Math.round(1500 / 4.184));
    expect(f!.role).toBe("C");
  });
  it("rejette les données incomplètes ou incohérentes (jamais de valeurs inventées)", () => {
    expect(mapOffProduct({ code: "1", product_name: "X", nutriments: { proteins_100g: 5 } })).toBeNull();
    expect(mapOffProduct({ code: "1", product_name: "X", nutriments: { "energy-kcal_100g": 100, proteins_100g: 80, carbohydrates_100g: 80, fat_100g: 5 } })).toBeNull();
    expect(mapOffProduct({ product_name: "X", nutriments: {} })).toBeNull();
  });
});
