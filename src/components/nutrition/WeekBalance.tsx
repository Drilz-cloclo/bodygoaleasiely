"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, Info, Scale } from "lucide-react";
import { Badge, Card, CardDescription, CardTitle, buttonVariants, useToast } from "@/components/ui";
import { MACRO_COLORS } from "@/components/plan/MacroBar";
import { GroupCard, mealForNow } from "@/components/nutrition/FoodGuide";
import { useApp } from "@/components/providers/AppProvider";
import { balanceDayGuide, calorieBounds, dailyFoodGuide, nextSession, onceExtraKcalByDay, portionsEaten, weekBalance, type BalanceDay, type DayType, type WeekBalance } from "@/lib/engine";
import { DAY_LABEL, DAY_SHORT } from "@/lib/labels";
import { cn, fmt } from "@/lib/utils";

const STATUS_LABEL: Record<BalanceDay["status"], string> = {
  logged: "",
  incomplete: "incomplet",
  empty: "non noté",
  today: "aujourd'hui",
  upcoming: "à venir",
};

/** Calcul partagé par l'onglet et la carte du dimanche. */
export function useWeekBalance(now: Date) {
  const { data, content, cfg, foodsById } = useApp();
  const plan = data.plan!;
  const q = data.questionnaire!;
  return useMemo(() => {
    const minKcal = calorieBounds(q, plan, cfg).min;
    const next = nextSession(plan.training, data.workouts, now);
    const dayType: DayType = next.today || next.doneToday ? "training" : "rest";
    const base = dailyFoodGuide(plan.nutrition, q, content.foods, { dayType, trainingDaysPerWeek: plan.training.daysPerWeek, minKcal });
    const per = (k: string) => base.groups.find((g) => g.group === k)?.portions ?? 0;
    const extraKcal = onceExtraKcalByDay(q, cfg, now);
    const b = weekBalance(plan.nutrition, q, data.foodLogs, foodsById, { now, minKcal, vegPerDay: per("veg"), fruitPerDay: per("fruit"), extraKcal });
    const guide = balanceDayGuide(b, plan.nutrition, q, content.foods, dayType);
    return { b, guide, dayType };
  }, [q, plan, cfg, data.workouts, data.foodLogs, content.foods, foodsById, now]);
}

function signed(n: number, unit: string) {
  const r = Math.round(n);
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${fmt.int(Math.abs(r))} ${unit}`;
}

/** Bandeau des 7 jours : calories notées par jour face à la cible (une seule série, ligne de cible). */
function WeekStripChart({ b }: { b: WeekBalance }) {
  const max = Math.max(b.daily.kcal * 1.35, ...b.days.map((d) => d.totals.kcal));
  const targetPct = (b.daily.kcal / max) * 100;
  return (
    <div>
      <div className="relative grid h-32 grid-cols-7 items-end gap-2 border-b border-border">
        <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-subtle/60" style={{ bottom: `${targetPct}%` }} aria-hidden="true">
          <span className="absolute -top-4 right-0 text-[10px] text-subtle">cible {fmt.int(b.daily.kcal)}</span>
        </div>
        {b.days.map((d) => {
          const h = d.totals.kcal ? Math.max(3, (d.totals.kcal / max) * 100) : 0;
          const tip = `${DAY_LABEL[d.weekday]} : ${d.totals.kcal ? `${fmt.int(d.totals.kcal)} kcal, ${d.totals.protein} g de protéines` : "rien de noté"}${STATUS_LABEL[d.status] ? ` (${STATUS_LABEL[d.status]})` : ""}`;
          return (
            <div key={d.date} className="group relative flex h-full items-end justify-center" title={tip} aria-label={tip} role="img">
              {/* zone de survol plus large que la barre */}
              <div className="absolute inset-0 rounded-md transition group-hover:bg-surface-2/60" />
              <div
                className={cn(
                  "relative w-full max-w-[28px] rounded-t-[4px]",
                  d.status === "logged" && "bg-accent",
                  d.status === "today" && "bg-accent/45",
                  d.status === "incomplete" && "bg-surface-3",
                )}
                style={{ height: `${h}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-2 text-center">
        {b.days.map((d) => (
          <div key={d.date} className={cn("rounded-md py-0.5", d.status === "today" && "bg-accent/10")}>
            <p className={cn("text-[11px] font-semibold", d.status === "today" ? "text-accent" : "text-fg")}>{DAY_SHORT[d.weekday]}</p>
            <p className="text-[10px] tabular-nums text-muted">
              {d.status === "logged" || (d.status === "today" && d.totals.kcal) ? (
                fmt.int(d.totals.kcal)
              ) : d.status === "today" ? (
                <>
                  <span className="sm:hidden">auj.</span>
                  <span className="hidden sm:inline">aujourd&apos;hui</span>
                </>
              ) : (
                STATUS_LABEL[d.status]
              )}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WeekBalanceView() {
  const { data, foodsById, addFoodLog } = useApp();
  const toast = useToast();
  const now = useMemo(() => new Date(), []);
  const { b, guide, dayType } = useWeekBalance(now);
  const todayLogs = useMemo(() => data.foodLogs.filter((l) => l.date === b.today), [data.foodLogs, b.today]);
  const eaten = useMemo(() => portionsEaten(todayLogs, foodsById), [todayLogs, foodsById]);
  const [filter] = useState("");
  const sunday = b.remainingDays === 1;
  const enough = b.status !== "not_enough_data";
  const pastLabel = sunday ? "Du lundi au samedi" : b.countedDays ? "Jours déjà passés" : "Cette semaine";

  async function onAdd(foodId: string, grams: number, name: string) {
    await addFoodLog({ date: b.today, meal: mealForNow(), foodId, grams });
    toast(`${grams} g de ${name.toLowerCase()} ajoutés au journal`);
  }

  const r = b.recommended;
  const rows = [
    { k: "Calories", v: b.todayEaten.kcal, t: r.kcal, d: r.kcal - b.daily.kcal, u: "kcal", c: "var(--color-accent)" },
    { k: "Protéines", v: b.todayEaten.protein, t: r.protein, d: r.protein - b.daily.protein, u: "g", c: MACRO_COLORS.protein },
    { k: "Glucides", v: b.todayEaten.carbs, t: r.carbs, d: r.carbs - b.daily.carbs, u: "g", c: MACRO_COLORS.carbs },
    { k: "Lipides", v: b.todayEaten.fat, t: r.fat, d: r.fat - b.daily.fat, u: "g", c: MACRO_COLORS.fat },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-accent" /> Équilibre de la semaine
            </CardTitle>
            <CardDescription>
              Du lundi {fmt.date(b.weekStart, { day: "numeric", month: "long" })} au dimanche. Le bilan s&apos;appuie sur ton journal : plus il est complet, plus le conseil est juste.
            </CardDescription>
          </div>
          {enough && (
            <Badge tone={b.status === "on_track" ? "success" : "accent"}>
              {b.status === "on_track" ? "Semaine équilibrée" : b.status === "under" ? "En dessous de la cible" : "Au-dessus de la cible"}
            </Badge>
          )}
        </div>
        <div className="mt-5">
          <WeekStripChart b={b} />
        </div>
        {enough && (
          <dl className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { k: `${pastLabel} (${b.countedDays} j comptés)`, v: `${fmt.int(b.consumed.kcal)} kcal`, h: `cible ${fmt.int(b.target.kcal)} kcal` },
              { k: "Écart calories", v: signed(-b.gap.kcal, "kcal"), h: b.gap.kcal > 0 ? "en dessous de la cible" : b.gap.kcal < 0 ? "au-dessus de la cible" : "pile sur la cible" },
              { k: "Écart protéines", v: signed(-b.gap.protein, "g"), h: `cible ${fmt.int(b.target.protein)} g` },
              { k: "Légumes", v: `${b.vegFruit.vegEaten.toLocaleString("fr-FR")} / ${b.vegFruit.vegTarget} portions`, h: `fruits ${b.vegFruit.fruitEaten.toLocaleString("fr-FR")} / ${b.vegFruit.fruitTarget}` },
            ].map((s) => (
              <div key={s.k} className="rounded-xl bg-surface-2 p-3">
                <dt className="text-[11px] text-muted">{s.k}</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums">{s.v}</dd>
                <dd className="text-[11px] text-subtle">{s.h}</dd>
              </div>
            ))}
          </dl>
        )}
        {b.messages.length > 0 && (
          <ul className="mt-4 space-y-1.5 text-xs text-muted">
            {b.messages.map((m) => (
              <li key={m} className="flex gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan" /> {m}
              </li>
            ))}
          </ul>
        )}
        {!enough && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/app/nutrition?tab=journal" className={buttonVariants({ size: "sm" })}>
              Remplir mon journal
            </Link>
            <Link href="/app/nutrition?tab=list" className={buttonVariants({ size: "sm", variant: "outline" })}>
              Voir ma liste du jour
            </Link>
          </div>
        )}
      </Card>

      {enough && (
        <>
          <Card className="border-accent/30 bg-accent/[0.04]">
            <CardTitle className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-accent" />
              {sunday ? "Dimanche : ta journée d'équilibre" : `Ta journée d'équilibre (${b.remainingDays} jours restants, aujourd'hui compris)`}
            </CardTitle>
            <CardDescription>
              {sunday
                ? "Voici quoi manger aujourd'hui pour boucler la semaine au plus près de ta cible."
                : `Vise cette journée-type chaque jour jusqu'à dimanche ; le conseil se met à jour à chaque repas noté.`}
            </CardDescription>
            <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
              {rows.map((m) => (
                <div key={m.k}>
                  <p className="text-[11px] text-muted">{m.k}</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">
                    {fmt.int(m.t)} <span className="text-xs font-normal text-muted">{m.u}</span>
                  </p>
                  <p className={cn("text-[11px] tabular-nums", Math.abs(m.d) < 1 ? "text-subtle" : "text-fg")}>
                    {Math.abs(m.d) < 1 ? "comme d'habitude" : `${signed(m.d, m.u)} vs d'habitude`}
                  </p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-label={`${fmt.int(m.v)} ${m.u} mangés sur ${fmt.int(m.t)}`}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, m.t ? (m.v / m.t) * 100 : 0)}%`, background: m.c }} />
                  </div>
                  <p className="mt-1 text-[10px] text-subtle tabular-nums">déjà {fmt.int(m.v)} aujourd&apos;hui</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {guide.groups.map((g) => (
                <Badge key={g.group} tone={eaten[g.group] >= g.portions ? "success" : "neutral"}>
                  {g.label} {eaten[g.group].toLocaleString("fr-FR")}/{g.portions.toLocaleString("fr-FR")}
                </Badge>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-subtle">
              Journée {dayType === "training" ? "d'entraînement" : "de repos"} · touche + sur un aliment pour l&apos;ajouter à ton journal. Estimations : la régularité sur plusieurs semaines compte plus qu&apos;une journée parfaite.
            </p>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {guide.groups.map((g) => (
              <GroupCard key={g.group} g={g} eaten={eaten[g.group]} filter={filter} onAdd={onAdd} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Carte de l'accueil, le dimanche : la journée d'équilibre en un coup d'œil. */
export function WeekBalanceSundayCard() {
  const now = useMemo(() => new Date(), []);
  const { b } = useWeekBalance(now);
  if (b.remainingDays !== 1 || b.status === "not_enough_data") return null;
  const d = b.recommended.kcal - b.daily.kcal;
  return (
    <Card className="flex flex-wrap items-center gap-4 border-accent/30 bg-accent/[0.05] p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
        <Scale className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">C&apos;est dimanche : ta journée d&apos;équilibre est prête</p>
        <p className="text-xs text-muted">
          {b.status === "on_track"
            ? "Ta semaine est équilibrée : journée habituelle."
            : `${fmt.int(b.recommended.kcal)} kcal (${signed(d, "kcal")}) et ${b.recommended.protein} g de protéines pour boucler ta semaine.`}
        </p>
      </div>
      <Link href="/app/nutrition?tab=balance" className={buttonVariants({ size: "sm" })}>
        Voir quoi manger
      </Link>
    </Card>
  );
}
