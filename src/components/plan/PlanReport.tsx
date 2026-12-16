"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Droplets, Footprints, Info, Pencil, ShieldAlert, SlidersHorizontal, Target } from "lucide-react";
import { Badge, buttonVariants, Button, Card, CardDescription, CardTitle } from "@/components/ui";
import { Mannequin, ModelMannequin } from "@/components/Mannequin";
import { useApp } from "@/components/providers/AppProvider";
import { findModel } from "@/data/physicalModels";
import { GOAL_LABEL, LEVEL_LABEL, LOCATION_LABEL, PHASE_LABEL } from "@/lib/labels";
import type { GeneratedPlan, Questionnaire } from "@/lib/types";
import { cn, fmt } from "@/lib/utils";
import { WeekStrip, ProgramDays } from "@/components/training/ProgramWeek";
import { CalorieDialog } from "./CalorieDialog";
import { MacroBar, StatTile } from "./MacroBar";

const FEAS = {
  realistic: { label: "Réaliste", tone: "success" as const, text: "L'objectif est atteignable avec de la régularité." },
  ambitious: { label: "Ambitieux", tone: "amber" as const, text: "Atteignable, mais demande du temps et une bonne constance." },
  long_term: { label: "Long terme", tone: "violet" as const, text: "C'est une direction de plusieurs années : on avance par étapes." },
};
const CONF = { high: "élevée", medium: "moyenne", low: "faible" };

export function PlanReport({ plan, q, editable }: { plan: GeneratedPlan; q: Questionnaire; editable: boolean }) {
  const { content, data } = useApp();
  const [calOpen, setCalOpen] = useState(false);
  const current = q.currentBody !== "unknown" ? findModel(content.models, q.currentBody, q.sex, "current") : undefined;
  const target = findModel(content.models, q.targetBody, q.sex, "target");
  const n = plan.nutrition;
  const feas = FEAS[plan.timeline.feasibility];

  return (
    <div className="space-y-5">
      {/* Alertes de sécurité en premier */}
      {plan.safety.alerts.length > 0 && (
        <div className={cn("rounded-2xl border p-5", plan.safety.level === "consult" ? "border-danger/40 bg-danger/10" : "border-amber/30 bg-amber/10")}>
          <p className="flex items-center gap-2 font-semibold">
            <ShieldAlert className={cn("h-5 w-5", plan.safety.level === "consult" ? "text-danger" : "text-amber")} />
            {plan.safety.level === "consult" ? "Avant de commencer : parle-en à un professionnel de santé" : "Points de vigilance"}
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-fg/85">
            {plan.safety.alerts.map((a) => (
              <li key={a}>• {a}</li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">BodyGoalEasiely ne pose aucun diagnostic et ne remplace pas un suivi médical.</p>
        </div>
      )}

      {/* Actuel → visé + faisabilité */}
      <Card className="overflow-hidden p-0">
        <div className="grid md:grid-cols-[1fr_1.2fr]">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-gradient-to-b from-surface-2 to-surface p-5">
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Actuel</span>
              {current ? <ModelMannequin model={current} className="h-52" /> : <Mannequin sex={q.sex} fat={0.35} muscle={0.35} unknown className="h-52" />}
              <span className="text-xs font-medium">{current?.label ?? "Non précisé"}</span>
            </div>
            <ArrowRight className="h-5 w-5 text-accent" />
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">Visé</span>
              {target && <ModelMannequin model={target} className="h-52" highlight />}
              <span className="text-xs font-medium">{target?.label}</span>
            </div>
          </div>
          <div className="p-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={feas.tone}>{feas.label}</Badge>
              <Badge tone="accent">{PHASE_LABEL[n.phase]}</Badge>
            </div>
            <p className="mt-3 text-sm text-muted">{feas.text}</p>
            <p className="mt-4 text-[11px] uppercase tracking-wider text-muted">Délai prudent estimé</p>
            <p className="text-2xl font-semibold">{fmt.weeks(plan.timeline.totalWeeks)}</p>
            <ol className="mt-4 space-y-2">
              {plan.timeline.phases.map((p, i) => (
                <li key={p.label} className="flex gap-3 text-sm">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[10px] font-semibold">{i + 1}</span>
                  <div>
                    <p className="font-medium">
                      {p.label} <span className="font-normal text-muted">· {fmt.weeks(p.weeks)}</span>
                    </p>
                    <p className="text-xs text-muted">{p.description}</p>
                  </div>
                </li>
              ))}
            </ol>
            {plan.timeline.notes.length > 0 && (
              <ul className="mt-3 space-y-1 text-[11px] text-subtle">
                {plan.timeline.notes.map((t) => (
                  <li key={t}>• {t}</li>
                ))}
              </ul>
            )}
            {editable && (
              <Link href="/onboarding?edit=1&step=targetBody" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4")}>
                <Target /> Changer de physique visé
              </Link>
            )}
          </div>
        </div>
      </Card>

      {/* Profil + analyse */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle>Ton profil</CardTitle>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
            {[
              ["Âge", `${plan.age} ans`],
              ["Taille", `${q.heightCm} cm`],
              ["Poids", fmt.kg(q.weightKg)],
              ["IMC", plan.composition.bmi.toLocaleString("fr-FR")],
              ["Niveau", LEVEL_LABEL[q.level]],
              ["Priorité", GOAL_LABEL[q.goal]],
              ["Séances", `${q.daysPerWeek} × ${q.sessionMinutes} min`],
              ["Lieu", LOCATION_LABEL[q.location]],
              ["Sommeil", `${q.sleepHours.toLocaleString("fr-FR")} h`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[11px] text-muted">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {editable && (
            <Link href="/onboarding?edit=1" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mt-4 -ml-2")}>
              <Pencil /> Modifier mes réponses
            </Link>
          )}
        </Card>
        <Card>
          <CardTitle>Analyse</CardTitle>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums">≈ {plan.composition.bodyFatPct.toLocaleString("fr-FR")} %</span>
            <span className="text-xs text-muted">
              de masse grasse estimée ({plan.composition.rangePct[0]}–{plan.composition.rangePct[1]} %)
            </span>
          </div>
          <p className="mt-1 text-[11px] text-subtle">
            Méthode : {plan.composition.method} · confiance {CONF[plan.composition.confidence]}
          </p>
          <ul className="mt-4 space-y-1.5 text-sm text-muted">
            {plan.strategy.rationale.map((r) => (
              <li key={r} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" /> {r}
              </li>
            ))}
          </ul>
          {plan.strategy.warnings.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-amber">
              {plan.strategy.warnings.map((w) => (
                <li key={w} className="flex gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Énergie & macros */}
      <Card data-tour="plan-energy">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Énergie et macronutriments</CardTitle>
            <CardDescription>Estimations calculées par le moteur, recalibrées ensuite avec tes données réelles.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => setCalOpen(true)}>
            <SlidersHorizontal /> Ajuster
          </Button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label={`Métabolisme de base (${plan.energy.bmrFormula === "katch_mcardle" ? "Katch-McArdle" : "Mifflin-St Jeor"})`} value={fmt.int(plan.energy.bmrUsed)} unit="kcal" />
          <StatTile label="Dépense quotidienne estimée" value={fmt.int(plan.energy.tdee)} unit="kcal" hint={`Fourchette ${fmt.int(plan.energy.tdeeRange[0])}–${fmt.int(plan.energy.tdeeRange[1])}`} />
          <StatTile
            label="Calories recommandées"
            value={fmt.int(n.calories)}
            unit="kcal"
            hint={`${n.adjustmentKcal > 0 ? "+" : ""}${fmt.int(n.adjustmentKcal)} kcal (${n.adjustmentPct > 0 ? "+" : ""}${n.adjustmentPct.toLocaleString("fr-FR")} %)${data.calorieOverride ? " · ajusté" : ""}`}
            className="border-accent/30 bg-accent/[0.06]"
          />
          <StatTile
            label="Évolution attendue"
            value={`${n.expectedWeeklyChangeKg[0] > 0 ? "+" : ""}${n.expectedWeeklyChangeKg[0].toLocaleString("fr-FR")} à ${n.expectedWeeklyChangeKg[1] > 0 ? "+" : ""}${n.expectedWeeklyChangeKg[1].toLocaleString("fr-FR")}`}
            unit="kg/sem."
            hint="Les variations d'eau masquent souvent la tendance"
          />
        </div>
        <MacroBar proteinG={n.proteinG} carbsG={n.carbsG} fatG={n.fatG} className="mt-6" />
        <div className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
          <p className="flex items-center gap-2 text-muted">
            <Droplets className="h-4 w-4 text-cyan" /> Eau : ≈ {(n.waterMl / 1000).toLocaleString("fr-FR")} L ({(n.waterMlTrainingDay / 1000).toLocaleString("fr-FR")} L les jours d&apos;entraînement)
          </p>
          <p className="flex items-center gap-2 text-muted">
            <span className="text-xs font-semibold text-success">F</span> Fibres : ≥ {n.fiberG} g / jour
          </p>
          <p className="flex items-center gap-2 text-muted">
            <Footprints className="h-4 w-4 text-accent" /> Objectif de pas : {fmt.int(plan.stepsTarget)} / jour
          </p>
        </div>
      </Card>

      {/* Entraînement */}
      <Card data-tour="plan-program">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Programme : {plan.training.splitName}</CardTitle>
            <CardDescription>
              {plan.training.daysPerWeek} séances / semaine · cycle de {plan.training.mesocycleWeeks} semaines avec allègement · {plan.training.progressionModel}
            </CardDescription>
          </div>
          {editable && <Badge tone="neutral">Touche ⟲ pour remplacer un exercice</Badge>}
        </div>
        <ul className="mt-3 space-y-1 text-xs text-muted">
          {plan.training.rationale.map((r) => (
            <li key={r}>• {r}</li>
          ))}
        </ul>
        <div className="mt-4">
          <WeekStrip program={plan.training} />
        </div>
        <div className="mt-4">
          <ProgramDays program={plan.training} editable={editable} />
        </div>
      </Card>

      {/* Hypothèses et limites */}
      <div data-tour="plan-assumptions" className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-4 w-4 text-cyan" /> Hypothèses utilisées
          </CardTitle>
          <ul className="mt-3 space-y-1.5 text-xs text-muted">
            {plan.assumptions.map((a) => (
              <li key={a}>• {a}</li>
            ))}
            {plan.composition.details.map((a) => (
              <li key={a}>• {a}</li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber" /> Limites
          </CardTitle>
          <ul className="mt-3 space-y-1.5 text-xs text-muted">
            {plan.limits.map((a) => (
              <li key={a}>• {a}</li>
            ))}
          </ul>
          <Link href="/legal/science" className="mt-3 inline-block text-xs text-fg underline underline-offset-2">
            Voir les sources scientifiques
          </Link>
        </Card>
      </div>

      <CalorieDialog open={calOpen} onClose={() => setCalOpen(false)} />
    </div>
  );
}
