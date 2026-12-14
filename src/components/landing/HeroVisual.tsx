"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { ModelMannequin } from "@/components/Mannequin";
import { findModel, PHYSICAL_MODELS } from "@/data/physicalModels";
import type { Sex } from "@/lib/types";
import { cn } from "@/lib/utils";

// Démonstration visuelle uniquement : silhouettes procédurales, aucun chiffre utilisateur.
const PAIRS: { sex: Sex; from: string; to: string }[] = [
  { sex: "male", from: "slightly_overweight", to: "athletic" },
  { sex: "female", from: "average", to: "slim_toned" },
  { sex: "male", from: "average", to: "muscular" },
  { sex: "female", from: "overweight", to: "athletic" },
];

export function HeroVisual() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % PAIRS.length), 3800);
    return () => clearInterval(t);
  }, []);
  const p = PAIRS[i];
  const from = findModel(PHYSICAL_MODELS, p.from, p.sex, "current")!;
  const to = findModel(PHYSICAL_MODELS, p.to, p.sex, "target")!;

  return (
    <div className="relative animate-fade-in">
      <div className="relative rounded-3xl border border-border bg-surface/80 p-6 backdrop-blur">
        <div className="mb-4 flex items-center justify-between text-xs text-muted">
          <span>Exemple de trajectoire</span>
          <div className="flex gap-1.5">
            {PAIRS.map((_, k) => (
              <button
                key={k}
                type="button"
                aria-label={`Exemple ${k + 1}`}
                onClick={() => setI(k)}
                className={cn("h-1.5 rounded-full transition-all", k === i ? "w-6 bg-accent" : "w-1.5 bg-border-strong")}
              />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <Figure title="Actuel" subtitle={from.label} key={`a-${i}`}>
            <ModelMannequin model={from} className="h-64 md:h-72" />
          </Figure>
          <div className="flex flex-col items-center gap-2 text-accent">
            <ArrowRight className="h-5 w-5" />
          </div>
          <Figure title="Visé" subtitle={to.label} accent key={`b-${i}`}>
            <ModelMannequin model={to} className="h-64 md:h-72" highlight />
          </Figure>
        </div>
        <p className="mt-5 text-center text-xs text-muted">
          Ton bilan détaille ensuite calories, macros, séances et un délai prudent.
        </p>
        <p className="mt-3 text-center text-[11px] text-subtle">Silhouettes indicatives — jamais une promesse de résultat.</p>
      </div>
    </div>
  );
}

function Figure({ title, subtitle, accent, children }: { title: string; subtitle: string; accent?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("relative flex flex-col items-center rounded-2xl border bg-bg/40 px-2 pb-3 pt-2 animate-fade-in", accent ? "border-accent/30" : "border-border")}>
      {accent && <div className="pointer-events-none absolute inset-x-6 bottom-6 h-20 rounded-full bg-accent/10 blur-2xl" />}
      <span className={cn("text-[10px] font-semibold uppercase tracking-[0.18em]", accent ? "text-accent" : "text-muted")}>{title}</span>
      {children}
      <span className="mt-1 text-xs font-medium">{subtitle}</span>
    </div>
  );
}
