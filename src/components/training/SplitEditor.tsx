"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Layers } from "lucide-react";
import { Badge, Button, Card, CardDescription, CardTitle, Switch, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { applyAdjustments, MUSCLE_GROUP_FR, MUSCLE_GROUPS, previewWeek, splitOptions, type AdjustAction } from "@/lib/engine";
import type { MuscleGroup, Questionnaire } from "@/lib/types";
import { cn } from "@/lib/utils";

type Level = "neutral" | "weak" | "strong";
const NEXT: Record<Level, Level> = { neutral: "weak", weak: "strong", strong: "neutral" };
const LEVEL_LABEL: Record<Level, string> = { neutral: "normal", weak: "point faible", strong: "point fort" };

/** Choix de l'organisation (split), des points faibles / forts et des abdos à chaque séance. */
export function SplitEditor() {
  const { data, content, updateQuestionnaire } = useApp();
  const toast = useToast();
  const q = data.questionnaire!;
  const program = data.plan!.training;
  const current = program.splitFamily ?? program.splitId;

  const init = () => ({
    split: q.splitPref ?? current,
    levels: Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, q.priorityMuscles?.includes(g) ? "weak" : q.maintainMuscles?.includes(g) ? "strong" : "neutral"])) as Record<MuscleGroup, Level>,
    abs: Boolean(q.absEverySession),
  });
  const [draft, setDraft] = useState(init);
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setDraft(init()), [q, program]);

  const actions = useMemo<AdjustAction[]>(() => {
    const weak = MUSCLE_GROUPS.filter((g) => draft.levels[g] === "weak");
    const strong = MUSCLE_GROUPS.filter((g) => draft.levels[g] === "strong");
    return [
      ...(draft.split !== (q.splitPref ?? current) ? [{ type: "set_split" as const, text: draft.split }] : []),
      { type: "clear_muscle_priorities" },
      ...(weak.length ? [{ type: "add_priority_muscles" as const, ids: weak }] : []),
      ...(strong.length ? [{ type: "add_maintain_muscles" as const, ids: strong }] : []),
      { type: "set_abs_every_session", number: draft.abs ? 1 : 0 },
    ];
  }, [draft, q.splitPref, current]);

  const result = useMemo(() => applyAdjustments(q, actions, { exercises: content.exercises, foods: content.foods, program }), [q, actions, content, program]);
  const nextQ: Questionnaire = result.questionnaire;
  const options = useMemo(() => splitOptions({ ...q, priorityMuscles: nextQ.priorityMuscles, maintainMuscles: nextQ.maintainMuscles }), [q, nextQ]);
  const week = useMemo(() => previewWeek(nextQ), [nextQ]);

  const dirty =
    draft.split !== (q.splitPref ?? current) ||
    draft.abs !== Boolean(q.absEverySession) ||
    MUSCLE_GROUPS.some((g) => draft.levels[g] !== init().levels[g]);

  async function save() {
    setBusy(true);
    try {
      await updateQuestionnaire(nextQ);
      toast(nextQ.daysPerWeek !== q.daysPerWeek ? `Programme réorganisé sur ${nextQ.daysPerWeek} séances par semaine.` : "Programme réorganisé.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-tour="tr-split">
      <CardTitle className="flex items-center gap-2">
        <Layers className="h-4 w-4 text-accent" /> Organisation du programme
      </CardTitle>
      <CardDescription>
        Plusieurs organisations mènent au même objectif. Choisis celle que tu préfères : le moteur répartit le volume, les points faibles et la durée de chaque séance.
      </CardDescription>

      <div className="mt-4 grid gap-2 md:grid-cols-2" role="radiogroup" aria-label="Organisation des séances">
        {options.map((o) => {
          const on = draft.split === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setDraft((d) => ({ ...d, split: o.id }))}
              className={cn("rounded-xl border p-3 text-left transition", on ? "border-accent bg-accent/[0.07]" : "border-border bg-surface-2 hover:border-border-strong")}
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">{o.name}</span>
                {o.recommended && <Badge tone="accent">Recommandé</Badge>}
                {!o.compatible && <Badge tone="neutral">{o.minDays === o.maxDays ? `${o.minDays}` : `${o.minDays}–${o.maxDays}`} séances</Badge>}
              </span>
              <span className="mt-1 block text-xs text-muted">{o.description}</span>
              <span className="mt-1 block text-[11px] text-subtle">{o.note}</span>
              {on && <span className="mt-2 block text-[11px] text-muted">Inspiration : {o.inspiration}</span>}
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        <p className="text-sm font-semibold">Points faibles et points forts</p>
        <p className="mb-2 text-xs text-muted">Touche un groupe : normal → point faible (plus de volume et de fréquence) → point fort (volume d&apos;entretien).</p>
        <div className="flex flex-wrap gap-2">
          {MUSCLE_GROUPS.map((g) => {
            const lv = draft.levels[g];
            return (
              <button
                key={g}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, levels: { ...d.levels, [g]: NEXT[d.levels[g]] } }))}
                aria-label={`${MUSCLE_GROUP_FR[g]} : ${LEVEL_LABEL[lv]}`}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition",
                  lv === "weak" && "border-accent bg-accent/15 text-accent",
                  lv === "strong" && "border-violet/50 bg-violet/15 text-violet",
                  lv === "neutral" && "border-border bg-surface-2 text-muted hover:border-border-strong",
                )}
              >
                {MUSCLE_GROUP_FR[g]}
                {lv !== "neutral" && <span className="ml-1 normal-case opacity-80">· {LEVEL_LABEL[lv]}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <label className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 p-3">
        <span>
          <span className="block text-sm font-semibold">Abdos à chaque séance</span>
          <span className="block text-xs text-muted">2 séries de gainage ou crunch en fin de séance (quelques minutes).</span>
        </span>
        <Switch checked={draft.abs} onChange={(v) => setDraft((d) => ({ ...d, abs: v }))} label="Abdos à chaque séance" />
      </label>

      <div className="mt-5 rounded-xl border border-border bg-surface-2 p-3">
        <p className="text-xs text-muted">
          Ta semaine ({nextQ.daysPerWeek} séances{nextQ.daysPerWeek !== q.daysPerWeek ? `, au lieu de ${q.daysPerWeek}` : ""}) :
        </p>
        <p className="mt-1 text-sm">{week.join(" → ")}</p>
        {result.changes
          .filter((c) => c.includes("demande"))
          .map((c) => (
            <p key={c} className="mt-1 text-xs text-amber">
              {c}
            </p>
          ))}
      </div>

      <div className="mt-4 flex">
        <Button onClick={save} disabled={!dirty || busy}>
          <Check /> {busy ? "Réorganisation…" : "Appliquer"}
        </Button>
      </div>
    </Card>
  );
}
