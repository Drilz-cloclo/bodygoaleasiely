"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight, Calendar, Dumbbell, Info, Play, Search, Trash2, Trophy } from "lucide-react";
import { Badge, Button, buttonVariants, Card, CardDescription, CardTitle, EmptyState, Input, Select, Tabs, useToast } from "@/components/ui";
import { PageHeader } from "@/components/app/AppShell";
import { FeatureGate } from "@/components/app/FeatureGate";
import { LineTrend } from "@/components/charts/LineTrend";
import { ExerciseDetail } from "@/components/training/ExerciseDetail";
import { ProgramDays, WeekStrip } from "@/components/training/ProgramWeek";
import { ScheduleEditor } from "@/components/training/ScheduleEditor";
import { ExtraSessionsCard } from "@/components/training/ExtraSessions";
import { SplitEditor } from "@/components/training/SplitEditor";
import { useApp } from "@/components/providers/AppProvider";
import { detectPerformanceDecline, e1rmSeries, mesocycleWeek, nextSession, personalRecords } from "@/lib/engine";
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from "@/lib/labels";
import type { Equipment, Exercise, Muscle } from "@/lib/types";
import { cn, fmt } from "@/lib/utils";

type Tab = "program" | "history" | "records" | "library";

export default function TrainingPage() {
  return (
    <Suspense fallback={null}>
      <Training />
    </Suspense>
  );
}

function Training() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (params.get("tab") as Tab) || "program";
  const setTab = (t: Tab) => router.replace(`/app/training?tab=${t}`, { scroll: false });
  return (
    <div>
      <PageHeader title="Entraînement" subtitle="Ton programme, tes séances et ta progression." />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: "program", label: "Programme" },
          { value: "history", label: "Historique" },
          { value: "records", label: "Records & progrès" },
          { value: "library", label: "Exercices" },
        ]}
        className="mb-5 w-fit"
      />
      {tab === "program" && <ProgramTab />}
      {tab === "history" && <HistoryTab />}
      {tab === "records" && <RecordsTab />}
      {tab === "library" && <LibraryTab />}
    </div>
  );
}

function ProgramTab() {
  const { data, cfg, content } = useApp();
  const plan = data.plan!;
  const q = data.questionnaire!;
  const now = useMemo(() => new Date(), []);
  const meso = mesocycleWeek(plan.training.generatedAt, cfg, now);
  const decline = useMemo(() => detectPerformanceDecline(data.workouts), [data.workouts]);
  const exById = useMemo(() => new Map(content.exercises.map((e) => [e.id, e])), [content.exercises]);
  const weekday = (now.getDay() + 6) % 7;
  const next = useMemo(() => nextSession(plan.training, data.workouts, now), [plan.training, data.workouts, now]);
  const flexible = next.mode === "flexible";
  const vol = Object.entries(plan.training.weeklyVolume).filter(([m]) => m !== "cardio").sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));

  return (
    <div className="space-y-5">
      <Card data-tour="tr-week">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>{plan.training.splitName}</CardTitle>
            <CardDescription>
              {q.daysPerWeek} séances{next.extras.length ? ` + ${next.extras.length} en plus` : ""} · ≈ {q.sessionMinutes} min · semaine {meso.index + 1}/{cfg.training.mesocycleWeeks} du cycle
            </CardDescription>
          </div>
          {meso.isDeload ? <Badge tone="cyan">Semaine d&apos;allègement</Badge> : <Badge tone="accent">Semaine de progression</Badge>}
        </div>
        <div className="mt-4">
          <WeekStrip program={plan.training} todayIndex={weekday} nextIndex={next.rotationIndex} doneThisWeek={next.doneThisWeek} />
        </div>
        {next.mode === "flexible" && <p className="mt-3 text-xs text-muted">{next.hint}</p>}
        {meso.isDeload && <p className="mt-3 text-xs text-muted">Volume réduit d&apos;environ 40 % cette semaine pour récupérer et repartir plus fort. Les charges restent les mêmes.</p>}
        {decline.decline && (
          <div className="mt-4 flex gap-2 rounded-xl border border-amber/30 bg-amber/10 p-3 text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
            <p>
              Tes performances baissent sur {decline.exercises.map((id) => exById.get(id)?.name ?? id).join(", ")}. Signe probable de fatigue :
              vérifie ton sommeil et tes apports, et utilise le contrôle de forme en début de séance (il réduit automatiquement le volume).
            </p>
          </div>
        )}
      </Card>

      <div data-tour="tr-days" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {plan.training.days.map((d) => {
          const days = plan.training.weeklySchedule.map((id, i) => (id === d.id ? i : -1)).filter((i) => i >= 0);
          if (d.extra) {
            const done = next.extras.find((x) => x.day.id === d.id)?.done;
            return (
              <div key={d.id} className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-cyan/30 bg-cyan/[0.04] p-4">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{d.name}</p>
                  <p className="truncate text-xs text-muted">
                    <span className="font-medium text-cyan">En plus</span> · {d.extra.once ? "cette semaine" : "chaque semaine"} · ≈ {d.estimatedMinutes} min
                    {d.extra.weekday !== undefined ? ` · ${["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"][d.extra.weekday]}` : ""}
                    {done ? " · faite ✓" : ""}
                  </p>
                </div>
                <Link href={`/app/training/session/${d.id}`} className={buttonVariants({ size: "sm", variant: !done && d.extra.weekday === weekday ? "primary" : "secondary" })}>
                  <Play /> Lancer
                </Link>
              </div>
            );
          }
          return (
            <div key={d.id} className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
              <div className="min-w-0">
                <p className="truncate font-semibold">{d.name}</p>
                <p className="truncate text-xs text-muted">
                  {d.exercises.length} exercices · ≈ {d.estimatedMinutes} min · {flexible ? (next.day?.id === d.id ? "prochaine de la rotation" : "rotation") : days.map((i) => ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"][i]).join(", ")}
                </p>
              </div>
              <Link href={`/app/training/session/${d.id}`} className={buttonVariants({ size: "sm", variant: (flexible ? next.day?.id === d.id && !next.doneToday : days.includes(weekday)) ? "primary" : "secondary" })}>
                <Play /> Lancer
              </Link>
            </div>
          );
        })}
      </div>

      <ExtraSessionsCard />

      <SplitEditor />

      <ScheduleEditor />

      <Card data-tour="tr-detail">
        <CardTitle>Détail des séances</CardTitle>
        <CardDescription>Touche ⟲ pour remplacer un exercice par une alternative compatible avec ton matériel.</CardDescription>
        <div className="mt-4">
          <ProgramDays program={plan.training} editable />
        </div>
      </Card>

      <Card>
        <CardTitle>Volume hebdomadaire par muscle</CardTitle>
        <CardDescription>Séries « effectives » par semaine (séries principales = 1, secondaires = 0,5). Repère visé : {plan.training.volumeTarget[0]}–{plan.training.volumeTarget[1]} séries.</CardDescription>
        <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {vol.map(([m, v]) => (
            <li key={m} className="flex items-center gap-3 text-xs">
              <span className="w-32 shrink-0 truncate text-muted">{MUSCLE_LABEL[m as Muscle]}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, ((v ?? 0) / plan.training.volumeTarget[1]) * 100)}%` }} />
              </div>
              <span className="w-8 text-right tabular-nums">{(v ?? 0).toLocaleString("fr-FR")}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function HistoryTab() {
  const { data, content, deleteWorkout } = useApp();
  const toast = useToast();
  const exById = useMemo(() => new Map(content.exercises.map((e) => [e.id, e])), [content.exercises]);
  const list = [...data.workouts].sort((a, b) => b.date.localeCompare(a.date));
  const [confirm, setConfirm] = useState<string | null>(null);
  if (!list.length) return <EmptyState icon={<Calendar />} title="Aucune séance enregistrée" text="Lance ta première séance depuis l'onglet Programme : tes séries, charges et répétitions apparaîtront ici." action={<Link href="/app/training" className={buttonVariants({ size: "sm" })}>Voir le programme</Link>} />;
  return (
    <div className="space-y-3">
      {list.map((w) => {
        const done = w.sets.filter((s) => s.completed);
        const volume = done.reduce((s, x) => s + x.weightKg * x.reps, 0);
        const byEx = [...new Set(done.map((s) => s.exerciseId))];
        return (
          <Card key={w.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{w.dayName}</p>
                <p className="text-xs text-muted">
                  {fmt.date(w.date, { weekday: "long", day: "numeric", month: "long" })} · {done.length} séries{w.durationMin ? ` · ${w.durationMin} min` : ""}{volume ? ` · ${fmt.int(volume)} kg soulevés` : ""}
                </p>
              </div>
              {confirm === w.id ? (
                <div className="flex gap-1">
                  <Button size="sm" variant="danger" onClick={async () => { await deleteWorkout(w.id); setConfirm(null); toast("Séance supprimée"); }}>Supprimer</Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Annuler</Button>
                </div>
              ) : (
                <Button size="icon" variant="ghost" aria-label="Supprimer la séance" onClick={() => setConfirm(w.id)}><Trash2 /></Button>
              )}
            </div>
            <ul className="mt-3 grid gap-1.5 text-xs sm:grid-cols-2">
              {byEx.map((id) => {
                const sets = done.filter((s) => s.exerciseId === id);
                return (
                  <li key={id} className="rounded-lg bg-surface-2 px-3 py-2">
                    <span className="font-medium">{exById.get(id)?.name ?? id}</span>
                    <span className="ml-2 text-muted">{sets.map((s) => (s.weightKg ? `${s.weightKg}×${s.reps}` : `${s.reps}`)).join(" · ")}</span>
                  </li>
                );
              })}
            </ul>
            {w.readiness && <p className="mt-2 text-[11px] text-subtle">Forme : sommeil {w.readiness.sleep}/5 · courbatures {w.readiness.soreness}/5 · énergie {w.readiness.energy}/5</p>}
            {w.notes && <p className="mt-1 text-xs text-muted">« {w.notes} »</p>}
          </Card>
        );
      })}
    </div>
  );
}

function RecordsTab() {
  const { data, content } = useApp();
  const exById = useMemo(() => new Map(content.exercises.map((e) => [e.id, e])), [content.exercises]);
  const prs = useMemo(() => personalRecords(data.workouts), [data.workouts]);
  const withHistory = prs.filter((p) => e1rmSeries(p.exerciseId, data.workouts).length >= 2);
  const [sel, setSel] = useState<string>("");
  const selected = sel || withHistory[0]?.exerciseId || "";
  const series = useMemo(() => (selected ? e1rmSeries(selected, data.workouts) : []), [selected, data.workouts]);
  const isLoaded = series.some((s) => s.e1rm > 0);

  if (!prs.length) return <EmptyState icon={<Trophy />} title="Pas encore de records" text="Chaque séance enregistrée alimente tes records et tes courbes de progression." />;
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
      <Card>
        <CardTitle className="flex items-center gap-2"><Trophy className="h-4 w-4 text-amber" /> Records personnels</CardTitle>
        <ul className="mt-3 divide-y divide-border">
          {prs.map((r) => (
            <li key={r.exerciseId}>
              <button type="button" onClick={() => setSel(r.exerciseId)} className={cn("flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm", selected === r.exerciseId && "text-accent")}>
                <span className="truncate">{exById.get(r.exerciseId)?.name ?? r.exerciseId}</span>
                <span className="shrink-0 text-right">
                  <span className="tabular-nums">{r.bestWeight > 0 ? `${r.bestWeight} kg × ${r.bestReps}` : `${r.bestReps} rép.`}</span>
                  {r.bestE1rm > 0 && <span className="block text-[11px] text-muted">1RM estimé {r.bestE1rm.toLocaleString("fr-FR")} kg</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex gap-1.5 text-[11px] text-subtle"><Info className="mt-0.5 h-3 w-3 shrink-0" /> 1RM estimé par la formule d&apos;Epley : une estimation, pas une charge à tenter.</p>
      </Card>
      <FeatureGate feature="full_stats" title="Courbes de progression">
        <Card>
          <CardTitle>Progression : {exById.get(selected)?.name ?? "—"}</CardTitle>
          <CardDescription>{isLoaded ? "Meilleur 1RM estimé par séance" : "Meilleure série (répétitions) par séance"}</CardDescription>
          <div className="mt-4">
            {series.length >= 2 ? (
              isLoaded ? (
                <LineTrend data={series.map((s) => ({ date: s.date, value: s.e1rm }))} unit="kg" label="1RM estimé" />
              ) : (
                <LineTrend
                  data={data.workouts
                    .filter((w) => w.sets.some((s) => s.exerciseId === selected && s.completed))
                    .sort((a, b) => a.date.localeCompare(b.date))
                    .map((w) => ({ date: w.date, value: Math.max(...w.sets.filter((s) => s.exerciseId === selected && s.completed).map((s) => s.reps)) }))}
                  unit="rép."
                  label="Meilleure série"
                />
              )
            ) : (
              <EmptyState title="Deux séances minimum" text="La courbe apparaît dès la deuxième séance de cet exercice." />
            )}
          </div>
        </Card>
      </FeatureGate>
    </div>
  );
}

function LibraryTab() {
  const { content } = useApp();
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<Muscle | "">("");
  const [equip, setEquip] = useState<Equipment | "">("");
  const [open, setOpen] = useState<Exercise | null>(null);
  const list = content.exercises.filter(
    (e) =>
      (!q || e.name.toLowerCase().includes(q.toLowerCase())) &&
      (!muscle || e.primary.includes(muscle) || e.secondary.includes(muscle)) &&
      (!equip || e.equipment.includes(equip)),
  );
  return (
    <div>
      <div className="mb-4 grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un exercice" className="pl-9" aria-label="Rechercher un exercice" />
        </div>
        <Select value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle | "")} aria-label="Filtrer par muscle">
          <option value="">Tous les muscles</option>
          {(Object.keys(MUSCLE_LABEL) as Muscle[]).map((m) => <option key={m} value={m}>{MUSCLE_LABEL[m]}</option>)}
        </Select>
        <Select value={equip} onChange={(e) => setEquip(e.target.value as Equipment | "")} aria-label="Filtrer par matériel">
          <option value="">Tout le matériel</option>
          {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((m) => <option key={m} value={m}>{EQUIPMENT_LABEL[m]}</option>)}
        </Select>
      </div>
      <p className="mb-3 text-xs text-muted">{list.length} exercice(s)</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((e) => (
          <button key={e.id} type="button" onClick={() => setOpen(e)} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-left transition hover:border-border-strong">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-3 text-accent"><Dumbbell className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{e.name}</span>
              <span className="block truncate text-[11px] text-muted">{e.primary.map((m) => MUSCLE_LABEL[m]).join(", ")} · {e.equipment.map((x) => EQUIPMENT_LABEL[x]).join(", ")}</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-subtle" />
          </button>
        ))}
      </div>
      <ExerciseDetail exercise={open} onClose={() => setOpen(null)} />
    </div>
  );
}
