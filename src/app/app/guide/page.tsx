"use client";

import { PageHeader } from "@/components/app/AppShell";
import { GuideTour } from "@/components/guide/GuideTour";

export default function AppGuidePage() {
  return (
    <div>
      <PageHeader title="Guide" subtitle="Fais le tour de l'application en 3 minutes." />
      <GuideTour mode="app" />
    </div>
  );
}
