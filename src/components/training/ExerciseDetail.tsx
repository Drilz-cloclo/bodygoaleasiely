"use client";

import { Badge, Dialog } from "@/components/ui";
import { EQUIPMENT_LABEL, INJURY_LABEL, MUSCLE_LABEL } from "@/lib/labels";
import type { Exercise } from "@/lib/types";

const DIFF = ["", "Facile", "Intermédiaire", "Technique"];

export function ExerciseDetail({ exercise, onClose }: { exercise: Exercise | null; onClose: () => void }) {
  const e = exercise;
  return (
    <Dialog open={!!e} onClose={onClose} title={e?.name ?? ""}>
      {e && (
        <div className="space-y-4 text-sm">
          {e.mediaUrl &&
            (/\.(mp4|webm)$/i.test(e.mediaUrl) ? (
              <video src={e.mediaUrl} controls muted playsInline className="w-full rounded-xl border border-border" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={e.mediaUrl} alt={`Illustration : ${e.name}`} className="w-full rounded-xl border border-border" />
            ))}
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="accent">{DIFF[e.difficulty]}</Badge>
            {e.equipment.map((x) => <Badge key={x}>{EQUIPMENT_LABEL[x]}</Badge>)}
          </div>
          <div>
            <p className="text-xs font-semibold text-muted">Muscles principaux</p>
            <p className="mt-1">{e.primary.map((m) => MUSCLE_LABEL[m]).join(", ")}</p>
            {e.secondary.length > 0 && <p className="mt-1 text-xs text-muted">Secondaires : {e.secondary.map((m) => MUSCLE_LABEL[m]).join(", ")}</p>}
          </div>
          <div>
            <p className="text-xs font-semibold text-muted">Exécution</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5">{e.instructions.map((s) => <li key={s}>{s}</li>)}</ol>
          </div>
          {e.tips.length > 0 && (
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="text-xs font-semibold text-accent">Conseils techniques</p>
              <ul className="mt-1 space-y-1 text-xs text-muted">{e.tips.map((s) => <li key={s}>• {s}</li>)}</ul>
            </div>
          )}
          {e.contraindications.length > 0 && (
            <p className="text-xs text-amber">Prudence en cas de douleur : {e.contraindications.map((c) => INJURY_LABEL[c]).join(", ")}. Arrête l&apos;exercice si une douleur apparaît.</p>
          )}
        </div>
      )}
    </Dialog>
  );
}
