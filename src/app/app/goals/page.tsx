"use client";

import { useMemo } from "react";
import { Beef, CalendarCheck, Crown, Dumbbell, Flame, Footprints, Medal, NotebookPen, Scale, Sparkles, Trophy } from "lucide-react";
import { Badge, Card, CardDescription, CardTitle, Progress, useToast } from "@/components/ui";
import { PageHeader } from "@/components/app/AppShell";
import { useApp } from "@/components/providers/AppProvider";
import { useWeeklyScore } from "@/components/leaderboard/sync";
import Link from "next/link";
import { POINTS, leagueFor, badges, computeXp, dailyGoals, levelFromXp, motivationInsight, personalizedMessage, streak, weeklyChallenges } from "@/lib/engine";
import { cn } from "@/lib/utils";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  dumbbell: Dumbbell, flame: Flame, trophy: Trophy, medal: Medal, scale: Scale, notebook: NotebookPen, beef: Beef, footprints: Footprints, calendar: CalendarCheck, crown: Crown,
};

export default function GoalsPage() {
  const app = useApp();
  const { data, foodsById } = app;
  const toast = useToast();
  const plan = data.plan!;
  const q = data.questionnaire!;
  const now = useMemo(() => new Date(), []);
  const a = useMemo(() => ({ progress: data.progress, workouts: data.workouts, foodLogs: data.foodLogs }), [data.progress, data.workouts, data.foodLogs]);
  const xp = computeXp(a, plan);
  const lvl = levelFromXp(xp);
  const st = streak(a, now);
  const goals = dailyGoals(a, plan, foodsById, now);
  const challenges = weeklyChallenges(a, plan, q, foodsById, now);
  const bs = badges(a, plan, foodsById, now);
  const insight = motivationInsight(a, plan, q, now);
  const score = useWeeklyScore();
  const lg = leagueFor(score?.points ?? 0);

  async function applyProposal(id: string) {
    if (id === "fewer_days") await app.updateQuestionnaire({ ...q, daysPerWeek: Math.max(2, q.daysPerWeek - 1) as typeof q.daysPerWeek });
    else if (id === "shorter") await app.updateQuestionnaire({ ...q, sessionMinutes: 30 });
    else if (id === "fewer_steps") await app.patchPlan({ stepsTarget: Math.max(5000, plan.stepsTarget - 2000) });
    await app.addMotivation("goal_adjusted", id);
    toast("Objectif ajusté");
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Objectifs" subtitle={personalizedMessage(q, q.coachTone, now.getHours())} />
      {score && (
        <Link href="/app/leaderboard" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/25 bg-accent/[0.06] px-4 py-3 transition hover:border-accent/50">
          <span className="flex items-center gap-3">
            <Trophy className="h-5 w-5 text-[#f5c542]" />
            <span>
              <span className="block text-sm font-semibold">{score.points} points cette semaine · ligue {lg.league.name} {lg.league.emoji}</span>
              <span className="block text-[11px] text-muted">{lg.next ? `Encore ${lg.toNext} pts pour la ligue ${lg.next.name}. ` : ""}Chaque objectif rempli te fait grimper au classement.</span>
            </span>
          </span>
          <span className="text-xs font-semibold text-accent">Voir le classement →</span>
        </Link>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <Card data-tour="goals-level">
          <p className="text-xs text-muted">Niveau</p>
          <p className="mt-1 text-4xl font-semibold">{lvl.level}</p>
          <Progress value={lvl.progress * 100} className="mt-3 h-2" barClassName="bg-violet" />
          <p className="mt-2 text-[11px] text-muted">{lvl.xpInLevel} / {lvl.xpForNext} XP · {xp} XP au total</p>
          <p className="mt-2 text-[11px] text-subtle">Séance 50 XP · journée de journal 10 · objectif de pas 10 · pesée 5 · point du jour 5</p>
        </Card>
        <Card data-tour="goals-streak">
          <p className="text-xs text-muted">Série de jours actifs</p>
          <p className="mt-1 flex items-baseline gap-2 text-4xl font-semibold">{st.days}<Flame className="h-6 w-6 text-amber" /></p>
          <p className="mt-3 text-[11px] text-muted">Un oubli par semaine ne casse pas ta série (joker{st.jokersUsed ? ` utilisé ${st.jokersUsed} fois` : " disponible"}).</p>
        </Card>
        <Card data-tour="goals-coach" className={cn(insight.struggling && "border-violet/30")}>
          <p className="flex items-center gap-1.5 text-xs text-muted"><Sparkles className="h-3.5 w-3.5 text-violet" /> Message du coach</p>
          <p className="mt-2 text-sm">{insight.message}</p>
          {insight.proposals.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {insight.proposals.map((p) => (
                <button key={p.id} type="button" onClick={() => applyProposal(p.id)} className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-left text-xs hover:border-violet/40">
                  <span className="font-semibold">{p.label}</span> — <span className="text-muted">{p.detail}</span>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card data-tour="goals-today">
          <CardTitle>Aujourd&apos;hui</CardTitle>
          <ul className="mt-3 space-y-2">
            {goals.map((g) => (
              <li key={g.id} className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
                <span className={cn(g.done && "text-muted line-through")}>{g.label}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {g.done ? <Badge tone="success">Fait</Badge> : <Badge>{g.detail ?? "À faire"}</Badge>}
                  <span className={cn("w-12 text-right text-[11px] font-semibold tabular-nums", g.done ? "text-success" : "text-accent")}>+{POINTS.dailyGoal} pts</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card data-tour="goals-challenges">
          <CardTitle>Défis de la semaine</CardTitle>
          <CardDescription>Remis à zéro chaque lundi.</CardDescription>
          <ul className="mt-3 space-y-3">
            {challenges.map((c) => (
              <li key={c.id}>
                <div className="flex justify-between text-sm">
                  <span>{c.title}</span>
                  <span className="tabular-nums text-muted">
                    {Math.min(c.current, c.target)} / {c.target} · <span className={c.current >= c.target ? "text-success" : "text-accent"}>+{POINTS.challenge} pts</span>
                  </span>
                </div>
                <p className="text-[11px] text-subtle">{c.description}</p>
                <Progress value={(c.current / c.target) * 100} className="mt-1.5 h-1.5" barClassName={c.current >= c.target ? "bg-success" : undefined} />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card data-tour="goals-badges">
        <CardTitle>Badges</CardTitle>
        <CardDescription>{bs.filter((b) => b.earned).length} / {bs.length} obtenus</CardDescription>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {bs.map((b) => {
            const Icon = ICONS[b.icon] ?? Medal;
            return (
              <div key={b.id} className={cn("rounded-2xl border p-4 text-center transition", b.earned ? "border-amber/40 bg-amber/[0.06]" : "border-border bg-surface-2 opacity-60")}>
                <span className={cn("mx-auto flex h-11 w-11 items-center justify-center rounded-full", b.earned ? "bg-amber/20 text-amber" : "bg-surface-3 text-subtle")}><Icon className="h-5 w-5" /></span>
                <p className="mt-2 text-sm font-semibold">{b.name}</p>
                <p className="text-[11px] text-muted">{b.description}</p>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
