"use client";

import { useMemo, useState } from "react";
import { Check, Loader2, Plus, Search } from "lucide-react";
import { Badge, Button, Chip, Dialog, Input } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { exerciseGroup, LOCATION_EQUIPMENT, MUSCLE_GROUP_FR, MUSCLE_GROUPS } from "@/lib/engine";
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from "@/lib/labels";
import type { Exercise, MuscleGroup, WorkoutDay } from "@/lib/types";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Résumé de ce que le moteur a changé dans la séance (et ailleurs) après l'ajout. */
export function describeAdjustments(before: WorkoutDay[], after: WorkoutDay[], dayId: string, byId: Map<string, Exercise>): string[] {
  const name = (id: string) => byId.get(id)?.name ?? id;
  const lines: string[] = [];
  const b = before.find((d) => d.id === dayId);
  const a = after.find((d) => d.id === dayId);
  if (b && a) {
    for (const p of b.exercises) {
      const q = a.exercises.find((x) => x.exerciseId === p.exerciseId);
      if (!q) lines.push(`${name(p.exerciseId)} retiré pour faire de la place`);
      else if (q.sets !== p.sets) lines.push(`${name(p.exerciseId)} : ${p.sets} → ${q.sets} séries`);
    }
    if (a.estimatedMinutes !== b.estimatedMinutes) lines.push(`Durée de la séance : ≈ ${b.estimatedMinutes} → ${a.estimatedMinutes} min`);
  }
  let elsewhere = 0;
  for (const d of after) {
    if (d.id === dayId) continue;
    const old = before.find((x) => x.id === d.id);
    if (!old) continue;
    elsewhere += d.exercises.filter((p) => {
      const o = old.exercises.find((x) => x.exerciseId === p.exerciseId);
      return !o || o.sets !== p.sets;
    }).length;
  }
  if (elsewhere) lines.push(`Autres séances : ${elsewhere} exercice${elsewhere > 1 ? "s" : ""} ajusté${elsewhere > 1 ? "s" : ""} pour garder un volume équilibré sur la semaine`);
  return lines;
}

/** Ajout d'un exercice à une séance : le moteur réajuste la séance (temps) et le volume de la semaine. */
export function AddExerciseDialog({ day, onClose }: { day: WorkoutDay | null; onClose: () => void }) {
  const { data, content, updateQuestionnaire } = useApp();
  const q = data.questionnaire;
  const byId = useMemo(() => new Map(content.exercises.map((e) => [e.id, e])), [content.exercises]);
  const dayGroups = useMemo(() => {
    const set = new Set<MuscleGroup>();
    day?.exercises.forEach((p) => {
      const e = byId.get(p.exerciseId);
      const g = e && exerciseGroup(e);
      if (g) set.add(g);
    });
    return set;
  }, [day, byId]);
  const [group, setGroup] = useState<MuscleGroup | "all">("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ name: string; lines: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const list = useMemo(() => {
    if (!q || !day) return [];
    const equipment = LOCATION_EQUIPMENT[q.location];
    const inDay = new Set(day.exercises.map((p) => p.exerciseId));
    const s = norm(search.trim());
    return content.exercises
      .filter(
        (e) =>
          e.pattern !== "conditioning" &&
          !inDay.has(e.id) &&
          e.equipment.every((eq) => equipment.includes(eq)) &&
          !e.contraindications.some((c) => q.injuries.includes(c)) &&
          (group === "all" || exerciseGroup(e) === group) &&
          (!s || norm(e.name).includes(s) || e.primary.some((m) => norm(MUSCLE_LABEL[m]).includes(s))),
      )
      .sort((a, b) => {
        const ga = dayGroups.has(exerciseGroup(a)!) ? 0 : 1;
        const gb = dayGroups.has(exerciseGroup(b)!) ? 0 : 1;
        return ga - gb || a.name.localeCompare(b.name, "fr");
      })
      .slice(0, 40);
  }, [q, day, content.exercises, group, search, dayGroups]);

  function close() {
    setResult(null);
    setError(null);
    setSearch("");
    setGroup("all");
    onClose();
  }

  async function add(e: Exercise) {
    if (!q || !day || !data.plan) return;
    setBusy(e.id);
    setError(null);
    try {
      const before = data.plan.training.days;
      const next = {
        ...q,
        addedExercises: [...(q.addedExercises ?? []).filter((x) => !(x.day === day.id && x.exerciseId === e.id)), { day: day.id, exerciseId: e.id }],
        excludedExercises: (q.excludedExercises ?? []).filter((id) => id !== e.id),
      };
      const plan = await updateQuestionnaire(next);
      setResult({ name: e.name, lines: describeAdjustments(before, plan.training.days, day.id, byId) });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog open={!!day} onClose={close} title={result ? "Exercice ajouté" : `Ajouter à « ${day?.name ?? ""} »`}>
      {result ? (
        <div>
          <p className="flex items-center gap-2 text-sm font-medium">
            <Check className="h-4 w-4 text-accent" /> {result.name} fait maintenant partie de ta séance.
          </p>
          {result.lines.length ? (
            <>
              <p className="mt-3 text-xs font-semibold text-muted">Ton plan a été réajusté :</p>
              <ul className="mt-1.5 space-y-1 text-xs">
                {result.lines.map((l) => (
                  <li key={l} className="flex gap-2">
                    <span className="text-accent">•</span> {l}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-3 text-xs text-muted">La séance avait la place : rien d&apos;autre n&apos;a changé.</p>
          )}
          <p className="mt-3 text-[11px] text-subtle">Un exercice ajouté est toujours conservé. Pour garder aussi tout le reste, augmente la durée de séance dans « Ajuster ».</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={() => setResult(null)} variant="secondary">
              <Plus /> Ajouter un autre exercice
            </Button>
            <Button onClick={close}>Terminé</Button>
          </div>
        </div>
      ) : (
        <div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Chercher : curl, presse, gainage…" className="pl-9" aria-label="Chercher un exercice" />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Chip selected={group === "all"} onClick={() => setGroup("all")}>Tous</Chip>
            {MUSCLE_GROUPS.map((g) => (
              <Chip key={g} selected={group === g} onClick={() => setGroup(g)}>
                {MUSCLE_GROUP_FR[g].charAt(0).toUpperCase() + MUSCLE_GROUP_FR[g].slice(1)}
              </Chip>
            ))}
          </div>
          {error && (
            <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
              {error}
            </p>
          )}
          {list.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Aucun exercice compatible avec ton matériel et tes éventuelles douleurs pour cette recherche.</p>
          ) : (
            <ul className="mt-3 max-h-[50vh] space-y-2 overflow-y-auto pr-1">
              {list.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{e.name}</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted">{e.primary.map((m) => MUSCLE_LABEL[m]).join(", ")}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {e.equipment.map((eq) => (
                        <Badge key={eq}>{EQUIPMENT_LABEL[eq]}</Badge>
                      ))}
                    </div>
                  </div>
                  <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => add(e)} aria-label={`Ajouter ${e.name}`}>
                    {busy === e.id ? <Loader2 className="animate-spin" /> : <Plus />} Ajouter
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Dialog>
  );
}
