"use client";

import { ArrowRight, Check, Info } from "lucide-react";
import { Mannequin, ModelMannequin } from "@/components/Mannequin";
import { useApp } from "@/components/providers/AppProvider";
import { findModel } from "@/data/physicalModels";
import type { CurrentBodyId, PhysicalModel, Sex, TargetBodyId } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { Draft } from "./screens";

function yearsLabel([a, b]: [number, number]) {
  const f = (n: number) => (n < 1 ? `${Math.round(n * 12)} mois` : `${n.toLocaleString("fr-FR")} an${n > 1 ? "s" : ""}`);
  return a < 1 && b <= 1 ? `${Math.round(a * 12)} à ${Math.round(b * 12)} mois` : `${f(a)} à ${f(b)}`;
}

function BodyCard({ model, selected, onClick, showRange = true }: { model: PhysicalModel; selected: boolean; onClick: () => void; showRange?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "group relative flex flex-col items-center rounded-2xl border p-3 text-center transition-all duration-200",
        selected ? "border-accent bg-accent/[0.07] glow-accent" : "border-border bg-surface hover:-translate-y-0.5 hover:border-border-strong",
      )}
    >
      {selected && (
        <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-fg">
          <Check className="h-3 w-3" strokeWidth={3} />
        </span>
      )}
      <ModelMannequin model={model} className="h-40 sm:h-44" highlight={selected} />
      <span className="mt-2 text-sm font-semibold">{model.label}</span>
      <span className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted">{model.description}</span>
      {showRange && (
        <span className="mt-2 rounded-full bg-surface-3 px-2 py-0.5 text-[10px] text-muted">
          Repère : {model.bodyFatRange[0]}–{model.bodyFatRange[1]} % MG
        </span>
      )}
    </button>
  );
}

export function BodyGallery({ sex, value, onSelect }: { sex: Sex; value?: CurrentBodyId; onSelect: (v: CurrentBodyId) => void }) {
  const { content } = useApp();
  const models = content.models.filter((m) => m.kind === "current" && m.sex === sex);
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4" role="radiogroup" aria-label="Silhouette actuelle">
        {models.map((m) => (
          <BodyCard key={m.id} model={m} selected={value === m.id} onClick={() => onSelect(m.id as CurrentBodyId)} />
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={value === "unknown"}
          onClick={() => onSelect("unknown")}
          className={cn(
            "flex flex-col items-center rounded-2xl border border-dashed p-3 text-center transition",
            value === "unknown" ? "border-accent bg-accent/[0.07]" : "border-border-strong bg-surface hover:border-muted",
          )}
        >
          <Mannequin sex={sex} fat={0.35} muscle={0.35} unknown className="h-40 sm:h-44" />
          <span className="mt-2 text-sm font-semibold">Je ne sais pas</span>
          <span className="mt-0.5 text-[11px] text-muted">L&apos;estimation se basera sur ta taille, ton poids et ton âge.</span>
        </button>
      </div>
      <p className="mt-5 flex gap-2 text-xs text-muted">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Les pourcentages de masse grasse sont de simples repères visuels. Ils sont croisés avec ton IMC et ne servent jamais seuls à calculer tes calories.
      </p>
    </div>
  );
}

export function TargetPicker({ draft, onSelect }: { draft: Draft; onSelect: (v: TargetBodyId) => void }) {
  const { content } = useApp();
  const sex = draft.sex!;
  const targets = content.models.filter((m) => m.kind === "target" && m.sex === sex);
  const current = draft.currentBody && draft.currentBody !== "unknown" ? findModel(content.models, draft.currentBody, sex, "current") : undefined;
  const target = draft.targetBody ? findModel(content.models, draft.targetBody, sex, "target") : undefined;

  const fatGap = current && target ? (current.bodyFatRange[0] + current.bodyFatRange[1]) / 2 - (target.bodyFatRange[0] + target.bodyFatRange[1]) / 2 : null;
  const muscleGap = current && target ? target.muscle - current.muscle : null;

  return (
    <div>
      {/* Comparaison ACTUEL → VISÉ */}
      <div className="mb-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-3xl border border-border bg-surface p-4">
        <div className="flex flex-col items-center">
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Actuel</span>
          {current ? <ModelMannequin model={current} className="h-44" /> : <Mannequin sex={sex} fat={0.35} muscle={0.35} unknown className="h-44" />}
          <span className="text-xs font-medium">{current?.label ?? "Non précisé"}</span>
        </div>
        <ArrowRight className="h-5 w-5 text-accent" />
        <div className="flex flex-col items-center">
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">Visé</span>
          {target ? <ModelMannequin model={target} className="h-44" highlight /> : <div className="flex h-44 w-24 items-center justify-center rounded-2xl border border-dashed border-border text-xs text-subtle">Choisis ↓</div>}
          <span className="text-xs font-medium">{target?.label ?? "—"}</span>
        </div>
      </div>

      {target && (
        <div className="mb-6 rounded-2xl border border-border bg-surface-2 p-4 text-sm animate-fade-in">
          <p className="font-semibold">Premier repère de faisabilité</p>
          <ul className="mt-2 space-y-1.5 text-xs text-muted">
            {target.trainingYearsNeeded && (
              <li>• Ce type de physique demande généralement <span className="text-fg">{yearsLabel(target.trainingYearsNeeded)}</span> d&apos;entraînement régulier (au total, pas à partir d&apos;aujourd&apos;hui si tu t&apos;entraînes déjà).</li>
            )}
            {fatGap !== null && fatGap > 3 && <li>• Une phase de perte de graisse sera probablement nécessaire.</li>}
            {fatGap !== null && fatGap < -3 && <li>• Une phase de prise de masse progressive sera probablement nécessaire.</li>}
            {muscleGap !== null && muscleGap > 0.3 && <li>• L&apos;écart musculaire est important : c&apos;est un objectif de long terme.</li>}
            {target.id === "bodybuilding" && <li>• Un physique de compétition dépend fortement de la génétique : il est présenté comme une direction, pas comme une promesse.</li>}
            {target.id === "shredded" && <li>• Un niveau de sécheresse très élevé est difficile à maintenir toute l&apos;année et peut affecter l&apos;énergie et le sommeil.</li>}
          </ul>
          <p className="mt-2 text-[11px] text-subtle">L&apos;estimation complète (délais, étapes) apparaît dans ton bilan, une fois le questionnaire terminé.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4" role="radiogroup" aria-label="Physique visé">
        {targets.map((m) => (
          <BodyCard key={m.id} model={m} selected={draft.targetBody === m.id} onClick={() => onSelect(m.id as TargetBodyId)} showRange={false} />
        ))}
      </div>
    </div>
  );
}
