"use client";

import Link from "next/link";
import { Check, Undo2, X } from "lucide-react";
import { Button, Select } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { draftTotals, foodLogTotals, MEAL_FR, type FoodDraft, type FoodValueBasis } from "@/lib/engine";
import type { MealType } from "@/lib/types";
import { cn, todayISO } from "@/lib/utils";

export interface FoodLogMsg {
  items: FoodDraft[];
  meal: MealType;
  date: string;
  status: "pending" | "added" | "undone";
  logIds?: string[];
  error?: string;
}

const MEALS: MealType[] = ["breakfast", "lunch", "snack", "dinner"];
const fmt = (v: number) => (Math.round(v * 10) / 10).toLocaleString("fr-FR");

/** Carte de vérification d'un repas décrit dans la fenêtre « Ajuster », puis récapitulatif une fois ajouté. */
export function FoodLogCard({
  food,
  onChange,
  onConfirm,
  onUndo,
  onNavigate,
}: {
  food: FoodLogMsg;
  onChange: (f: FoodLogMsg) => void;
  onConfirm: () => void;
  onUndo: () => void;
  onNavigate?: () => void;
}) {
  const { data, foodsById } = useApp();
  const totals = food.items.map(draftTotals);
  const sum = totals.reduce((a, t) => ({ kcal: a.kcal + (t?.kcal ?? 0), protein: a.protein + (t?.protein ?? 0) }), { kcal: 0, protein: 0 });
  const dayLabel = food.date === todayISO() ? "aujourd'hui" : "hier";
  const n = data.plan?.nutrition;

  if (food.status !== "pending") {
    const day = foodLogTotals(data.foodLogs.filter((e) => e.date === food.date), foodsById);
    return (
      <div className="mt-2 space-y-1.5 text-xs">
        <ul className="space-y-1 text-muted">
          {food.items.map((it, i) => (
            <li key={it.key} className="flex gap-1.5">
              <Check className={cn("mt-0.5 h-3 w-3 shrink-0", food.status === "added" ? "text-success" : "text-subtle")} />
              <span className={cn(food.status === "undone" && "line-through")}>
                {it.name} · {it.grams} g · {totals[i]?.kcal ?? 0} kcal
              </span>
            </li>
          ))}
        </ul>
        {food.status === "added" && n && (
          <p className="rounded-lg bg-accent/10 px-2.5 py-1.5 text-[11px] text-fg">
            Journal {dayLabel} : <strong className="tabular-nums">{day.kcal.toLocaleString("fr-FR")}</strong> / {n.calories.toLocaleString("fr-FR")} kcal · protéines{" "}
            <strong className="tabular-nums">{day.protein}</strong> / {n.proteinG} g
          </p>
        )}
        <div className="flex items-center gap-3">
          {food.status === "added" ? (
            <>
              <Link href="/app/nutrition?tab=journal" onClick={onNavigate} className="text-[11px] text-accent underline-offset-2 hover:underline">
                Voir le journal
              </Link>
              <button type="button" onClick={onUndo} className="flex items-center gap-1 text-[11px] text-muted underline-offset-2 hover:text-fg hover:underline">
                <Undo2 className="h-3 w-3" /> Annuler
              </button>
            </>
          ) : (
            <span className="text-[11px] text-subtle">Retiré du journal</span>
          )}
        </div>
      </div>
    );
  }

  const update = (i: number, patch: Partial<FoodDraft>) => onChange({ ...food, error: undefined, items: food.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
  const setValue = (i: number, k: "kcal" | "protein" | "carbs" | "fat", v: number) => {
    const it = food.items[i];
    const base = it.values ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    update(i, { values: { ...base, [k]: Number.isFinite(v) ? Math.max(0, v) : 0 }, source: it.source === "database" ? "database" : "user" });
  };
  const BASIS: { v: FoodValueBasis; label: (it: FoodDraft) => string; show: (it: FoodDraft) => boolean }[] = [
    { v: "per100", label: () => "pour 100 g", show: () => true },
    { v: "total", label: (it) => `pour les ${it.grams} g`, show: (it) => it.grams !== 100 },
    { v: "unit", label: () => "par unité", show: (it) => (it.count ?? 0) > 1 },
  ];

  return (
    <div className="mt-2 space-y-2">
      {food.items.map((it, i) => (
        <div key={it.key} className="rounded-xl border border-border bg-surface p-2.5">
          <div className="flex items-center gap-2">
            <input
              value={it.name}
              onChange={(e) => update(i, { name: e.target.value.slice(0, 60) })}
              aria-label="Nom de l'aliment"
              className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none focus:underline"
            />
            <button type="button" onClick={() => onChange({ ...food, items: food.items.filter((_, j) => j !== i) })} aria-label={`Retirer ${it.name}`} className="text-subtle hover:text-fg">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <label className="mt-1.5 flex items-center gap-2 text-[11px] text-muted">
            Quantité
            <input
              type="number"
              inputMode="decimal"
              min={1}
              value={it.grams}
              onChange={(e) => update(i, { grams: Math.max(1, Number(e.target.value) || 1), gramsEstimated: false })}
              className="w-20 rounded-md border border-border bg-surface-2 px-2 py-1 text-xs text-fg tabular-nums"
            />
            g{it.gramsEstimated && <span className="text-subtle">(portion type, à corriger si besoin)</span>}
          </label>
          {it.source === "database" ? (
            <p className="mt-1.5 text-[11px] text-subtle">Valeurs de la base d&apos;aliments, pour 100 g.</p>
          ) : (
            <>
              <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px] text-muted">
                Valeurs indiquées
                {BASIS.filter((b) => b.show(it)).map((b) => (
                  <button
                    key={b.v}
                    type="button"
                    onClick={() => update(i, { basis: b.v })}
                    className={cn("rounded-full border px-2 py-0.5", it.basis === b.v ? "border-accent bg-accent/15 text-fg" : "border-border text-muted hover:text-fg")}
                  >
                    {b.label(it)}
                  </button>
                ))}
              </div>
              {it.source === "missing" && <p className="mt-1 text-[11px] text-amber">Aliment inconnu : indique au moins les calories (étiquette ou estimation).</p>}
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {(
                  [
                    ["kcal", "kcal"],
                    ["protein", "Prot. g"],
                    ["carbs", "Gluc. g"],
                    ["fat", "Lip. g"],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="text-[10px] text-subtle">
                    {label}
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      value={it.values?.[k] ?? ""}
                      placeholder="?"
                      onChange={(e) => setValue(i, k, Number(e.target.value))}
                      className="mt-0.5 w-full rounded-md border border-border bg-surface-2 px-1.5 py-1 text-xs text-fg tabular-nums"
                    />
                  </label>
                ))}
              </div>
            </>
          )}
          <p className="mt-1.5 text-[11px] text-fg">
            {totals[i] ? (
              <>
                = <strong className="tabular-nums">{totals[i]!.kcal} kcal</strong> · P {fmt(totals[i]!.protein)} g · G {fmt(totals[i]!.carbs)} g · L {fmt(totals[i]!.fat)} g
              </>
            ) : (
              <span className="text-subtle">Total : en attente des calories</span>
            )}
          </p>
        </div>
      ))}
      {food.items.length > 0 ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <Select value={food.meal} onChange={(e) => onChange({ ...food, meal: e.target.value as MealType })} aria-label="Repas" className="h-8 w-auto py-0 text-xs">
              {MEALS.map((m) => (
                <option key={m} value={m}>
                  {MEAL_FR[m]}
                </option>
              ))}
            </Select>
            <span>{dayLabel}</span>
            <span className="ml-auto font-semibold text-fg tabular-nums">
              {sum.kcal.toLocaleString("fr-FR")} kcal · {fmt(sum.protein)} g prot.
            </span>
          </div>
          {food.error && <p className="text-[11px] text-amber">{food.error}</p>}
          <Button size="sm" className="w-full" onClick={onConfirm}>
            <Check /> Ajouter à mon journal
          </Button>
        </>
      ) : (
        <p className="text-[11px] text-subtle">Plus aucun aliment dans ce repas.</p>
      )}
    </div>
  );
}
