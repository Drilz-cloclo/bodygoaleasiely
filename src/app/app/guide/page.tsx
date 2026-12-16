"use client";

import { RotateCcw, Scan } from "lucide-react";
import { PageHeader } from "@/components/app/AppShell";
import { GuideTour } from "@/components/guide/GuideTour";
import { Button, useToast } from "@/components/ui";
import { resetTours, startTour } from "@/components/tour/tours";

export default function AppGuidePage() {
  const toast = useToast();
  return (
    <div>
      <PageHeader
        title="Guide"
        subtitle="Fais le tour de l'application en 3 minutes."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => startTour("nav")}>
              <Scan /> Visite des onglets
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                resetTours();
                toast("Visites réactivées : chaque page te sera de nouveau présentée à ta prochaine visite.");
              }}
            >
              <RotateCcw /> Revoir toutes les visites
            </Button>
          </>
        }
      />
      <GuideTour mode="app" />
    </div>
  );
}
