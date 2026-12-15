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

  // ---- Extension : aliments courants supplémentaires (mêmes conventions)
  // Protéines
  f("chicken_thigh", "Haut de cuisse de poulet sans peau (cru)", "protein", "P", [125, 19, 0, 5.5, 0], "poultry", [], 9, { halal: true }),
  f("beef_steak", "Rumsteck / steak de bœuf (cru)", "protein", "P", [125, 22, 0, 4, 0], "meat", [], 22, { halal: true }),
  f("veal_escalope", "Escalope de veau (crue)", "protein", "P", [105, 22, 0, 2, 0], "meat", [], 25, { halal: true }),
  f("chicken_slices", "Blanc de poulet en tranches", "protein", "P", [105, 21, 1, 2, 0], "poultry", [], 16, { halal: true }),
  f("bresaola", "Viande des Grisons / bresaola", "protein", "P", [165, 33, 0.5, 3, 0], "meat", [], 45),
  f("smoked_salmon", "Saumon fumé", "protein", "P", [180, 22, 0.5, 10, 0], "fish", ["fish"], 35),
  f("mackerel", "Maquereau (cru)", "protein", "P", [200, 19, 0, 14, 0], "fish", ["fish"], 12),
  f("hake", "Colin / merlu (cru)", "protein", "P", [80, 17.5, 0, 1, 0], "fish", ["fish"], 14),
  f("tuna_steak", "Thon frais (cru)", "protein", "P", [120, 25, 0, 2, 0], "fish", ["fish"], 28),
  f("mussels", "Moules cuites décortiquées", "protein", "P", [120, 20, 3.5, 3, 0], "shellfish", ["shellfish"], 18),
  f("tvp", "Protéines de soja texturées (sèches)", "protein", "P", [330, 50, 15, 1.5, 15], "none", ["soy"], 12),
  f("edamame", "Edamame (fèves de soja)", "protein", "P", [125, 11, 5, 5, 5], "none", ["soy"], 9),
  f("greek_yogurt_0", "Yaourt à la grecque 0 %", "dairy", "P", [58, 10, 4, 0.4, 0], "dairy", ["lactose"], 5),
  f("plain_yogurt", "Yaourt nature", "dairy", "P", [52, 4.2, 5, 1.5, 0], "dairy", ["lactose"], 2.5, { unitGrams: 125, unitLabel: "pot" }),
  f("ricotta", "Ricotta", "dairy", "F", [140, 9, 3, 10, 0], "dairy", ["lactose"], 10),
  f("mozzarella_light", "Mozzarella allégée", "dairy", "P", [165, 20, 1.5, 9, 0], "dairy", ["lactose"], 10),
  f("lactose_free_skyr", "Skyr sans lactose", "dairy", "P", [62, 11, 4, 0.2, 0], "dairy", [], 6),

  // Féculents, céréales, légumineuses
  f("basmati", "Riz basmati (sec)", "starch", "C", [355, 8, 77, 0.8, 1.5], "none", [], 3),
  f("bulgur", "Boulgour (sec)", "starch", "C", [350, 12, 69, 1.5, 8], "none", ["gluten"], 3.5),
  f("polenta", "Polenta (semoule de maïs, sèche)", "starch", "C", [360, 8, 77, 1.5, 2], "none", [], 3),
  f("rice_noodles", "Nouilles de riz (sèches)", "starch", "C", [360, 6, 80, 0.6, 1.5], "none", [], 5),
  f("sweet_corn", "Maïs doux (égoutté)", "starch", "C", [95, 3, 16, 1.5, 2.5], "none", [], 4),
  f("muesli", "Muesli sans sucres ajoutés", "starch", "C", [365, 10, 60, 6.5, 8], "none", ["gluten", "nuts"], 7),
  f("oat_bran", "Son d'avoine", "starch", "C", [350, 17, 48, 7, 15], "none", ["gluten"], 6),
  f("rye_bread", "Pain de seigle", "starch", "C", [230, 7, 44, 1.5, 7], "none", ["gluten"], 6),
  f("pita", "Pain pita", "starch", "C", [270, 9, 55, 1.2, 2.5], "none", ["gluten"], 6, { unitGrams: 70, unitLabel: "pita" }),
  f("split_peas", "Pois cassés (secs)", "starch", "C", [340, 24, 48, 1.5, 15], "none", [], 3),
  f("white_beans", "Haricots blancs (cuits, égouttés)", "starch", "C", [110, 7, 15, 0.5, 6.5], "none", [], 3),
  f("black_beans", "Haricots noirs (cuits, égouttés)", "starch", "C", [130, 8.5, 19, 0.5, 7], "none", [], 4),
  f("gf_bread", "Pain sans gluten", "starch", "C", [250, 4, 46, 5, 5], "none", [], 9),
  f("gf_pasta", "Pâtes sans gluten (sèches)", "starch", "C", [355, 7, 78, 1.5, 2], "none", [], 5),

  // Fruits
  f("kiwi", "Kiwi", "fruit", "C", [60, 1, 11, 0.5, 3], "none", [], 4, { unitGrams: 75, unitLabel: "kiwi" }),
  f("pear", "Poire", "fruit", "C", [55, 0.4, 12, 0.1, 3], "none", [], 2.8, { unitGrams: 170, unitLabel: "poire" }),
  f("mango", "Mangue", "fruit", "C", [65, 0.8, 14, 0.3, 1.8], "none", [], 5),
  f("pineapple", "Ananas", "fruit", "C", [52, 0.5, 11.5, 0.1, 1.4], "none", [], 3),
  f("grapes", "Raisin", "fruit", "C", [70, 0.7, 16, 0.2, 1], "none", [], 4),
  f("clementine", "Clémentine", "fruit", "C", [47, 0.8, 10, 0.2, 1.7], "none", [], 3, { unitGrams: 70, unitLabel: "clémentine" }),
  f("peach", "Pêche / nectarine", "fruit", "C", [40, 0.9, 8.5, 0.2, 1.5], "none", [], 3.5, { unitGrams: 150, unitLabel: "pêche" }),
  f("dried_apricots", "Abricots secs", "fruit", "C", [270, 3, 57, 0.5, 7.5], "none", [], 12),
  f("applesauce", "Compote sans sucres ajoutés", "fruit", "C", [60, 0.3, 13, 0.2, 1.8], "none", [], 3, { unitGrams: 100, unitLabel: "gourde" }),

  // Matières grasses, oléagineux
  f("cashews", "Noix de cajou", "fat", "F", [590, 18, 27, 46, 3.3], "none", ["nuts"], 18),
  f("hazelnuts", "Noisettes", "fat", "F", [650, 15, 7, 62, 10], "none", ["nuts"], 18),
  f("pumpkin_seeds", "Graines de courge", "fat", "F", [570, 30, 6, 47, 6], "none", [], 15),
  f("flax_seeds", "Graines de lin", "fat", "F", [530, 18, 2, 42, 27], "none", [], 6),
  f("almond_butter", "Purée d'amande", "fat", "F", [630, 21, 8, 55, 10], "none", ["nuts"], 25),
  f("olives", "Olives (égouttées)", "fat", "F", [150, 1, 0.5, 15, 3.5], "none", [], 10),
  f("tahini", "Purée de sésame (tahini)", "fat", "F", [600, 18, 10, 53, 9.5], "none", [], 12),

  // Légumes
  f("eggplant", "Aubergine", "vegetable", "V", [25, 1, 4, 0.2, 2.5], "none", [], 3.5),
  f("asparagus", "Asperges", "vegetable", "V", [25, 2.5, 2.5, 0.2, 2], "none", [], 9),
  f("brussels_sprouts", "Choux de Bruxelles", "vegetable", "V", [45, 3.4, 5.5, 0.3, 3.8], "none", [], 4),
  f("cabbage", "Chou blanc / chou rouge", "vegetable", "V", [30, 1.3, 5, 0.2, 2.5], "none", [], 2),
  f("leek", "Poireau", "vegetable", "V", [32, 1.5, 5, 0.3, 2.5], "none", [], 3),
  f("peas", "Petits pois", "vegetable", "V", [80, 5.5, 10, 0.5, 5.5], "none", [], 3.5),
  f("beetroot", "Betterave cuite", "vegetable", "V", [45, 1.7, 8, 0.1, 2.5], "none", [], 3),
  f("butternut", "Courge butternut", "vegetable", "V", [45, 1, 9.5, 0.1, 2], "none", [], 2.5),
  f("lambs_lettuce", "Mâche", "vegetable", "V", [20, 2, 1.5, 0.4, 1.8], "none", [], 12),
  f("kale", "Chou kale", "vegetable", "V", [45, 4, 4.5, 0.9, 4], "none", [], 8),
  f("fennel", "Fenouil", "vegetable", "V", [25, 1.2, 3, 0.2, 2.5], "none", [], 3.5),

  // Divers
  f("honey", "Miel", "other", "X", [330, 0.4, 81, 0, 0], "none", [], 12),
  f("soy_sauce", "Sauce soja", "other", "X", [60, 8, 5, 0.5, 0.5], "none", ["soy", "gluten"], 6),
];

export const FOOD_BY_ID = new Map(FOODS.map((x) => [x.id, x]));
