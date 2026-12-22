import { Suspense } from "react";
import { DeletedNotice } from "@/components/landing/DeletedNotice";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  Check,
  ChefHat,
  Dumbbell,
  FlaskConical,
  LineChart,
  Lock,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { HeroVisual } from "@/components/landing/HeroVisual";
import { buttonVariants } from "@/components/ui/variants";
import { PAYWALL_ENABLED, TIER_INFO } from "@/lib/features";
import type { Tier } from "@/lib/types";
import { cn } from "@/lib/utils";

const STEPS = [
  { n: "01", title: "Questionnaire de 3 minutes", text: "Une question par écran, des cartes visuelles, aucune mesure imposée." },
  { n: "02", title: "Physique actuel → physique visé", text: "Tu choisis deux silhouettes. Le moteur estime l'écart et le délai réaliste." },
  { n: "03", title: "Plan calculé, pas inventé", text: "Calories, macros, séances et menus issus de formules validées et documentées." },
  { n: "04", title: "Il s'adapte à tes vrais résultats", text: "Après quelques semaines de données, les calories et les charges sont recalibrées." },
];

const FEATURES = [
  { icon: Dumbbell, title: "Programme d'entraînement", text: "Full body, haut/bas, PPL… choisi selon tes jours, ton matériel et tes blessures. Séries, répétitions, RIR, repos et progression." },
  { icon: ChefHat, title: "Nutrition sur mesure", text: "Menus de la semaine, quantités au gramme, liste de courses, budget, remplacements intelligents qui gardent l'équilibre." },
  { icon: LineChart, title: "Tableau de bord", text: "Poids et moyenne sur 7 jours, calories, pas, records, sommeil, régularité. Les fluctuations naturelles ne sont jamais pénalisées." },
  { icon: RefreshCcw, title: "Adaptation automatique", text: "Ta dépense réelle est estimée à partir de ton poids et de ton journal : les calories sont ajustées par petites étapes." },
  { icon: BrainCircuit, title: "Coach IA", text: "Il répond avec tes vraies données et distingue les faits, les estimations et les hypothèses. Les calculs restent ceux du moteur." },
  { icon: Target, title: "Motivation sans culpabilité", text: "Objectifs du jour, défis, badges, série avec joker. Si c'est trop, l'app propose un objectif plus réaliste." },
];

const FAQ = [
  { q: "Est-ce que l'app me promet un résultat précis ?", a: "Non. Les silhouettes sont des repères visuels, et toutes les durées sont des fourchettes prudentes. Le résultat dépend de ta génétique, de ta régularité, de ton sommeil et de facteurs que personne ne peut prédire exactement." },
  { q: "Les calories sont-elles calculées par une IA ?", a: "Non. Elles viennent d'un moteur déterministe (Mifflin-St Jeor, Katch-McArdle si ta masse maigre est mesurée de façon fiable, facteurs d'activité, recommandations ISSN/ACSM). L'IA conversationnelle explique, mais ne calcule pas." },
  { q: "Que deviennent mes photos et mes données ?", a: "Les photos sont stockées dans un espace privé accessible uniquement par toi. Tu peux exporter toutes tes données ou supprimer ton compte à tout moment depuis les paramètres." },
  { q: "Je suis débutant(e), c'est adapté ?", a: "Oui. Le niveau, le matériel disponible et tes éventuelles douleurs déterminent les exercices choisis. Des alternatives sont proposées pour chaque mouvement." },
  { q: "Et si j'ai un problème de santé ?", a: "Le questionnaire comporte une étape sécurité. En cas de grossesse, de problème cardiaque, d'antécédent de trouble alimentaire ou de blessure, le plan devient plus prudent et l'app te recommande d'en parler à un professionnel de santé. Elle ne pose jamais de diagnostic." },
];

const TIERS: Tier[] = ["free", "premium", "elite"];
// Ce que l'application fait réellement aujourd'hui (sans promettre d'IA tant qu'aucune n'est branchée).
const LAUNCH_PERKS = [
  "Questionnaire et profil physique",
  "Programme personnalisé, modifiable à tout moment",
  "Calories, macros et liste d'aliments du jour",
  "Ajustement instantané : écris ce que tu veux changer",
  "Séances en plus : cardio, sport, rappel ciblé",
  "Menus, recettes et liste de courses",
  "Suivi du poids, des séances et des records",
  "Recalibrage des calories selon ta progression",
  "Coach : conseils et charge de la série suivante",
  "Bilans de la semaine et du mois",
  "Photos privées et comparateur avant / après",
  "Objectifs, badges et classement d'assiduité",
];

export default function LandingPage() {
  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-accent/10 blur-[140px]" />

      <Suspense>
        <DeletedNotice />
      </Suspense>
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="hidden items-center gap-7 text-sm text-muted md:flex">
          <a href="#methode" className="hover:text-fg">Méthode</a>
          <a href="#fonctionnalites" className="hover:text-fg">Fonctionnalités</a>
          <a href="#science" className="hover:text-fg">Science</a>
          <a href="#tarifs" className="hover:text-fg">{PAYWALL_ENABLED ? "Tarifs" : "Gratuit"}</a>
          <Link href="/guide" className="hover:text-fg">Guide</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/auth?mode=login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Connexion
          </Link>
          <Link href="/auth" className={buttonVariants({ size: "sm" })}>
            Commencer
          </Link>
        </div>
      </header>

      {/* HERO */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-10 md:grid-cols-[1.1fr_1fr] md:pt-16">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/80 px-3 py-1 text-xs text-muted backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-accent" /> Entraînement · Nutrition · Suivi · Coach
          </span>
          <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
            Ton physique actuel.
            <br />
            <span className="text-gradient">Ton physique visé.</span>
            <br />
            Le chemin entre les deux.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted md:text-lg">
            BodyGoalEasily analyse ta morphologie, ton mode de vie et tes contraintes pour construire un plan d&apos;entraînement et
            d&apos;alimentation vraiment personnalisé — puis l&apos;ajuste selon tes résultats réels.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/auth" className={buttonVariants({ size: "lg" })}>
              Créer mon plan gratuit <ArrowRight />
            </Link>
            <Link href="/guide" className={buttonVariants({ variant: "outline", size: "lg" })}>
              Découvrir l&apos;appli en 3 min
            </Link>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted">
            {["Questionnaire en 3 min", "Sans carte bancaire", "Données exportables et supprimables"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-accent" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <HeroVisual />
      </section>

      {/* MÉTHODE */}
      <section id="methode" className="relative z-10 mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <SectionTitle kicker="Méthode" title="Quatre étapes, aucune promesse magique" />
        <div className="mt-10 grid gap-4 md:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="rounded-2xl border border-border bg-surface p-5">
              <span className="font-mono text-xs text-accent">{s.n}</span>
              <h3 className="mt-3 font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FONCTIONNALITÉS */}
      <section id="fonctionnalites" className="relative z-10 mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <SectionTitle kicker="Fonctionnalités" title="Tout ce qu'il faut, rien de superflu" />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="group rounded-2xl border border-border bg-surface p-6 transition hover:border-border-strong">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent transition group-hover:bg-accent/20">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SCIENCE */}
      <section id="science" className="relative z-10 mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <div className="grid gap-8 rounded-3xl border border-border bg-gradient-to-br from-surface to-surface-2 p-8 md:grid-cols-2 md:p-12">
          <div>
            <SectionTitle kicker="Science & honnêteté" title="Des règles documentées, des estimations assumées" align="left" />
            <p className="mt-5 text-sm leading-relaxed text-muted">
              Chaque règle du moteur est reliée à une source : équation de Mifflin-St Jeor, position de l&apos;ISSN sur les protéines,
              recommandations de l&apos;ACSM sur l&apos;entraînement, méta-analyses sur le volume et la fréquence. Les résultats sont
              toujours présentés comme des estimations, avec leurs hypothèses et leurs limites.
            </p>
          </div>
          <ul className="grid gap-3 text-sm">
            {[
              { icon: FlaskConical, t: "Formules validées", d: "Métabolisme de base, dépense, macros et progression issus de la littérature." },
              { icon: Activity, t: "Pas de régime extrême", d: "Déficits plafonnés, planchers caloriques, perte limitée à ~1 % du poids par semaine." },
              { icon: ShieldCheck, t: "Sécurité d'abord", d: "Alertes et orientation vers un professionnel si une situation le justifie." },
              { icon: Lock, t: "Données protégées", d: "Photos privées, export et suppression en un clic, consentements révocables." },
            ].map((x) => (
              <li key={x.t} className="flex gap-3 rounded-2xl border border-border bg-bg/40 p-4">
                <x.icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <div>
                  <p className="font-semibold">{x.t}</p>
                  <p className="text-muted">{x.d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ACCÈS GRATUIT (lancement) */}
      {!PAYWALL_ENABLED && (
        <section id="tarifs" className="relative z-10 mx-auto max-w-3xl scroll-mt-20 px-5 py-20">
          <SectionTitle kicker="Accès" title="Tout est inclus, gratuitement" />
          <div className="mt-10 rounded-3xl border border-accent/50 bg-surface p-6 glow-accent sm:p-8">
            <p className="text-sm text-muted">Pendant le lancement, toutes les fonctionnalités sont ouvertes à tout le monde, sans carte bancaire.</p>
            <ul className="mt-6 grid gap-2.5 text-sm sm:grid-cols-2">
              {LAUNCH_PERKS.map((p) => (
                <li key={p} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> <span className="text-muted">{p}</span>
                </li>
              ))}
            </ul>
            <Link href="/auth" className={cn(buttonVariants({ variant: "primary" }), "mt-8 w-full")}>
              Créer mon plan gratuit
            </Link>
          </div>
        </section>
      )}

      {/* TARIFS */}
      {PAYWALL_ENABLED && (
      <section id="tarifs" className="relative z-10 mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <SectionTitle kicker="Tarifs" title="Commence gratuitement, évolue quand tu veux" />
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {TIERS.map((t) => {
            const info = TIER_INFO[t];
            const featured = t === "premium";
            return (
              <div key={t} className={cn("flex flex-col rounded-3xl border bg-surface p-6", featured ? "border-accent/50 glow-accent" : "border-border")}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">{info.name}</h3>
                  {featured && <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-fg">Populaire</span>}
                </div>
                <p className="mt-1 text-sm text-muted">{info.tagline}</p>
                <p className="mt-5 text-3xl font-semibold tracking-tight">{info.price}</p>
                <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                  {info.perks.map((p) => (
                    <li key={p} className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> <span className="text-muted">{p}</span>
                    </li>
                  ))}
                </ul>
                <Link href={`/auth?plan=${t}`} className={cn(buttonVariants({ variant: featured ? "primary" : "secondary" }), "mt-6 w-full")}>
                  {t === "free" ? "Commencer gratuitement" : `Choisir ${info.name}`}
                </Link>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-center text-xs text-subtle">Sans engagement. Les forfaits payants se choisissent après la création de ton plan.</p>
      </section>
      )}

      {/* FAQ */}
      <section className="relative z-10 mx-auto max-w-3xl px-5 py-20">
        <SectionTitle kicker="Questions fréquentes" title="Ce qu'il faut savoir" />
        <div className="mt-10 space-y-3">
          {FAQ.map((f) => (
            <details key={f.q} className="group rounded-2xl border border-border bg-surface p-5 open:border-border-strong">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {f.q}
                <span className="text-muted transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-24">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-surface p-10 text-center md:p-16">
          <div className="pointer-events-none absolute inset-x-0 -bottom-32 mx-auto h-64 w-[600px] rounded-full bg-accent/15 blur-[100px]" />
          <h2 className="relative text-3xl font-semibold tracking-tight md:text-4xl">Prêt(e) à voir ton plan ?</h2>
          <p className="relative mx-auto mt-3 max-w-lg text-muted">Trois minutes de questions, un plan complet, ajustable à tout moment.</p>
          <Link href="/auth" className={cn(buttonVariants({ size: "lg" }), "relative mt-8")}>
            Commencer maintenant <ArrowRight />
          </Link>
        </div>
      </section>

      <footer className="relative z-10 border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-xs text-muted md:flex-row">
          <Logo />
          <p className="max-w-md text-center">
            BodyGoalEasily ne remplace pas un avis médical. Réservé aux adultes (18 ans et plus).
          </p>
          <div className="flex gap-4">
            <Link href="/legal/privacy" className="hover:text-fg">Confidentialité</Link>
            <Link href="/legal/terms" className="hover:text-fg">Conditions</Link>
            <Link href="/legal/science" className="hover:text-fg">Sources</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function SectionTitle({ kicker, title, align = "center" }: { kicker: string; title: string; align?: "center" | "left" }) {
  return (
    <div className={align === "center" ? "text-center" : ""}>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{kicker}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">{title}</h2>
    </div>
  );
}
