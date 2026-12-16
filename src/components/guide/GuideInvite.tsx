"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Compass, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui";
import { GUIDE_DONE_KEY } from "./GuideTour";

const DISMISS_KEY = "bge.guide.dismissed";

/** Invitation au guide sur l'accueil, tant qu'il n'a été ni terminé ni écarté. */
export function GuideInvite() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    setShow(!localStorage.getItem(GUIDE_DONE_KEY) && !localStorage.getItem(DISMISS_KEY));
  }, []);
  if (!show) return null;
  return (
    <div className="relative flex flex-wrap items-center gap-4 overflow-hidden rounded-2xl border border-accent/30 bg-accent/[0.06] p-4 pr-12 animate-fade-up">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
        <Compass className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Nouveau ici ? Fais le tour en 3 minutes</p>
        <p className="text-xs text-muted">Séances guidées, liste d&apos;aliments, ajustements en une phrase, coach : tout ce que l&apos;appli peut faire pour toi.</p>
      </div>
      <Link href="/app/guide" className={buttonVariants({ size: "sm" })}>
        Lancer le guide
      </Link>
      <Button
        variant="ghost"
        size="icon"
        className="absolute right-2 top-2"
        aria-label="Masquer l'invitation au guide"
        onClick={() => {
          localStorage.setItem(DISMISS_KEY, "1");
          setShow(false);
        }}
      >
        <X />
      </Button>
    </div>
  );
}
