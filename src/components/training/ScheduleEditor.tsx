"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Check, Shuffle } from "lucide-react";
import { Button, Card, CardDescription, CardTitle, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { scheduledDays, scheduleMode } from "@/lib/engine";
import { DAY_SHORT } from "@/lib/labels";
import { cn } from "@/lib/utils";

/** Choix du mode (jours fixes / flexible) et des jours d'entraînement, modifiables à tout moment. */
export function ScheduleEditor() {
  const { data, setSchedule } = useApp();
  const toast = useToast();
  const program = data.plan!.training;
  const [mode, setMode] = useState(scheduleMode(program));
  const [days, setDays] = useState<number[]>(scheduledDays(program));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMode(scheduleMode(program));
    setDays(scheduledDays(program));
  }, [program]);

  const current = scheduledDays(program);
  const dirty = mode !== scheduleMode(program) || (mode === "fixed" && days.join() !== current.join());
  const count = days.length;
  const validCount = count >= 2 && count <= 6;
  const countChanges = mode === "fixed" && validCount && count !== program.daysPerWeek;

  async function save() {
    setBusy(true);
    try {
      await setSchedule(mode, mode === "fixed" ? days : current);
      toast(
        mode === "flexible"
          ? "Planning flexible activé : fais la séance suivante quand tu peux."
          : countChanges
            ? `Programme recalculé pour ${count} séances par semaine.`
            : "Jours d'entraînement mis à jour.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-tour="tr-schedule">
      <CardTitle>Mes jours d&apos;entraînement</CardTitle>
      <CardDescription>Ton emploi du temps change d&apos;une semaine à l&apos;autre ? Passe en mode flexible. Tu peux revenir en jours fixes quand tu veux.</CardDescription>
      <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Mode de planification">
        {(
          [
            { v: "fixed", icon: <CalendarClock className="h-4 w-4" />, label: "Jours fixes", hint: "Les mêmes jours chaque semaine" },
            { v: "flexible", icon: <Shuffle className="h-4 w-4" />, label: "Flexible", hint: `${program.daysPerWeek} séances / semaine, quand tu peux, dans l'ordre de la rotation` },
          ] as const
        ).map((o) => (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={mode === o.v}
            onClick={() => setMode(o.v)}
            className={cn("flex items-start gap-3 rounded-xl border p-3 text-left transition", mode === o.v ? "border-accent bg-accent/[0.07]" : "border-border bg-surface-2 hover:border-border-strong")}
          >
            <span className={cn("mt-0.5", mode === o.v ? "text-accent" : "text-muted")}>{o.icon}</span>
            <span>
              <span className="block text-sm font-semibold">{o.label}</span>
              <span className="block text-xs text-muted">{o.hint}</span>
            </span>
          </button>
        ))}
      </div>

      {mode === "fixed" && (
        <div className="mt-4">
          <p className="mb-2 text-xs text-muted">Touche les jours où tu peux aller à la salle :</p>
          <div className="grid grid-cols-7 gap-1.5">
            {DAY_SHORT.map((d, i) => {
              const on = days.includes(i);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${d} ${on ? "entraînement" : "repos"}`}
                  onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i].sort((a, b) => a - b))}
                  className={cn("rounded-xl border py-2.5 text-xs font-semibold transition", on ? "border-accent bg-accent text-black" : "border-border bg-surface-2 text-muted hover:border-border-strong")}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <p className={cn("mt-2 text-xs", validCount ? "text-muted" : "text-amber")}>
            {!validCount
              ? "Choisis entre 2 et 6 jours."
              : countChanges
                ? `${count} jours au lieu de ${program.daysPerWeek} : le programme sera recalculé (répartition des muscles et du volume). Tes remplacements d'exercices compatibles sont conservés.`
                : `${count} séances par semaine.`}
            {validCount && days.some((d, i) => i > 0 && d === days[i - 1] + 1 && days[i + 1] === d + 1) && " Trois jours d'affilée : pense à bien dormir et à varier l'intensité."}
          </p>
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <Button size="sm" onClick={save} disabled={!dirty || busy || (mode === "fixed" && !validCount)}>
          <Check /> Enregistrer
        </Button>
      </div>
    </Card>
  );
}
