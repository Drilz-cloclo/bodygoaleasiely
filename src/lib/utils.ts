import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function todayISO(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const fmt = {
  int: (n: number) => Math.round(n).toLocaleString("fr-FR"),
  kg: (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg`,
  date: (iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
    new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).toLocaleDateString("fr-FR", opts),
  weeks: ([a, b]: [number, number]) => {
    if (b >= 104) return `${Math.round((a / 52) * 10) / 10} à ${Math.round((b / 52) * 10) / 10} ans`;
    if (b >= 12) return `${Math.max(1, Math.round(a / 4.35))} à ${Math.round(b / 4.35)} mois`;
    return `${a} à ${b} semaines`;
  },
};

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Efface les données de l'application conservées dans ce navigateur.
 * - avec un identifiant : uniquement les clés de cet utilisateur (brouillons, conversation du coach…)
 * - sans identifiant : toutes les clés de l'application (mode local, un seul utilisateur)
 */
export function clearLocalAppKeys(userId?: string) {
  if (typeof window === "undefined") return;
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith("bge.") && (!userId || k.includes(userId))) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
}
