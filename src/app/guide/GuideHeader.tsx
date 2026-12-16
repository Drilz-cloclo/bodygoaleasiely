"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { buttonVariants } from "@/components/ui";

export function GuideHeader() {
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
      <Logo />
      <div className="flex items-center gap-2">
        <Link href="/auth?mode=login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          Connexion
        </Link>
        <Link href="/auth" className={buttonVariants({ size: "sm" })}>
          Commencer
        </Link>
      </div>
    </header>
  );
}
