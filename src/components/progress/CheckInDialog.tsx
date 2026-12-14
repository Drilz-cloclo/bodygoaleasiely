"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button, Dialog, Input, Label, Textarea, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { cn, todayISO } from "@/lib/utils";

type Form = { date: string; weightKg: string; steps: string; sleepHours: string; energy?: number; mood?: number; waistCm: string; note: string };

const toStr = (n?: number) => (n === undefined ? "" : String(n));
const toNum = (s: string) => {
  if (s.trim() === "") return undefined;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};

/** Saisie rapide du jour : poids, pas, sommeil, énergie, humeur. Tout est facultatif. */
export function CheckInDialog({ open, onClose, focus }: { open: boolean; onClose: () => void; focus?: "weight" | "steps" | "sleep" }) {
  const { data, logProgress, addMotivation } = useApp();
  const toast = useToast();
  const [f, setF] = useState<Form>({ date: todayISO(), weightKg: "", steps: "", sleepHours: "", waistCm: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const ex = data.progress.find((p) => p.date === f.date);
    setF((x) => ({
      ...x,
      weightKg: toStr(ex?.weightKg),
      steps: toStr(ex?.steps),
      sleepHours: toStr(ex?.sleepHours),
      waistCm: toStr(ex?.waistCm),
      energy: ex?.energy,
      mood: ex?.mood,
      note: ex?.note ?? "",
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, f.date]);

  async function save() {
    setErr(null);
    const w = toNum(f.weightKg), st = toNum(f.steps), sl = toNum(f.sleepHours), wa = toNum(f.waistCm);
    if (w !== undefined && (w < 35 || w > 300)) return setErr("Poids attendu entre 35 et 300 kg.");
    if (st !== undefined && (st < 0 || st > 100000)) return setErr("Nombre de pas invalide.");
    if (sl !== undefined && (sl < 0 || sl > 16)) return setErr("Sommeil attendu entre 0 et 16 h.");
    if (wa !== undefined && (wa < 40 || wa > 200)) return setErr("Tour de taille attendu entre 40 et 200 cm.");
    if (f.date > todayISO()) return setErr("La date ne peut pas être dans le futur.");
    setBusy(true);
    try {
      await logProgress({ date: f.date, weightKg: w, steps: st !== undefined ? Math.round(st) : undefined, sleepHours: sl, energy: f.energy, mood: f.mood, waistCm: wa, note: f.note.trim() || undefined });
      if (f.energy || f.mood) await addMotivation("checkin", undefined, f.energy);
      toast("Données enregistrées");
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Point du jour">
      <div className="space-y-4">
        <div>
          <Label htmlFor="ci-date">Date</Label>
          <Input id="ci-date" type="date" value={f.date} max={todayISO()} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label htmlFor="ci-w">Poids (kg)</Label>
            <Input id="ci-w" inputMode="decimal" autoFocus={focus === "weight"} value={f.weightKg} onChange={(e) => setF({ ...f, weightKg: e.target.value })} placeholder="—" />
          </div>
          <div>
            <Label htmlFor="ci-s">Pas</Label>
            <Input id="ci-s" inputMode="numeric" autoFocus={focus === "steps"} value={f.steps} onChange={(e) => setF({ ...f, steps: e.target.value })} placeholder="—" />
          </div>
          <div>
            <Label htmlFor="ci-sl">Sommeil (h)</Label>
            <Input id="ci-sl" inputMode="decimal" autoFocus={focus === "sleep"} value={f.sleepHours} onChange={(e) => setF({ ...f, sleepHours: e.target.value })} placeholder="—" />
          </div>
        </div>
        <Scale label="Énergie" value={f.energy} onChange={(v) => setF({ ...f, energy: v })} />
        <Scale label="Humeur" value={f.mood} onChange={(v) => setF({ ...f, mood: v })} />
        <div className="grid grid-cols-[1fr_2fr] gap-3">
          <div>
            <Label htmlFor="ci-wa">Tour de taille (cm)</Label>
            <Input id="ci-wa" inputMode="decimal" value={f.waistCm} onChange={(e) => setF({ ...f, waistCm: e.target.value })} placeholder="Facultatif" />
          </div>
          <div>
            <Label htmlFor="ci-n">Note</Label>
            <Textarea id="ci-n" className="min-h-11" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value.slice(0, 280) })} placeholder="Facultatif" />
          </div>
        </div>
        <p className="text-[11px] text-subtle">Astuce : pèse-toi le matin, à jeun, après être passé(e) aux toilettes. Les variations d&apos;un jour à l&apos;autre sont normales (eau, sel, glucides).</p>
        {err && <p className="text-xs text-danger" role="alert">{err}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button onClick={save} disabled={busy}>{busy && <Loader2 className="animate-spin" />} Enregistrer</Button>
        </div>
      </div>
    </Dialog>
  );
}

function Scale({ label, value, onChange }: { label: string; value?: number; onChange: (v?: number) => void }) {
  const words = ["Très bas", "Bas", "Correct", "Bon", "Excellent"];
  return (
    <div>
      <Label>{label}</Label>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            onClick={() => onChange(value === n ? undefined : n)}
            className={cn("rounded-lg border px-1 py-2 text-[11px] transition", value === n ? "border-accent bg-accent/15 text-fg" : "border-border bg-surface-2 text-muted hover:text-fg")}
          >
            {words[n - 1]}
          </button>
        ))}
      </div>
    </div>
  );
}
