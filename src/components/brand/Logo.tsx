import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-7 w-7", className)} aria-hidden="true">
      <defs>
        <linearGradient id="bge-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c6f45e" />
          <stop offset="1" stopColor="#8b7dff" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#101216" stroke="url(#bge-logo)" strokeWidth="1.5" />
      <path d="M9 21.5 L14 15 L17.5 18.5 L23 10.5" fill="none" stroke="url(#bge-logo)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="23" cy="10.5" r="2.2" fill="#c6f45e" />
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 font-semibold tracking-tight", className)} aria-label="BodyGoalEasiely — accueil">
      <LogoMark />
      <span className="text-[15px]">
        BodyGoal<span className="text-accent">Easiely</span>
      </span>
    </Link>
  );
}
