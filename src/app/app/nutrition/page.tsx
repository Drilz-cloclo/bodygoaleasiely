"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardCopy, Plus, RefreshCcw, Search, ShoppingCart, Trash2, UtensilsCrossed } from "lucide-react";
import { Badge, Button, Card, CardDescription, CardTitle, Chip, Dialog, EmptyState, Input, Label, Tabs, Textarea, useToast } from "@/components/ui";
import { PageHeader } from "@/components/app/AppShell";
import { FeatureGate } from "@/components/app/FeatureGate";
import { MACRO_COLORS } from "@/components/plan/MacroBar";
import { CustomFoodDialog, FoodPicker, foodSearch } from "@/components/nutrition/FoodPicker";
import { MealCard, RecipeBody } from "@/components/nutrition/MealCard";
import { FoodGuideView } from "@/components/nutrition/FoodGuide";
import { WeekBalanceView } from "@/components/nutrition/WeekBalance";
import { useApp } from "@/components/providers/AppProvider";
import { dayTotals, foodLogTotals, isFoodAllowed, shoppingList } from "@/lib/engine";
import { DAY_LABEL, DAY_SHORT, MEAL_LABEL } from "@/lib/labels";
import type { Food, MealType, Recipe, RecipeIngredient } from "@/lib/types";
import { cn, fmt, todayISO, uid } from "@/lib/utils";

type Tab = "list" | "balance" | "today" | "week" | "journal" | "foods" | "recipes" | "shopping";

export default function NutritionPage() {
  return (
    <Suspense fallback={null}>
      <Nutrition />
    </Suspense>
  );
}

function Nutrition() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (params.get("tab") as Tab) || "list";
  const setTab = (t: Tab) => router.replace(`/app/nutrition?tab=${t}`, { scroll: false });
  const { data } = useApp();
  const n = data.plan!.nutrition;
  return (
    <div>
      <PageHeader
        title="Nutrition"
        subtitle={`${fmt.int(n.calories)} kcal · ${n.proteinG} g protéines · ${n.carbsG} g glucides · ${n.fatG} g lipides par jour (${n.customMacros ? "objectifs choisis dans « Ajuster »" : "estimation"})`}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: "list", label: "Ma liste du jour" },
          { value: "balance", label: "Équilibre semaine" },
          { value: "journal", label: "Journal" },
          { value: "today", label: "Idées de repas" },
          { value: "week", label: "Menus semaine" },
          { value: "foods", label: "Aliments" },
          { value: "recipes", label: "Recettes" },
          { value: "shopping", label: "Courses" },
        ]}
        className="mb-5 w-full sm:w-fit"
      />
      {tab === "list" && <FoodGuideView />}
      {tab === "balance" && <WeekBalanceView />}
      {tab === "today" && <DayMenu dayIndex={(new Date().getDay() + 6) % 7} date={todayISO()} />}
      {tab === "week" && (
        <FeatureGate feature="advanced_nutrition" title="Menus de la semaine">
          <WeekTab />
        </FeatureGate>
      )}
      {tab === "journal" && <JournalTab />}
      {tab === "foods" && <FoodsTab />}
      {tab === "recipes" && <RecipesTab />}
      {tab === "shopping" && (
        <FeatureGate feature="advanced_nutrition" title="Liste de courses">
          <ShoppingTab />
        </FeatureGate>
      )}
    </div>
  );
}

function DayMenu({ dayIndex, date }: { dayIndex: number; date?: string }) {
  const { data, foodsById, regenerateMealPlan, tier } = useApp();
  const toast = useToast();
  const mp = data.mealPlan;
  const day = mp?.days.find((d) => d.day === dayIndex);
  if (!mp || !day) {
    return (
      <EmptyState
        icon={<UtensilsCrossed />}
        title="Pas encore de menus"
        text="Les menus sont générés à partir de tes calories, de tes macros et de tes préférences."
        action={<Button size="sm" onClick={async () => { await regenerateMealPlan(); toast("Menus générés"); }}>Générer mes menus</Button>}
      />
    );
  }
  const t = dayTotals(day, foodsById);
  const n = data.plan!.nutrition;
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">{DAY_LABEL[dayIndex]} — total du menu</p>
            <p className="text-xs text-muted">
              {fmt.int(t.kcal)} kcal (cible {fmt.int(n.calories)}) · P {Math.round(t.protein)} / {n.proteinG} g · G {Math.round(t.carbs)} / {n.carbsG} g · L {Math.round(t.fat)} / {n.fatG} g · fibres {Math.round(t.fiber)} g
            </p>
          </div>
          {tier !== "free" && (
            <Button size="sm" variant="outline" onClick={async () => { await regenerateMealPlan(); toast("Nouveaux menus générés pour la semaine"); }}>
              <RefreshCcw /> Régénérer la semaine
            </Button>
          )}
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {day.meals.map((m) => <MealCard key={m.id} meal={m} dayIndex={dayIndex} date={date} />)}
      </div>
      {mp.notes.length > 0 && <ul className="space-y-1 text-xs text-muted">{mp.notes.map((x) => <li key={x}>• {x}</li>)}</ul>}
      {tier === "free" && <p className="text-xs text-subtle">Le remplacement d&apos;aliments, la semaine complète et la liste de courses sont inclus dans Premium.</p>}
    </div>
  );
}

function WeekTab() {
  const [d, setD] = useState((new Date().getDay() + 6) % 7);
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const date = new Date(monday);
  date.setDate(monday.getDate() + d);
  return (
    <div>
      <div className="mb-4 flex gap-1.5 overflow-x-auto">
        {DAY_SHORT.map((x, i) => <Chip key={x} selected={d === i} onClick={() => setD(i)}>{x}</Chip>)}
      </div>
      <DayMenu dayIndex={d} date={todayISO(date) <= todayISO() ? todayISO(date) : undefined} />
    </div>
  );
}

function JournalTab() {
  const { data, foodsById, addFoodLog, deleteFoodLog } = useApp();
  const [date, setDate] = useState(todayISO());
  const [picker, setPicker] = useState<MealType | null>(null);
  const n = data.plan!.nutrition;
  const entries = data.foodLogs.filter((f) => f.date === date);
  const totals = foodLogTotals(entries, foodsById);
  const types: MealType[] = ["breakfast", "lunch", "snack", "dinner"];
  const kcalOf = (e: (typeof entries)[number]) => {
    const f = foodsById.get(e.foodId) ?? e.foodSnapshot;
    return f ? Math.round((f.kcal * e.grams) / 100) : 0;
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <Label htmlFor="jdate">Date</Label>
          <Input id="jdate" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} className="w-44" />
        </div>
        <Button onClick={() => setPicker("lunch")}><Plus /> Ajouter un aliment</Button>
      </div>
      <Card>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { k: "Calories", v: totals.kcal, t: n.calories, u: "kcal", c: "var(--color-accent)" },
            { k: "Protéines", v: totals.protein, t: n.proteinG, u: "g", c: MACRO_COLORS.protein },
            { k: "Glucides", v: totals.carbs, t: n.carbsG, u: "g", c: MACRO_COLORS.carbs },
            { k: "Lipides", v: totals.fat, t: n.fatG, u: "g", c: MACRO_COLORS.fat },
          ].map((m) => (
            <div key={m.k}>
              <p className="text-[11px] text-muted">{m.k}</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">{fmt.int(m.v)} <span className="text-xs font-normal text-muted">/ {fmt.int(m.t)} {m.u}</span></p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, (m.v / m.t) * 100)}%`, background: m.c }} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-subtle">Un jour au-dessus ou en dessous n&apos;a pas d&apos;importance : c&apos;est la moyenne de la semaine qui compte.</p>
      </Card>
      {types.map((t) => {
        const list = entries.filter((e) => e.meal === t);
        return (
          <Card key={t} className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">{MEAL_LABEL[t]} <span className="ml-1 text-xs font-normal text-muted">{list.reduce((s, e) => s + kcalOf(e), 0)} kcal</span></p>
              <Button size="sm" variant="ghost" onClick={() => setPicker(t)}><Plus /> Ajouter</Button>
            </div>
            {list.length > 0 && (
              <ul className="mt-2 divide-y divide-border">
                {list.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 truncate"><span className="tabular-nums">{e.grams} g</span> {foodsById.get(e.foodId)?.name ?? e.foodSnapshot?.name ?? e.foodId}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                      {kcalOf(e)} kcal
                      <button type="button" onClick={() => deleteFoodLog(e.id)} className="rounded-lg p-1 hover:bg-surface-2 hover:text-danger" aria-label="Supprimer"><Trash2 className="h-3.5 w-3.5" /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}
      <FoodPicker open={picker !== null} onClose={() => setPicker(null)} defaultMeal={picker ?? "lunch"} onPick={async (f, g, meal) => void (await addFoodLog({ date, meal, foodId: f.id, grams: g }))} />
    </div>
  );
}

function FoodsTab() {
  const { content, data, removeContent } = useApp();
  const toast = useToast();
  const q = data.questionnaire!;
  const [query, setQuery] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [create, setCreate] = useState(false);
  const list = foodSearch(content.foods, query).filter((f) => !onlyMine || f.custom);
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un aliment" className="pl-9" aria-label="Rechercher un aliment" />
        </div>
        <Chip selected={onlyMine} onClick={() => setOnlyMine(!onlyMine)}>Mes aliments</Chip>
        <Button onClick={() => setCreate(true)}><Plus /> Créer un aliment</Button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-surface-2 text-left text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">Aliment (pour 100 g)</th>
              <th className="px-2 py-2.5 text-right font-medium">kcal</th>
              <th className="px-2 py-2.5 text-right font-medium">Prot.</th>
              <th className="px-2 py-2.5 text-right font-medium">Gluc.</th>
              <th className="px-2 py-2.5 text-right font-medium">Lip.</th>
              <th className="px-2 py-2.5 text-right font-medium">Fibres</th>
              <th className="px-4 py-2.5 text-right font-medium">€/kg</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {list.map((f: Food) => (
              <tr key={f.id} className="bg-surface">
                <td className="px-4 py-2">
                  <span className="flex items-center gap-2">
                    {f.name}
                    {f.custom && <Badge tone="cyan">Perso</Badge>}
                    {!isFoodAllowed(f, q) && <Badge tone="amber">Exclu</Badge>}
                    {f.custom && (
                      <button type="button" onClick={async () => { await removeContent("foods", f.id); toast("Aliment supprimé"); }} className="ml-auto rounded p-1 text-subtle hover:text-danger" aria-label={`Supprimer ${f.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
                    )}
                  </span>
                </td>
                <td className="px-2 py-2 text-right tabular-nums">{f.kcal}</td>
                <td className="px-2 py-2 text-right tabular-nums">{f.protein}</td>
                <td className="px-2 py-2 text-right tabular-nums">{f.carbs}</td>
                <td className="px-2 py-2 text-right tabular-nums">{f.fat}</td>
                <td className="px-2 py-2 text-right tabular-nums">{f.fiber}</td>
                <td className="px-4 py-2 text-right tabular-nums text-muted">{f.pricePerKg ? f.pricePerKg.toLocaleString("fr-FR") : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-subtle">Valeurs moyennes indicatives (ordre de grandeur CIQUAL / USDA) ; prix moyens estimés. « Exclu » = incompatible avec ton régime, tes allergies ou tes aliments non aimés.</p>
      <CustomFoodDialog open={create} onClose={() => setCreate(false)} />
    </div>
  );
}

function RecipesTab() {
  const { content, data, removeContent } = useApp();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Recipe | null>(null);
  const [create, setCreate] = useState(false);
  const q = data.questionnaire!;
  const list = content.recipes.filter((r) => !query || r.name.toLowerCase().includes(query.toLowerCase()) || r.tags.some((t) => t.toLowerCase().includes(query.toLowerCase())));
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une recette ou un tag (rapide, économique…)" className="pl-9" aria-label="Rechercher une recette" />
        </div>
        <FeatureGateButton onClick={() => setCreate(true)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((r) => {
          const ok = r.ingredients.every((i) => { const f = content.foods.find((x) => x.id === i.foodId); return f ? isFoodAllowed(f, q) : false; });
          return (
            <button key={r.id} type="button" onClick={() => setOpen(r)} className="rounded-2xl border border-border bg-surface p-4 text-left transition hover:border-border-strong">
              <p className="font-semibold">{r.name}</p>
              <p className="mt-0.5 text-xs text-muted">{r.prepMinutes} min · {r.mealTypes.map((m) => MEAL_LABEL[m]).join(", ")}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {r.custom && <Badge tone="cyan">Perso</Badge>}
                {!ok && <Badge tone="amber">Substitutions</Badge>}
                {r.tags.slice(0, 3).map((t) => <Badge key={t}>{t}</Badge>)}
              </div>
            </button>
          );
        })}
      </div>
      <Dialog open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ""}>
        {open && (
          <>
            <RecipeBody recipe={open} />
            {open.custom && (
              <Button variant="danger" size="sm" className="mt-4" onClick={async () => { await removeContent("recipes", open.id); setOpen(null); toast("Recette supprimée"); }}>
                <Trash2 /> Supprimer
              </Button>
            )}
          </>
        )}
      </Dialog>
      <RecipeEditor open={create} onClose={() => setCreate(false)} />
    </div>
  );
}

function FeatureGateButton({ onClick }: { onClick: () => void }) {
  const { tier } = useApp();
  const router = useRouter();
  if (tier === "free") return <Button variant="violet" onClick={() => router.push("/app/settings?tab=subscription")}>Créer une recette · Premium</Button>;
  return <Button onClick={onClick}><Plus /> Créer une recette</Button>;
}

function RecipeEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { upsertContent, foodsById } = useApp();
  const toast = useToast();
  const [name, setName] = useState("");
  const [prep, setPrep] = useState("15");
  const [types, setTypes] = useState<MealType[]>(["lunch", "dinner"]);
  const [ings, setIngs] = useState<RecipeIngredient[]>([]);
  const [steps, setSteps] = useState("");
  const [picker, setPicker] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setName(""); setPrep("15"); setTypes(["lunch", "dinner"]); setIngs([]); setSteps(""); setErr(null); } }, [open]);

  async function save() {
    const pm = Number(prep);
    if (name.trim().length < 2) return setErr("Nom requis.");
    if (!ings.length) return setErr("Ajoute au moins un ingrédient.");
    if (!types.length) return setErr("Choisis au moins un type de repas.");
    if (!(pm >= 0 && pm <= 300)) return setErr("Temps de préparation invalide.");
    const r: Recipe = { id: `custom-${uid()}`, name: name.trim(), mealTypes: types, prepMinutes: pm, ingredients: ings, steps: steps.split("\n").map((s) => s.trim()).filter(Boolean), tags: ["perso"], custom: true };
    await upsertContent("recipes", r, true);
    toast("Recette enregistrée : elle sera proposée dans tes menus");
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Nouvelle recette">
      <div className="space-y-3">
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <div>
            <Label htmlFor="re-name">Nom</Label>
            <Input id="re-name" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} />
          </div>
          <div>
            <Label htmlFor="re-prep">Minutes</Label>
            <Input id="re-prep" inputMode="numeric" value={prep} onChange={(e) => setPrep(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(MEAL_LABEL) as MealType[]).map((m) => (
            <Chip key={m} selected={types.includes(m)} onClick={() => setTypes(types.includes(m) ? types.filter((x) => x !== m) : [...types, m])}>{MEAL_LABEL[m]}</Chip>
          ))}
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label>Ingrédients (portion de base)</Label>
            <Button size="sm" variant="ghost" onClick={() => setPicker(true)}><Plus /> Ajouter</Button>
          </div>
          <ul className="space-y-1 text-sm">
            {ings.map((i, k) => (
              <li key={k} className="flex items-center justify-between rounded-lg bg-surface-2 px-3 py-1.5">
                <span>{i.grams} g · {foodsById.get(i.foodId)?.name}</span>
                <button type="button" onClick={() => setIngs(ings.filter((_, j) => j !== k))} className="text-subtle hover:text-danger" aria-label="Retirer"><Trash2 className="h-3.5 w-3.5" /></button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] text-subtle">Les quantités seront automatiquement ajustées à tes besoins dans les menus.</p>
        </div>
        <div>
          <Label htmlFor="re-steps">Étapes (une par ligne)</Label>
          <Textarea id="re-steps" value={steps} onChange={(e) => setSteps(e.target.value.slice(0, 2000))} />
        </div>
        {err && <p className="text-xs text-danger" role="alert">{err}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button onClick={save}>Enregistrer</Button>
        </div>
      </div>
      <FoodPicker open={picker} onClose={() => setPicker(false)} withMeal={false} title="Ajouter un ingrédient" onPick={(f, g) => setIngs((x) => [...x, { foodId: f.id, grams: g, role: f.role }])} />
    </Dialog>
  );
}

function ShoppingTab() {
  const { data, foodsById } = useApp();
  const toast = useToast();
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const storeKey = `bge.shopping.${data.profile?.id}`;
  const [checked, setChecked] = useState<string[]>([]);
  useEffect(() => {
    try { setChecked(JSON.parse(localStorage.getItem(storeKey) ?? "[]")); } catch { setChecked([]); }
  }, [storeKey]);
  useEffect(() => { localStorage.setItem(storeKey, JSON.stringify(checked)); }, [checked, storeKey]);
  const list = useMemo(() => (data.mealPlan ? shoppingList(data.mealPlan, foodsById, days) : { lines: [], total: 0 }), [data.mealPlan, foodsById, days]);
  const cats: Record<string, string> = { protein: "Protéines", starch: "Féculents", fat: "Matières grasses & oléagineux", vegetable: "Légumes", fruit: "Fruits", dairy: "Produits laitiers", other: "Divers" };
  const groups = [...new Set(list.lines.map((l) => l.food.category))];
  const budgetLabel = { low: "serré", medium: "moyen", flexible: "flexible" }[data.questionnaire!.budget];

  async function copy() {
    const text = groups.map((g) => `${cats[g]}\n` + list.lines.filter((l) => l.food.category === g).map((l) => `- ${l.food.name} : ${l.grams >= 1000 ? `${(l.grams / 1000).toLocaleString("fr-FR")} kg` : `${l.grams} g`}`).join("\n")).join("\n\n");
    try { await navigator.clipboard.writeText(text); toast("Liste copiée"); } catch { toast("Copie impossible sur ce navigateur", "error"); }
  }

  if (!data.mealPlan) return <EmptyState icon={<ShoppingCart />} title="Pas de menus" text="Génère tes menus pour obtenir ta liste de courses." />;
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {DAY_SHORT.map((d, i) => <Chip key={d} selected={days.includes(i)} onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())}>{d}</Chip>)}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setChecked([])}>Tout décocher</Button>
            <Button size="sm" variant="outline" onClick={copy}><ClipboardCopy /> Copier</Button>
          </div>
        </div>
        <p className="mt-3 text-sm">
          Coût estimé : <span className="font-semibold">{list.total.toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}</span>
          <span className="text-muted"> pour {days.length} jour(s), soit ≈ {(list.total / Math.max(1, days.length)).toLocaleString("fr-FR", { style: "currency", currency: "EUR" })} / jour · budget {budgetLabel}</span>
        </p>
        <p className="mt-1 text-[11px] text-subtle">Prix moyens indicatifs : ils varient selon l&apos;enseigne et la saison.</p>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {groups.map((g) => (
          <Card key={g} className="p-4">
            <CardTitle>{cats[g]}</CardTitle>
            <ul className="mt-2 space-y-1">
              {list.lines.filter((l) => l.food.category === g).map((l) => {
                const on = checked.includes(l.food.id);
                return (
                  <li key={l.food.id}>
                    <label className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2", on && "text-subtle line-through")}>
                      <input type="checkbox" checked={on} onChange={() => setChecked(on ? checked.filter((x) => x !== l.food.id) : [...checked, l.food.id])} className="h-4 w-4 accent-[var(--color-accent)]" />
                      <span className="flex-1 truncate">{l.food.name}</span>
                      <span className="tabular-nums text-muted">{l.grams >= 1000 ? `${(l.grams / 1000).toLocaleString("fr-FR")} kg` : `${l.grams} g`}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
      <CardDescription>Liste calculée à partir de tes menus de la semaine, quantités arrondies à 10 g.</CardDescription>
    </div>
  );
}
