"use client";

import { cn } from "@/lib/utils";

// Répartition des calories entre macronutriments : barre segmentée horizontale
// (partie d'un tout à 3 catégories), étiquettes directes + infobulle au survol.
// Couleurs : séries 1-3 validées (daltonisme, contraste) sur la surface sombre.
export const MACRO_COLORS = { protein: "var(--color-series-1)", carbs: "var(--color-series-2)", fat: "var(--color-series-3)" };

export function MacroBar({ proteinG, carbsG, fatG, className }: { proteinG: number; carbsG: number; fatG: number; className?: string }) {
  const parts = [
    { key: "protein", label: "Protéines", g: proteinG, kcal: proteinG * 4, color: MACRO_COLORS.protein },
    { key: "carbs", label: "Glucides", g: carbsG, kcal: carbsG * 4, color: MACRO_COLORS.carbs },
    { key: "fat", label: "Lipides", g: fatG, kcal: fatG * 9, color: MACRO_COLORS.fat },
  ];
  const total = parts.reduce((s, p) => s + p.kcal, 0) || 1;
  return (
    <div className={className}>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={parts.map((p) => `${p.label} ${p.g} g (${Math.round((p.kcal / total) * 100)} %)`).join(", ")}>
        {parts.map((p) => (
          <div
            key={p.key}
            title={`${p.label} : ${p.g} g · ${Math.round(p.kcal)} kcal · ${Math.round((p.kcal / total) * 100)} %`}
            className="h-full transition-[flex-grow] duration-500 first:rounded-l-full last:rounded-r-full hover:brightness-125"
            style={{ flexGrow: p.kcal, flexBasis: 0, background: p.color }}
          />
        ))}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {parts.map((p) => (
          <div key={p.key}>
            <dt className="flex items-center gap-1.5 text-[11px] text-muted">
              <span className="h-2 w-2 rounded-full" style={{ background: p.color }} aria-hidden="true" />
              {p.label}
            </dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">
              {p.g} <span className="text-xs font-normal text-muted">g</span>
              <span className="ml-1.5 text-[11px] font-normal text-subtle">{Math.round((p.kcal / total) * 100)} %</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function StatTile({ label, value, unit, hint, className }: { label: string; value: React.ReactNode; unit?: string; hint?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-border bg-surface-2 p-4", className)}>
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-muted">{unit}</span>}
      </p>
      {hint && <p className="mt-1 text-[11px] text-subtle">{hint}</p>}
    </div>
  );
}
