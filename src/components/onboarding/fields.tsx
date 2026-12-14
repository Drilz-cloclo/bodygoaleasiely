"use client";

import { Check, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Opt<T extends string | number> {
  value: T;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
}

/** Grande carte de choix unique (sélection rapide, passage automatique à l'écran suivant). */
export function ChoiceCards<T extends string | number>({
  options,
  value,
  onSelect,
  columns = 2,
}: {
  options: Opt<T>[];
  value: T | undefined;
  onSelect: (v: T) => void;
  columns?: 1 | 2 | 3;
}) {
  return (
    <div className={cn("grid gap-3", columns === 1 && "grid-cols-1", columns === 2 && "grid-cols-1 sm:grid-cols-2", columns === 3 && "grid-cols-2 sm:grid-cols-3")} role="radiogroup">
      {options.map((o) => {
        const sel = value === o.value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={sel}
            onClick={() => onSelect(o.value)}
            className={cn(
              "group relative flex items-start gap-3 rounded-2xl border p-4 text-left transition-all duration-200",
              sel ? "border-accent bg-accent/10 glow-accent" : "border-border bg-surface hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface-2",
            )}
          >
            {o.icon && (
              <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition [&_svg]:h-5 [&_svg]:w-5", sel ? "bg-accent text-accent-fg" : "bg-surface-3 text-muted group-hover:text-fg")}>
                {o.icon}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{o.label}</span>
              {o.hint && <span className="mt-0.5 block text-xs text-muted">{o.hint}</span>}
            </span>
            <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition", sel ? "border-accent bg-accent text-accent-fg" : "border-border-strong")}>
              {sel && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Choix multiple. `noneLabel` ajoute une option exclusive « Aucun(e) ». */
export function MultiChips<T extends string>({
  options,
  values,
  onChange,
  noneLabel,
}: {
  options: Opt<T>[];
  values: T[];
  onChange: (v: T[]) => void;
  noneLabel?: string;
}) {
  const toggle = (v: T) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  return (
    <div className="flex flex-wrap gap-2.5">
      {noneLabel && (
        <ChipButton selected={values.length === 0} onClick={() => onChange([])}>
          {noneLabel}
        </ChipButton>
      )}
      {options.map((o) => (
        <ChipButton key={o.value} selected={values.includes(o.value)} onClick={() => toggle(o.value)} hint={o.hint}>
          {o.icon}
          {o.label}
        </ChipButton>
      ))}
    </div>
  );
}

function ChipButton({ selected, onClick, children, hint }: { selected: boolean; onClick: () => void; children: React.ReactNode; hint?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      title={hint}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium transition [&_svg]:h-4 [&_svg]:w-4",
        selected ? "border-accent bg-accent/10 text-fg" : "border-border bg-surface text-muted hover:border-border-strong hover:text-fg",
      )}
    >
      {selected && <Check className="h-3.5 w-3.5 text-accent" strokeWidth={3} />}
      {children}
    </button>
  );
}

/** Saisie numérique avec boutons +/- (pratique au pouce sur mobile). */
export function NumberStepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  id,
  placeholder,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  min: number;
  max: number;
  step?: number;
  unit: string;
  id?: string;
  placeholder?: string;
}) {
  const clamp = (v: number) => Math.round(Math.min(max, Math.max(min, v)) * 10) / 10;
  const bump = (d: number) => onChange(clamp((value ?? (placeholder ? Number(placeholder) : min)) + d));
  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={() => bump(-step)} aria-label="Diminuer" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-muted transition hover:text-fg active:scale-95">
        <Minus className="h-5 w-5" />
      </button>
      <div className="relative flex-1">
        <input
          id={id}
          inputMode="decimal"
          type="number"
          min={min}
          max={max}
          step={step}
          value={value ?? ""}
          placeholder={placeholder}
          onChange={(e) => {
            const raw = e.target.value.replace(",", ".");
            if (raw === "") return onChange(undefined);
            const n = Number(raw);
            if (Number.isFinite(n)) onChange(n);
          }}
          onBlur={() => value !== undefined && onChange(clamp(value))}
          className="h-16 w-full rounded-2xl border border-border bg-surface-2 px-4 pr-14 text-center text-3xl font-semibold tabular-nums text-fg placeholder:text-subtle focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">{unit}</span>
      </div>
      <button type="button" onClick={() => bump(step)} aria-label="Augmenter" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-muted transition hover:text-fg active:scale-95">
        <Plus className="h-5 w-5" />
      </button>
    </div>
  );
}
