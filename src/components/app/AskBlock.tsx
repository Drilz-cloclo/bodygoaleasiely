"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { fillTemplate, type Ask, type Choice, type MenuId } from "@/lib/engine";
import { cn } from "@/lib/utils";

/** Boutons de réponse rapide sous un message de l'assistant : choix, choix multiples ou nombre. */
export function AskBlock({ ask, disabled, onSend, onMenu, onNavigate }: { ask: Ask; disabled?: boolean; onSend: (text: string) => void; onMenu: (id: MenuId) => void; onNavigate: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [value, setValue] = useState("");
  const [hint, setHint] = useState<string | null>(null);

  const chip = (c: Choice, i: number) => {
    const cls = cn(
      "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs transition",
      c.label.startsWith("←") ? "border-transparent text-subtle hover:text-fg" : "border-border bg-surface text-fg hover:border-accent/60 hover:bg-accent/10",
    );
    if (c.href)
      return (
        <Link key={i} href={c.href} onClick={onNavigate} className={cls}>
          {c.label} <ArrowRight className="h-3 w-3" />
        </Link>
      );
    return (
      <button key={i} type="button" disabled={disabled} onClick={() => (c.menu ? onMenu(c.menu) : c.send && onSend(c.send))} className={cls}>
        {c.label}
      </button>
    );
  };

  return (
    <div className="mt-2.5 space-y-2">
      {ask.kind === "multi" && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {ask.options.map((o) => {
              const on = picked.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setHint(null);
                    setPicked((p) => (on ? p.filter((x) => x !== o.value) : [...p, o.value]));
                  }}
                  className={cn("inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs transition", on ? "border-accent bg-accent/20 text-fg" : "border-border bg-surface text-muted hover:text-fg")}
                >
                  {on && <Check className="h-3 w-3" />} {o.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const min = ask.min ?? 1;
              if (picked.length < min) return setHint(min > 1 ? `Choisis au moins ${min} options.` : "Choisis au moins une option.");
              // Garde l'ordre d'affichage (lundi avant mercredi…).
              onSend(fillTemplate(ask.template, ask.options.map((o) => o.value).filter((v) => picked.includes(v))));
              setPicked([]);
            }}
            className="rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-black transition hover:brightness-110"
          >
            {ask.submit}
            {picked.length ? ` (${picked.length})` : ""}
          </button>
        </>
      )}
      {ask.kind === "number" && (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(value.replace(",", "."));
            if (!Number.isFinite(n) || n < ask.min || n > ask.max) return setHint(`Indique une valeur entre ${ask.min.toLocaleString("fr-FR")} et ${ask.max.toLocaleString("fr-FR")} ${ask.unit}.`);
            onSend(ask.template.replace("{n}", String(n).replace(".", ",")));
            setValue("");
          }}
        >
          <input
            type="text"
            inputMode="decimal"
            value={value}
            onChange={(e) => {
              setHint(null);
              setValue(e.target.value.slice(0, 8));
            }}
            placeholder={ask.placeholder}
            aria-label={`Valeur en ${ask.unit}`}
            className="w-24 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm tabular-nums text-fg"
          />
          <span className="text-xs text-muted">{ask.unit}</span>
          <button type="submit" disabled={disabled} className="rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-black transition hover:brightness-110">
            Valider
          </button>
        </form>
      )}
      {hint && <p className="text-[11px] text-amber">{hint}</p>}
      {(ask.kind === "choices" ? ask.choices : (ask.choices ?? [])).length > 0 && (
        <div className="flex flex-wrap gap-1.5">{(ask.kind === "choices" ? ask.choices : (ask.choices ?? [])).map(chip)}</div>
      )}
    </div>
  );
}
