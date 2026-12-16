"use client";

import { useState } from "react";
import { CloudUpload, Loader2, RotateCcw } from "lucide-react";
import { Button, Card, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { importLocalData, markLocalImportDone, type LocalSnapshotSummary } from "@/lib/store/localImport";
import { fmt } from "@/lib/utils";

/** Proposé à la première connexion : récupérer dans le compte le programme créé sur cet appareil avant l'ouverture des comptes. */
export function LocalImportCard({ summary, onDone }: { summary: LocalSnapshotSummary; onDone: (imported: boolean) => void }) {
  const { repo, user, data, refresh } = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onImport() {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const report = await importLocalData(repo, data.profile);
      markLocalImportDone(user.id);
      await refresh();
      toast(report.skipped ? `Données récupérées (${report.skipped} élément${report.skipped > 1 ? "s" : ""} ignoré${report.skipped > 1 ? "s" : ""}).` : "Données récupérées dans ton compte.");
      onDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  function onSkip() {
    if (user) markLocalImportDone(user.id);
    onDone(false);
  }

  const items = [
    summary.planDate ? `programme du ${fmt.date(summary.planDate, { day: "numeric", month: "long" })}` : "questionnaire",
    summary.workouts ? `${summary.workouts} séance${summary.workouts > 1 ? "s" : ""}` : null,
    summary.weighIns ? `${summary.weighIns} pesée${summary.weighIns > 1 ? "s" : ""}` : null,
    summary.foodLogs ? `${summary.foodLogs} aliment${summary.foodLogs > 1 ? "s" : ""} journalisé${summary.foodLogs > 1 ? "s" : ""}` : null,
    summary.photos ? `${summary.photos} photo${summary.photos > 1 ? "s" : ""}` : null,
  ].filter(Boolean);

  return (
    <div className="flex min-h-dvh items-center justify-center px-5">
      <Card className="w-full max-w-md p-6">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent/15 text-accent">
          <CloudUpload className="h-5 w-5" />
        </span>
        <h1 className="mt-4 text-xl font-semibold tracking-tight">
          {summary.firstName ? `${summary.firstName}, on a retrouvé ton programme` : "On a retrouvé ton programme"}
        </h1>
        <p className="mt-2 text-sm text-muted">
          Cet appareil contient des données créées avant ton compte : {items.join(", ")}. Récupère-les pour les retrouver partout, sur ton téléphone comme sur ton ordinateur.
        </p>
        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-2">
          <Button size="lg" onClick={onImport} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <CloudUpload />} Récupérer mes données
          </Button>
          <Button variant="ghost" onClick={onSkip} disabled={busy}>
            <RotateCcw /> Repartir de zéro
          </Button>
        </div>
        <p className="mt-4 text-[11px] text-subtle">Les données restent aussi sur cet appareil. Rien n&apos;est envoyé sans ton accord.</p>
      </Card>
    </div>
  );
}
