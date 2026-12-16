import type { Metadata } from "next";
import { GuideTour } from "@/components/guide/GuideTour";
import { GuideHeader } from "./GuideHeader";

export const metadata: Metadata = {
  title: "Découvrir l'application en 3 minutes — BodyGoalEasiely",
  description: "Plan sur mesure, séances guidées, liste d'aliments du jour, ajustements en une phrase, coach IA : le tour de BodyGoalEasiely en 3 minutes.",
};

export default function PublicGuidePage() {
  return (
    <div className="min-h-dvh">
      <GuideHeader />
      <main className="px-5 pb-16 pt-4 md:pt-10">
        <GuideTour mode="public" />
      </main>
    </div>
  );
}
