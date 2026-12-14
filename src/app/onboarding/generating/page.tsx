"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ModelMannequin } from "@/components/Mannequin";
import { findModel } from "@/data/physicalModels";
import { cn } from "@/lib/utils";

// Le calcul est instantané (moteur local et déterministe) : l'animation sert à présenter
// les étapes réellement effectuées, sans faux chargement prolongé (≈ 4 s au total).
const STEPS = [
  "Analyse de ton profil et de ta morphologie",
  "Estimation de ta composition corporelle",
  "Calcul du métabolisme et de la dépense quotidienne",
  "Choix de la stratégie : perte, prise ou recomposition",
  "Répartition des protéines, lipides et glucides",
  "Construction de ton programme d'entraînement",
  "Estimation d'un délai prudent",
];

export default function GeneratingPage() {
  const { ready, user, data, content } = useApp();
  const router = useRouter();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!ready) return;
    if (!user) return router.replace("/auth");
    if (!data.plan) return router.replace("/onboarding");
  }, [ready, user, data.plan, router]);

  useEffect(() => {
    if (!data.plan) return;
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setInterval(() => setStep((s) => s + 1), reduced ? 120 : 520);
    return () => clearInterval(t);
  }, [data.plan]);

  useEffect(() => {
    if (step > STEPS.length) router.replace("/bilan");
  }, [step, router]);

  const q = data.questionnaire;
  const current = q && q.currentBody !== "unknown" ? findModel(content.models, q.currentBody, q.sex, "current") : undefined;
  const target = q ? findModel(content.models, q.targetBody, q.sex, "target") : undefined;

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6">
      <div className="pointer-events-none absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_center,black_10%,transparent_60%)]" />
      <div className="relative mb-10 flex items-end gap-6">
        <div className="relative opacity-60">{current && <ModelMannequin model={current} className="h-40" />}</div>
        <div className="relative">
          <span className="absolute inset-0 m-auto h-24 w-24 rounded-full border border-accent/40 animate-pulse-ring" />
          {target && <ModelMannequin model={target} className="relative h-52" highlight />}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-0.5 bg-gradient-to-r from-transparent via-accent to-transparent animate-scan" />
        </div>
      </div>
      <h1 className="relative text-center text-2xl font-semibold tracking-tight">
        On construit ton plan{q?.firstName ? `, ${q.firstName}` : ""}…
      </h1>
      <ul className="relative mt-8 w-full max-w-sm space-y-2.5" aria-live="polite">
        {STEPS.map((s, i) => (
          <li key={s} className={cn("flex items-center gap-3 text-sm transition-all duration-300", i < step ? "text-fg" : i === step ? "text-muted" : "text-subtle opacity-40")}>
            <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", i < step ? "border-accent bg-accent text-accent-fg" : "border-border-strong")}>
              {i < step ? <Check className="h-3 w-3" strokeWidth={3} /> : i === step ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
            </span>
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}
