"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bot, ChefHat, ClipboardList, Compass, Dumbbell, LayoutDashboard, Loader2, LogOut, Menu, Settings, Shield, Target, TrendingUp, Trophy, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Badge, Button, useToast } from "@/components/ui";
import { AdjustPanel } from "@/components/app/AdjustPanel";
import { TourButton, TourManager } from "@/components/tour/SpotlightTour";
import { useApp } from "@/components/providers/AppProvider";
import { useLeaderboardSync } from "@/components/leaderboard/sync";
import { PAYWALL_ENABLED, TIER_INFO } from "@/lib/features";
import { cn, todayISO } from "@/lib/utils";
import { readReminders, reminderDue, writeReminders } from "@/lib/services/reminders";

const NAV = [
  { href: "/app", label: "Accueil", icon: LayoutDashboard },
  { href: "/app/training", label: "Entraînement", icon: Dumbbell },
  { href: "/app/nutrition", label: "Nutrition", icon: ChefHat },
  { href: "/app/progress", label: "Progrès", icon: TrendingUp },
  { href: "/app/coach", label: "Coach", icon: Bot },
  { href: "/app/goals", label: "Objectifs", icon: Target },
  { href: "/app/leaderboard", label: "Classement", icon: Trophy },
  { href: "/app/plan", label: "Mon plan", icon: ClipboardList },
  { href: "/app/settings", label: "Paramètres", icon: Settings },
  { href: "/app/guide", label: "Guide", icon: Compass },
];
const MOBILE_MAIN = NAV.slice(0, 4);

export function isActive(path: string, href: string) {
  return href === "/app" ? path === "/app" : path.startsWith(href);
}

/** Garde d'accès : session → questionnaire → plan validé. */
export function useAppGuard(): boolean {
  const { ready, user, data } = useApp();
  const router = useRouter();
  const ok = ready && !!user && !!data.questionnaire && !!data.plan && data.planValidated;
  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/auth");
    else if (!data.questionnaire || !data.plan) router.replace("/onboarding");
    else if (!data.planValidated) router.replace("/bilan");
  }, [ready, user, data.questionnaire, data.plan, data.planValidated, router]);
  return ok;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const ok = useAppGuard();
  const { data, signOut, tier, mode } = useApp();
  const path = usePathname();
  const router = useRouter();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  useDailyReminder();
  useLeaderboardSync();

  if (!ok) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted" />
      </div>
    );
  }
  const isAdmin = data.profile?.role === "admin";

  async function logout() {
    await signOut();
    router.replace("/");
  }

  return (
    <div className="min-h-dvh md:pl-64">
      {/* Barre latérale (bureau) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-surface/60 px-4 py-5 backdrop-blur md:flex">
        <Logo href="/app" className="px-2" />
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Navigation principale">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              data-tour={`nav-${n.href}`}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                isActive(path, n.href) ? "bg-surface-3 text-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              <n.icon className={cn("h-4 w-4", isActive(path, n.href) && "text-accent")} /> {n.label}
            </Link>
          ))}
          {isAdmin && (
            <Link href="/admin" data-tour="nav-admin" className="mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-fg">
              <Shield className="h-4 w-4" /> Administration
            </Link>
          )}
        </nav>
        <div data-tour="nav-account" className="rounded-2xl border border-border bg-surface-2 p-3">
          <div className="flex items-center justify-between">
            <p className="truncate text-sm font-semibold">{data.profile?.displayName}</p>
            {PAYWALL_ENABLED && <Badge tone={tier === "free" ? "neutral" : tier === "premium" ? "accent" : "violet"}>{TIER_INFO[tier].name}</Badge>}
          </div>
          <p className="mt-0.5 text-[11px] text-subtle">{mode === "local" ? "Données sur cet appareil" : "Compte synchronisé"}</p>
          <Button variant="ghost" size="sm" className="mt-2 w-full justify-start px-2" onClick={logout}>
            <LogOut /> Se déconnecter
          </Button>
        </div>
      </aside>

      {/* En-tête mobile */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border/60 bg-bg/85 px-4 py-3 backdrop-blur-lg md:hidden">
        <Logo href="/app" />
        {PAYWALL_ENABLED ? <Badge data-tour="tier-badge" tone={tier === "free" ? "neutral" : tier === "premium" ? "accent" : "violet"}>{TIER_INFO[tier].name}</Badge> : <span />}
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 md:px-8 md:pb-12 md:pt-8">{children}</main>
      <AdjustPanel />
      <TourManager />

      {/* Navigation basse (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden" aria-label="Navigation mobile">
        <div className="grid grid-cols-5">
          {MOBILE_MAIN.map((n) => (
            <Link key={n.href} href={n.href} data-tour={`mnav-${n.href}`} className={cn("flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium", isActive(path, n.href) ? "text-accent" : "text-muted")}>
              <n.icon className="h-5 w-5" /> {n.label}
            </Link>
          ))}
          <button type="button" data-tour="mnav-more" onClick={() => setMore(true)} className={cn("flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium", more ? "text-accent" : "text-muted")}>
            <Menu className="h-5 w-5" /> Plus
          </button>
        </div>
      </nav>
      {more && (
        <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm md:hidden animate-fade-in" onClick={() => setMore(false)}>
          <div role="dialog" aria-label="Menu" className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-border bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-semibold">Menu</p>
              <Button variant="ghost" size="icon" onClick={() => setMore(false)} aria-label="Fermer">
                <X />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[...NAV.slice(4), ...(isAdmin ? [{ href: "/admin", label: "Administration", icon: Shield }] : [])].map((n) => (
                <Link key={n.href} href={n.href} className="flex items-center gap-3 rounded-2xl border border-border bg-surface-2 p-4 text-sm font-medium">
                  <n.icon className="h-4 w-4 text-accent" /> {n.label}
                </Link>
              ))}
              <button type="button" onClick={logout} className="flex items-center gap-3 rounded-2xl border border-border bg-surface-2 p-4 text-sm font-medium text-muted">
                <LogOut className="h-4 w-4" /> Déconnexion
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 animate-fade-up">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <TourButton />
        {actions}
      </div>
    </div>
  );
}

/** Affiche le rappel quotidien (notification navigateur ou bandeau) si rien n'a été noté aujourd'hui. */
function useDailyReminder() {
  const { user, data } = useApp();
  const toast = useToast();
  const router = useRouter();
  useEffect(() => {
    if (!user) return;
    const check = () => {
      const s = readReminders(user.id);
      const today = todayISO();
      if (!reminderDue(s, new Date(), today)) return;
      const logged =
        data.progress.some((p) => p.date === today) || data.workouts.some((w) => w.date === today) || data.foodLogs.some((f) => f.date === today);
      writeReminders(user.id, { ...s, lastShown: today });
      if (logged) return;
      const text = "Petit rappel : note ton poids, ta séance ou un repas pour garder ton suivi à jour.";
      if ("Notification" in window && Notification.permission === "granted") {
        const n = new Notification("BodyGoalEasily", { body: text, tag: "bge-daily" });
        n.onclick = () => {
          window.focus();
          router.push("/app");
        };
      } else {
        toast(text, "info");
      }
    };
    check();
    const id = window.setInterval(check, 60_000);
    return () => window.clearInterval(id);
  }, [user, data.progress, data.workouts, data.foodLogs, toast, router]);
}
