"use client";

import { useMemo } from "react";
import { Repeat } from "lucide-react";
import { Badge, Button, Dialog } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { alternativesFor, LOCATION_EQUIPMENT, swapExercise } from "@/lib/engine";
import { EQUIPMENT_LABEL } from "@/lib/labels";
import type { PrescribedExercise } from "@/lib/types";

/** Remplacement d'un exercice par une alternative compatible (matériel, blessures, schéma moteur). */
export function SwapDialog({ dayId, slot, onClose }: { dayId: string; slot: PrescribedExercise | null; onClose: () => void }) {
  const { data, content, saveTrainingProgram } = useApp();
  const q = data.questionnaire;
  const byId = useMemo(() => new Map(content.exercises.map((e) => [e.id, e])), [content.exercises]);
  const current = slot ? byId.get(slot.exerciseId) : undefined;
  const alts = useMemo(() => {
    if (!current || !q) return [];
    return alternativesFor(current, { exercises: content.exercises, equipment: LOCATION_EQUIPMENT[q.location], injuries: q.injuries, level: q.level, goal: q.goal }).slice(0, 12);
  }, [current, q, content.exercises]);

  async function choose(id: string) {
    if (!data.plan || !slot) return;
    const program = swapExercise(data.plan.training, dayId, slot.slotId, id);
    await saveTrainingProgram(program, { ...data.exerciseSwaps, [`${dayId}:${slot.slotId}`]: id });
    onClose();
  }

  return (
    <Dialog open={!!slot} onClose={onClose} title={`Remplacer : ${current?.name ?? ""}`}>
      {alts.length === 0 ? (
        <p className="text-sm text-muted">Aucune alternative compatible avec ton matériel et tes éventuelles douleurs.</p>
      ) : (
        <ul className="space-y-2">
          {alts.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{e.name}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {e.equipment.map((eq) => (
                    <Badge key={eq}>{EQUIPMENT_LABEL[eq]}</Badge>
                  ))}
                  {e.pattern !== current?.pattern && <Badge tone="amber">Mouvement proche</Badge>}
                </div>
              </div>
              <Button size="sm" variant="secondary" onClick={() => choose(e.id)}>
                <Repeat /> Choisir
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
