// Génère supabase/seed.sql à partir des contenus TypeScript (source unique de vérité).
// Usage : npm run db:seed:generate
import { writeFileSync } from "node:fs";
import { EXERCISES } from "../src/data/exercises.ts";
import { FOODS } from "../src/data/foods.ts";
import { RECIPES } from "../src/data/recipes.ts";
import { PHYSICAL_MODELS } from "../src/data/physicalModels.ts";
import { REFERENCES } from "../src/data/references.ts";

const q = (v: unknown): string => {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v)) return `array[${v.map(q).join(",")}]::text[]`.replace("array[]::text[]", "'{}'::text[]");
  return `'${String(v).replace(/'/g, "''")}'`;
};
const json = (v: unknown) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
const lines: string[] = ["-- Fichier généré par scripts/generate-seed.ts — ne pas modifier à la main.", "begin;"];

for (const m of PHYSICAL_MODELS)
  lines.push(`insert into public.physical_models (id, sex, kind, label, description, body_fat_min, body_fat_max, muscle, training_years_min, training_years_max) values (${[m.id, m.sex, m.kind, m.label, m.description, m.bodyFatRange[0], m.bodyFatRange[1], m.muscle, m.trainingYearsNeeded?.[0], m.trainingYearsNeeded?.[1]].map(q).join(", ")}) on conflict (id, sex) do nothing;`);
for (const e of EXERCISES)
  lines.push(`insert into public.exercises (id, name, pattern, primary_muscles, secondary_muscles, equipment, difficulty, compound, load_type, instructions, tips, contraindications) values (${[e.id, e.name, e.pattern, e.primary, e.secondary, e.equipment, e.difficulty, e.compound, e.loadType, e.instructions, e.tips, e.contraindications].map(q).join(", ")}) on conflict (id) do nothing;`);
for (const f of FOODS)
  lines.push(`insert into public.foods (id, name, category, role, kcal, protein, carbs, fat, fiber, animal, allergens, halal, price_per_kg, unit_grams, unit_label, source) values (${[f.id, f.name, f.category, f.role, f.kcal, f.protein, f.carbs, f.fat, f.fiber, f.animal, f.allergens, f.halal ?? null, f.pricePerKg, f.unitGrams, f.unitLabel, f.source].map(q).join(", ")}) on conflict (id) do nothing;`);
for (const r of RECIPES)
  lines.push(`insert into public.recipes (id, name, meal_types, prep_minutes, ingredients, steps, tags) values (${q(r.id)}, ${q(r.name)}, ${q(r.mealTypes)}, ${r.prepMinutes}, ${json(r.ingredients)}, ${q(r.steps)}, ${q(r.tags)}) on conflict (id) do nothing;`);
for (const r of REFERENCES)
  lines.push(`insert into public.scientific_references (id, title, authors, year, source, url, used_for) values (${[r.id, r.title, r.authors, r.year, r.source, r.url, r.usedFor].map(q).join(", ")}) on conflict (id) do nothing;`);
lines.push(`insert into public.engine_rules (id, config) values ('default', '{}'::jsonb) on conflict (id) do nothing;`);
lines.push("commit;");
writeFileSync(new URL("../supabase/seed.sql", import.meta.url), lines.join("\n") + "\n");
console.log(`seed.sql : ${lines.length - 3} lignes`);
