"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { PlanReport } from "@/components/plan/PlanReport";

export default function BilanPage() {
  const { ready, user, data, validatePlan } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/auth");
    else if (!data.plan || !data.questionnaire) router.replace("/onboarding");
  }, [ready, user, data.plan, data.questionnaire, router]);

  if (!ready || !data.plan || !data.questionnaire) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted" />
      </div>
    );
  }

  async function validate() {
    setBusy(true);
    try {
      await validatePlan();
      toast("Plan validé : tes menus de la semaine sont prêts");
      router.push("/app");
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh pb-28">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <Logo href={data.planValidated ? "/app" : "/"} />
        {data.planValidated && (
          <Button variant="ghost" size="sm" onClick={() => router.push("/app")}>
            Retour à l&apos;app
          </Button>
        )}
      </header>
      <main className="mx-auto max-w-5xl px-5">
        <div className="mb-6 animate-fade-up">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Ton bilan personnalisé</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Voici ton plan, {data.questionnaire.firstName}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Relis-le, ajuste ce qui ne te convient pas, puis valide. Tout reste modifiable par la suite : objectif, calories, exercices.
          </p>
        </div>
        <PlanReport plan={data.plan} q={data.questionnaire} editable />
      </main>
      {!data.planValidated && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border/60 bg-bg/90 backdrop-blur-lg">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-4">
            <p className="hidden text-xs text-muted sm:block">La validation génère tes menus de la semaine et ouvre ton tableau de bord.</p>
            <Button size="lg" onClick={validate} disabled={busy} className="w-full sm:w-auto">
              {busy ? <Loader2 className="animate-spin" /> : <Check />} Valider mon plan
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
