"use client";

import { useMemo, useState } from "react";
import { BookOpen, Check, Clock, Repeat, Shuffle } from "lucide-react";
import { Badge, Button, Dialog, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { hasFeature } from "@/lib/features";
import { foodReplacementOptions, itemMacros, replaceFoodInMeal, replaceMeal, resolveRecipe, roundMacros, scaleItems } from "@/lib/engine";
import type { MealItem, PlannedMeal, Recipe } from "@/lib/types";
import { todayISO } from "@/lib/utils";

export function MealCard({ meal, dayIndex, date }: { meal: PlannedMeal; dayIndex: number; date?: string }) {
  const { content, foodsById, data, tier, saveMealPlan, addFoodLog } = useApp();
  const toast = useToast();
  const q = data.questionnaire!;
  const recipe = content.recipes.find((r) => r.id === meal.recipeId);
  const m = roundMacros(itemMacros(meal.items, foodsById));
  const canEdit = hasFeature(tier, "advanced_nutrition");
  const [swapFood, setSwapFood] = useState<MealItem | null>(null);
  const [swapMeal, setSwapMeal] = useState(false);
  const [showRecipe, setShowRecipe] = useState(false);
  const logged = date ? data.foodLogs.some((f) => f.date === date && f.meal === meal.type && meal.items.some((i) => i.foodId === f.foodId)) : false;

  async function updateMeal(next: PlannedMeal) {
    if (!data.mealPlan) return;
    const mp = { ...data.mealPlan, days: data.mealPlan.days.map((d) => (d.day !== dayIndex ? d : { ...d, meals: d.meals.map((x) => (x.id === meal.id ? next : x)) })) };
    await saveMealPlan(mp);
  }

  async function logMeal() {
    const d = date ?? todayISO();
    for (const it of meal.items) await addFoodLog({ date: d, meal: meal.type, foodId: it.foodId, grams: it.grams });
    toast(`${meal.label} ajouté au journal`);
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">{meal.label}</p>
          <p className="mt-0.5 font-semibold">{recipe?.name ?? "Repas"}</p>
          <p className="mt-0.5 text-[11px] text-muted">
            {Math.round(m.kcal)} kcal · P {Math.round(m.protein)} g · G {Math.round(m.carbs)} g · L {Math.round(m.fat)} g
          </p>
        </div>
        {recipe && <Badge><Clock className="h-3 w-3" /> {recipe.prepMinutes} min</Badge>}
      </div>
      <ul className="mt-3 space-y-1">
        {meal.items.map((it) => {
          const f = foodsById.get(it.foodId);
          return (
            <li key={it.foodId} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 truncate text-muted">
                <span className="tabular-nums text-fg">{it.grams} g</span> {f?.name ?? it.foodId}
                {f?.unitGrams && it.grams >= f.unitGrams * 0.75 && <span className="text-[11px] text-subtle"> (≈ {Math.round((it.grams / f.unitGrams) * 2) / 2} {f.unitLabel ?? "u."})</span>}
              </span>
              {canEdit && (
                <button type="button" onClick={() => setSwapFood(it)} className="shrink-0 rounded-lg p-1 text-subtle transition hover:bg-surface-2 hover:text-fg" aria-label={`Remplacer ${f?.name}`}>
                  <Repeat className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant={logged ? "ghost" : "secondary"} onClick={logMeal}>
          <Check /> {logged ? "Ajouter à nouveau" : "J'ai mangé ce repas"}
        </Button>
        {recipe && <Button size="sm" variant="ghost" onClick={() => setShowRecipe(true)}><BookOpen /> Recette</Button>}
        {canEdit && <Button size="sm" variant="ghost" onClick={() => setSwapMeal(true)}><Shuffle /> Changer</Button>}
      </div>

      {/* Remplacement d'un aliment */}
      <FoodSwapDialog item={swapFood} onClose={() => setSwapFood(null)} onChoose={async (newId) => { await updateMeal(replaceFoodInMeal(meal, swapFood!.foodId, newId, foodsById)); setSwapFood(null); toast("Aliment remplacé (apport équivalent)"); }} />

      {/* Remplacement du repas */}
      <Dialog open={swapMeal} onClose={() => setSwapMeal(false)} title={`Changer : ${meal.label}`}>
        <MealAlternatives meal={meal} onChoose={async (r) => {
          const next = replaceMeal(meal, r, q, content.foods, foodsById);
          if (next) { await updateMeal(next); toast("Repas remplacé, quantités recalculées"); }
          setSwapMeal(false);
        }} />
      </Dialog>

      {/* Recette */}
      <Dialog open={showRecipe} onClose={() => setShowRecipe(false)} title={recipe?.name ?? "Recette"}>
        {recipe && <RecipeBody recipe={recipe} items={meal.items} />}
      </Dialog>
    </div>
  );
}

export function RecipeBody({ recipe, items }: { recipe: Recipe; items?: MealItem[] }) {
  const { foodsById } = useApp();
  const list = items ?? recipe.ingredients.map((i) => ({ foodId: i.foodId, grams: i.grams }));
  const m = roundMacros(itemMacros(list, foodsById));
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap gap-1.5">
        <Badge><Clock className="h-3 w-3" /> {recipe.prepMinutes} min</Badge>
        {recipe.tags.map((t) => <Badge key={t}>{t}</Badge>)}
      </div>
      <div>
        <p className="text-xs font-semibold text-muted">Ingrédients{items ? " (quantités ajustées à tes besoins)" : " (portion de base)"}</p>
        <ul className="mt-1 space-y-0.5">
          {list.map((i) => <li key={i.foodId}><span className="tabular-nums">{i.grams} g</span> · {foodsById.get(i.foodId)?.name ?? i.foodId}</li>)}
        </ul>
      </div>
      <div>
        <p className="text-xs font-semibold text-muted">Préparation</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5">{recipe.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      </div>
      <p className="rounded-xl bg-surface-2 p-3 text-xs text-muted">
        {Math.round(m.kcal)} kcal · Protéines {Math.round(m.protein)} g · Glucides {Math.round(m.carbs)} g · Lipides {Math.round(m.fat)} g · Fibres {Math.round(m.fiber)} g
      </p>
    </div>
  );
}

function FoodSwapDialog({ item, onClose, onChoose }: { item: MealItem | null; onClose: () => void; onChoose: (id: string) => void }) {
  const { content, foodsById, data } = useApp();
  const q = data.questionnaire!;
  const opts = useMemo(() => (item ? foodReplacementOptions(item.foodId, q, content.foods, foodsById, item.grams) : []), [item, q, content.foods, foodsById]);
  const f = item ? foodsById.get(item.foodId) : undefined;
  return (
    <Dialog open={!!item} onClose={onClose} title={`Remplacer : ${f?.name ?? ""}`}>
      <p className="mb-3 text-xs text-muted">La quantité est recalculée pour garder un apport équivalent en {f?.role === "P" ? "protéines" : f?.role === "C" ? "glucides" : f?.role === "F" ? "lipides" : "calories"}.</p>
      {opts.length === 0 ? (
        <p className="text-sm text-muted">Aucun équivalent compatible avec tes préférences.</p>
      ) : (
        <ul className="space-y-1.5">
          {opts.map((o) => (
            <li key={o.food.id}>
              <button type="button" onClick={() => onChoose(o.food.id)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-left text-sm transition hover:border-accent/40">
                <span className="min-w-0 truncate">
                  <span className="tabular-nums">{o.grams} g</span> {o.food.name}
                </span>
                <span className="shrink-0 text-[11px] text-muted">
                  {o.kcalDelta > 0 ? "+" : ""}{o.kcalDelta} kcal · {o.proteinDelta > 0 ? "+" : ""}{o.proteinDelta} g P
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

function MealAlternatives({ meal, onChoose }: { meal: PlannedMeal; onChoose: (r: Recipe) => void }) {
  const { content, foodsById, data } = useApp();
  const q = data.questionnaire!;
  const target = itemMacros(meal.items, foodsById);
  const options = useMemo(
    () =>
      content.recipes
        .filter((r) => r.id !== meal.recipeId && r.mealTypes.includes(meal.type))
        .map((r) => {
          const res = resolveRecipe(r, q, content.foods, foodsById);
          if (!res) return null;
          const m = itemMacros(scaleItems(res.items, target, foodsById), foodsById);
          return { r, m, subs: res.substitutions.length };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => Math.abs(a.m.protein - target.protein) - Math.abs(b.m.protein - target.protein))
        .slice(0, 10),
    [content.recipes, content.foods, foodsById, meal, q, target],
  );
  if (!options.length) return <p className="text-sm text-muted">Aucune autre recette compatible pour ce repas.</p>;
  return (
    <ul className="space-y-1.5">
      {options.map(({ r, m }) => (
        <li key={r.id}>
          <button type="button" onClick={() => onChoose(r)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-left text-sm transition hover:border-accent/40">
            <span className="min-w-0">
              <span className="block truncate font-medium">{r.name}</span>
              <span className="text-[11px] text-muted">{r.prepMinutes} min · {r.tags.slice(0, 2).join(", ")}</span>
            </span>
            <span className="shrink-0 text-right text-[11px] text-muted">{Math.round(m.kcal)} kcal<br />P {Math.round(m.protein)} g</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
