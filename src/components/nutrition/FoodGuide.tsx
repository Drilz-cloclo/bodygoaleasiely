"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronDown, Dumbbell, Moon, Plus, Scale, Search, Star } from "lucide-react";
import { Badge, Button, Card, CardDescription, CardTitle, Input, useToast } from "@/components/ui";
import { MACRO_COLORS } from "@/components/plan/MacroBar";
import { useApp } from "@/components/providers/AppProvider";
import { calorieBounds, dailyFoodGuide, foodLogTotals, nextSession, portionsEaten, type DayType, type GroupGuide } from "@/lib/engine";
import type { MealType } from "@/lib/types";
import { cn, fmt, todayISO } from "@/lib/utils";

export function mealForNow(d = new Date()): MealType {
  const h = d.getHours();
  if (h < 10) return "breakfast";
  if (h < 15) return "lunch";
  if (h < 18) return "snack";
  return "dinner";
}

/** Liste d'aliments du jour : portions par groupe + aliments classés avec quantités. */
export function FoodGuideView() {
  const { data, content, cfg, foodsById, addFoodLog } = useApp();
  const toast = useToast();
  const plan = data.plan!;
  const q = data.questionnaire!;
  const now = useMemo(() => new Date(), []);
  const today = todayISO(now);
  const next = useMemo(() => nextSession(plan.training, data.workouts, now), [plan.training, data.workouts, now]);
  const [dayType, setDayType] = useState<DayType>(next.today || next.doneToday ? "training" : "rest");
  const minKcal = useMemo(() => calorieBounds(q, plan, cfg).min, [q, plan, cfg]);
  const guide = useMemo(
    () => dailyFoodGuide(plan.nutrition, q, content.foods, { dayType, trainingDaysPerWeek: plan.training.daysPerWeek, minKcal }),
    [plan.nutrition, plan.training.daysPerWeek, q, content.foods, dayType, minKcal],
  );
  const logs = useMemo(() => data.foodLogs.filter((f) => f.date === today), [data.foodLogs, today]);
  const eaten = useMemo(() => portionsEaten(logs, foodsById), [logs, foodsById]);
  const totals = useMemo(() => foodLogTotals(logs, foodsById), [logs, foodsById]);
  const [filter, setFilter] = useState("");

  async function add(foodId: string, grams: number, name: string) {
    await addFoodLog({ date: today, meal: mealForNow(), foodId, grams });
    toast(`${grams} g de ${name.toLowerCase()} ajoutés au journal`);
  }

  const t = guide.targets;
  return (
    <div className="space-y-4">
      {now.getDay() === 0 && (
        <Link href="/app/nutrition?tab=balance" className="flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent/[0.06] p-3 text-sm transition hover:bg-accent/10">
          <Scale className="h-4 w-4 shrink-0 text-accent" />
          <span className="flex-1">
            <span className="font-semibold">C&apos;est dimanche.</span> <span className="text-muted">Ta journée d&apos;équilibre de la semaine est prête : voir quoi manger.</span>
          </span>
        </Link>
      )}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Ta liste du jour</CardTitle>
            <CardDescription>Pas de menu imposé : pioche ce que tu veux dans chaque groupe, en respectant le nombre de portions.</CardDescription>
          </div>
          <div className="flex rounded-xl border border-border bg-surface-2 p-1" role="radiogroup" aria-label="Type de journée">
            {(
              [
                { v: "training", label: "Entraînement", icon: <Dumbbell className="h-3.5 w-3.5" /> },
                { v: "rest", label: "Repos", icon: <Moon className="h-3.5 w-3.5" /> },
              ] as const
            ).map((o) => (
              <button
                key={o.v}
                type="button"
                role="radio"
                aria-checked={dayType === o.v}
                onClick={() => setDayType(o.v)}
                className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition", dayType === o.v ? "bg-accent text-black" : "text-muted hover:text-fg")}
              >
                {o.icon} {o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { k: "Calories", v: totals.kcal, t: t.kcal, u: "kcal", c: "var(--color-accent)" },
            { k: "Protéines", v: totals.protein, t: t.protein, u: "g", c: MACRO_COLORS.protein },
            { k: "Glucides", v: totals.carbs, t: t.carbs, u: "g", c: MACRO_COLORS.carbs },
            { k: "Lipides", v: totals.fat, t: t.fat, u: "g", c: MACRO_COLORS.fat },
          ].map((m) => (
            <div key={m.k}>
              <p className="text-[11px] text-muted">{m.k}</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {fmt.int(m.v)} <span className="text-xs font-normal text-muted">/ {fmt.int(m.t)} {m.u}</span>
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, m.t ? (m.v / m.t) * 100 : 0)}%`, background: m.c }} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-subtle">
          Objectif {dayType === "training" ? "jour d'entraînement" : "jour de repos"} · la moyenne de la semaine reste à {fmt.int(plan.nutrition.calories)} kcal. Touche + sur un aliment pour l&apos;ajouter à ton journal.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {guide.groups.map((g) => (
            <Badge key={g.group} tone={eaten[g.group] >= g.portions ? "success" : "neutral"}>
              {g.label} {eaten[g.group].toLocaleString("fr-FR")}/{g.portions.toLocaleString("fr-FR")}
            </Badge>
          ))}
        </div>
      </Card>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrer les aliments (ex. riz, skyr, amandes…)" className="pl-9" aria-label="Filtrer les aliments" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {guide.groups.map((g) => (
          <GroupCard key={g.group} g={g} eaten={eaten[g.group]} filter={filter} onAdd={add} />
        ))}
      </div>

      <Card className="p-4">
        <ul className="space-y-1 text-xs text-muted">
          {guide.notes.map((n) => (
            <li key={n}>• {n}</li>
          ))}
          <li>• Estimation avec des choix « moyens » : ≈ {fmt.int(guide.estimate.kcal)} kcal, {guide.estimate.protein} g P, {guide.estimate.carbs} g G, {guide.estimate.fat} g L.</li>
        </ul>
      </Card>
    </div>
  );
}

export function GroupCard({ g, eaten, filter, onAdd }: { g: GroupGuide; eaten: number; filter: string; onAdd: (foodId: string, grams: number, name: string) => Promise<void> }) {
  const [all, setAll] = useState(false);
  const f = filter.trim().toLowerCase();
  const list = f ? g.foods.filter((x) => x.food.name.toLowerCase().includes(f)) : g.foods;
  const shown = all || f ? list : list.slice(0, 8);
  if (f && !list.length) return null;
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{g.label}</p>
          <p className="text-xs text-muted">{g.portionLabel}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold tabular-nums">
            {g.portions.toLocaleString("fr-FR")} <span className="text-xs font-normal text-muted">portion{g.portions > 1 ? "s" : ""}</span>
          </p>
          <div className="mt-1 flex justify-end gap-1" aria-label={`${eaten} portions consommées sur ${g.portions}`}>
            {Array.from({ length: Math.ceil(g.portions) }, (_, i) => (
              <span key={i} className={cn("h-1.5 w-4 rounded-full", i < Math.floor(eaten) ? "bg-accent" : i < eaten ? "bg-accent/50" : "bg-surface-3")} />
            ))}
          </div>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-border">
        {shown.map((x) => (
          <li key={x.food.id} className="flex items-center gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                {x.top && <Star className="h-3.5 w-3.5 shrink-0 fill-accent text-accent" aria-label="Choix optimal" />}
                <span className="truncate">{x.food.name}</span>
              </p>
              <p className="text-[11px] text-muted">
                <span className="font-semibold text-fg tabular-nums">{x.grams} g</span>
                {x.hint ? ` (${x.hint})` : ""} · {x.macros.kcal} kcal · P {fmt.int(x.macros.protein)} · G {fmt.int(x.macros.carbs)} · L {fmt.int(x.macros.fat)}
              </p>
              {x.caution && (
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-amber">
                  <AlertTriangle className="h-3 w-3" /> {x.caution}
                </p>
              )}
            </div>
            <Button size="icon" variant="ghost" aria-label={`Ajouter une portion de ${x.food.name}`} onClick={() => onAdd(x.food.id, x.grams, x.food.name)}>
              <Plus />
            </Button>
          </li>
        ))}
      </ul>
      {!f && list.length > 8 && (
        <Button size="sm" variant="ghost" className="mt-2 w-full" onClick={() => setAll(!all)}>
          <ChevronDown className={cn("transition", all && "rotate-180")} /> {all ? "Réduire" : `Voir les ${list.length} aliments`}
        </Button>
      )}
    </Card>
  );
}
