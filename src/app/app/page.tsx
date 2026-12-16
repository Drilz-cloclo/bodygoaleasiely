"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, Check, Dumbbell, Flame, Footprints, Moon, Plus, RefreshCcw, Scale, Sparkles, Trophy, UtensilsCrossed } from "lucide-react";
import { Badge, Button, buttonVariants, Card, CardDescription, CardTitle, EmptyState, Progress, useToast } from "@/components/ui";
import { PageHeader } from "@/components/app/AppShell";
import { FeatureGate } from "@/components/app/FeatureGate";
import { GuideInvite } from "@/components/guide/GuideInvite";
import { WeekBalanceSundayCard } from "@/components/nutrition/WeekBalance";
import { WeightChart } from "@/components/charts/WeightChart";
import { CheckInDialog } from "@/components/progress/CheckInDialog";
import { MACRO_COLORS } from "@/components/plan/MacroBar";
import { useApp } from "@/components/providers/AppProvider";
import {
  adherence,
  dailyGoals,
  foodLogTotals,
  levelFromXp,
  computeXp,
  motivationInsight,
  nextSession,
  recurringTarget,
  personalizedMessage,
  personalRecords,
  recalibrate,
  streak,
  weightSeries,
  weightTrendPerWeek,
} from "@/lib/engine";
import { PHASE_LABEL } from "@/lib/labels";
import type { Recommendation } from "@/lib/types";
import { cn, fmt, todayISO, uid } from "@/lib/utils";

export default function DashboardPage() {
  const app = useApp();
  const { data, cfg, foodsById, content } = app;
  const toast = useToast();
  const plan = data.plan!;
  const q = data.questionnaire!;
  const [checkIn, setCheckIn] = useState<null | "weight" | "steps" | "sleep">(null);
  const now = useMemo(() => new Date(), []);
  const today = todayISO(now);
  const activity = useMemo(() => ({ progress: data.progress, workouts: data.workouts, foodLogs: data.foodLogs }), [data.progress, data.workouts, data.foodLogs]);

  const series = useMemo(() => weightSeries(data.progress), [data.progress]);
  const trend = useMemo(() => weightTrendPerWeek(data.progress, 21, now), [data.progress, now]);
  const todayTotals = useMemo(() => foodLogTotals(data.foodLogs.filter((f) => f.date === today), foodsById), [data.foodLogs, today, foodsById]);
  const adh = useMemo(() => adherence(plan, data.progress, data.workouts, data.foodLogs, now), [plan, data, now]);
  const goals = useMemo(() => dailyGoals(activity, plan, foodsById, now), [activity, plan, foodsById, now]);
  const st = useMemo(() => streak(activity, now), [activity, now]);
  const lvl = levelFromXp(computeXp(activity, plan));
  const prs = useMemo(() => personalRecords(data.workouts).slice(0, 3), [data.workouts]);
  const insight = useMemo(() => motivationInsight(activity, plan, q, now), [activity, plan, q, now]);
  const recal = useMemo(() => recalibrate(q, plan, plan.nutrition.calories, data.progress, data.foodLogs, foodsById, cfg, now), [q, plan, data.progress, data.foodLogs, foodsById, cfg, now]);
  const exById = useMemo(() => new Map(content.exercises.map((e) => [e.id, e])), [content.exercises]);

  const next = useMemo(() => nextSession(plan.training, data.workouts, now), [plan.training, data.workouts, now]);
  const todayProg = data.progress.find((p) => p.date === today);
  const last7 = data.progress.filter((p) => p.sleepHours && daysAgo(p.date, now) < 7);
  const avgSleep = last7.length ? last7.reduce((s, p) => s + (p.sleepHours ?? 0), 0) / last7.length : null;
  const latest = series.at(-1);

  const dismissedKey = `recal-${recal.recommendedCalories}`;
  const alreadyHandled = data.recommendations.some((r) => r.kind === "calories" && r.payload?.calories === recal.recommendedCalories && r.status !== "pending");

  async function applyRecal() {
    const rec: Recommendation = { id: uid(), date: today, kind: "calories", title: "Recalibrage des calories", body: recal.reason, status: "pending", payload: { calories: recal.recommendedCalories } };
    await app.applyCalories(recal.recommendedCalories, rec);
    toast(`Calories ajustées à ${fmt.int(recal.recommendedCalories)} kcal, menus recalculés`);
  }
  async function dismissRecal() {
    await app.saveRecommendation({ id: dismissedKey, date: today, kind: "calories", title: "Recalibrage ignoré", body: recal.reason, status: "dismissed", payload: { calories: recal.recommendedCalories } });
  }
  async function applyProposal(id: string) {
    if (id === "fewer_days") await app.updateQuestionnaire({ ...q, daysPerWeek: Math.max(2, q.daysPerWeek - 1) as typeof q.daysPerWeek });
    else if (id === "shorter") await app.updateQuestionnaire({ ...q, sessionMinutes: 30 });
    else if (id === "fewer_steps") await app.patchPlan({ stepsTarget: Math.max(5000, plan.stepsTarget - 2000) });
    await app.addMotivation("goal_adjusted", id);
    toast("Objectif ajusté. On repart sur une base plus confortable.");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={personalizedMessage(q, q.coachTone, now.getHours()).split(/[.!]/)[0]}
        subtitle={
          <>
            {fmt.date(today, { weekday: "long", day: "numeric", month: "long" })} · Phase : <span className="text-fg">{PHASE_LABEL[plan.nutrition.phase]}</span>
          </>
        }
        actions={
          <Button data-tour="checkin" onClick={() => setCheckIn("weight")}>
            <Plus /> Point du jour
          </Button>
        }
      />
      <GuideInvite />
      <WeekBalanceSundayCard />

      {insight.struggling && (
        <Card className="border-violet/30 bg-violet/[0.06]">
          <CardTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-violet" /> On ajuste ensemble ?</CardTitle>
          <p className="mt-2 text-sm text-muted">{insight.message}</p>
          <div className="mt-4 grid gap-2 md:grid-cols-3">
            {insight.proposals.map((p) => (
              <button key={p.id} type="button" onClick={() => applyProposal(p.id)} className="rounded-xl border border-border bg-surface-2 p-3 text-left transition hover:border-violet/50">
                <p className="text-sm font-semibold">{p.label}</p>
                <p className="mt-0.5 text-xs text-muted">{p.detail}</p>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* KPI */}
      <div data-tour="dash-kpis" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<Scale />} label="Poids (moy. 7 j)" value={latest ? fmt.kg(latest.avg7) : "—"} hint={trend && trend.points >= 4 ? `${trend.slopeKgPerWeek > 0 ? "+" : ""}${trend.slopeKgPerWeek.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg/sem.` : "Pèse-toi 3-4 fois par semaine"} onClick={() => setCheckIn("weight")} />
        <Kpi icon={<Flame />} label="Calories du jour" value={`${fmt.int(todayTotals.kcal)}`} unit={`/ ${fmt.int(plan.nutrition.calories)}`} progress={todayTotals.kcal / plan.nutrition.calories} href="/app/nutrition?tab=journal" />
        <Kpi icon={<Footprints />} label="Pas aujourd'hui" value={todayProg?.steps ? fmt.int(todayProg.steps) : "—"} unit={`/ ${fmt.int(plan.stepsTarget)}`} progress={(todayProg?.steps ?? 0) / plan.stepsTarget} onClick={() => setCheckIn("steps")} />
        <Kpi icon={<Dumbbell />} label="Séances (7 j)" value={`${adh.workoutsDone}`} unit={`/ ${recurringTarget(plan.training)}`} progress={adh.workoutsDone / recurringTarget(plan.training)} href="/app/training" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        {/* Poids */}
        <Card data-tour="dash-weight">
          <div className="flex items-start justify-between">
            <div>
              <CardTitle>Évolution du poids</CardTitle>
              <CardDescription>La moyenne sur 7 jours compte plus que la pesée du jour.</CardDescription>
            </div>
            <Link href="/app/progress" className={buttonVariants({ variant: "ghost", size: "sm" })}>Détails <ArrowRight /></Link>
          </div>
          <div className="mt-4">
            {series.length >= 2 ? (
              <WeightChart series={series.slice(-60)} />
            ) : (
              <EmptyState icon={<Scale />} title="Pas encore assez de pesées" text="Deux pesées suffisent pour afficher la courbe. Les fluctuations quotidiennes sont normales et ne sont jamais pénalisées." action={<Button size="sm" onClick={() => setCheckIn("weight")}>Ajouter une pesée</Button>} />
            )}
          </div>
        </Card>

        {/* Objectifs du jour */}
        <Card data-tour="dash-goals">
          <div className="flex items-center justify-between">
            <CardTitle>Objectifs du jour</CardTitle>
            <Badge tone="accent"><Flame className="h-3 w-3" /> {st.days} j</Badge>
          </div>
          <ul className="mt-4 space-y-2">
            {goals.map((g) => (
              <li key={g.id}>
                <GoalRow done={g.done} label={g.label} detail={g.detail} href={g.id === "workout" ? (next.day ? `/app/training/session/${next.day.id}` : "/app/training") : g.id === "protein" ? "/app/nutrition?tab=journal" : undefined} onClick={g.id === "weigh" ? () => setCheckIn("weight") : g.id === "steps" ? () => setCheckIn("steps") : undefined} />
              </li>
            ))}
          </ul>
          <div className="mt-5 rounded-xl bg-surface-2 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Niveau {lvl.level}</span>
              <span className="text-muted">{lvl.xpInLevel} / {lvl.xpForNext} XP</span>
            </div>
            <Progress value={lvl.progress * 100} className="mt-2 h-1.5" barClassName="bg-violet" />
          </div>
          <Link href="/app/goals" className="mt-3 inline-flex items-center gap-1 text-xs text-muted hover:text-fg">Défis et badges <ArrowRight className="h-3 w-3" /></Link>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Prochaine séance */}
        <Card data-tour="dash-session" className={cn(next.today && "border-accent/30")}>
          <CardTitle className="flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-accent" /> {next.mode === "flexible" ? "Prochaine séance" : next.day && (next.today || next.doneToday) ? "Séance du jour" : "Prochaine séance"}
          </CardTitle>
          {next.day && (next.mode === "flexible" || next.today || next.doneToday) ? (
            <>
              <div className="mt-3 flex items-center gap-2">
                <p className="text-lg font-semibold">{next.day.name}</p>
                <Badge tone={next.doneToday ? "success" : "accent"}>{next.when}</Badge>
              </div>
              <p className="text-xs text-muted">{next.day.focus} · ≈ {next.day.estimatedMinutes} min</p>
              <ul className="mt-3 space-y-1 text-xs text-muted">
                {next.day.exercises.slice(0, 4).map((p) => <li key={p.slotId}>• {exById.get(p.exerciseId)?.name}</li>)}
              </ul>
              {next.mode === "flexible" && <p className="mt-2 text-[11px] text-subtle">{next.hint}</p>}
              {next.doneToday && next.mode === "fixed" ? (
                <Badge tone="success" className="mt-4"><Check className="h-3 w-3" /> Séance enregistrée</Badge>
              ) : next.doneToday ? null : (
                <Link href={`/app/training/session/${next.day.id}`} className={cn(buttonVariants({ size: "sm" }), "mt-4")}>Commencer <ArrowRight /></Link>
              )}
            </>
          ) : (
            <>
              <p className="mt-3 text-sm text-muted">Jour de repos. La récupération fait partie du programme : marche, mobilité, sommeil.</p>
              {next.day && <p className="mt-2 text-xs text-muted">Prochaine : <span className="text-fg">{next.day.name}</span> · {next.when.toLowerCase()}</p>}
              <Link href="/app/training" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4")}>Voir ou changer mes jours</Link>
            </>
          )}
        </Card>

        {/* Macros du jour */}
        <Card data-tour="dash-macros">
          <CardTitle className="flex items-center gap-2"><UtensilsCrossed className="h-4 w-4 text-accent" /> Macros du jour</CardTitle>
          <div className="mt-4 space-y-3">
            {[
              { k: "Protéines", v: todayTotals.protein, t: plan.nutrition.proteinG, c: MACRO_COLORS.protein },
              { k: "Glucides", v: todayTotals.carbs, t: plan.nutrition.carbsG, c: MACRO_COLORS.carbs },
              { k: "Lipides", v: todayTotals.fat, t: plan.nutrition.fatG, c: MACRO_COLORS.fat },
            ].map((m) => (
              <div key={m.k}>
                <div className="flex justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-muted"><span className="h-2 w-2 rounded-full" style={{ background: m.c }} />{m.k}</span>
                  <span className="tabular-nums">{Math.round(m.v)} / {m.t} g</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, (m.v / m.t) * 100)}%`, background: m.c }} />
                </div>
              </div>
            ))}
          </div>
          <Link href="/app/nutrition" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-5")}>Ma liste du jour</Link>
        </Card>

        {/* Récupération & régularité */}
        <Card data-tour="dash-regularity">
          <CardTitle className="flex items-center gap-2"><Activity className="h-4 w-4 text-accent" /> Régularité et récupération</CardTitle>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="text-[11px] text-muted">Adhérence 7 j</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums">{data.workouts.length || data.progress.length || data.foodLogs.length ? `${adh.score} %` : "—"}</p>
            </div>
            <button type="button" onClick={() => setCheckIn("sleep")} className="rounded-xl bg-surface-2 p-3 text-left">
              <p className="flex items-center gap-1 text-[11px] text-muted"><Moon className="h-3 w-3" /> Sommeil moyen</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums">{avgSleep ? `${avgSleep.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} h` : "—"}</p>
            </button>
          </div>
          <p className="mt-3 text-[11px] text-subtle">L&apos;adhérence ne compte que ce que tu suis : ne pas tenir de journal alimentaire ne te pénalise pas.</p>
          <div className="mt-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold"><Trophy className="h-3.5 w-3.5 text-amber" /> Records récents</p>
            {prs.length ? (
              <ul className="mt-2 space-y-1 text-xs text-muted">
                {prs.map((r) => <li key={r.exerciseId} className="flex justify-between gap-2"><span className="truncate">{exById.get(r.exerciseId)?.name ?? r.exerciseId}</span><span className="shrink-0 tabular-nums text-fg">{r.bestWeight > 0 ? `${r.bestWeight} kg × ${r.bestReps}` : `${r.bestReps} répétitions`}</span></li>)}
              </ul>
            ) : <p className="mt-1 text-xs text-subtle">Tes records apparaîtront après tes premières séances.</p>}
          </div>
        </Card>
      </div>

      {/* Recalibrage */}
      <div data-tour="dash-recal">
      <FeatureGate feature="auto_adaptation" title="Recalibrage automatique des calories" compact>
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2"><RefreshCcw className="h-4 w-4 text-cyan" /> Recalibrage des calories</CardTitle>
              <CardDescription>Basé sur la tendance de ton poids{recal.observedTdee ? " et ton journal alimentaire" : ""}.</CardDescription>
            </div>
            <Badge tone={recal.status === "adjust" ? "amber" : recal.status === "on_track" ? "success" : "neutral"}>
              {recal.status === "adjust" ? "Ajustement proposé" : recal.status === "on_track" ? "Sur la bonne voie" : "Données insuffisantes"}
            </Badge>
          </div>
          <p className="mt-3 text-sm text-muted">{recal.reason}</p>
          {recal.details.length > 0 && <ul className="mt-2 space-y-0.5 text-[11px] text-subtle">{recal.details.map((d) => <li key={d}>• {d}</li>)}</ul>}
          {recal.status === "adjust" && !alreadyHandled && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <p className="text-sm">
                {fmt.int(recal.currentCalories)} → <span className="font-semibold text-accent">{fmt.int(recal.recommendedCalories)} kcal</span>
                <span className="ml-1 text-xs text-muted">({recal.deltaKcal > 0 ? "+" : ""}{recal.deltaKcal} kcal)</span>
              </p>
              <Button size="sm" onClick={applyRecal}>Appliquer</Button>
              <Button size="sm" variant="ghost" onClick={dismissRecal}>Garder mes calories</Button>
            </div>
          )}
          {recal.suggestion && recal.status === "adjust" && <p className="mt-2 text-xs text-muted">{recal.suggestion}</p>}
        </Card>
      </FeatureGate>
      </div>

      <CheckInDialog open={checkIn !== null} onClose={() => setCheckIn(null)} focus={checkIn ?? undefined} />
    </div>
  );
}

function daysAgo(date: string, now: Date) {
  return Math.round((now.getTime() - new Date(date + "T12:00:00").getTime()) / 86400000);
}

function Kpi({ icon, label, value, unit, hint, progress, href, onClick }: { icon: React.ReactNode; label: string; value: string; unit?: string; hint?: string; progress?: number; href?: string; onClick?: () => void }) {
  const body = (
    <>
      <div className="flex items-center gap-2 text-[11px] text-muted [&_svg]:h-3.5 [&_svg]:w-3.5">{icon} {label}</div>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">
        {value}
        {unit && <span className="ml-1 text-xs font-normal text-muted">{unit}</span>}
      </p>
      {progress !== undefined && <Progress value={progress * 100} className="mt-2 h-1" />}
      {hint && <p className="mt-1.5 text-[11px] text-subtle">{hint}</p>}
    </>
  );
  const cls = "block rounded-2xl border border-border bg-surface p-4 text-left transition hover:border-border-strong";
  if (href) return <Link href={href} className={cls}>{body}</Link>;
  return <button type="button" onClick={onClick} className={cls}>{body}</button>;
}

function GoalRow({ done, label, detail, href, onClick }: { done: boolean; label: string; detail?: string; href?: string; onClick?: () => void }) {
  const inner = (
    <div className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5 transition", done ? "border-success/30 bg-success/[0.06]" : "border-border bg-surface-2 hover:border-border-strong")}>
      <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", done ? "border-success bg-success text-bg" : "border-border-strong")}>{done && <Check className="h-3 w-3" strokeWidth={3} />}</span>
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm", done && "text-muted line-through decoration-success/60")}>{label}</p>
        {detail && <p className="text-[11px] text-subtle">{detail}</p>}
      </div>
      {!done && (href || onClick) && <ArrowRight className="h-3.5 w-3.5 text-subtle" />}
    </div>
  );
  if (href) return <Link href={href}>{inner}</Link>;
  if (onClick) return <button type="button" className="w-full text-left" onClick={onClick}>{inner}</button>;
  return inner;
}
