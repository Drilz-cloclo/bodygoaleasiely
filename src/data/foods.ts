import type { Allergen, AnimalSource, Food, FoodCategory, MacroRole } from "@/lib/types";

// Valeurs nutritionnelles moyennes pour 100 g (poids cru / sec sauf mention), arrondies.
// Ordres de grandeur issus des tables publiques CIQUAL (ANSES) et USDA FoodData Central.
// Glucides = glucides assimilables (hors fibres), convention européenne.
// Prix au kg : estimations indicatives (grande distribution, France) — à ajuster dans /admin.

const SRC = "Valeurs moyennes indicatives (ordre de grandeur CIQUAL/USDA)";

function f(
  id: string,
  name: string,
  category: FoodCategory,
  role: MacroRole,
  [kcal, protein, carbs, fat, fiber]: [number, number, number, number, number],
  animal: AnimalSource,
  allergens: Allergen[],
  pricePerKg: number,
  extra: Partial<Food> = {},
): Food {
  return { id, name, category, role, kcal, protein, carbs, fat, fiber, animal, allergens, pricePerKg, source: SRC, ...extra };
}

export const FOODS: Food[] = [
  // Protéines
  f("chicken_breast", "Blanc de poulet (cru)", "protein", "P", [110, 23, 0, 1.6, 0], "poultry", [], 12, { halal: true }),
  f("turkey_breast", "Escalope de dinde (crue)", "protein", "P", [105, 23.5, 0, 1, 0], "poultry", [], 12, { halal: true }),
  f("beef_5", "Steak haché 5 % MG (cru)", "protein", "P", [125, 21, 0, 5, 0], "meat", [], 13, { halal: true }),
  f("beef_15", "Steak haché 15 % MG (cru)", "protein", "P", [203, 17, 0, 15, 0], "meat", [], 9, { halal: true }),
  f("pork_tenderloin", "Filet mignon de porc (cru)", "protein", "P", [120, 21, 0, 4, 0], "pork", [], 14),
  f("ham", "Jambon blanc découenné", "protein", "P", [115, 20, 0.8, 3.5, 0], "pork", [], 13),
  f("salmon", "Saumon (cru)", "protein", "P", [200, 20, 0, 13, 0], "fish", ["fish"], 22),
  f("tuna_canned", "Thon au naturel (égoutté)", "protein", "P", [115, 26, 0, 1, 0], "fish", ["fish"], 14),
  f("cod", "Cabillaud (cru)", "protein", "P", [80, 18, 0, 0.7, 0], "fish", ["fish"], 13),
  f("sardines_canned", "Sardines à l'huile (égouttées)", "protein", "P", [210, 24, 0, 12.5, 0], "fish", ["fish"], 12),
  f("shrimp", "Crevettes cuites décortiquées", "protein", "P", [95, 21, 0, 1.2, 0], "shellfish", ["shellfish"], 20),
  f("eggs", "Œufs entiers", "protein", "P", [140, 12.5, 0.7, 9.7, 0], "egg", ["eggs"], 5, { unitGrams: 60, unitLabel: "œuf" }),
  f("egg_whites", "Blancs d'œufs", "protein", "P", [48, 10.9, 0.7, 0.2, 0], "egg", ["eggs"], 6),
  f("tofu", "Tofu ferme", "protein", "P", [125, 13, 1.5, 7.5, 1], "none", ["soy"], 9),
  f("tempeh", "Tempeh", "protein", "P", [195, 19, 9, 11, 5], "none", ["soy"], 16),
  f("seitan", "Seitan", "protein", "P", [140, 25, 5, 2, 1], "none", ["gluten"], 15),
  f("whey", "Protéine whey (poudre)", "protein", "P", [380, 78, 7, 5, 0], "dairy", ["lactose"], 25, { unitGrams: 30, unitLabel: "dose" }),
  f("pea_protein", "Protéine de pois (poudre)", "protein", "P", [380, 80, 3, 6, 1], "none", [], 25, { unitGrams: 30, unitLabel: "dose" }),

  // Produits laitiers et alternatives
  f("skyr", "Skyr nature", "dairy", "P", [62, 11, 4, 0.2, 0], "dairy", ["lactose"], 4.5),
  f("fromage_blanc", "Fromage blanc 0 %", "dairy", "P", [47, 7.5, 4, 0.1, 0], "dairy", ["lactose"], 2.5),
  f("cottage", "Cottage cheese", "dairy", "P", [98, 11, 3.4, 4.3, 0], "dairy", ["lactose"], 6),
  f("milk", "Lait demi-écrémé", "dairy", "X", [46, 3.3, 4.8, 1.6, 0], "dairy", ["lactose"], 1),
  f("soy_drink", "Boisson au soja nature", "dairy", "X", [40, 3.3, 1, 2, 0.5], "none", ["soy"], 1.8),
  f("soy_yogurt", "Yaourt au soja nature", "dairy", "P", [50, 4.5, 2, 2.4, 1], "none", ["soy"], 4),
  f("emmental", "Emmental", "dairy", "F", [380, 28, 0, 30, 0], "dairy", ["lactose"], 10),
  f("mozzarella", "Mozzarella", "dairy", "F", [250, 18, 1, 19, 0], "dairy", ["lactose"], 9),
  f("feta", "Feta", "dairy", "F", [265, 14, 4, 21, 0], "dairy", ["lactose"], 12),
  f("parmesan", "Parmesan", "dairy", "F", [400, 33, 0, 29, 0], "dairy", ["lactose"], 22),

  // Féculents et légumineuses (poids sec)
  f("rice", "Riz blanc (sec)", "starch", "C", [355, 7, 78, 0.6, 1.3], "none", [], 2),
  f("brown_rice", "Riz complet (sec)", "starch", "C", [350, 7.5, 72, 2.7, 3.5], "none", [], 3),
  f("pasta", "Pâtes (sèches)", "starch", "C", [355, 12.5, 71, 1.5, 3], "none", ["gluten"], 1.8),
  f("ww_pasta", "Pâtes complètes (sèches)", "starch", "C", [340, 13, 64, 2.5, 8], "none", ["gluten"], 2.5),
  f("oats", "Flocons d'avoine", "starch", "C", [370, 13.5, 58.7, 7, 10], "none", ["gluten"], 2),
  f("baguette", "Baguette", "starch", "C", [270, 9, 55, 1.2, 3], "none", ["gluten"], 4),
  f("ww_bread", "Pain complet", "starch", "C", [245, 9.5, 43, 3, 7], "none", ["gluten"], 5),
  f("potato", "Pomme de terre (crue)", "starch", "C", [77, 2, 17, 0.1, 2], "none", [], 1.5),
  f("sweet_potato", "Patate douce (crue)", "starch", "C", [86, 1.6, 20, 0.1, 3], "none", [], 3),
  f("quinoa", "Quinoa (sec)", "starch", "C", [368, 14, 64, 6, 7], "none", [], 8),
  f("couscous", "Semoule de blé (sèche)", "starch", "C", [360, 12.5, 72, 1.5, 4], "none", ["gluten"], 2.2),
  f("wrap", "Galette de blé (wrap)", "starch", "C", [310, 8.5, 52, 7.5, 3], "none", ["gluten"], 5, { unitGrams: 60, unitLabel: "wrap" }),
  f("buckwheat", "Sarrasin décortiqué (sec)", "starch", "C", [343, 13, 71, 3.4, 10], "none", [], 4.5),
  f("rice_cakes", "Galettes de riz soufflé", "starch", "C", [385, 8, 81, 3, 3], "none", [], 8, { unitGrams: 8, unitLabel: "galette" }),
  f("lentils", "Lentilles (sèches)", "starch", "C", [330, 24, 49, 1.5, 11], "none", [], 3),
  f("chickpeas", "Pois chiches (cuits, égouttés)", "starch", "C", [137, 7.5, 18, 2.5, 6], "none", [], 2.5),
  f("red_beans", "Haricots rouges (cuits, égouttés)", "starch", "C", [105, 7, 14, 0.5, 6], "none", [], 2.5),

  // Fruits
  f("banana", "Banane", "fruit", "C", [90, 1.1, 20, 0.3, 2.6], "none", [], 2, { unitGrams: 120, unitLabel: "banane" }),
  f("apple", "Pomme", "fruit", "C", [52, 0.3, 12, 0.2, 2.4], "none", [], 2.5, { unitGrams: 150, unitLabel: "pomme" }),
  f("berries", "Fruits rouges (surgelés)", "fruit", "C", [45, 1, 8, 0.4, 4.5], "none", [], 7),
  f("orange", "Orange", "fruit", "C", [47, 0.9, 10, 0.1, 2.2], "none", [], 2.2, { unitGrams: 150, unitLabel: "orange" }),
  f("dates", "Dattes sèches", "fruit", "C", [280, 2.5, 66, 0.4, 8], "none", [], 8),

  // Matières grasses, oléagineux
  f("olive_oil", "Huile d'olive", "fat", "F", [900, 0, 0, 100, 0], "none", [], 10),
  f("rapeseed_oil", "Huile de colza", "fat", "F", [900, 0, 0, 100, 0], "none", [], 3),
  f("butter", "Beurre", "fat", "F", [745, 0.7, 0.7, 82, 0], "dairy", ["lactose"], 10),
  f("almonds", "Amandes", "fat", "F", [610, 21, 9, 52, 12], "none", ["nuts"], 15),
  f("walnuts", "Noix", "fat", "F", [690, 15, 7, 65, 6.7], "none", ["nuts"], 16),
  f("peanut_butter", "Beurre de cacahuète", "fat", "F", [600, 25, 14, 50, 6], "none", ["peanuts"], 9),
  f("avocado", "Avocat", "fat", "F", [160, 2, 1.8, 14.7, 6.7], "none", [], 7),
  f("dark_chocolate", "Chocolat noir 70 %", "fat", "F", [570, 8, 30, 43, 11], "none", [], 12),
  f("chia", "Graines de chia", "fat", "F", [490, 17, 8, 31, 34], "none", [], 12),
  f("hummus", "Houmous", "fat", "F", [250, 7.5, 12, 18, 6], "none", [], 9),

  // Légumes
  f("broccoli", "Brocoli", "vegetable", "V", [34, 2.8, 4, 0.4, 2.6], "none", [], 3.5),
  f("green_beans", "Haricots verts", "vegetable", "V", [31, 1.8, 4.3, 0.2, 3.4], "none", [], 3),
  f("zucchini", "Courgette", "vegetable", "V", [17, 1.2, 2.2, 0.3, 1.1], "none", [], 2.5),
  f("spinach", "Épinards", "vegetable", "V", [23, 2.9, 1.4, 0.4, 2.2], "none", [], 4),
  f("carrots", "Carottes", "vegetable", "V", [36, 0.8, 7, 0.2, 2.8], "none", [], 1.5),
  f("tomatoes", "Tomates", "vegetable", "V", [18, 0.9, 2.9, 0.2, 1.2], "none", [], 3),
  f("salad", "Salade verte", "vegetable", "V", [15, 1.4, 1.7, 0.2, 1.3], "none", [], 6),
  f("bell_pepper", "Poivron", "vegetable", "V", [26, 1, 4.6, 0.3, 2.1], "none", [], 4),
  f("veg_mix", "Mélange de légumes (surgelé)", "vegetable", "V", [40, 2, 5.5, 0.5, 3.5], "none", [], 3),
  f("onion", "Oignon", "vegetable", "V", [40, 1.1, 7.6, 0.1, 1.7], "none", [], 1.8),
  f("mushrooms", "Champignons de Paris", "vegetable", "V", [22, 3, 1, 0.3, 1.5], "none", [], 5),
  f("cucumber", "Concombre", "vegetable", "V", [12, 0.6, 2, 0.1, 0.7], "none", [], 2.5),
  f("tomato_sauce", "Coulis de tomate", "vegetable", "V", [35, 1.5, 6, 0.3, 1.5], "none", [], 2.5),
  f("cauliflower", "Chou-fleur", "vegetable", "V", [25, 1.9, 3, 0.3, 2.2], "none", [], 3),

  // Divers
  f("honey", "Miel", "other", "X", [330, 0.4, 81, 0, 0], "none", [], 12),
  f("soy_sauce", "Sauce soja", "other", "X", [60, 8, 5, 0.5, 0.5], "none", ["soy", "gluten"], 6),
];

export const FOOD_BY_ID = new Map(FOODS.map((x) => [x.id, x]));
