"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button, Dialog, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { calorieBounds, computeNutritionTargets } from "@/lib/engine";
import { fmt } from "@/lib/utils";

/** Ajustement manuel des calories, borné par les garde-fous du moteur. */
export function CalorieDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, cfg, applyCalories } = useApp();
  const toast = useToast();
  const plan = data.plan;
  const q = data.questionnaire;
  const bounds = useMemo(() => (plan && q ? calorieBounds(q, plan, cfg) : { min: 1200, max: 4000 }), [plan, q, cfg]);
  const recommended = useMemo(
    () => (plan && q ? computeNutritionTargets(q, plan.composition, plan.energy, plan.strategy, cfg).calories : 0),
    [plan, q, cfg],
  );
  const [value, setValue] = useState(plan?.nutrition.calories ?? 2000);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open && plan) setValue(plan.nutrition.calories);
  }, [open, plan]);

  if (!plan || !q) return null;
  const weekly = ((value - plan.energy.tdee) * 7) / cfg.goals.kcalPerKg;
  const pctOfWeight = (Math.abs(weekly) / q.weightKg) * 100;

  async function save(v: number | undefined) {
    setBusy(true);
    try {
      await applyCalories(v);
      toast(v === undefined ? "Calories recommandées rétablies" : "Calories mises à jour, menus recalculés");
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Ajuster mes calories">
      <p className="text-center text-4xl font-semibold tabular-nums">
        {fmt.int(value)} <span className="text-base font-normal text-muted">kcal / jour</span>
      </p>
      <input type="range" min={bounds.min} max={bounds.max} step={10} value={value} onChange={(e) => setValue(Number(e.target.value))} className="mt-5 w-full" aria-label="Calories quotidiennes" />
      <div className="mt-1 flex justify-between text-[11px] text-subtle">
        <span>{fmt.int(bounds.min)} (plancher)</span>
        <span>{fmt.int(bounds.max)}</span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl bg-surface-2 p-3">
          <p className="text-muted">Recommandation du moteur</p>
          <p className="mt-0.5 font-semibold">{fmt.int(recommended)} kcal</p>
        </div>
        <div className="rounded-xl bg-surface-2 p-3">
          <p className="text-muted">Variation théorique</p>
          <p className="mt-0.5 font-semibold">
            {weekly > 0 ? "+" : ""}
            {weekly.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg / semaine
          </p>
        </div>
      </div>
      {pctOfWeight > 1 && weekly < 0 && (
        <p className="mt-3 rounded-xl border border-amber/30 bg-amber/10 p-3 text-xs text-amber">
          Plus de 1 % du poids par semaine : rythme agressif, risque accru de perte musculaire et de fatigue.
        </p>
      )}
      <p className="mt-3 text-[11px] text-subtle">
        Estimation théorique (≈ {fmt.int(cfg.goals.kcalPerKg)} kcal par kg). Les protéines restent fixes ; les lipides et glucides sont recalculés, ainsi que tes menus.
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={() => save(undefined)} disabled={busy}>
          Revenir à la recommandation
        </Button>
        <Button onClick={() => save(value)} disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} Appliquer
        </Button>
      </div>
    </Dialog>
  );
}
