"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Bot, Check, Cpu, Eraser, Loader2, Send, User, Wand2 } from "lucide-react";
import { Badge, Button, Card, Textarea, useToast } from "@/components/ui";
import { PageHeader } from "@/components/app/AppShell";
import { FeatureGate } from "@/components/app/FeatureGate";
import { useApp } from "@/components/providers/AppProvider";
import { applyAdjustments, buildCoachContext, parseCommand, ruleBasedAnswer, trainingAnswer, type AdjustAction } from "@/lib/engine";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Msg = {
  role: "user" | "assistant";
  content: string;
  source?: "llm" | "rules";
  note?: string;
  /** Modification du programme détectée dans la question : proposée, appliquée d'un geste. */
  proposal?: { actions: AdjustAction[]; changes: string[]; applied?: boolean };
};

const SUGGESTIONS = [
  "120 kg × 12 au développé couché guidé en 1re série, je fais quoi ?",
  "C'est quoi ma séance aujourd'hui ?",
  "Combien je mets au squat ?",
  "Pourquoi mon poids stagne ?",
  "Combien de calories dois-je manger ?",
  "J'ai une semaine chargée, comment m'organiser ?",
  "Mes performances baissent, que faire ?",
  "Comment organiser mes repas ?",
  "Comment améliorer mon programme ?",
];

export default function CoachPage() {
  return (
    <div>
      <PageHeader title="Coach" subtitle="Des réponses basées sur tes données réelles et sur les calculs du moteur." />
      <FeatureGate feature="ai_coach" title="Coach IA">
        <Chat />
      </FeatureGate>
    </div>
  );
}

function Chat() {
  const app = useApp();
  const { data, foodsById, content, cfg, mode } = app;
  const toast = useToast();
  const key = `bge.coach.${data.profile?.id}`;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const exById = useMemo(() => new Map(content.exercises.map((e) => [e.id, e])), [content.exercises]);

  useEffect(() => {
    try { setMsgs(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch { setMsgs([]); }
  }, [key]);
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(msgs.slice(-40)));
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, key]);

  // Évite un appel voué à l'échec (501) quand aucune clé n'est configurée côté serveur
  const [llmAvailable, setLlmAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((j) => setLlmAvailable(Boolean(j.coachLlm)))
      .catch(() => setLlmAvailable(null));
  }, []);

  async function ask(question: string) {
    const qtext = question.trim();
    if (!qtext || busy) return;
    setInput("");
    const ctx = buildCoachContext(data, foodsById, exById, cfg);
    if (!ctx) return;
    // Calcul du moteur pour cette question (charges, séance du jour) : utilisé tel quel ou transmis à l'IA.
    ctx.analysis.engineAnswer = trainingAnswer(qtext, data, content.exercises, cfg);
    const proposal = ctx.analysis.engineAnswer ? undefined : detectProposal(qtext);
    const history = msgs.map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { role: "user", content: qtext }]);
    setBusy(true);
    let answer: Msg | null = null;
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (mode === "supabase") {
        const { data: s } = await getSupabase().auth.getSession();
        if (s.session) headers.authorization = `Bearer ${s.session.access_token}`;
      }
      if (llmAvailable === false) throw new NoLlm();
      const res = await fetch("/api/coach", { method: "POST", headers, body: JSON.stringify({ question: qtext, context: ctx, history }) });
      const j = (await res.json().catch(() => ({}))) as { answer?: string; fallback?: boolean; message?: string; error?: string };
      if (res.ok && j.answer) answer = { role: "assistant", content: j.answer, source: "llm", proposal };
      else answer = { role: "assistant", content: ruleAnswer(qtext, ctx, proposal), source: "rules", proposal, note: j.message ?? j.error ?? (res.status === 501 ? "Coach IA non configuré sur ce serveur : réponse du moteur à règles." : undefined) };
    } catch (e) {
      answer = {
        role: "assistant",
        content: ruleAnswer(qtext, ctx, proposal),
        source: "rules",
        proposal,
        note: e instanceof NoLlm ? "Coach IA non configuré sur ce serveur : réponse du moteur à règles." : "Hors ligne : réponse du moteur à règles.",
      };
    }
    setMsgs((m) => [...m, answer!]);
    setBusy(false);
  }

  function detectProposal(text: string): Msg["proposal"] {
    const q = data.questionnaire;
    const plan = data.plan;
    if (!q || !plan) return undefined;
    const actx = { exercises: content.exercises, foods: content.foods, program: plan.training, currentCalories: data.calorieOverride ?? plan.nutrition.calories };
    const parsed = parseCommand(text, { ...actx, questionnaire: q });
    if (!parsed.understood) return undefined;
    const res = applyAdjustments(q, parsed.actions, actx);
    return res.changes.length ? { actions: parsed.actions, changes: res.changes } : undefined;
  }

  function ruleAnswer(text: string, ctx: NonNullable<ReturnType<typeof buildCoachContext>>, proposal: Msg["proposal"]) {
    if (proposal) return "**C'est une modification de ton programme.** Voici ce que je peux appliquer tout de suite :";
    return ruleBasedAnswer(text, ctx, data, content.exercises, cfg);
  }

  async function applyProposal(index: number) {
    const m = msgs[index];
    const q = data.questionnaire;
    const plan = data.plan;
    if (!m?.proposal || !q || !plan) return;
    const actx = { exercises: content.exercises, foods: content.foods, program: plan.training, currentCalories: data.calorieOverride ?? plan.nutrition.calories };
    const res = applyAdjustments(q, m.proposal.actions, actx);
    await app.updateQuestionnaire(res.questionnaire, { calories: res.calories, stepsTarget: res.stepsTarget });
    setMsgs((all) => all.map((x, i) => (i === index && x.proposal ? { ...x, proposal: { ...x.proposal, applied: true } } : x)));
    toast("Programme mis à jour.");
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
      <Card data-tour="coach-chat" className="flex min-h-[60vh] flex-col p-0">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {msgs.length === 0 && (
            <div className="py-10 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet/15 text-violet"><Bot className="h-6 w-6" /></span>
              <p className="mt-3 font-semibold">Pose ta question</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted">Le coach distingue tes données (faits), les calculs du moteur (estimations) et ses hypothèses. Il n&apos;invente aucune mesure et ne pose pas de diagnostic.</p>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-xl", m.role === "user" ? "bg-surface-3" : "bg-violet/15 text-violet")}>
                {m.role === "user" ? <User className="h-4 w-4" /> : m.source === "rules" ? <Cpu className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </span>
              <div className={cn("max-w-[85%] rounded-2xl px-4 py-3 text-sm", m.role === "user" ? "bg-accent/10 text-fg" : "border border-border bg-surface-2")}>
                {m.role === "assistant" && (
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Badge tone={m.source === "llm" ? "violet" : "cyan"}>{m.source === "llm" ? "Coach IA" : "Analyse du moteur"}</Badge>
                    {m.note && <span className="text-[11px] text-subtle">{m.note}</span>}
                  </div>
                )}
                <RichText text={m.content} />
                {m.proposal && (
                  <div className="mt-3 rounded-xl border border-accent/30 bg-accent/[0.06] p-3">
                    <ul className="space-y-1 text-xs">
                      {m.proposal.changes.map((c) => (
                        <li key={c} className="flex gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" /> {c}
                        </li>
                      ))}
                    </ul>
                    <Button size="sm" className="mt-3" disabled={m.proposal.applied} onClick={() => applyProposal(i)}>
                      {m.proposal.applied ? <><Check /> Appliqué</> : <><Wand2 /> Appliquer à mon programme</>}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Le coach analyse tes données…</p>}
          <div ref={endRef} />
        </div>
        <form data-tour="coach-input" onSubmit={(e) => { e.preventDefault(); void ask(input); }} className="flex items-end gap-2 border-t border-border p-3">
          <Textarea value={input} onChange={(e) => setInput(e.target.value.slice(0, 1000))} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(input); } }} placeholder="Ex. Mon poids ne bouge plus depuis 2 semaines…" className="min-h-11 flex-1 resize-none" aria-label="Question pour le coach" rows={1} />
          <Button type="submit" size="icon" className="h-11 w-11" disabled={busy || input.trim().length < 2} aria-label="Envoyer"><Send /></Button>
        </form>
      </Card>
      <div className="space-y-3">
        <Card data-tour="coach-faq" className="p-4">
          <p className="text-xs font-semibold text-muted">Questions fréquentes</p>
          <div className="mt-2 flex flex-col gap-1.5">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => ask(s)} disabled={busy} className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-left text-xs transition hover:border-violet/40 disabled:opacity-50">{s}</button>
            ))}
          </div>
        </Card>
        {msgs.length > 0 && <Button variant="ghost" size="sm" onClick={() => setMsgs([])}><Eraser /> Effacer la conversation</Button>}
        <p className="text-[11px] text-subtle">La conversation est conservée uniquement sur cet appareil. Les questions envoyées au coach IA contiennent un résumé de tes données (pas tes photos).</p>
      </div>
    </div>
  );
}

/** Rendu Markdown minimal et sûr (pas de HTML injecté) : titres, gras, italique, listes. */
function RichText({ text }: { text: string }) {
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part.startsWith("_") && part.endsWith("_") && part.length > 2 ? <em key={i} className="text-muted">{part.slice(1, -1)}</em> : <Fragment key={i}>{part}</Fragment>,
    );
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="prose-coach space-y-2 leading-relaxed">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*([-•*]|\d+\.)\s+/.test(l))) {
          return <ul key={i} className="space-y-1 pl-4">{lines.map((l, k) => <li key={k} className="list-disc">{inline(l.replace(/^\s*([-•*]|\d+\.)\s+/, ""))}</li>)}</ul>;
        }
        return (
          <div key={i}>
            {lines.map((l, k) => {
              const h = l.match(/^#{1,4}\s+(.*)/);
              if (h) return <p key={k} className="font-semibold">{inline(h[1])}</p>;
              if (/^\s*[-•*]\s+/.test(l)) return <p key={k} className="pl-3">• {inline(l.replace(/^\s*[-•*]\s+/, ""))}</p>;
              return <p key={k}>{inline(l)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

class NoLlm extends Error {}
