"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronDown, Info, Loader2, Minus, Plus, Repeat, Timer, TrendingDown, TrendingUp, X } from "lucide-react";
import { Badge, Button, buttonVariants, Card, EmptyState, Input, Label, Textarea, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { ExerciseDetail } from "@/components/training/ExerciseDetail";
import { SwapDialog } from "@/components/training/SwapDialog";
import { restLabel } from "@/components/training/ProgramWeek";
import { TourButton } from "@/components/tour/SpotlightTour";
import { applyMesocycle, applyReadiness, mesocycleWeek, personalRecords, readiness, suggestLoad, type ReadinessResult } from "@/lib/engine";
import type { Exercise, PrescribedExercise, WorkoutSetLog } from "@/lib/types";
import { cn, todayISO, uid } from "@/lib/utils";

interface SetRow {
  weight: string;
  reps: string;
  rir: string;
  done: boolean;
}
interface Draft {
  startedAt: number;
  date: string;
  ready: { sleep: number; soreness: number; energy: number } | null;
  sets: Record<string, SetRow[]>; // slotId -> séries
  slotEx?: Record<string, string>; // slotId -> exercice pour lequel les séries ont été préparées
  notes: string;
}

export default function SessionPage({ params }: { params: Promise<{ dayId: string }> }) {
  const { dayId } = use(params);
  const app = useApp();
  const { data, content, cfg } = app;
  const router = useRouter();
  const toast = useToast();
  const plan = data.plan!;
  const q = data.questionnaire!;
  const day = plan.training.days.find((d) => d.id === dayId);
  const exById = useMemo(() => new Map(content.exercises.map((e) => [e.id, e])), [content.exercises]);
  const key = `bge.session.${data.profile?.id}.${dayId}`;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [detail, setDetail] = useState<Exercise | null>(null);
  const [swap, setSwap] = useState<PrescribedExercise | null>(null);
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);

  // Restauration d'une séance en cours (rechargement, téléphone verrouillé…)
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const d = JSON.parse(raw) as Draft;
        if (Date.now() - d.startedAt < 12 * 3600 * 1000) return setDraft(d);
      }
    } catch {
      /* ignore */
    }
    setDraft({ startedAt: Date.now(), date: todayISO(), ready: null, sets: {}, notes: "" });
  }, [key]);
  useEffect(() => {
    if (draft) localStorage.setItem(key, JSON.stringify(draft));
  }, [draft, key]);
  useEffect(() => {
    if (!rest) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [rest]);
  useEffect(() => {
    if (rest && now >= rest.until) {
      setRest(null);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(200);
    }
  }, [now, rest]);

  const meso = mesocycleWeek(plan.training.generatedAt, cfg);
  const ready: ReadinessResult | null = draft?.ready ? readiness(draft.ready.sleep, draft.ready.soreness, draft.ready.energy) : null;
  const prescribed = useMemo(() => {
    if (!day) return [];
    let exs = applyMesocycle(day.exercises, q.level, meso, cfg);
    if (ready) exs = applyReadiness(exs, ready);
    return exs;
  }, [day, q.level, meso, cfg, ready]);

  // Initialisation des séries à partir des suggestions de charge
  useEffect(() => {
    if (!draft?.ready || !prescribed.length) return;
    const missing = prescribed.filter((p) => !draft.sets[p.slotId] || draft.sets[p.slotId].length === 0 || (draft.slotEx?.[p.slotId] && draft.slotEx[p.slotId] !== p.exerciseId));
    if (!missing.length) return;
    const sets = { ...draft.sets };
    const slotEx = { ...(draft.slotEx ?? {}) };
    for (const p of missing) {
      const ex = exById.get(p.exerciseId);
      if (!ex) continue;
      const s = suggestLoad(p, ex, data.workouts);
      sets[p.slotId] = Array.from({ length: p.sets }, () => ({ weight: s.weightKg ? String(s.weightKg) : "", reps: String(s.targetReps), rir: String(p.rir), done: false }));
      slotEx[p.slotId] = p.exerciseId;
    }
    setDraft({ ...draft, sets, slotEx });
  }, [draft, prescribed, exById, data.workouts]);

  if (!day) {
    return <EmptyState title="Séance introuvable" text="Ce programme a peut-être été régénéré." action={<Link href="/app/training" className={buttonVariants({ size: "sm" })}>Retour au programme</Link>} />;
  }
  if (!draft) return null;

  const updateSet = (slot: string, i: number, patch: Partial<SetRow>) =>
    setDraft((d) => (d ? { ...d, sets: { ...d.sets, [slot]: d.sets[slot].map((s, k) => (k === i ? { ...s, ...patch } : s)) } } : d));

  function toggleDone(p: PrescribedExercise, i: number) {
    const row = draft!.sets[p.slotId][i];
    updateSet(p.slotId, i, { done: !row.done });
    if (!row.done) {
      const total = p.restSec;
      setRest({ until: Date.now() + total * 1000, total });
      setNow(Date.now());
    }
  }

  const allRows = Object.entries(draft.sets).flatMap(([slot, rows]) => rows.map((r) => ({ slot, r })));
  const doneCount = allRows.filter((x) => x.r.done).length;

  async function finish() {
    if (!draft || !day) return;
    const sets: WorkoutSetLog[] = [];
    for (const p of prescribed) {
      const rows = draft.sets[p.slotId] ?? [];
      rows.forEach((r, i) => {
        const reps = Math.round(Number(r.reps.replace(",", ".")));
        const w = Number(r.weight.replace(",", ".")) || 0;
        if (!Number.isFinite(reps) || reps < 0 || w < 0 || w > 500) return;
        sets.push({ exerciseId: p.exerciseId, setIndex: i, weightKg: w, reps, rir: r.rir === "" ? undefined : Number(r.rir), completed: r.done && reps > 0 });
      });
    }
    if (!sets.some((s) => s.completed)) {
      toast("Coche au moins une série terminée avant d'enregistrer.", "error");
      return;
    }
    setBusy(true);
    try {
      const before = new Map(personalRecords(data.workouts).map((r) => [r.exerciseId, r.bestE1rm]));
      const log = {
        id: uid(),
        date: draft.date,
        dayId: day.id,
        dayName: day.name,
        durationMin: Math.max(1, Math.round((Date.now() - draft.startedAt) / 60000)),
        readiness: draft.ready ?? undefined,
        sets,
        notes: draft.notes.trim() || undefined,
      };
      await app.addWorkout(log);
      const after = personalRecords([...data.workouts, log]).filter((r) => r.bestE1rm > 0 && r.bestE1rm > (before.get(r.exerciseId) ?? 0) && before.has(r.exerciseId));
      localStorage.removeItem(key);
      toast(after.length ? `Séance enregistrée · ${after.length} nouveau(x) record(s) !` : "Séance enregistrée. Bien joué !");
      router.push("/app/training?tab=history");
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
      setBusy(false);
    }
  }

  function abandon() {
    localStorage.removeItem(key);
    router.push("/app/training");
  }

  /* -------- Étape 1 : contrôle de forme -------- */
  if (!draft.ready) {
    return <ReadinessStep dayName={day.name} deload={meso.isDeload} onDone={(r) => setDraft({ ...draft, ready: r })} />;
  }

  return (
    <div className="pb-24">
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link href="/app/training" className={buttonVariants({ variant: "ghost", size: "sm" })}><ArrowLeft /> Programme</Link>
        <div className="flex items-center gap-1">
          <TourButton />
          <Badge tone="accent">{doneCount} / {allRows.length} séries</Badge>
        </div>
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">{day.name}</h1>
      <p className="text-sm text-muted">{day.focus}</p>
      {ready && <p className={cn("mt-3 rounded-xl border px-3 py-2 text-xs", ready.level === "good" ? "border-success/30 bg-success/10" : "border-amber/30 bg-amber/10")}>{ready.message}</p>}
      {meso.isDeload && <p className="mt-2 rounded-xl border border-cyan/30 bg-cyan/10 px-3 py-2 text-xs">Semaine d&apos;allègement : moins de séries, mêmes charges.</p>}

      <div className="mt-5 space-y-4">
        {prescribed.map((p, pi) => {
          const ex = exById.get(p.exerciseId);
          const first = pi === prescribed.findIndex((x) => exById.has(x.exerciseId));
          if (!ex) return null;
          const sug = suggestLoad(p, ex, data.workouts);
          const rows = draft.sets[p.slotId] ?? [];
          const isTime = ex.loadType === "time";
          const isCardio = ex.pattern === "conditioning";
          return (
            <Card key={p.slotId} data-tour={first ? "ses-ex" : undefined} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <button type="button" onClick={() => setDetail(ex)} className="min-w-0 text-left">
                  <p className="font-semibold">{ex.name}</p>
                  <p className="text-xs text-muted">
                    {isCardio ? `${p.repRange[1]} min${p.sets > 1 ? ` × ${p.sets}` : ""}` : `${p.sets} × ${p.repRange[0]}–${p.repRange[1]}${isTime ? " s" : ""} · RIR ${p.rir} · repos ${restLabel(p.restSec)}`}
                  </p>
                </button>
                <div data-tour={first ? "ses-tools" : undefined} className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon" aria-label="Voir la technique" onClick={() => setDetail(ex)}><Info /></Button>
                  <Button variant="ghost" size="icon" aria-label="Remplacer l'exercice" onClick={() => setSwap(p)}><Repeat /></Button>
                </div>
              </div>
              <p data-tour={first ? "ses-sug" : undefined} className="mt-2 flex gap-1.5 rounded-lg bg-surface-2 px-3 py-2 text-[11px] text-muted">
                {sug.trend === "increase" ? <TrendingUp className="h-3.5 w-3.5 shrink-0 text-accent" /> : sug.trend === "decrease" ? <TrendingDown className="h-3.5 w-3.5 shrink-0 text-amber" /> : <Info className="h-3.5 w-3.5 shrink-0" />}
                {sug.message}
              </p>
              {isCardio && p.notes && <p className="mt-1.5 text-[11px] text-muted">{p.notes}</p>}
              {ex.tips[0] && <p className="mt-1.5 text-[11px] text-subtle">Astuce : {ex.tips[0]}</p>}
              <div className="mt-3 grid grid-cols-[1.5rem_1fr_1fr_4.5rem_2.75rem] items-center gap-2 text-[10px] uppercase tracking-wider text-subtle">
                <span>#</span>
                <span>{ex.loadType === "external" ? "Charge (kg)" : "Lest (kg)"}</span>
                <span>{isCardio ? "Minutes" : isTime ? "Secondes" : "Rép."}</span>
                <span>RIR</span>
                <span />
              </div>
              <div className="mt-1 space-y-1.5">
                {rows.map((r, i) => (
                  <div key={i} data-tour={first && i === 0 ? "ses-done" : undefined} className={cn("grid grid-cols-[1.5rem_1fr_1fr_4.5rem_2.75rem] items-center gap-2 rounded-xl transition", r.done && "opacity-70")}>
                    <span className="text-center text-xs text-muted">{i + 1}</span>
                    <Input inputMode="decimal" value={r.weight} placeholder={ex.loadType === "external" ? "kg" : "0"} onChange={(e) => updateSet(p.slotId, i, { weight: e.target.value })} className="h-10 text-center" aria-label={`Charge série ${i + 1}`} />
                    <Input inputMode="numeric" value={r.reps} onChange={(e) => updateSet(p.slotId, i, { reps: e.target.value })} className="h-10 text-center" aria-label={`Répétitions série ${i + 1}`} />
                    <select value={r.rir} onChange={(e) => updateSet(p.slotId, i, { rir: e.target.value })} className="h-10 rounded-xl border border-border bg-surface-2 px-2 text-center text-sm" aria-label={`RIR série ${i + 1}`}>
                      {["0", "1", "2", "3", "4", "5"].map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                    <button type="button" onClick={() => toggleDone(p, i)} aria-pressed={r.done} aria-label={`Série ${i + 1} terminée`} className={cn("flex h-10 w-11 items-center justify-center rounded-xl border transition", r.done ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface-2 text-muted hover:text-fg")}>
                      <Check className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, sets: { ...draft.sets, [p.slotId]: [...rows, { ...(rows.at(-1) ?? { weight: "", reps: String(p.repRange[0]), rir: String(p.rir) }), done: false }] } })}><Plus /> Série</Button>
                {rows.length > 1 && <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, sets: { ...draft.sets, [p.slotId]: rows.slice(0, -1) } })}><Minus /> Série</Button>}
              </div>
            </Card>
          );
        })}
        {day.conditioning && <Card className="p-4 text-sm text-muted"><span className="font-semibold text-fg">Cardio : </span>{day.conditioning}</Card>}
        <Card className="p-4">
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <div>
              <Label htmlFor="sdate">Date</Label>
              <Input id="sdate" type="date" value={draft.date} max={todayISO()} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="snotes">Notes</Label>
              <Textarea id="snotes" className="min-h-11" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value.slice(0, 500) })} placeholder="Sensations, douleur, matériel…" />
            </div>
          </div>
        </Card>
      </div>

      {/* Barre d'actions + minuteur de repos */}
      <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 border-t border-border/60 bg-bg/95 backdrop-blur-lg md:bottom-0 md:left-64">
        {rest && (
          <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-2 text-sm">
            <span className="flex items-center gap-2"><Timer className="h-4 w-4 text-accent" /> Repos</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${Math.max(0, ((rest.until - now) / (rest.total * 1000)) * 100)}%` }} />
            </div>
            <span className="w-12 text-right font-semibold tabular-nums">{Math.max(0, Math.ceil((rest.until - now) / 1000))} s</span>
            <Button size="sm" variant="ghost" onClick={() => setRest({ ...rest, until: rest.until + 30000, total: rest.total + 30 })}>+30 s</Button>
            <Button size="icon" variant="ghost" aria-label="Passer le repos" onClick={() => setRest(null)}><X /></Button>
          </div>
        )}
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 md:px-8">
          <Button variant="ghost" onClick={abandon}>Abandonner</Button>
          <Button data-tour="ses-finish" onClick={finish} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Check />} Terminer la séance</Button>
        </div>
      </div>

      <ExerciseDetail exercise={detail} onClose={() => setDetail(null)} />
      <SwapDialog
        dayId={day.id}
        slot={swap}
        onClose={() => setSwap(null)}
      />
    </div>
  );
}

function ReadinessStep({ dayName, deload, onDone }: { dayName: string; deload: boolean; onDone: (r: { sleep: number; soreness: number; energy: number }) => void }) {
  const [v, setV] = useState({ sleep: 3, soreness: 2, energy: 3 });
  const items: { k: keyof typeof v; label: string; lo: string; hi: string }[] = [
    { k: "sleep", label: "Qualité du sommeil", lo: "Mauvaise", hi: "Excellente" },
    { k: "soreness", label: "Courbatures", lo: "Aucune", hi: "Fortes" },
    { k: "energy", label: "Énergie", lo: "À plat", hi: "Au top" },
  ];
  return (
    <div className="mx-auto max-w-lg">
      <Link href="/app/training" className={buttonVariants({ variant: "ghost", size: "sm" })}><ArrowLeft /> Programme</Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{dayName}</h1>
      <p className="mt-1 text-sm text-muted">Comment te sens-tu ? La séance s&apos;adapte à ta forme du jour.{deload ? " Cette semaine est une semaine d'allègement." : ""}</p>
      <Card className="mt-6 space-y-6">
        {items.map((it) => (
          <div key={it.k}>
            <div className="flex justify-between text-sm">
              <span className="font-medium">{it.label}</span>
              <span className="tabular-nums text-muted">{v[it.k]}/5</span>
            </div>
            <input type="range" min={1} max={5} value={v[it.k]} onChange={(e) => setV({ ...v, [it.k]: Number(e.target.value) })} className="mt-2 w-full" aria-label={it.label} />
            <div className="flex justify-between text-[11px] text-subtle"><span>{it.lo}</span><span>{it.hi}</span></div>
          </div>
        ))}
        <Button className="w-full" size="lg" onClick={() => onDone(v)}>Démarrer la séance <ChevronDown className="-rotate-90" /></Button>
      </Card>
      <p className="mt-4 text-center text-[11px] text-subtle">Douleur vive, vertige ou malaise : arrête la séance et consulte si cela persiste.</p>
    </div>
  );
}
