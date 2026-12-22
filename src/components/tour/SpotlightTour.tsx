"use client";

import { PAYWALL_ENABLED } from "@/lib/features";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { markTourDone, TOUR_EVENT, TOURS, TOURS_OFF_KEY, tourIdForPath, toursDone, type TourId, type TourStep } from "./tours";

interface Resolved extends TourStep {
  el: Element | null;
  /** Cible trouvée dans le menu « Plus » (mobile) plutôt que directement. */
  viaMore: boolean;
}
interface Active {
  id: TourId;
  steps: Resolved[];
  chain: TourId | null;
  auto: boolean;
}

const PAD = 6;
const GAP = 14;

function isVisible(el: Element) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

function resolve(steps: TourStep[]): Resolved[] {
  const out: Resolved[] = [];
  for (const s of steps) {
    if (!s.target) {
      out.push({ ...s, el: null, viaMore: false });
      continue;
    }
    const list = Array.isArray(s.target) ? s.target : [s.target];
    let found: Element | null = null;
    let via = false;
    for (const sel of list) {
      const el = Array.from(document.querySelectorAll(sel)).find(isVisible);
      if (el) {
        found = el;
        via = sel === '[data-tour="mnav-more"]';
        break;
      }
    }
    if (found) out.push({ ...s, el: found, viaMore: via });
  }
  return out;
}

/** Nombre d'étapes avec une cible réelle : une visite sans cible visible n'est pas lancée. */
const targeted = (r: Resolved[]) => r.filter((s) => s.el).length;

function otherModalOpen() {
  return Array.from(document.querySelectorAll('[role="dialog"]')).some((d) => !d.closest("[data-tour-root]"));
}

/**
 * Lance la visite des onglets à la première ouverture de l'appli, puis la visite de chaque page
 * à sa première ouverture. Le bouton « Visite » (PageHeader) et le guide la relancent à la demande.
 */
export function TourManager() {
  const path = usePathname();
  const [active, setActive] = useState<Active | null>(null);
  const activeRef = useRef<Active | null>(null);
  activeRef.current = active;

  const start = useCallback((id: TourId, opts: { auto: boolean; chain?: TourId | null }) => {
    const steps = resolve(TOURS[id].steps);
    if (targeted(steps) === 0) return false;
    setActive({ id, steps, chain: opts.chain ?? null, auto: opts.auto });
    return true;
  }, []);

  // Demandes explicites (bouton « Visite », guide).
  useEffect(() => {
    const onStart = (e: Event) => {
      const d = (e as CustomEvent<{ id: TourId; chain?: TourId | null }>).detail;
      if (d?.id) start(d.id, { auto: false, chain: d.chain ?? null });
    };
    window.addEventListener(TOUR_EVENT, onStart);
    return () => window.removeEventListener(TOUR_EVENT, onStart);
  }, [start]);

  // Lancement automatique (première visite), vérifié régulièrement : certaines zones
  // n'apparaissent qu'après une action (ex. la séance après le contrôle de forme).
  useEffect(() => {
    setActive((a) => (a && a.id !== "nav" ? null : a));
    const page = tourIdForPath(path);
    const tick = () => {
      if (activeRef.current || localStorage.getItem(TOURS_OFF_KEY) === "1" || otherModalOpen()) return;
      const done = toursDone();
      if (!done.includes("nav")) {
        start("nav", { auto: true, chain: page && !done.includes(page) ? page : null });
        return;
      }
      if (page && !done.includes(page)) {
        start(page, { auto: true });
      }
    };
    const first = window.setTimeout(tick, 900);
    const id = window.setInterval(tick, 1500);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [path, start]);

  if (!active) return null;
  return (
    <Spotlight
      key={active.id}
      active={active}
      onClose={(finished) => {
        markTourDone(active.id);
        const next = finished && active.chain && !toursDone().includes(active.chain) ? active.chain : null;
        setActive(null);
        if (next) window.setTimeout(() => start(next, { auto: true }), 350);
      }}
      onDisable={() => {
        localStorage.setItem(TOURS_OFF_KEY, "1");
        markTourDone(active.id);
        setActive(null);
      }}
    />
  );
}

function Spotlight({ active, onClose, onDisable }: { active: Active; onClose: (finished: boolean) => void; onDisable: () => void }) {
  const { steps } = active;
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const nextRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const tipH = useRef(240);
  const [measured, setMeasured] = useState(240);
  const step = steps[i];
  const last = i === steps.length - 1;

  const go = useCallback(
    (d: number) => {
      const n = i + d;
      if (n < 0) return;
      if (n >= steps.length) onClose(true);
      else setI(n);
    },
    [i, steps.length, onClose],
  );

  // Faire venir la zone à l'écran, avec de la place pour la bulle.
  useEffect(() => {
    const el = step.el;
    if (!el || !el.isConnected) return;
    // Onglet dans une barre défilante : centrer l'onglet dans la barre seulement (pas la page).
    const list = el.closest('[role="tablist"]');
    if (list) {
      const lr = list.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      list.scrollLeft += er.left - lr.left - (lr.width - er.width) / 2;
    }
    const fixed = !!el.closest("nav, aside, header") || getComputedStyle(el).position === "fixed";
    if (!fixed) {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const top0 = window.innerWidth < 768 ? 72 : 24;
      const tip = tipH.current + GAP + 12;
      const visible = r.top >= top0 - 8 && r.bottom <= vh - 16;
      const room = vh - r.bottom >= tip || r.top >= tip;
      if (!visible || !room) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollBy({ top: r.top - top0, behavior: reduce ? "auto" : "smooth" });
      }
    }
    nextRef.current?.focus({ preventScroll: true });
  }, [step]);

  // Suivre la zone (défilement, redimensionnement, changements de mise en page).
  useLayoutEffect(() => {
    let raf = 0;
    let prev = "";
    const loop = () => {
      const el = step.el;
      const r = el && el.isConnected ? el.getBoundingClientRect() : null;
      const k = r ? `${r.x}|${r.y}|${r.width}|${r.height}|${window.innerWidth}|${window.innerHeight}` : `none|${window.innerWidth}|${window.innerHeight}`;
      if (k !== prev) {
        prev = k;
        setRect(r);
        setVp({ w: window.innerWidth, h: window.innerHeight });
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [step]);

  useLayoutEffect(() => {
    const h = tipRef.current?.offsetHeight;
    if (h && Math.abs(h - tipH.current) > 1) {
      tipH.current = h;
      setMeasured(h);
    }
  }, [i, vp.w]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(false);
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose]);

  if (!vp.w) return null;

  // Zone mise en avant, limitée à l'écran.
  const hole = rect
    ? (() => {
        const left = Math.max(4, rect.left - PAD);
        const top = Math.max(4, rect.top - PAD);
        const right = Math.min(vp.w - 4, rect.right + PAD);
        const bottom = Math.min(vp.h - 4, rect.bottom + PAD);
        return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
      })()
    : null;

  // Position de la bulle : sous la zone, sinon au-dessus, sinon en bas de l'écran.
  const w = Math.min(340, vp.w - 24);
  const need = measured + GAP + 8;
  let pos: React.CSSProperties;
  if (!hole) pos = { left: (vp.w - w) / 2, top: Math.max(12, (vp.h - measured) / 2) };
  else {
    const left = Math.min(Math.max(12, hole.left + hole.width / 2 - w / 2), vp.w - w - 12);
    if (vp.h - (hole.top + hole.height) >= need) pos = { left, top: hole.top + hole.height + GAP };
    else if (hole.top >= need) pos = { left, top: hole.top - GAP - measured };
    else pos = { left, top: Math.max(12, vp.h - measured - 12) };
  }

  return (
    <div data-tour-root className="fixed inset-0 z-[90]" aria-live="polite">
      {/* Bloque les clics sur la page pendant la visite */}
      <div className="absolute inset-0" onClick={() => undefined} />
      {/* Projecteur : la page s'assombrit autour de la zone */}
      <div
        className="pointer-events-none absolute rounded-2xl transition-all duration-300 ease-out motion-reduce:transition-none"
        style={
          hole
            ? { ...hole, boxShadow: "0 0 0 9999px rgba(4,5,7,0.78)" }
            : { left: vp.w / 2, top: vp.h / 2, width: 0, height: 0, boxShadow: "0 0 0 9999px rgba(4,5,7,0.82)" }
        }
      >
        {hole && <span key={i} className="tour-zoom absolute inset-0 rounded-2xl ring-2 ring-accent shadow-[0_0_30px_rgba(198,244,94,0.35)]" />}
      </div>

      <div
        key={`tip-${i}`}
        ref={tipRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        className="tour-tip absolute rounded-2xl border border-border-strong bg-surface p-4 shadow-2xl shadow-black/60"
        style={{ ...pos, width: w }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium tabular-nums text-subtle">
              {i + 1} / {steps.length}
            </span>
            {step.tier && PAYWALL_ENABLED && <Badge tone="violet">{step.tier}</Badge>}
          </div>
          <button type="button" onClick={() => onClose(false)} className="rounded-lg p-1 text-subtle hover:bg-surface-2 hover:text-fg" aria-label="Fermer la visite">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p id="tour-title" className="mt-1.5 font-semibold">{step.title}</p>
        {step.viaMore && <p className="mt-0.5 text-[11px] font-medium text-accent">Dans le menu « Plus »</p>}
        <p id="tour-text" className="mt-1 text-sm leading-relaxed text-muted">{step.text}</p>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${((i + 1) / steps.length) * 100}%` }} />
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          {i === 0 && active.auto ? (
            <button type="button" onClick={onDisable} className="text-[11px] text-subtle underline-offset-2 hover:text-fg hover:underline">
              Ne plus proposer
            </button>
          ) : (
            <button type="button" onClick={() => onClose(false)} className="text-xs text-muted hover:text-fg">
              Passer
            </button>
          )}
          <div className="flex gap-1.5">
            {i > 0 && (
              <Button size="icon" variant="ghost" onClick={() => go(-1)} aria-label="Précédent">
                <ArrowLeft />
              </Button>
            )}
            <Button ref={nextRef} size="sm" onClick={() => go(1)} className={cn(last && "min-w-24")}>
              {last ? (
                <>
                  <Check /> {active.chain ? "Suite" : "Terminer"}
                </>
              ) : (
                <>
                  Suivant <ArrowRight />
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Bouton « Visite » : relance la visite de la page courante. */
export function TourButton({ className }: { className?: string }) {
  const path = usePathname();
  const id = tourIdForPath(path);
  if (!id) return null;
  return (
    <Button variant="ghost" size="sm" className={className} onClick={() => window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: { id } }))} aria-label={TOURS[id].label}>
      <span aria-hidden className="flex h-4 w-4 items-center justify-center rounded-full border border-current text-[10px] font-bold">?</span> Visite
    </Button>
  );
}
