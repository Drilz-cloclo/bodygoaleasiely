"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChefHat,
  ClipboardList,
  Cloud,
  Download,
  Dumbbell,
  Flame,
  Lock,
  Plus,
  Repeat,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Timer,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { Mannequin } from "@/components/Mannequin";
import { MacroBar } from "@/components/plan/MacroBar";
import { Badge, Button, buttonVariants } from "@/components/ui";
import { PAYWALL_ENABLED, TIER_INFO } from "@/lib/features";
import type { Tier } from "@/lib/types";
import { startTour } from "@/components/tour/tours";
import { cn } from "@/lib/utils";

/** Ouvre le panneau « Ajuster » de l'application (écouté par AdjustPanel). */
export const OPEN_ADJUST_EVENT = "bge:open-adjust";
export const GUIDE_DONE_KEY = "bge.guide.done";

type Mode = "app" | "public";

interface Step {
  id: string;
  kicker: string;
  icon: LucideIcon;
  title: string;
  pitch: string;
  points: string[];
  tiers: { tier: Tier; text: string }[];
  mock: React.ReactNode;
  cta?: { label: string; href?: string; adjust?: boolean };
  seconds: number;
}

const TIER_TONE: Record<Tier, "neutral" | "accent" | "violet"> = { free: "neutral", premium: "accent", elite: "violet" };

/* ───────────── Aperçus d'interface (illustrations, jamais des données réelles) ───────────── */

function MockFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-3xl border border-border bg-surface p-4 shadow-2xl shadow-black/50", className)}>
      <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-accent/10 blur-3xl" />
      <span className="absolute right-3 top-3 rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-subtle">Exemple</span>
      <div className="relative">{children}</div>
    </div>
  );
}

function WelcomeMock() {
  const items = [
    { icon: ClipboardList, t: "Questionnaire", s: "3 min, une question par écran" },
    { icon: Sparkles, t: "Plan sur mesure", s: "Calories, macros, programme" },
    { icon: Dumbbell, t: "Séances & repas", s: "Guidés au jour le jour" },
    { icon: TrendingUp, t: "Ajustements", s: "Le plan suit tes résultats" },
  ];
  return (
    <MockFrame>
      <ol className="space-y-2.5 pt-4">
        {items.map((it, i) => (
          <li key={it.t} className="flex items-center gap-3 rounded-2xl border border-border bg-surface-2 p-3 animate-fade-up" style={{ animationDelay: `${i * 120}ms` }}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <it.icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{it.t}</p>
              <p className="text-[11px] text-muted">{it.s}</p>
            </div>
            <span className="ml-auto text-[10px] font-semibold text-subtle tabular-nums">0{i + 1}</span>
          </li>
        ))}
      </ol>
    </MockFrame>
  );
}

function PlanMock() {
  return (
    <MockFrame>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 pt-3">
        <div className="flex flex-col items-center">
          <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-muted">Actuel</span>
          <Mannequin sex="male" fat={0.55} muscle={0.3} className="h-36" label="Silhouette actuelle (exemple)" />
        </div>
        <ArrowRight className="h-4 w-4 text-accent" />
        <div className="flex flex-col items-center">
          <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-accent">Visé</span>
          <Mannequin sex="male" fat={0.22} muscle={0.7} highlight className="h-36" label="Silhouette visée (exemple)" />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-surface-2 p-2">
          <p className="text-[10px] text-muted">Calories / jour</p>
          <p className="text-lg font-semibold tabular-nums">2 350</p>
        </div>
        <div className="rounded-xl bg-surface-2 p-2">
          <p className="text-[10px] text-muted">Délai prudent</p>
          <p className="text-lg font-semibold">≈ 6 mois</p>
        </div>
      </div>
      <MacroBar proteinG={165} carbsG={260} fatG={70} className="mt-3" />
    </MockFrame>
  );
}

function TrainingMock() {
  const sets = [
    { w: "80 kg", r: 10, done: true },
    { w: "80 kg", r: 9, done: true },
    { w: "82,5 kg", r: 8, done: false },
  ];
  return (
    <MockFrame>
      <div className="pt-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold">Pectoraux & Biceps</p>
            <p className="text-[11px] text-muted">≈ 55 min · séance 2 de la semaine</p>
          </div>
          <div className="relative h-12 w-12" aria-label="Minuteur de repos">
            <svg viewBox="0 0 48 48" className="h-12 w-12 -rotate-90">
              <circle cx="24" cy="24" r="20" className="fill-none stroke-surface-3" strokeWidth="4" />
              <circle cx="24" cy="24" r="20" className="guide-ring fill-none stroke-accent" strokeWidth="4" strokeLinecap="round" strokeDasharray="125.6" />
            </svg>
            <Timer className="absolute inset-0 m-auto h-4 w-4 text-accent" />
          </div>
        </div>
        <div className="mt-3 rounded-2xl border border-border bg-surface-2 p-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Développé couché</p>
            <span className="flex items-center gap-1 rounded-full bg-surface-3 px-2 py-0.5 text-[10px] text-muted">
              <Repeat className="h-3 w-3" /> Remplacer
            </span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {sets.map((s, i) => (
              <li key={i} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs", s.done ? "bg-accent/10" : "bg-surface-3")}>
                <span className="w-12 text-muted">Série {i + 1}</span>
                <span className="font-semibold tabular-nums">{s.w}</span>
                <span className="text-muted">× {s.r}</span>
                <span className="ml-auto">{s.done ? <Check className="h-3.5 w-3.5 text-accent" /> : <span className="text-[10px] text-subtle">à faire</span>}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-dashed border-accent/40 px-3 py-2 text-xs text-accent">
          <Plus className="h-3.5 w-3.5" /> Ajouter un exercice
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber">
          <Trophy className="h-3.5 w-3.5" /> Nouveau record détecté
        </p>
      </div>
    </MockFrame>
  );
}

function CoachMock() {
  return (
    <MockFrame>
      <div className="space-y-2.5 pt-5">
        <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3 py-2 text-xs font-medium text-accent-fg">
          120 kg × 12 au développé couché guidé, il m&apos;en restait 1
        </div>
        <div className="flex items-start gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet/20 text-violet">
            <Bot className="h-4 w-4" />
          </span>
          <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-border bg-surface-2 px-3 py-2 text-xs leading-relaxed">
            Au-dessus de ta fourchette de 8 à 10 : <strong className="text-accent">passe à 125 kg</strong> sur la série suivante et vise 8 à 10 répétitions, en gardant 1 à 2 en réserve.
          </div>
        </div>
        <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3 py-2 text-xs font-medium text-accent-fg">J&apos;ai mal dormi, je fais quoi ?</div>
        <div className="flex items-center gap-2 pl-9 text-[11px] text-muted">
          <span className="flex gap-1">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet" style={{ animationDelay: `${i * 160}ms` }} />
            ))}
          </span>
          Le coach analyse ton historique…
        </div>
      </div>
    </MockFrame>
  );
}

function NutritionMock() {
  const groups = [
    { g: "Protéines", n: "3 portions", items: ["Blanc de poulet 150 g", "Skyr 200 g"], color: "var(--color-series-1)" },
    { g: "Féculents", n: "3 portions", items: ["Riz basmati 80 g cru", "Flocons d'avoine 60 g"], color: "var(--color-series-2)" },
    { g: "Lipides", n: "2 portions", items: ["Huile d'olive 10 g", "Amandes 20 g"], color: "var(--color-series-3)" },
  ];
  return (
    <MockFrame>
      <div className="pt-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Ta liste du jour</p>
          <Badge tone="accent">Jour d&apos;entraînement</Badge>
        </div>
        <ul className="mt-3 space-y-2">
          {groups.map((g) => (
            <li key={g.g} className="rounded-2xl border border-border bg-surface-2 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-semibold">
                  <span className="h-2 w-2 rounded-full" style={{ background: g.color }} aria-hidden="true" />
                  {g.g}
                </span>
                <span className="text-muted">{g.n}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {g.items.map((it) => (
                  <span key={it} className="rounded-full bg-surface-3 px-2.5 py-1 text-[11px]">
                    {it}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
          <Repeat className="h-3 w-3 text-accent" /> Pas de poulet ? Remplacement équivalent en un geste.
        </p>
      </div>
    </MockFrame>
  );
}

function useTyping(text: string, active: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setN(text.length);
      return;
    }
    setN(0);
    const id = setInterval(() => setN((x) => (x >= text.length ? x : x + 1)), 45);
    return () => clearInterval(id);
  }, [text, active]);
  return text.slice(0, n);
}

function AdjustMock({ active }: { active: boolean }) {
  const ask = "je ne peux pas le mardi, et les jambes c'est mon point fort";
  const typed = useTyping(ask, active);
  const done = typed.length === ask.length;
  return (
    <MockFrame>
      <div className="pt-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="h-4 w-4 text-accent" /> Ajuster mon plan
        </p>
        <div className="mt-3 min-h-[44px] rounded-xl border border-accent/40 bg-surface-2 px-3 py-2.5 text-xs">
          {typed}
          {!done && <span className="ml-0.5 inline-block h-3.5 w-px translate-y-0.5 animate-pulse bg-accent" />}
        </div>
        <ul className={cn("mt-3 space-y-1.5 transition-opacity duration-500", done ? "opacity-100" : "opacity-0")}>
          {["Séance du mardi déplacée au mercredi", "Moins de volume jambes, plus de dos et pectoraux", "Durée des séances inchangée"].map((t) => (
            <li key={t} className="flex items-center gap-2 rounded-lg bg-accent/10 px-2.5 py-1.5 text-[11px]">
              <Check className="h-3.5 w-3.5 shrink-0 text-accent" /> {t}
            </li>
          ))}
        </ul>
        <div className={cn("mt-2 flex gap-2 transition-opacity duration-500", done ? "opacity-100" : "opacity-0")}>
          <span className="rounded-full border border-border px-2.5 py-1 text-[10px] text-muted">Annuler</span>
          <span className="rounded-full border border-border px-2.5 py-1 text-[10px] text-muted">« plus de machines »</span>
          <span className="rounded-full border border-border px-2.5 py-1 text-[10px] text-muted">« séances de 45 min »</span>
        </div>
      </div>
    </MockFrame>
  );
}

function ProgressMock() {
  // Courbe illustrative : une seule série (moyenne 7 jours), pas de vraies mesures.
  const pts = [84.2, 84.0, 83.9, 83.5, 83.6, 83.1, 82.9, 82.6, 82.7, 82.2, 81.9, 81.8];
  const w = 260;
  const h = 80;
  const min = 81.5;
  const max = 84.5;
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * w, h - ((v - min) / (max - min)) * h] as const);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = xy[xy.length - 1];
  return (
    <MockFrame>
      <div className="pt-4">
        <p className="text-[11px] text-muted">Poids · moyenne sur 7 jours</p>
        <p className="text-2xl font-semibold tabular-nums">
          −2,4 kg <span className="text-xs font-normal text-muted">en 12 semaines</span>
        </p>
        <svg viewBox={`-4 -6 ${w + 8} ${h + 12}`} className="mt-2 h-24 w-full" role="img" aria-label="Exemple de courbe de poids en baisse régulière">
          {[0, 0.5, 1].map((t) => (
            <line key={t} x1="0" x2={w} y1={t * h} y2={t * h} className="stroke-border" strokeWidth="1" />
          ))}
          <path d={d} fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className="guide-draw" pathLength={1} />
          <circle cx={lx} cy={ly} r="4" fill="var(--color-accent)" stroke="var(--color-surface)" strokeWidth="2" />
        </svg>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          {[
            { icon: Flame, t: "Série", v: "12 jours" },
            { icon: Trophy, t: "Records", v: "+4" },
            { icon: TrendingUp, t: "Calories", v: "recalibrées" },
          ].map((s) => (
            <div key={s.t} className="rounded-xl bg-surface-2 p-2">
              <s.icon className="mx-auto h-4 w-4 text-accent" />
              <p className="mt-1 text-[10px] text-muted">{s.t}</p>
              <p className="text-xs font-semibold">{s.v}</p>
            </div>
          ))}
        </div>
      </div>
    </MockFrame>
  );
}

function AccountMock() {
  return (
    <MockFrame>
      <div className="space-y-2 pt-4">
        {[
          { icon: Cloud, t: "Compte synchronisé", s: "Téléphone, ordinateur : les mêmes données partout" },
          { icon: Smartphone, t: "Installe l'appli", s: "Sur l'écran d'accueil, comme une vraie appli" },
          { icon: Download, t: "Export en un clic", s: "Toutes tes données au format JSON" },
          { icon: ShieldCheck, t: "Tu gardes la main", s: "Photos privées, suppression définitive à tout moment" },
        ].map((it) => (
          <div key={it.t} className="flex items-center gap-3 rounded-2xl border border-border bg-surface-2 p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan/15 text-cyan">
              <it.icon className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold">{it.t}</p>
              <p className="text-[11px] text-muted">{it.s}</p>
            </div>
          </div>
        ))}
      </div>
    </MockFrame>
  );
}

function TiersMock() {
  return (
    <div className="grid gap-2.5">
      {(["free", "premium", "elite"] as Tier[]).map((t) => (
        <div key={t} className={cn("rounded-2xl border p-4", t === "premium" ? "border-accent/40 bg-accent/[0.06] glow-accent" : t === "elite" ? "border-violet/40 bg-violet/[0.06]" : "border-border bg-surface")}>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-semibold">
              {TIER_INFO[t].name} <span className="text-xs font-normal text-muted">· {TIER_INFO[t].tagline}</span>
            </p>
            <p className="text-sm font-semibold tabular-nums">{TIER_INFO[t].price}</p>
          </div>
          <p className="mt-1 text-[11px] text-muted">{TIER_INFO[t].perks.slice(0, 3).join(" · ")}</p>
        </div>
      ))}
    </div>
  );
}

/* ───────────── Étapes ───────────── */

function AllIncludedMock() {
  return (
    <div className="rounded-2xl border border-accent/40 bg-accent/[0.06] p-4 glow-accent">
      <p className="font-semibold">Accès complet · gratuit</p>
      <ul className="mt-3 space-y-1.5 text-[12px] text-muted">
        {["Programme, nutrition et suivi", "Ajustement instantané et séances en plus", "Coach, bilans, photos privées", "Objectifs, badges et classement"].map((p) => (
          <li key={p} className="flex gap-2">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" /> {p}
          </li>
        ))}
      </ul>
    </div>
  );
}

function buildSteps(mode: Mode, active: number): Step[] {
  const steps = buildAllSteps(mode, active);
  if (PAYWALL_ENABLED) return steps;
  // Lancement : pas de forfaits payants, tout est inclus pour tout le monde.
  return steps.map((s) =>
    s.id === "tiers"
      ? {
          ...s,
          kicker: "Accès",
          title: "Tout est inclus, gratuitement",
          pitch: "Pendant le lancement, toutes les fonctions sont ouvertes à tout le monde, sans carte bancaire : programme, nutrition, coach, photos, objectifs et classement.",
          mock: <AllIncludedMock />,
          cta: mode === "app" ? undefined : { label: "Créer mon plan gratuit", href: "/auth" },
        }
      : { ...s, tiers: [] },
  );
}

function buildAllSteps(mode: Mode, active: number): Step[] {
  const app = mode === "app";
  return [
    {
      id: "welcome",
      kicker: "Bienvenue",
      icon: Sparkles,
      title: "Ton coach physique, dans ta poche",
      pitch: "BodyGoalEasily transforme tes réponses en un plan complet, puis l'ajuste au fil de tes résultats. Voici l'essentiel en moins de 3 minutes.",
      points: ["Un plan calculé pour toi, pas un programme copié-collé", "Entraînement et alimentation réunis au même endroit", "Tout reste modifiable, à tout moment"],
      tiers: [],
      mock: <WelcomeMock />,
      seconds: 15,
    },
    {
      id: "plan",
      kicker: "Mon plan",
      icon: ClipboardList,
      title: "Un plan qui part de toi",
      pitch: "Ta silhouette actuelle, celle que tu vises, ton rythme de vie : le moteur en déduit tes calories, tes macros, ton programme et un délai prudent.",
      points: ["Calories ajustables dans des bornes sûres", "Hypothèses et limites expliquées, sans promesse miracle", "« Mettre à jour mes réponses » recalcule tout"],
      tiers: [{ tier: "free", text: "inclus" }],
      mock: <PlanMock />,
      cta: { label: "Voir mon plan", href: "/app/plan" },
      seconds: 22,
    },
    {
      id: "training",
      kicker: "Entraînement",
      icon: Dumbbell,
      title: "Chaque séance, guidée série par série",
      pitch: "Ouvre la séance du jour : charges, répétitions et repos sont prescrits. Tu notes tes séries, le minuteur tourne, tes records sont détectés.",
      points: ["⟲ Remplace un exercice par une alternative compatible", "+ Ajoute tes exercices : la séance se rééquilibre seule", "Séance en plus (cardio, rappel, muscu) : calories et délai recalculés", "Organisation au choix : Full Body, PPL, Haut/Bas, Pecs-Biceps…"],
      tiers: [{ tier: "free", text: "programme et suivi" }, { tier: "premium", text: "courbes de progression" }],
      mock: <TrainingMock />,
      cta: { label: "Ouvrir l'entraînement", href: "/app/training" },
      seconds: 25,
    },
    {
      id: "adjust",
      kicker: "Ajuster",
      icon: Sparkles,
      title: "Change ton plan en une phrase",
      pitch: "Le bouton « Ajuster », en bas à droite, comprend ce que tu écris et modifie ton plan instantanément. Une erreur ? « Annuler » remet tout comme avant.",
      points: ["Jours, durée des séances, matériel, points faibles", "Aliments à éviter, calories, exercices à exclure", "Chaque changement est expliqué"],
      tiers: [{ tier: "free", text: "commandes simples" }, { tier: "premium", text: "langage naturel par IA" }],
      mock: <AdjustMock active={active === 3} />,
      cta: app ? { label: "Essayer « Ajuster »", adjust: true } : undefined,
      seconds: 22,
    },
    {
      id: "nutrition",
      kicker: "Nutrition",
      icon: ChefHat,
      title: "Tu sais quoi manger, et combien",
      pitch: "Ta liste du jour traduit tes macros en aliments concrets, avec les quantités. Jour d'entraînement ou de repos, elle s'adapte.",
      points: ["Journal avec 134 aliments + recherche Open Food Facts", "Le dimanche : quoi manger pour équilibrer ta semaine", "Menus de la semaine, recettes et liste de courses"],
      tiers: [{ tier: "free", text: "liste du jour, journal, équilibre semaine" }, { tier: "premium", text: "menus, recettes, courses" }],
      mock: <NutritionMock />,
      cta: { label: "Voir ma liste du jour", href: "/app/nutrition" },
      seconds: 22,
    },
    {
      id: "coach",
      kicker: "Coach IA",
      icon: Bot,
      title: "Un coach qui connaît ton programme",
      pitch: "Dis-lui ce que tu viens de faire : il répond avec la charge exacte de la série suivante. Il connaît ton plan, tes séances et tes mesures.",
      points: ["Conseils fondés sur tes vraies données", "Questions d'entraînement, de récupération, de nutrition", "Jamais de diagnostic : il oriente vers un professionnel si besoin"],
      tiers: [{ tier: "elite", text: "inclus" }],
      mock: <CoachMock />,
      cta: { label: "Parler au coach", href: "/app/coach" },
      seconds: 22,
    },
    {
      id: "progress",
      kicker: "Progrès & objectifs",
      icon: TrendingUp,
      title: "Des progrès visibles, une motivation qui tient",
      pitch: "La moyenne sur 7 jours lisse les variations d'eau. Si tu stagnes, les calories sont recalibrées. Défis, badges et séries te gardent dans le rythme.",
      points: ["Poids, tour de taille, séances, sommeil", "Bilans hebdomadaires et mensuels", "Photos privées et comparateur avant / après"],
      tiers: [{ tier: "free", text: "suivi de base" }, { tier: "premium", text: "stats et recalibrage" }, { tier: "elite", text: "photos et bilans approfondis" }],
      mock: <ProgressMock />,
      cta: { label: "Voir mes progrès", href: "/app/progress" },
      seconds: 22,
    },
    {
      id: "account",
      kicker: "Ton compte",
      icon: Lock,
      title: "Tes données te suivent et t'appartiennent",
      pitch: "Avec un compte, tout est sauvegardé et synchronisé entre tes appareils. Installe l'appli sur ton téléphone pour l'ouvrir en un tap.",
      points: ["Rappel quotidien à l'heure de ton choix", "Export et suppression du compte dans Paramètres", "Aucune donnée vendue ni utilisée pour de la publicité"],
      tiers: [],
      mock: <AccountMock />,
      cta: { label: "Ouvrir les paramètres", href: "/app/settings" },
      seconds: 18,
    },
    {
      id: "tiers",
      kicker: "Forfaits",
      icon: Trophy,
      title: app ? "Va plus loin quand tu veux" : "Commence gratuitement",
      pitch: app
        ? "Le forfait Free suffit pour démarrer. Premium et Elite ajoutent l'IA, l'analyse et l'accompagnement complet."
        : "Questionnaire, plan complet et suivi sont gratuits, sans carte bancaire. Passe à Premium ou Elite quand tu en ressens le besoin.",
      points: [],
      tiers: [],
      mock: <TiersMock />,
      cta: app ? { label: "Voir les forfaits", href: "/app/settings?tab=subscription" } : { label: "Créer mon plan gratuit", href: "/auth" },
      seconds: 12,
    },
  ];
}

/* ───────────── Composant ───────────── */

export function GuideTour({ mode, onClose }: { mode: Mode; onClose?: () => void }) {
  const [i, setI] = useState(0);
  const steps = buildSteps(mode, i);
  const step = steps[i];
  const last = i === steps.length - 1;
  const total = steps.reduce((n, s) => n + s.seconds, 0);
  const left = steps.slice(i).reduce((n, s) => n + s.seconds, 0);
  const touch = useRef<number | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const go = useCallback((n: number) => setI(Math.max(0, Math.min(steps.length - 1, n))), [steps.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, go]);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    if (last && mode === "app") localStorage.setItem(GUIDE_DONE_KEY, "1");
  }, [i, last, mode]);

  const ctaClass = cn(buttonVariants({ variant: last ? "primary" : "secondary" }));
  const cta = step.cta;

  return (
    <div
      className="mx-auto max-w-5xl"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 60) go(i + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      {/* Progression */}
      <div className="flex items-center justify-between gap-3 text-xs text-muted">
        <span className="tabular-nums">
          Étape {i + 1} / {steps.length}
        </span>
        <span className="tabular-nums">{last ? "Terminé !" : `encore ≈ ${Math.max(1, Math.round(left / 60 * 2) / 2).toLocaleString("fr-FR")} min`}</span>
      </div>
      <div className="mt-2 flex gap-1" role="tablist" aria-label="Étapes du guide">
        {steps.map((s, k) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={k === i}
            aria-label={`Étape ${k + 1} : ${s.kicker}`}
            onClick={() => go(k)}
            className="group h-6 flex-1 py-2"
          >
            <span className={cn("block h-1.5 rounded-full transition-colors", k < i ? "bg-accent/60" : k === i ? "bg-accent" : "bg-surface-3 group-hover:bg-border")} />
          </button>
        ))}
      </div>

      <div key={step.id} className="mt-6 grid items-center gap-8 md:grid-cols-[1.05fr_1fr] animate-fade-up">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            <step.icon className="h-4 w-4" /> {step.kicker}
          </p>
          <h2 ref={titleRef} tabIndex={-1} className="mt-3 text-3xl font-semibold leading-tight tracking-tight outline-none md:text-4xl">
            {i === 0 ? <span className="text-gradient">{step.title}</span> : step.title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted md:text-base">{step.pitch}</p>
          {step.points.length > 0 && (
            <ul className="mt-5 space-y-2.5">
              {step.points.map((p) => (
                <li key={p} className="flex gap-2.5 text-sm">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/15">
                    <Check className="h-3 w-3 text-accent" />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          )}
          {step.tiers.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {step.tiers.map((t) => (
                <Badge key={t.tier} tone={TIER_TONE[t.tier]}>
                  {TIER_INFO[t.tier].name} · {t.text}
                </Badge>
              ))}
            </div>
          )}
          {cta && (mode === "app" || last) && (
            <div className="mt-6">
              {cta.adjust ? (
                <Button variant="secondary" onClick={() => window.dispatchEvent(new Event(OPEN_ADJUST_EVENT))}>
                  <Sparkles /> {cta.label}
                </Button>
              ) : (
                <Link href={cta.href!} className={ctaClass} onClick={onClose}>
                  {cta.label} <ArrowRight />
                </Link>
              )}
            </div>
          )}
        </div>
        <div className="md:pl-4">{step.mock}</div>
      </div>

      {/* Navigation */}
      <div
        className={cn(
          "sticky z-20 -mx-4 mt-8 flex items-center justify-between gap-3 border-t border-border bg-bg px-4 py-3 md:static md:mx-0 md:bg-transparent md:px-0 md:pb-0 md:pt-5",
          mode === "app" ? "bottom-[calc(3.7rem+env(safe-area-inset-bottom))]" : "bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
        )}
      >
        <Button variant="ghost" onClick={() => go(i - 1)} disabled={i === 0}>
          <ArrowLeft /> Précédent
        </Button>
        <span className="hidden text-[11px] text-subtle sm:block">Durée totale ≈ {Math.round(total / 60 * 2) / 2} min · flèches du clavier ou glisser</span>
        {last ? (
          mode === "app" ? (
            <Link
              href="/app"
              className={buttonVariants()}
              onClick={() => {
                onClose?.();
                startTour("nav", "dashboard");
              }}
            >
              Où trouver tout ça <ArrowRight />
            </Link>
          ) : (
            <Link href="/auth" className={buttonVariants()}>
              Commencer <ArrowRight />
            </Link>
          )
        ) : (
          <Button onClick={() => go(i + 1)}>
            Suivant <ArrowRight />
          </Button>
        )}
      </div>
    </div>
  );
}
