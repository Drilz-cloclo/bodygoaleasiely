"use client";

import Link from "next/link";
import { RefreshCcw } from "lucide-react";
import { buttonVariants } from "@/components/ui/variants";
import { PageHeader } from "@/components/app/AppShell";
import { PlanReport } from "@/components/plan/PlanReport";
import { useApp } from "@/components/providers/AppProvider";
import { fmt } from "@/lib/utils";

export default function PlanPage() {
  const { data } = useApp();
  return (
    <div>
      <PageHeader
        title="Mon plan"
        subtitle={`Généré le ${fmt.date(data.plan!.createdAt.slice(0, 10), { day: "numeric", month: "long", year: "numeric" })} · moteur v${data.plan!.version}`}
        actions={
          <Link href="/onboarding?edit=1" data-tour="plan-update" className={buttonVariants({ variant: "outline" })}>
            <RefreshCcw /> Mettre à jour mes réponses
          </Link>
        }
      />
      <PlanReport plan={data.plan!} q={data.questionnaire!} editable />
    </div>
  );
}
