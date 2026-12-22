"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Loader2, Send, Sparkles, Undo2, X } from "lucide-react";
import { Badge, Button, Textarea } from "@/components/ui";
import { useApp, type PlanSnapshot } from "@/components/providers/AppProvider";
import { adjustContextSummary, applyAdjustments, calorieBounds, draftPer100, macroAdvice, GROUP_MUSCLES, mealForHour, MUSCLE_GROUP_FR, parseCommand, parseFoodLog, type AdjustAction } from "@/lib/engine";
import { FoodLogCard, type FoodLogMsg } from "@/components/app/FoodLogCard";
import type { MuscleGroup } from "@/lib/types";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";
import { hasFeature } from "@/lib/features";
import { getSupabase } from "@/lib/supabase/client";
import { cn, todayISO, uid } from "@/lib/utils";

interface Msg {
  id: string;
  role: "user" | "assistant";
  content: string;
  changes?: string[];
  ignored?: string[];
  source?: "llm" | "rules";
  note?: string;
  undo?: boolean;
  undone?: boolean;
  food?: FoodLogMsg;
}

const SUGGESTIONS = [
  "J'ai mangé 150 g de riz et 200 g de poulet ce midi",
  "Les jambes c'est mon point fort, mes points faibles : dos et pecs",
  "Je fais du foot le mardi",
  "C'est trop dur en ce moment",
  "Je veux sécher pour l'été",
  "Je préfère pecs-biceps / dos-triceps / jambes / épaules avec abdos à chaque séance",
  "Mes jours de salle changent chaque semaine",
  "Je peux y aller lundi, mercredi et samedi",
  "Je préfère les machines",
  "Je n'aime pas le brocoli ni le saumon",
  "Séances de 45 min",
  "J'ai tout le temps faim",
];

const NOT_UNDERSTOOD = `Je n'ai pas compris quoi changer : rien n'a été modifié. Dis-le avec un réglage précis, par exemple :
• Planning : « 4 séances par semaine », « pas le mardi », « rajoute une séance », « séances de 45 min »
• Objectif et niveau : « je veux sécher », « prise de masse », « c'est trop dur », « programme plus intense »
• Muscles : « mes bras sont trop petits », « les jambes c'est mon point fort », « PPL », « abdos à chaque séance »
• Cardio et sport : « plus de cardio », « je fais du foot le mardi », « 20 min de course le dimanche »
• Exercices : « je n'aime pas le squat », « plus de machines », « je n'ai pas de matériel »
• Nutrition : « j'ai tout le temps faim », « je ne mange pas de viande », « je n'aime pas le thon », « 3 repas par jour »
• Douleurs : « mon épaule me fait mal »
• Repas à noter : « j'ai mangé 150 g de riz et 2 œufs ce midi » (tu peux coller les valeurs de l'étiquette)`;

const FOOD_HELP = `Dis-moi ce que tu as mangé avec la quantité, par exemple « j'ai mangé 150 g de riz et 2 œufs ce midi ». Tu peux ajouter les valeurs de l'étiquette (« 149 kcal, 11 g de lipides… pour 100 g » ou « en tout »).`;

const TRAINING_ACTIONS = new Set<AdjustAction["type"]>([
  "add_extra_session",
  "remove_extra_sessions",
  "set_level",
  "set_split",
  "add_priority_muscles",
  "add_maintain_muscles",
  "clear_muscle_priorities",
  "set_abs_every_session",
  "set_sessions_per_week",
  "set_session_minutes",
  "set_training_days",
  "set_equipment_pref",
  "set_location",
  "add_exercises",
  "remove_added_exercises",
]);

const BUILTIN_EX = new Set(EXERCISES.map((e) => e.id));
const BUILTIN_FOOD = new Set(FOODS.map((f) => f.id));

/** Fenêtre flottante : la personne écrit ce qu'elle veut changer, le plan s'ajuste immédiatement. */
export function AdjustPanel() {
  const app = useApp();
  const { data, content, user, tier, mode } = app;
  const path = usePathname();
  // Pendant une séance (et dans le guide), la barre d'actions occupe le bas de l'écran : bouton masqué.
  const hidden = path?.startsWith("/app/training/session") || path === "/app/coach" || path === "/app/guide";
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [llm, setLlm] = useState<boolean | null>(null);
  const storageKey = user ? `bge.adjust.${user.id}` : null;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const snapshots = useRef(new Map<string, PlanSnapshot>());
  const listRef = useRef<HTMLDivElement>(null);

  // Le guide peut ouvrir ce panneau (bouton « Essayer »).
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener("bge:open-adjust", onOpen);
    return () => window.removeEventListener("bge:open-adjust", onOpen);
  }, []);
  useEffect(() => {
    if (!storageKey) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setMsgs((JSON.parse(raw) as Msg[]).map((m) => ({ ...m, undo: false })));
    } catch {
      /* historique illisible : ignoré */
    }
  }, [storageKey]);
  useEffect(() => {
    if (storageKey) localStorage.setItem(storageKey, JSON.stringify(msgs.slice(-30)));
  }, [msgs, storageKey]);
  useEffect(() => {
    if (!open || llm !== null) return;
    fetch("/api/status")
      .then((r) => r.json())
      .then((j) => setLlm(Boolean(j.coachLlm)))
      .catch(() => setLlm(false));
  }, [open, llm]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, open]);

  const aiAllowed = hasFeature(tier, "ai_adjust");
  const useLlm = llm === true && aiAllowed;
  const extra = useMemo(
    () => ({
      extraExercises: content.exercises.filter((e) => !BUILTIN_EX.has(e.id)).map((e) => ({ id: e.id, name: e.name, pattern: e.pattern, equipment: e.equipment })),
      extraFoods: content.foods.filter((f) => !BUILTIN_FOOD.has(f.id)).map((f) => ({ id: f.id, name: f.name })),
    }),
    [content.exercises, content.foods],
  );

  if (!data.plan || !data.questionnaire) return null;
  const q = data.questionnaire;
  const plan = data.plan;

  async function callLlm(text: string): Promise<{ reply: string; actions: AdjustAction[] } | { fallback: string }> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (mode === "supabase") {
      const { data: s } = await getSupabase().auth.getSession();
      if (s.session) headers.authorization = `Bearer ${s.session.access_token}`;
    }
    const history = msgs.slice(-6).map(({ role, content }) => ({ role, content: content.slice(0, 2000) }));
    const state = adjustContextSummary(q, plan.training, plan.nutrition.calories, plan.stepsTarget);
    const res = await fetch("/api/adjust", { method: "POST", headers, body: JSON.stringify({ message: text, state, history, ...extra }) });
    const j = (await res.json().catch(() => ({}))) as { reply?: string; actions?: AdjustAction[]; message?: string; error?: string };
    if (res.ok && typeof j.reply === "string") return { reply: j.reply, actions: j.actions ?? [] };
    return { fallback: j.message ?? j.error ?? "IA indisponible : analyse locale utilisée." };
  }

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;
    setInput("");
    setMsgs((m) => [...m, { id: uid(), role: "user", content: text }]);
    setBusy(true);
    // Repas décrit (« j'ai mangé… ») : carte de vérification puis ajout au journal, sans toucher au plan.
    const food = parseFoodLog(text, content.foods);
    if (food.intent && (food.items.length || food.refersToPrevious)) {
      try {
        let items = food.items;
        let meal = food.meal;
        let dayOffset = food.dayOffset;
        if (!items.length) {
          const lastFood = [...msgs].reverse().find((m) => m.food);
          const pending = lastFood?.food?.status === "pending" ? lastFood : undefined;
          if (lastFood?.food?.status === "added") {
            setMsgs((m) => [...m, { id: uid(), role: "assistant", content: `C'est déjà dans ton journal : ${lastFood.food!.items.map((i) => i.name).join(", ")}. Décris un nouveau repas pour l'ajouter aussi.` }]);
            return;
          }
          if (pending?.food) {
            await confirmFood(pending.id, pending.food);
            setMsgs((m) => [...m, { id: uid(), role: "assistant", content: "C'est noté dans ton journal (détail juste au-dessus)." }]);
            return;
          }
          for (const prev of [...msgs].reverse().filter((m) => m.role === "user").slice(0, 4)) {
            const p = parseFoodLog(prev.content, content.foods);
            if (p.items.length) {
              items = p.items;
              meal = meal ?? p.meal;
              dayOffset = p.dayOffset;
              break;
            }
          }
        }
        if (!items.length) {
          setMsgs((m) => [...m, { id: uid(), role: "assistant", content: FOOD_HELP }]);
          return;
        }
        const d = new Date();
        d.setDate(d.getDate() + dayOffset);
        const draft: FoodLogMsg = { items, meal: meal ?? mealForHour(new Date().getHours()), date: todayISO(d), status: "pending" };
        setMsgs((m) => [...m, { id: uid(), role: "assistant", content: "Vérifie les quantités et les valeurs, puis ajoute à ton journal :", food: draft }]);
      } finally {
        setBusy(false);
      }
      return;
    }
    const snap: PlanSnapshot = { questionnaire: q, plan, planValidated: data.planValidated, calorieOverride: data.calorieOverride, exerciseSwaps: data.exerciseSwaps, mealPlan: data.mealPlan };
    const ctx = { exercises: content.exercises, foods: content.foods, program: plan.training, currentCalories: plan.nutrition.calories, currentMacros: { proteinG: plan.nutrition.proteinG, carbsG: plan.nutrition.carbsG, fatG: plan.nutrition.fatG } };
    let reply = "";
    let actions: AdjustAction[] = [];
    let source: Msg["source"] = "rules";
    let note: string | undefined;
    try {
      if (useLlm) {
        const r = await callLlm(text);
        if ("fallback" in r) note = r.fallback;
        else {
          reply = r.reply;
          actions = r.actions;
          source = "llm";
        }
      }
      if (source === "rules") {
        const parsed = parseCommand(text, { ...ctx, questionnaire: q });
        actions = parsed.actions;
        if (!parsed.understood) {
          // Rien d'exploitable : on le dit franchement plutôt que de faire semblant d'avoir ajusté.
          setMsgs((m) => [...m, { id: uid(), role: "assistant", content: NOT_UNDERSTOOD, source: "rules", note }]);
          return;
        }
      }
      const result = applyAdjustments(q, actions, ctx);
      if (result.changes.length) {
        const before = plan.training.splitName;
        const next = await app.updateQuestionnaire(result.questionnaire, { calories: result.calories, stepsTarget: result.stepsTarget });
        if (next.training.splitName !== before) result.changes.push(`Nouvelle organisation : ${next.training.splitName}.`);
        if (actions.some((a) => TRAINING_ACTIONS.has(a.type))) {
          const t = next.training;
          for (const r of t.rationale) if (/est remplacée par une séance|organisation recommandée utilisée/.test(r)) result.changes.push(r);
          const byId = new Map(t.days.map((d) => [d.id, d]));
          const week = (t.rotation ?? t.days.map((d) => d.id)).map((id) => byId.get(id)).filter((d): d is NonNullable<typeof d> => Boolean(d));
          const extras = t.days.filter((d) => d.extra);
          const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
          if (week.length)
            result.changes.push(
              `Ta semaine : ${week.map((d) => `${d.name} (~${d.estimatedMinutes} min)`).join(" → ")}${extras.length ? ` + en plus : ${extras.map((d) => `${d.name}${d.extra?.weekday !== undefined ? ` (${DAYS[d.extra.weekday]})` : ""}`).join(", ")}` : ""}.`,
            );
          // Effet visible sur le volume : séries par semaine avant → après.
          const groups = [...new Set(actions.flatMap((a) => (a.type === "add_priority_muscles" || a.type === "add_maintain_muscles" || (a.type === "add_extra_session" && a.text === "booster") ? (a.ids ?? []) : [])))].filter((g): g is MuscleGroup => g in GROUP_MUSCLES);
          const sets = (vol: Partial<Record<string, number>>, g: MuscleGroup) => GROUP_MUSCLES[g].reduce((n, m) => n + (vol[m] ?? 0), 0);
          for (const g of groups) {
            const a = Math.round(sets(plan.training.weeklyVolume, g));
            const b = Math.round(sets(t.weeklyVolume, g));
            if (a !== b) result.changes.push(`${MUSCLE_GROUP_FR[g][0].toUpperCase()}${MUSCLE_GROUP_FR[g].slice(1)} : ${a} → ${b} séries par semaine.`);
          }
          if (actions.some((a) => a.type === "set_level") && !groups.length) {
            const total = (vol: Partial<Record<string, number>>) => Math.round(Object.values(vol).reduce<number>((n, v) => n + (v ?? 0), 0));
            const a = total(plan.training.weeklyVolume);
            const b = total(t.weeklyVolume);
            if (a !== b) result.changes.push(`Volume total : ${a} → ${b} séries par semaine.`);
          }
        }
        const macroChange = actions.some((a) => a.type === "set_macro" || a.type === "adjust_macro" || a.type === "reset_macros");
        if (macroChange) {
          // Bilan chiffré + où réduire concrètement (liste du jour et journal réel).
          const advice = macroAdvice({
            before: plan.nutrition,
            after: next.nutrition,
            q: result.questionnaire,
            foods: content.foods,
            logs: data.foodLogs,
            foodsById: app.foodsById,
            trainingDaysPerWeek: next.training.daysPerWeek,
            minKcal: calorieBounds(result.questionnaire, next, app.cfg).min,
            today: todayISO(),
          });
          result.changes = [...result.changes.filter((c) => !/^(Glucides|Lipides|Protéines) : /.test(c)), ...advice];
          if (!reply) reply = "C'est ajusté. Tes menus et ta liste du jour suivent ces objectifs ; voici où réduire concrètement :";
        }
        if (result.calories !== undefined && result.calories !== null && next.nutrition.calories !== result.calories)
          result.changes.push(`Calories ajustées à ${next.nutrition.calories} kcal pour rester dans les limites de sécurité.`);
        const id = uid();
        snapshots.current.set(id, snap);
        setMsgs((m) => [...m, { id, role: "assistant", content: reply || "C'est fait, ton plan est à jour :", changes: result.changes, ignored: result.ignored, source, note, undo: true }]);
      } else {
        setMsgs((m) => [
          ...m,
          { id: uid(), role: "assistant", content: reply || (result.ignored.length ? "Je ne peux pas l'appliquer tel quel :" : "Rien à changer : c'est déjà le cas dans ton plan."), ignored: result.ignored, source, note },
        ]);
      }
    } catch (e) {
      setMsgs((m) => [...m, { id: uid(), role: "assistant", content: `Impossible d'appliquer l'ajustement : ${e instanceof Error ? e.message : String(e)}`, source }]);
    } finally {
      setBusy(false);
    }
  }

  const setFood = (id: string, food: FoodLogMsg) => setMsgs((m) => m.map((x) => (x.id === id ? { ...x, food } : x)));

  async function confirmFood(id: string, food: FoodLogMsg) {
    const missing = food.items.filter((it) => !draftPer100(it)?.kcal);
    if (missing.length) {
      setFood(id, { ...food, error: `Indique les calories de : ${missing.map((it) => it.name).join(", ")} (ou retire-le).` });
      return;
    }
    const logIds: string[] = [];
    try {
      for (const it of food.items) {
        const p = draftPer100(it)!;
        if (it.source === "database" && it.foodId)
          logIds.push(await app.addFoodLog({ date: food.date, meal: food.meal, foodId: it.foodId, grams: it.grams }));
        else
          logIds.push(
            await app.addFoodLog({
              date: food.date,
              meal: food.meal,
              foodId: `free:${it.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`,
              grams: it.grams,
              foodSnapshot: { name: it.name.trim() || "Aliment", kcal: p.kcal, protein: p.protein, carbs: p.carbs, fat: p.fat, fiber: 0 },
            }),
          );
      }
      setFood(id, { ...food, status: "added", logIds, error: undefined });
    } catch (e) {
      for (const lid of logIds) await app.deleteFoodLog(lid).catch(() => undefined);
      setFood(id, { ...food, error: `Ajout impossible : ${e instanceof Error ? e.message : String(e)}` });
    }
  }

  async function undoFood(id: string, food: FoodLogMsg) {
    for (const lid of food.logIds ?? []) await app.deleteFoodLog(lid);
    setFood(id, { ...food, status: "undone" });
  }

  async function undo(id: string) {
    const snap = snapshots.current.get(id);
    if (!snap) return;
    await app.restoreSnapshot(snap);
    snapshots.current.delete(id);
    setMsgs((m) => m.map((x) => (x.id === id ? { ...x, undo: false, undone: true } : x)));
  }

  return (
    <>
      {!open && !hidden && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 z-30 flex items-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-semibold text-black shadow-lg shadow-black/40 transition hover:brightness-110 md:bottom-6 md:right-6"
          aria-label="Ajuster mon plan avec l'IA"
        >
          <Sparkles className="h-4 w-4" /> Ajuster
        </button>
      )}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-end bg-black/50 md:bg-transparent md:p-6 md:pointer-events-none" onClick={() => setOpen(false)}>
          <section
            role="dialog"
            aria-label="Ajuster mon plan"
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto flex h-[85dvh] w-full flex-col rounded-t-3xl border border-border bg-surface shadow-2xl animate-fade-up md:h-[min(640px,85dvh)] md:w-[400px] md:rounded-3xl"
          >
            <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <Sparkles className="h-4 w-4 text-accent" /> Ajuster mon plan
                </p>
                <p className="text-[11px] text-muted">
                  {useLlm ? "IA en langage naturel · appliqué instantanément" : llm === null ? "Connexion…" : "Moteur intégré · appliqué instantanément, annulable"}
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Fermer">
                <X />
              </Button>
            </header>

            <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {msgs.length === 0 && (
                <div className="text-sm text-muted">
                  <p>Dis-moi ce qui ne te convient pas : jours, durée, machines, exercices, aliments, faim, douleurs… Je modifie ton programme et ta nutrition tout de suite, et tu peux annuler.</p>
                  <p className="mt-2">Tu peux aussi noter un repas : « j&apos;ai mangé 150 g de riz et 2 œufs ce midi », avec les valeurs de l&apos;étiquette si tu les as.</p>
                </div>
              )}
              {msgs.map((m) => (
                <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                  <div className={cn("max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm", m.role === "user" ? "bg-accent/15 text-fg" : "border border-border bg-surface-2")}>
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    {m.changes && m.changes.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs text-muted">
                        {m.changes.map((c, i) => (
                          <li key={i} className="flex gap-1.5">
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-success" /> <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {m.food && (
                      <FoodLogCard
                        food={m.food}
                        onChange={(f) => setFood(m.id, f)}
                        onConfirm={() => void confirmFood(m.id, m.food!)}
                        onUndo={() => void undoFood(m.id, m.food!)}
                        onNavigate={() => setOpen(false)}
                      />
                    )}
                    {m.ignored && m.ignored.length > 0 && <p className="mt-2 text-[11px] text-amber">{m.ignored.join(" ")}</p>}
                    {m.note && <p className="mt-2 text-[11px] text-subtle">{m.note}</p>}
                    <div className="mt-2 flex items-center gap-2">
                      {m.role === "assistant" && m.source && <Badge tone={m.source === "llm" ? "violet" : "neutral"}>{m.source === "llm" ? "IA" : "Moteur"}</Badge>}
                      {m.undo && (
                        <button type="button" onClick={() => undo(m.id)} className="flex items-center gap-1 text-[11px] text-muted underline-offset-2 hover:text-fg hover:underline">
                          <Undo2 className="h-3 w-3" /> Annuler
                        </button>
                      )}
                      {m.undone && <span className="text-[11px] text-subtle">Annulé</span>}
                    </div>
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> J&apos;ajuste ton plan…
                </div>
              )}
            </div>

            <div className="border-t border-border p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:pb-3">
              {msgs.length < 2 && (
                <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => send(s)} disabled={busy} className="shrink-0 rounded-full border border-border bg-surface-2 px-3 py-1.5 text-xs text-muted transition hover:border-accent/50 hover:text-fg">
                      {s}
                    </button>
                  ))}
                </div>
              )}
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send(input);
                }}
              >
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value.slice(0, 1000))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send(input);
                    }
                  }}
                  rows={2}
                  placeholder="Ex. je ne peux pas le jeudi, et plus de machines pour le dos"
                  aria-label="Ta demande d'ajustement"
                  className="min-h-0 flex-1 resize-none"
                />
                <Button type="submit" size="icon" disabled={busy || input.trim().length < 2} aria-label="Envoyer">
                  <Send />
                </Button>
              </form>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
