import type { Food } from "@/lib/types";

// Adaptateur Open Food Facts (base ouverte, licence ODbL) — utilisé uniquement côté serveur.
// Aucune donnée personnelle n'est transmise : seule la recherche textuelle est envoyée.
// En cas d'indisponibilité (réseau, quota), l'application continue avec la base locale.

export interface ExternalFoodResult extends Omit<Food, "id" | "custom"> {
  externalId: string;
  brand?: string;
}

const ENDPOINT = process.env.OFF_SEARCH_URL ?? "https://world.openfoodfacts.org/cgi/search.pl";
const USER_AGENT = "BodyGoalEasiely/1.0 (application de nutrition ; recherche d'aliments)";

type OffProduct = {
  code?: string;
  product_name?: string;
  product_name_fr?: string;
  brands?: string;
  nutriments?: Record<string, number | string | undefined>;
  allergens_tags?: string[];
};

const num = (v: unknown) => {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : NaN;
};

const ALLERGEN_MAP: Record<string, Food["allergens"][number]> = {
  "en:gluten": "gluten",
  "en:milk": "lactose",
  "en:nuts": "nuts",
  "en:peanuts": "peanuts",
  "en:eggs": "eggs",
  "en:fish": "fish",
  "en:crustaceans": "shellfish",
  "en:molluscs": "shellfish",
  "en:soybeans": "soy",
};

export function mapOffProduct(p: OffProduct): ExternalFoodResult | null {
  const n = p.nutriments ?? {};
  const name = (p.product_name_fr || p.product_name || "").trim();
  let kcal = num(n["energy-kcal_100g"]);
  if (!Number.isFinite(kcal)) kcal = num(n["energy_100g"]) / 4.184;
  const protein = num(n["proteins_100g"]);
  const carbs = num(n["carbohydrates_100g"]);
  const fat = num(n["fat_100g"]);
  const fiber = num(n["fiber_100g"]);
  if (!name || !p.code || ![kcal, protein, carbs, fat].every(Number.isFinite)) return null;
  if (kcal < 0 || kcal > 950 || protein < 0 || carbs < 0 || fat < 0 || protein + carbs + fat > 105) return null;
  const allergens = [...new Set((p.allergens_tags ?? []).map((t) => ALLERGEN_MAP[t]).filter(Boolean))];
  const role: Food["role"] = protein * 4 >= Math.max(carbs * 4, fat * 9) && protein >= 10 ? "P" : fat * 9 > carbs * 4 ? "F" : carbs >= 10 ? "C" : "X";
  return {
    externalId: p.code,
    name: p.brands ? `${name} (${p.brands.split(",")[0].trim()})` : name,
    brand: p.brands,
    category: role === "P" ? "protein" : role === "C" ? "starch" : role === "F" ? "fat" : "other",
    role,
    kcal: Math.round(kcal),
    protein: Math.round(protein * 10) / 10,
    carbs: Math.round(carbs * 10) / 10,
    fat: Math.round(fat * 10) / 10,
    fiber: Number.isFinite(fiber) ? Math.round(fiber * 10) / 10 : 0,
    animal: "none", // inconnu : à vérifier par l'utilisateur pour les régimes végétariens
    allergens,
    pricePerKg: 0,
    source: `Open Food Facts (${p.code})`,
  };
}

export async function searchOpenFoodFacts(query: string, signal?: AbortSignal): Promise<ExternalFoodResult[]> {
  const url = new URL(ENDPOINT);
  url.searchParams.set("search_terms", query);
  url.searchParams.set("search_simple", "1");
  url.searchParams.set("action", "process");
  url.searchParams.set("json", "1");
  url.searchParams.set("page_size", "20");
  url.searchParams.set("fields", "code,product_name,product_name_fr,brands,nutriments,allergens_tags");
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal, cache: "no-store" });
  if (!res.ok) throw new Error(`Open Food Facts a répondu ${res.status}`);
  const json = (await res.json()) as { products?: OffProduct[] };
  return (json.products ?? []).map(mapOffProduct).filter((x): x is ExternalFoodResult => x !== null);
}
