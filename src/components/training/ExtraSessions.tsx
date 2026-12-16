"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarPlus, Check, Dumbbell, Flame, HeartPulse, Loader2, Play, Plus, Target, Trash2 } from "lucide-react";
import { Badge, Button, buttonVariants, Card, CardDescription, CardTitle, Chip, Dialog, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import {
  CARDIO_FR,
  extraSessionKcal,
  GROUP_MUSCLES,
  INTENSITY_FR,
  MUSCLE_GROUP_FR,
  MUSCLE_GROUPS,
  nextSession,
  normalizeDays,
  rebuildPlan,
  weekMondayISO,
  weeklyTarget,
  WEEKDAY_LONG,
} from "@/lib/engine";
import type { CardioIntensity, CardioType, ExtraSession, GeneratedPlan, MuscleGroup, Questionnaire } from "@/lib/types";
import { cn, fmt } from "@/lib/utils";

type Kind = "strength" | "booster" | "cardio";
type When = "weekly" | "once";
type Minutes = ExtraSession["minutes"];

const DAY_SHORT = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const CARDIO_TYPES: CardioType[] = ["walk", "run", "bike", "swim", "rowing", "elliptical", "hiit", "sport"];
const INTENSITIES: CardioIntensity[] = ["light", "moderate", "hard"];
const KIND_INFO: Record<Kind, { title: string; text: string; icon: React.ReactNode }> = {
  strength: { title: "Muscu en plus", text: "Une séance complète de plus.", icon: <Dumbbell className="h-5 w-5" /> },
  booster: { title: "Rappel ciblé", text: "Courte séance sur 1 à 3 groupes.", icon: <Target className="h-5 w-5" /> },
  cardio: { title: "Cardio", text: "Course, vélo, natation, sport…", icon: <HeartPulse className="h-5 w-5" /> },
};

const newId = () => Math.random().toString(36).slice(2, 8);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Libellé lisible d'une séance en plus. */
export function extraLabel(e: ExtraSession): string {
  if (e.kind === "cardio") return `Cardio : ${CARDIO_FR[e.cardio ?? "walk"]} · ${e.minutes} min · ${INTENSITY_FR[e.intensity ?? "moderate"]}`;
  if (e.kind === "full") return `Full body · ${e.minutes} min`;
  return `Rappel ${e.focus?.length ? e.focus.map((g) => MUSCLE_GROUP_FR[g]).join(", ") : "points faibles"} · ${e.minutes} min`;
}

function weeksLabel(w: [number, number]) {
  return w[0] === w[1] ? `${w[0]} sem.` : `${w[0]}–${w[1]} sem.`;
}

/** Séries hebdomadaires sur les muscles d'une liste de groupes. */
function setsOn(plan: GeneratedPlan, groups: MuscleGroup[]) {
  const muscles = new Set(groups.flatMap((g) => GROUP_MUSCLES[g]));
  return Object.entries(plan.training.weeklyVolume).reduce((n, [m, v]) => (muscles.has(m as never) ? n + (v ?? 0) : n), 0);
}

/** Ajoute un jour d'entraînement en planning fixe : le jour choisi s'il est libre, sinon celui qui espace le mieux les séances. */
function addTrainingDay(days: number[], wanted?: number): number[] {
  if (wanted !== undefined && !days.includes(wanted)) return normalizeDays([...days, wanted]);
  let best = -1;
  let bestGap = -1;
  for (let d = 0; d < 7; d++) {
    if (days.includes(d)) continue;
    const gap = Math.min(...days.map((x) => Math.min(Math.abs(x - d), 7 - Math.abs(x - d))), 7);
    if (gap > bestGap) [best, bestGap] = [d, gap];
  }
  return best >= 0 ? normalizeDays([...days, best]) : days;
}

export function ExtraSessionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, content, cfg, updateQuestionnaire } = useApp();
  const toast = useToast();
  const q = data.questionnaire!;
  const plan = data.plan!;
  const now = useMemo(() => new Date(), []);
  const todayIdx = (now.getDay() + 6) % 7;
  const [kind, setKind] = useState<Kind>("cardio");
  const [when, setWhen] = useState<When>("weekly");
  const [minutes, setMinutes] = useState<Minutes>(45);
  const pickKind = (k: Kind) => {
    setKind(k);
    setMinutes(k === "booster" ? 30 : k === "strength" ? 60 : 45);
  };
  const [cardio, setCardio] = useState<CardioType>("run");
  const [intensity, setIntensity] = useState<CardioIntensity>("moderate");
  const [focus, setFocus] = useState<MuscleGroup[]>(() => (q.priorityMuscles?.length ? q.priorityMuscles.slice(0, 2) : ["chest", "back"]));
  const [weekday, setWeekday] = useState<number | undefined>(undefined);
  const [keepCalories, setKeepCalories] = useState(false);
  const [busy, setBusy] = useState(false);

  const maxedDays = kind === "strength" && when === "weekly" && q.daysPerWeek >= 6;
  const minuteChoices: Minutes[] = kind === "booster" ? [20, 30, 45] : kind === "strength" ? [30, 45, 60, 90] : [20, 30, 45, 60, 90];
  const effMinutes: Minutes = minuteChoices.includes(minutes) ? minutes : minuteChoices[Math.min(1, minuteChoices.length - 1)];
  const day = when === "once" ? (weekday ?? todayIdx) : weekday;

  /** Questionnaire après ajout, et séance créée (sauf « muscu en plus chaque semaine », qui ajoute une séance au programme). */
  const draft = useMemo((): { next: Questionnaire; extra?: ExtraSession } | null => {
    if (maxedDays) return null;
    if (kind === "strength" && when === "weekly") {
      const days = q.structure === "structured" && q.trainingDays?.length === q.daysPerWeek ? addTrainingDay(q.trainingDays, weekday) : q.trainingDays;
      return { next: { ...q, daysPerWeek: (q.daysPerWeek + 1) as Questionnaire["daysPerWeek"], trainingDays: days } };
    }
    const extra: ExtraSession = {
      id: newId(),
      kind: kind === "strength" ? "full" : kind,
      minutes: effMinutes,
      ...(kind === "cardio" ? { cardio, intensity } : {}),
      ...(kind === "booster" ? { focus } : {}),
      ...(day !== undefined ? { weekday: day } : {}),
      ...(when === "once" ? { once: weekMondayISO(now) } : {}),
    };
    return { next: { ...q, extraSessions: [...(q.extraSessions ?? []), extra] }, extra };
  }, [kind, when, effMinutes, cardio, intensity, focus, day, weekday, q, now, maxedDays]);

  const kcal = draft?.extra ? extraSessionKcal(draft.extra, q.weightKg, cfg, q.goal) : 0;
  const keepWanted = keepCalories && when === "weekly";

  const preview = useMemo(() => {
    if (!draft) return null;
    try {
      const prev = { plan, calorieOverride: data.calorieOverride, swaps: data.exerciseSwaps };
      const calories = keepWanted ? plan.nutrition.calories : undefined;
      const after = rebuildPlan(prev, draft.next, { models: content.models, exercises: content.exercises }, cfg, { calories, now });
      return after;
    } catch {
      return null;
    }
  }, [draft, plan, data.calorieOverride, data.exerciseSwaps, keepWanted, content.models, content.exercises, cfg, now]);

  if (!open) return null;
  const a = preview?.plan;
  const weeklyKcal = a ? (a.energy.tdee - plan.energy.tdee) * 7 : 0;
  const yearKcal = when === "weekly" ? Math.max(weeklyKcal, kcal) * 52 : kcal;
  const deltaCal = a ? a.nutrition.calories - plan.nutrition.calories : 0;
  const capped = keepWanted && a && a.nutrition.calories !== plan.nutrition.calories;
  const fatLoss = plan.nutrition.phase === "cut";

  async function confirm() {
    if (!draft) return;
    setBusy(true);
    try {
      await updateQuestionnaire(draft.next, { calories: keepWanted ? plan.nutrition.calories : undefined, now });
      toast(when === "once" ? "Séance ajoutée à cette semaine." : "Séance ajoutée chaque semaine : calories, volume et délai recalculés.");
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Impossible d'ajouter la séance.");
    } finally {
      setBusy(false);
    }
  }

  const row = (label: string, before: string, after: string, good?: boolean) => (
    <div className="flex items-center justify-between gap-3 py-1.5 text-xs">
      <span className="text-muted">{label}</span>
      <span className="flex items-center gap-1.5 tabular-nums">
        <span className="text-subtle">{before}</span>
        <ArrowRight className="h-3 w-3 text-subtle" />
        <span className={cn("font-semibold", before !== after && (good === false ? "text-amber" : "text-accent"))}>{after}</span>
      </span>
    </div>
  );

  return (
    <Dialog open={open} onClose={onClose} title="Ajouter une séance" className="sm:max-w-xl">
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-xs font-medium text-muted">Type de séance</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(KIND_INFO) as Kind[]).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => pickKind(k)}
                className={cn("min-w-0 rounded-2xl border p-2.5 text-left transition sm:p-3", kind === k ? "border-accent bg-accent/10" : "border-border bg-surface-2 hover:border-border-strong")}
              >
                <span className={cn("mb-1.5 block", kind === k ? "text-accent" : "text-muted")}>{KIND_INFO[k].icon}</span>
                <span className="block text-[13px] font-semibold leading-tight sm:text-sm">{KIND_INFO[k].title}</span>
                <span className="mt-0.5 block break-words text-[11px] leading-snug text-muted">{KIND_INFO[k].text}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-muted">Fréquence</p>
          <div className="flex flex-wrap gap-2">
            <Chip selected={when === "weekly"} onClick={() => setWhen("weekly")}>Chaque semaine</Chip>
            <Chip selected={when === "once"} onClick={() => setWhen("once")}>Cette semaine seulement</Chip>
          </div>
        </div>

        {kind === "strength" && when === "weekly" ? (
          <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
            {maxedDays
              ? "Tu as déjà 6 séances par semaine : le maximum raisonnable pour récupérer. Choisis plutôt un rappel ciblé court ou du cardio léger."
              : `Ton programme passe de ${q.daysPerWeek} à ${q.daysPerWeek + 1} séances : la répartition des muscles et du volume est recalculée (≈ ${q.sessionMinutes} min par séance).`}
          </p>
        ) : (
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Durée</p>
            <div className="flex flex-wrap gap-2">
              {minuteChoices.map((m) => (
                <Chip key={m} selected={effMinutes === m} onClick={() => setMinutes(m)}>{m} min</Chip>
              ))}
            </div>
          </div>
        )}

        {kind === "cardio" && (
          <>
            <div>
              <p className="mb-2 text-xs font-medium text-muted">Activité</p>
              <div className="flex flex-wrap gap-2">
                {CARDIO_TYPES.map((c) => (
                  <Chip key={c} selected={cardio === c} onClick={() => setCardio(c)}>{cap(CARDIO_FR[c])}</Chip>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium text-muted">Intensité</p>
              <div className="flex flex-wrap gap-2">
                {INTENSITIES.map((i) => (
                  <Chip key={i} selected={intensity === i} onClick={() => setIntensity(i)}>{cap(INTENSITY_FR[i])}</Chip>
                ))}
              </div>
            </div>
          </>
        )}

        {kind === "booster" && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Muscles à rappeler (3 max)</p>
            <div className="flex flex-wrap gap-2">
              {MUSCLE_GROUPS.map((g) => (
                <Chip
                  key={g}
                  selected={focus.includes(g)}
                  onClick={() => setFocus((f) => (f.includes(g) ? (f.length > 1 ? f.filter((x) => x !== g) : f) : f.length >= 3 ? [...f.slice(1), g] : [...f, g]))}
                >
                  {cap(MUSCLE_GROUP_FR[g])}
                </Chip>
              ))}
            </div>
          </div>
        )}

        {!maxedDays && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Jour {when === "weekly" ? "(facultatif)" : ""}</p>
            <div className="flex flex-wrap gap-1.5">
              {when === "weekly" && <Chip selected={weekday === undefined} onClick={() => setWeekday(undefined)}>Quand je peux</Chip>}
              {DAY_SHORT.map((d, i) => (
                <Chip key={d} selected={day === i} onClick={() => setWeekday(i)} className="px-3">{d}</Chip>
              ))}
            </div>
          </div>
        )}

        {when === "weekly" && !maxedDays && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Tes calories</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                { keep: false, title: "Adapter (recommandé)", text: fatLoss ? "Tu manges un peu plus pour couvrir la séance : même rythme, meilleure récupération." : "La séance est couverte par ton alimentation : ta progression reste au même rythme." },
                { keep: true, title: "Garder mes calories", text: fatLoss ? "La dépense en plus creuse le déficit : perte de gras plus rapide, dans les limites de sécurité." : "La dépense en plus réduit ton surplus : prise de muscle plus lente mais plus propre." },
              ].map((o) => (
                <button
                  key={String(o.keep)}
                  type="button"
                  aria-pressed={keepCalories === o.keep}
                  onClick={() => setKeepCalories(o.keep)}
                  className={cn("rounded-2xl border p-3 text-left transition", keepCalories === o.keep ? "border-accent bg-accent/10" : "border-border bg-surface-2 hover:border-border-strong")}
                >
                  <span className="block text-sm font-semibold">{o.title}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted">{o.text}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {a && (
          <div className="rounded-2xl border border-accent/25 bg-accent/[0.05] p-4" aria-live="polite">
            <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold"><Flame className="h-4 w-4 text-accent" /> Ce qui change</p>
            <div className="divide-y divide-border/60">
              {row("Séances cette semaine", String(weeklyTarget(plan.training)), String(weeklyTarget(a.training)))}
              {when === "weekly" ? (
                <>
                  {row("Dépense moyenne / jour", `${fmt.int(plan.energy.tdee)} kcal`, `${fmt.int(a.energy.tdee)} kcal`)}
                  {row("Calories / jour", `${fmt.int(plan.nutrition.calories)}`, `${fmt.int(a.nutrition.calories)}`)}
                  {row("Glucides / jour", `${plan.nutrition.carbsG} g`, `${a.nutrition.carbsG} g`)}
                  {row("Protéines / jour", `${plan.nutrition.proteinG} g`, `${a.nutrition.proteinG} g`)}
                  {row("Délai estimé vers ton objectif", weeksLabel(plan.timeline.totalWeeks), weeksLabel(a.timeline.totalWeeks), a.timeline.totalWeeks[0] + a.timeline.totalWeeks[1] <= plan.timeline.totalWeeks[0] + plan.timeline.totalWeeks[1])}
                </>
              ) : (
                row("Calories en plus cette semaine", "0", `+${fmt.int(kcal)} kcal`)
              )}
              {kind === "booster" && row(`Séries / sem. (${focus.map((g) => MUSCLE_GROUP_FR[g]).join(", ")})`, fmt.int(setsOn(plan, focus)), fmt.int(setsOn(a, focus)))}
            </div>
            {when === "weekly" ? (
              <div className="mt-3 rounded-xl bg-surface-2 px-3 py-2.5 text-xs">
                <p className="font-semibold text-fg">Sur 1 an</p>
                <p className="mt-0.5 text-muted">
                  +52 séances · ≈ {fmt.int(((kind === "strength" ? q.sessionMinutes : effMinutes) * 52) / 60)} h d&apos;entraînement · ≈ {fmt.int(yearKcal)} kcal dépensées
                  {keepWanted && fatLoss ? `, soit l'équivalent énergétique de ≈ ${(yearKcal / 7700).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg de gras` : ""}.
                </p>
                {deltaCal > 0 && !keepWanted && <p className="mt-1 text-muted">Tu pourras manger ≈ {fmt.int(deltaCal)} kcal de plus par jour, surtout en glucides.</p>}
                {capped && <p className="mt-1 text-amber">Calories ajustées pour rester dans les limites de sécurité (déficit de 25 % maximum).</p>}
                <p className="mt-1 text-subtle">Estimations : la dépense réelle varie d&apos;une personne à l&apos;autre, et le plan se recalibre avec tes pesées. Aucun résultat n&apos;est garanti.</p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted">
                La dépense est ajoutée à l&apos;équilibre de la semaine (onglet Nutrition) {day !== undefined ? `pour ${WEEKDAY_LONG[day]}` : ""} : tu pourras manger un peu plus, sans changer tes calories des autres semaines.
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button onClick={confirm} disabled={!draft || !preview || busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Plus />} Ajouter la séance
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Carte « Séances en plus » : liste, état de la semaine, ajout et suppression. */
export function ExtraSessionsCard() {
  const { data, cfg, updateQuestionnaire } = useApp();
  const toast = useToast();
  const q = data.questionnaire!;
  const plan = data.plan!;
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const now = useMemo(() => new Date(), []);
  const next = useMemo(() => nextSession(plan.training, data.workouts, now), [plan.training, data.workouts, now]);
  const list = q.extraSessions ?? [];
  const weekly = list.filter((e) => !e.once).reduce((s, e) => s + extraSessionKcal(e, q.weightKg, cfg, q.goal), 0);

  async function remove(id: string) {
    setRemoving(id);
    try {
      await updateQuestionnaire({ ...q, extraSessions: list.filter((e) => e.id !== id) });
      toast("Séance retirée : calories et programme recalculés.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <Card data-tour="tr-extra">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Séances en plus</CardTitle>
          <CardDescription>
            Cardio, rappel ciblé ou séance complète : ajoute-les chaque semaine ou juste cette semaine. Calories, volume et délai s&apos;adaptent.
          </CardDescription>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <CalendarPlus /> Ajouter une séance
        </Button>
      </div>
      {list.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {list.map((e) => {
            const d = next.extras.find((x) => x.day.extra?.id === e.id);
            return (
              <li key={e.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{extraLabel(e)}</p>
                  <p className="text-[11px] text-muted">
                    {e.once ? "Cette semaine" : "Chaque semaine"}
                    {e.weekday !== undefined ? ` · ${WEEKDAY_LONG[e.weekday]}` : ""} · ≈ {fmt.int(extraSessionKcal(e, q.weightKg, cfg, q.goal))} kcal
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {d?.done ? (
                    <Badge tone="accent"><Check className="h-3 w-3" /> Faite</Badge>
                  ) : d ? (
                    <Link href={`/app/training/session/${d.day.id}`} className={buttonVariants({ size: "sm", variant: "secondary" })}>
                      <Play /> Lancer
                    </Link>
                  ) : null}
                  <Button variant="ghost" size="icon" aria-label={`Retirer ${extraLabel(e)}`} disabled={removing === e.id} onClick={() => remove(e.id)}>
                    {removing === e.id ? <Loader2 className="animate-spin" /> : <Trash2 />}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-border px-3 py-3 text-xs text-muted">
          Aucune séance en plus pour l&apos;instant. Un footing, un match, une séance bras le samedi ? Ajoute-la pour que ton plan en tienne compte.
        </p>
      )}
      {weekly > 0 && <p className="mt-3 text-[11px] text-subtle">Séances récurrentes : ≈ {fmt.int(weekly)} kcal par semaine, déjà comptées dans tes calories.</p>}
      <ExtraSessionDialog key={String(open)} open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}
