"use client";

import { useEffect, useMemo, useState } from "react";
import { Globe, Loader2, Plus, Search } from "lucide-react";
import { Badge, Button, Dialog, Input, Label, Select, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { isFoodAllowed } from "@/lib/engine";
import { MEAL_LABEL } from "@/lib/labels";
import type { Food, MealType } from "@/lib/types";
import type { ExternalFoodResult } from "@/lib/services/openFoodFacts";
import { cn, uid } from "@/lib/utils";

export function foodSearch(foods: Food[], q: string) {
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  const nq = norm(q.trim());
  if (!nq) return foods;
  const terms = nq.split(/\s+/);
  return foods.filter((f) => terms.every((t) => norm(f.name).includes(t)));
}

/**
 * Recherche dans la base locale (+ Open Food Facts via /api/foods/search si disponible),
 * puis choix de la quantité. Un produit externe est enregistré comme aliment personnel.
 */
export function FoodPicker({
  open,
  onClose,
  onPick,
  title = "Ajouter un aliment",
  withMeal = true,
  defaultMeal = "lunch",
}: {
  open: boolean;
  onClose: () => void;
  onPick: (food: Food, grams: number, meal: MealType) => void | Promise<void>;
  title?: string;
  withMeal?: boolean;
  defaultMeal?: MealType;
}) {
  const { content, data, upsertContent } = useApp();
  const toast = useToast();
  const q = data.questionnaire!;
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState<Food | null>(null);
  const [grams, setGrams] = useState("100");
  const [meal, setMeal] = useState<MealType>(defaultMeal);
  const [ext, setExt] = useState<{ loading: boolean; items: ExternalFoodResult[]; available: boolean }>({ loading: false, items: [], available: true });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSel(null);
      setGrams("100");
      setExt({ loading: false, items: [], available: true });
    } else setMeal(defaultMeal);
  }, [open, defaultMeal]);

  const local = useMemo(() => foodSearch(content.foods, query).slice(0, 40), [content.foods, query]);

  async function searchExternal() {
    setExt({ loading: true, items: [], available: true });
    try {
      const r = await fetch(`/api/foods/search?q=${encodeURIComponent(query.trim())}`);
      const j = (await r.json()) as { available: boolean; items: ExternalFoodResult[] };
      setExt({ loading: false, items: j.items, available: j.available });
    } catch {
      setExt({ loading: false, items: [], available: false });
    }
  }

  async function chooseExternal(e: ExternalFoodResult) {
    const { externalId: _id, brand: _b, ...rest } = e;
    const food: Food = { ...rest, id: `off-${e.externalId}`, custom: true };
    if (!content.foods.some((f) => f.id === food.id)) await upsertContent("foods", food, true);
    setSel(food);
    if (food.unitGrams) setGrams(String(food.unitGrams));
  }

  async function confirm() {
    if (!sel) return;
    const g = Number(grams.replace(",", "."));
    if (!(g > 0 && g <= 3000)) return toast("Quantité attendue entre 1 et 3 000 g.", "error");
    setBusy(true);
    try {
      await onPick(sel, Math.round(g), meal);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  const g = Number(grams.replace(",", ".")) || 0;
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      {!sel ? (
        <div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
            <Input autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setExt({ loading: false, items: [], available: true }); }} placeholder="Ex. poulet, riz, skyr…" className="pl-9" aria-label="Rechercher un aliment" />
          </div>
          <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto">
            {local.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => { setSel(f); if (f.unitGrams) setGrams(String(f.unitGrams)); }} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-surface-2">
                  <span className="min-w-0">
                    <span className="block truncate">{f.name}</span>
                    <span className="text-[11px] text-muted">{f.kcal} kcal · P {f.protein} · G {f.carbs} · L {f.fat} /100 g</span>
                  </span>
                  <span className="flex shrink-0 gap-1">
                    {f.custom && <Badge tone="cyan">Perso</Badge>}
                    {q && !isFoodAllowed(f, q) && <Badge tone="amber">Hors préférences</Badge>}
                  </span>
                </button>
              </li>
            ))}
            {local.length === 0 && <li className="px-3 py-4 text-center text-xs text-muted">Aucun aliment local ne correspond.</li>}
          </ul>
          {query.trim().length >= 2 && (
            <div className="mt-3 border-t border-border pt-3">
              {ext.items.length === 0 && (
                <Button variant="outline" size="sm" onClick={searchExternal} disabled={ext.loading}>
                  {ext.loading ? <Loader2 className="animate-spin" /> : <Globe />} Chercher dans Open Food Facts
                </Button>
              )}
              {!ext.available && <p className="mt-2 text-xs text-muted">Recherche externe indisponible pour le moment. Tu peux créer l&apos;aliment depuis l&apos;onglet Aliments avec les valeurs de l&apos;étiquette.</p>}
              {ext.available && !ext.loading && ext.items.length === 0 && <span className="ml-2 text-[11px] text-subtle">Produits du commerce (codes-barres)</span>}
              {ext.items.length > 0 && (
                <ul className="max-h-56 space-y-1 overflow-y-auto">
                  {ext.items.map((e) => (
                    <li key={e.externalId}>
                      <button type="button" onClick={() => chooseExternal(e)} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-surface-2">
                        <span className="min-w-0">
                          <span className="block truncate">{e.name}</span>
                          <span className="text-[11px] text-muted">{e.kcal} kcal · P {e.protein} · G {e.carbs} · L {e.fat} /100 g</span>
                        </span>
                        <Badge tone="violet">OFF</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-surface-2 p-3">
            <p className="font-medium">{sel.name}</p>
            <p className="text-[11px] text-muted">Source : {sel.source}</p>
          </div>
          <div className={cn("grid gap-3", withMeal ? "grid-cols-2" : "grid-cols-1")}>
            <div>
              <Label htmlFor="fp-g">Quantité (g)</Label>
              <Input id="fp-g" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} />
              {sel.unitGrams && <p className="mt-1 text-[11px] text-subtle">1 {sel.unitLabel ?? "portion"} ≈ {sel.unitGrams} g</p>}
            </div>
            {withMeal && (
              <div>
                <Label htmlFor="fp-m">Repas</Label>
                <Select id="fp-m" value={meal} onChange={(e) => setMeal(e.target.value as MealType)}>
                  {(Object.keys(MEAL_LABEL) as MealType[]).map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}
                </Select>
              </div>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            {[["kcal", sel.kcal], ["Protéines", sel.protein], ["Glucides", sel.carbs], ["Lipides", sel.fat]].map(([k, v]) => (
              <div key={k as string} className="rounded-lg bg-surface-2 p-2">
                <p className="text-[10px] text-muted">{k}</p>
                <p className="font-semibold tabular-nums">{Math.round(((v as number) * g) / 100 * (k === "kcal" ? 1 : 10)) / (k === "kcal" ? 1 : 10)}</p>
              </div>
            ))}
          </div>
          <div className="flex justify-between gap-2">
            <Button variant="ghost" onClick={() => setSel(null)}>Retour</Button>
            <Button onClick={confirm} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Plus />} Ajouter</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

/** Formulaire de création d'un aliment personnel (valeurs pour 100 g, saisies depuis l'étiquette). */
export function CustomFoodDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { upsertContent } = useApp();
  const toast = useToast();
  const empty = { name: "", kcal: "", protein: "", carbs: "", fat: "", fiber: "", price: "", animal: "none" as Food["animal"] };
  const [f, setF] = useState(empty);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setF(empty); setErr(null); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = (s: string) => Number(s.replace(",", "."));

  async function save() {
    const kcal = n(f.kcal), p = n(f.protein), c = n(f.carbs), l = n(f.fat), fi = f.fiber ? n(f.fiber) : 0, price = f.price ? n(f.price) : 0;
    if (f.name.trim().length < 2) return setErr("Nom requis.");
    if (![kcal, p, c, l, fi, price].every((x) => Number.isFinite(x) && x >= 0)) return setErr("Valeurs numériques positives attendues.");
    if (kcal > 950 || p + c + l > 105) return setErr("Valeurs incohérentes pour 100 g.");
    const role: Food["role"] = p * 4 >= Math.max(c * 4, l * 9) && p >= 10 ? "P" : l * 9 > c * 4 ? "F" : c >= 10 ? "C" : "X";
    const food: Food = {
      id: `custom-${uid()}`,
      name: f.name.trim(),
      category: role === "P" ? "protein" : role === "C" ? "starch" : role === "F" ? "fat" : "other",
      role,
      kcal, protein: p, carbs: c, fat: l, fiber: fi,
      animal: f.animal,
      allergens: [],
      pricePerKg: price,
      source: "Saisie personnelle (étiquette)",
      custom: true,
    };
    await upsertContent("foods", food, true);
    toast("Aliment ajouté à ta base personnelle");
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Créer un aliment">
      <div className="space-y-3">
        <div>
          <Label htmlFor="cf-name">Nom</Label>
          <Input id="cf-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value.slice(0, 80) })} placeholder="Ex. Granola maison" />
        </div>
        <p className="text-[11px] text-muted">Valeurs pour 100 g (voir l&apos;étiquette nutritionnelle).</p>
        <div className="grid grid-cols-3 gap-2">
          {([["kcal", "Énergie (kcal)"], ["protein", "Protéines (g)"], ["carbs", "Glucides (g)"], ["fat", "Lipides (g)"], ["fiber", "Fibres (g)"], ["price", "Prix (€/kg)"]] as const).map(([k, label]) => (
            <div key={k}>
              <Label htmlFor={`cf-${k}`}>{label}</Label>
              <Input id={`cf-${k}`} inputMode="decimal" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </div>
          ))}
        </div>
        <div>
          <Label htmlFor="cf-animal">Origine</Label>
          <Select id="cf-animal" value={f.animal} onChange={(e) => setF({ ...f, animal: e.target.value as Food["animal"] })}>
            <option value="none">Végétale</option>
            <option value="dairy">Produit laitier</option>
            <option value="egg">Œuf</option>
            <option value="poultry">Volaille</option>
            <option value="meat">Viande</option>
            <option value="pork">Porc</option>
            <option value="fish">Poisson</option>
            <option value="shellfish">Fruits de mer</option>
          </Select>
        </div>
        {err && <p className="text-xs text-danger" role="alert">{err}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button onClick={save}>Enregistrer</Button>
        </div>
      </div>
    </Dialog>
  );
}
