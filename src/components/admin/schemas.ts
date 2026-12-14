import type { ContentKind } from "@/lib/store/repository";
import type { Exercise, Food, PhysicalModel, Recipe, ScientificReference } from "@/lib/types";
import { ALLERGEN_LABEL, EQUIPMENT_LABEL, INJURY_LABEL, MEAL_LABEL, MUSCLE_LABEL } from "@/lib/labels";

// Description déclarative des formulaires d'administration : ajouter un champ ici suffit à l'éditer.

export type FieldType = "text" | "textarea" | "number" | "select" | "multi" | "lines" | "bool" | "pair" | "json" | "url";
export interface Field {
  key: string;
  label: string;
  type: FieldType;
  options?: { value: string; label: string }[];
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  help?: string;
  /** Champ non modifiable après création (identifiant) */
  immutable?: boolean;
  numeric?: boolean; // options numériques (select)
}

const opts = (m: Record<string, string>) => Object.entries(m).map(([value, label]) => ({ value, label }));

const PATTERNS = [
  "squat", "hinge", "lunge", "horizontal_push", "vertical_push", "horizontal_pull", "vertical_pull", "chest_iso", "side_delt", "rear_delt",
  "biceps", "triceps", "quad_iso", "hamstring_iso", "glute", "calves", "core", "conditioning", "power",
].map((v) => ({ value: v, label: v.replace(/_/g, " ") }));

export const SCHEMAS: Record<ContentKind, Field[]> = {
  exercises: [
    { key: "id", label: "Identifiant", type: "text", required: true, immutable: true, help: "Lettres minuscules, chiffres et tirets bas." },
    { key: "name", label: "Nom", type: "text", required: true },
    { key: "pattern", label: "Mouvement", type: "select", options: PATTERNS, required: true, help: "Sert aux substitutions et à la construction des séances." },
    { key: "primary", label: "Muscles principaux", type: "multi", options: opts(MUSCLE_LABEL), required: true },
    { key: "secondary", label: "Muscles secondaires", type: "multi", options: opts(MUSCLE_LABEL) },
    { key: "equipment", label: "Matériel requis", type: "multi", options: opts(EQUIPMENT_LABEL), required: true },
    { key: "difficulty", label: "Difficulté", type: "select", numeric: true, options: [{ value: "1", label: "1 — Facile" }, { value: "2", label: "2 — Moyenne" }, { value: "3", label: "3 — Technique" }] },
    { key: "compound", label: "Polyarticulaire", type: "bool" },
    { key: "loadType", label: "Type de charge", type: "select", options: [{ value: "external", label: "Charge externe" }, { value: "bodyweight", label: "Poids du corps" }, { value: "time", label: "Durée" }] },
    { key: "instructions", label: "Consignes (une par ligne)", type: "lines" },
    { key: "tips", label: "Conseils (un par ligne)", type: "lines" },
    { key: "contraindications", label: "Zones à ménager (exercice évité si blessure)", type: "multi", options: opts(INJURY_LABEL) },
    { key: "mediaUrl", label: "Illustration ou vidéo (URL https)", type: "url", help: "Image ou vidéo dont vous détenez les droits." },
  ],
  foods: [
    { key: "id", label: "Identifiant", type: "text", required: true, immutable: true },
    { key: "name", label: "Nom", type: "text", required: true },
    { key: "category", label: "Catégorie", type: "select", options: opts({ protein: "Protéines", starch: "Féculents", fat: "Matières grasses", vegetable: "Légumes", fruit: "Fruits", dairy: "Produits laitiers", other: "Autre" }) },
    { key: "role", label: "Rôle (remplacement)", type: "select", options: opts({ P: "Source de protéines", C: "Source de glucides", F: "Source de lipides", V: "Légume", X: "Autre" }) },
    { key: "kcal", label: "kcal / 100 g", type: "number", min: 0, max: 900, required: true },
    { key: "protein", label: "Protéines (g / 100 g)", type: "number", min: 0, max: 100, step: 0.1 },
    { key: "carbs", label: "Glucides (g / 100 g)", type: "number", min: 0, max: 100, step: 0.1 },
    { key: "fat", label: "Lipides (g / 100 g)", type: "number", min: 0, max: 100, step: 0.1 },
    { key: "fiber", label: "Fibres (g / 100 g)", type: "number", min: 0, max: 100, step: 0.1 },
    { key: "animal", label: "Origine animale", type: "select", options: opts({ none: "Aucune", meat: "Viande", pork: "Porc", poultry: "Volaille", fish: "Poisson", shellfish: "Crustacés", egg: "Œuf", dairy: "Lait" }) },
    { key: "allergens", label: "Allergènes", type: "multi", options: opts(ALLERGEN_LABEL) },
    { key: "halal", label: "Peut être certifié halal", type: "bool" },
    { key: "pricePerKg", label: "Prix indicatif (€ / kg)", type: "number", min: 0, max: 500, step: 0.1 },
    { key: "unitGrams", label: "Poids d'une unité (g)", type: "number", min: 0, max: 2000 },
    { key: "unitLabel", label: "Nom de l'unité", type: "text", help: "ex. œuf, tranche" },
    { key: "source", label: "Source des valeurs", type: "text", required: true, help: "ex. Ciqual 2020" },
  ],
  recipes: [
    { key: "id", label: "Identifiant", type: "text", required: true, immutable: true },
    { key: "name", label: "Nom", type: "text", required: true },
    { key: "mealTypes", label: "Repas", type: "multi", options: opts(MEAL_LABEL), required: true },
    { key: "prepMinutes", label: "Préparation (min)", type: "number", min: 0, max: 240 },
    { key: "ingredients", label: "Ingrédients (JSON)", type: "json", help: '[{"foodId":"chicken_breast","grams":150,"role":"P"}] — role : P, C, F, V ou X (groupe ajusté aux macros).' },
    { key: "steps", label: "Étapes (une par ligne)", type: "lines" },
    { key: "tags", label: "Étiquettes (une par ligne)", type: "lines" },
  ],
  models: [
    { key: "id", label: "Identifiant", type: "text", immutable: true },
    { key: "sex", label: "Sexe", type: "select", immutable: true, options: [{ value: "male", label: "Homme" }, { value: "female", label: "Femme" }] },
    { key: "kind", label: "Type", type: "select", immutable: true, options: [{ value: "current", label: "Physique actuel" }, { value: "target", label: "Physique visé" }] },
    { key: "label", label: "Nom affiché", type: "text", required: true },
    { key: "description", label: "Description", type: "textarea", required: true },
    { key: "bodyFatRange", label: "Repère de masse grasse (%)", type: "pair", min: 3, max: 60 },
    { key: "muscle", label: "Niveau musculaire (0 à 1)", type: "number", min: 0, max: 1, step: 0.05 },
    { key: "trainingYearsNeeded", label: "Années d'entraînement généralement nécessaires", type: "pair", min: 0, max: 20, help: "Physiques visés uniquement." },
    { key: "imageUrl", label: "Image du modèle (URL https)", type: "url", help: "Remplace le rendu dessiné. Format portrait conseillé, fond transparent ou sombre." },
  ],
  references: [
    { key: "id", label: "Identifiant", type: "text", required: true, immutable: true },
    { key: "authors", label: "Auteurs", type: "text", required: true },
    { key: "year", label: "Année", type: "number", min: 1900, max: 2100, required: true },
    { key: "title", label: "Titre", type: "textarea", required: true },
    { key: "source", label: "Revue / éditeur", type: "text", required: true },
    { key: "url", label: "Lien (DOI ou URL https)", type: "url" },
    { key: "usedFor", label: "Utilisé pour", type: "text", required: true },
  ],
};

export const EMPTY: Record<ContentKind, () => Record<string, unknown>> = {
  exercises: () => ({ id: "", name: "", pattern: "squat", primary: [], secondary: [], equipment: [], difficulty: 1, compound: true, loadType: "external", instructions: [], tips: [], contraindications: [] } satisfies Exercise),
  foods: () => ({ id: "", name: "", category: "other", role: "X", kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, animal: "none", allergens: [], pricePerKg: 0, source: "" } satisfies Food),
  recipes: () => ({ id: "", name: "", mealTypes: ["lunch"], prepMinutes: 15, ingredients: [], steps: [], tags: [] } satisfies Recipe),
  models: () => ({}) as unknown as Record<string, unknown> & Partial<PhysicalModel>,
  references: () => ({ id: "", title: "", authors: "", year: new Date().getFullYear(), source: "", usedFor: "" } satisfies ScientificReference),
};

export const KIND_LABEL: Record<ContentKind, string> = {
  exercises: "Exercices",
  foods: "Aliments",
  recipes: "Recettes",
  models: "Modèles physiques",
  references: "Références",
};

const ID_RE = /^[a-z0-9_]{2,60}$/;

/** Validation métier (au-delà des types). Renvoie la liste des erreurs. */
export function validateItem(
  kind: ContentKind,
  item: Record<string, unknown>,
  ctx: { isNew: boolean; existingIds: Set<string>; foodIds: Set<string> },
): string[] {
  const e: string[] = [];
  for (const f of SCHEMAS[kind]) {
    const v = item[f.key];
    if (f.required && (v === undefined || v === "" || (Array.isArray(v) && v.length === 0))) e.push(`« ${f.label} » est obligatoire.`);
    if (f.type === "number" && v !== undefined && v !== "") {
      const n = Number(v);
      if (!Number.isFinite(n)) e.push(`« ${f.label} » doit être un nombre.`);
      else if ((f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) e.push(`« ${f.label} » doit être entre ${f.min} et ${f.max}.`);
    }
    if (f.type === "url" && typeof v === "string" && v && !/^https:\/\/[^\s]+$/i.test(v)) e.push(`« ${f.label} » doit commencer par https://`);
    if (f.type === "pair" && Array.isArray(v) && (Number(v[0]) > Number(v[1]))) e.push(`« ${f.label} » : le minimum dépasse le maximum.`);
  }
  if (ctx.isNew) {
    const id = String(item.id ?? "");
    if (!ID_RE.test(id)) e.push("Identifiant invalide (2 à 60 caractères : a-z, 0-9, _).");
    else if (ctx.existingIds.has(id)) e.push("Cet identifiant existe déjà.");
  }
  if (kind === "foods") {
    const p = Number(item.protein), c = Number(item.carbs), f = Number(item.fat), kcal = Number(item.kcal);
    if (p + c + f > 100.5) e.push("Protéines + glucides + lipides ne peuvent pas dépasser 100 g pour 100 g.");
    const est = 4 * p + 4 * c + 9 * f;
    if (kcal > 0 && est > 0 && Math.abs(est - kcal) / kcal > 0.3) e.push(`Incohérence : les macros donnent ≈ ${Math.round(est)} kcal pour ${kcal} kcal déclarées.`);
  }
  if (kind === "recipes") {
    const ings = item.ingredients;
    if (!Array.isArray(ings) || ings.length === 0) e.push("Ajoute au moins un ingrédient.");
    else
      ings.forEach((g, i) => {
        const x = g as { foodId?: string; grams?: number; role?: string };
        if (!x.foodId || !ctx.foodIds.has(x.foodId)) e.push(`Ingrédient ${i + 1} : aliment « ${x.foodId ?? "?"} » introuvable.`);
        if (!(Number(x.grams) > 0 && Number(x.grams) <= 2000)) e.push(`Ingrédient ${i + 1} : quantité invalide.`);
        if (!["P", "C", "F", "V", "X"].includes(String(x.role))) e.push(`Ingrédient ${i + 1} : rôle invalide.`);
      });
  }
  return e;
}
