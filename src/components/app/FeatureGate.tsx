"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { buttonVariants } from "@/components/ui/variants";
import { useApp } from "@/components/providers/AppProvider";
import { hasFeature, requiredTier, TIER_INFO, type Feature } from "@/lib/features";
import { cn } from "@/lib/utils";

/** Affiche le contenu si le forfait l'inclut, sinon une invitation claire (jamais un bouton inactif). */
export function FeatureGate({ feature, children, title, compact }: { feature: Feature; children: React.ReactNode; title?: string; compact?: boolean }) {
  const { tier } = useApp();
  if (hasFeature(tier, feature)) return <>{children}</>;
  const need = TIER_INFO[requiredTier(feature)];
  return (
    <div data-tour={`gate-${feature}`} className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong bg-surface/60 text-center", compact ? "px-4 py-6" : "px-6 py-12")}>
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet/15 text-violet">
        <Lock className="h-5 w-5" />
      </span>
      <p className="mt-3 text-sm font-semibold">{title ?? "Fonctionnalité"} · inclus dans {need.name}</p>
      <p className="mt-1 max-w-sm text-xs text-muted">{need.perks.slice(0, 3).join(" · ")}</p>
      <Link href="/app/settings?tab=subscription" className={cn(buttonVariants({ variant: "violet", size: "sm" }), "mt-4")}>
        Découvrir {need.name}
      </Link>
    </div>
  );
}
