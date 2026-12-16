"use client";

import { useMemo, useState } from "react";
import { Clock, Loader2, Plus, Repeat, X } from "lucide-react";
import { Badge, Button, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { weeklyTarget } from "@/lib/engine";
import { DAY_SHORT } from "@/lib/labels";
import type { PrescribedExercise, TrainingProgram } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AddExerciseDialog } from "./AddExerciseDialog";
import { SwapDialog } from "./SwapDialog";

const ROLE_LABEL = { main: "Principal", secondary: "Secondaire", accessory: "Accessoire" } as const;

export function restLabel(sec: number) {
  return sec >= 60 ? `${Math.floor(sec / 60)} min${sec % 60 ? ` ${sec % 60}` : ""}` : `${sec} s`;
}

export function WeekStrip({ program, todayIndex, nextIndex, doneThisWeek }: { program: TrainingProgram; todayIndex?: number; nextIndex?: number; doneThisWeek?: number }) {
  const target = weeklyTarget(program);
  if (program.scheduleMode === "flexible") {
    const rotation = program.rotation?.length ? program.rotation : program.weeklySchedule.filter((x): x is string => !!x);
    return (
      <div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {rotation.map((id, i) => {
            const d = program.days.find((x) => x.id === id);
            const isNext = i === nextIndex;
            return (
              <div key={i} className={cn("min-w-[84px] flex-1 rounded-xl border px-2 py-2 text-center", isNext ? "border-accent bg-accent/[0.1] ring-2 ring-accent/60" : "border-border bg-surface-2")}>
                <p className="text-[10px] text-muted">{isNext ? "Prochaine" : `Séance ${i + 1}`}</p>
                <p className="mt-0.5 truncate text-[11px] font-semibold">{d?.name.replace(/^Séance\s*/i, "") ?? id}</p>
              </div>
            );
          })}
        </div>
        {doneThisWeek !== undefined && (
          <div className="mt-3 flex items-center gap-2 text-xs text-muted">
            <span>Cette semaine</span>
            <div className="flex gap-1" aria-label={`${doneThisWeek} séances sur ${target}`}>
              {Array.from({ length: target }, (_, i) => (
                <span key={i} className={cn("h-2 w-5 rounded-full", i < doneThisWeek ? "bg-accent" : "bg-surface-3")} />
              ))}
            </div>
            <span className="tabular-nums">{doneThisWeek}/{target}</span>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {program.weeklySchedule.map((dayId, i) => {
        const d = program.days.find((x) => x.id === dayId);
        const plus = program.days.filter((x) => x.extra && x.extra.weekday === i);
        return (
          <div key={i} className={cn("rounded-xl border px-1.5 py-2 text-center", d ? "border-accent/30 bg-accent/[0.06]" : plus.length ? "border-cyan/30 bg-cyan/[0.06]" : "border-border bg-surface-2", todayIndex === i && "ring-2 ring-accent/60")}>
            <p className="text-[10px] text-muted">{DAY_SHORT[i]}</p>
            <p className={cn("mt-0.5 truncate text-[11px] font-semibold", d || plus.length ? "text-fg" : "text-subtle")}>{d ? d.name.replace(/^Séance\s*/i, "") : plus.length ? "" : "Repos"}</p>
            {plus.map((x) => (
              <p key={x.id} className="mt-0.5 truncate text-[10px] font-medium text-cyan" title={x.name}>+ {x.name.replace(/^(Cardio|Rappel|Séance en plus)\s*:\s*/i, "")}</p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function ProgramDays({ program, editable = false }: { program: TrainingProgram; editable?: boolean }) {
  const { content, data, updateQuestionnaire } = useApp();
  const toast = useToast();
  const byId = useMemo(() => new Map(content.exercises.map((e) => [e.id, e])), [content.exercises]);
  const [swap, setSwap] = useState<{ dayId: string; slot: PrescribedExercise } | null>(null);
  const [addTo, setAddTo] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const addDay = program.days.find((d) => d.id === addTo) ?? null;

  async function removeAdded(dayId: string, exerciseId: string) {
    const q = data.questionnaire;
    if (!q) return;
    setRemoving(exerciseId);
    try {
      const rest = (q.addedExercises ?? []).filter((x) => !(x.exerciseId === exerciseId && (x.day === dayId || !program.days.some((d) => d.id === x.day))));
      await updateQuestionnaire({ ...q, addedExercises: rest });
      toast(`${byId.get(exerciseId)?.name ?? "Exercice"} retiré : la séance retrouve son volume d'origine.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Impossible de retirer l'exercice.", "error");
    } finally {
      setRemoving(null);
    }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {program.days.map((d) => (
        <div key={d.id} className="rounded-2xl border border-border bg-surface-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{d.name}</p>
              <p className="text-xs text-muted">{d.focus}</p>
            </div>
            <Badge>
              <Clock className="h-3 w-3" /> ≈ {d.estimatedMinutes} min
            </Badge>
          </div>
          <ul className="mt-3 divide-y divide-border">
            {d.exercises.map((p) => {
              const e = byId.get(p.exerciseId);
              return (
                <li key={p.slotId} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      <span className="truncate">{e?.name ?? p.exerciseId}</span>
                      {p.added && <Badge tone="accent" className="shrink-0">Ajouté</Badge>}
                    </p>
                    <p className="text-[11px] text-muted">
                      {p.sets} × {p.repRange[0] === p.repRange[1] ? p.repRange[0] : `${p.repRange[0]}–${p.repRange[1]}`}
                      {e?.loadType === "time" ? " s" : ""} · RIR {p.rir} · repos {restLabel(p.restSec)} · <span className="text-subtle">{ROLE_LABEL[p.role]}</span>
                    </p>
                  </div>
                  {editable && p.added && (
                    <Button variant="ghost" size="icon" disabled={!!removing} aria-label={`Retirer ${e?.name ?? "l'exercice"}`} onClick={() => removeAdded(d.id, p.exerciseId)}>
                      {removing === p.exerciseId ? <Loader2 className="animate-spin" /> : <X />}
                    </Button>
                  )}
                  {editable && !p.added && (
                    <Button variant="ghost" size="icon" aria-label={`Remplacer ${e?.name ?? "l'exercice"}`} onClick={() => setSwap({ dayId: d.id, slot: p })}>
                      <Repeat />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          {d.conditioning && <p className="mt-2 rounded-lg bg-surface-3 px-3 py-2 text-[11px] text-muted">{d.conditioning}</p>}
          {editable && !d.id.startsWith("COND_") && (
            <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => setAddTo(d.id)} aria-label={`Ajouter un exercice à ${d.name}`}>
              <Plus /> Ajouter un exercice
            </Button>
          )}
        </div>
      ))}
      {editable && <SwapDialog dayId={swap?.dayId ?? ""} slot={swap?.slot ?? null} onClose={() => setSwap(null)} />}
      {editable && <AddExerciseDialog day={addDay} onClose={() => setAddTo(null)} />}
    </div>
  );
}
