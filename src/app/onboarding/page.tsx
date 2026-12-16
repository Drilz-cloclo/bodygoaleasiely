"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Loader2, Save, ShieldCheck, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button, Input, Label, Progress, Select, Textarea } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { ChoiceCards, MultiChips, NumberStepper } from "@/components/onboarding/fields";
import { BodyGallery, TargetPicker } from "@/components/onboarding/BodyPickers";
import { readField, SCREENS, SECTIONS, writeField, type Draft, type Screen } from "@/components/onboarding/screens";
import { ageFromBirthDate, validateQuestionnaire } from "@/lib/engine";
import type { BodyFatMethod, Questionnaire } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LocalImportCard } from "@/components/onboarding/LocalImportCard";
import { localSnapshotFor, type LocalSnapshotSummary } from "@/lib/store/localImport";

const DRAFT_KEY = "bge.onboarding.draft";
const DEFAULTS: Draft = { sleepHours: 7, allergies: [], dislikes: [], motivations: [], injuries: [], medical: [] };

export default function OnboardingPage() {
  return (
    <Suspense fallback={null}>
      <Onboarding />
    </Suspense>
  );
}

function Onboarding() {
  const app = useApp();
  const { ready, user, data } = app;
  const router = useRouter();
  const params = useSearchParams();
  const editMode = params.get("edit") === "1";
  const [draft, setDraft] = useState<Draft>(DEFAULTS);
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Compte en ligne tout neuf + programme créé sur cet appareil avant les comptes : proposer de le récupérer.
  const [localImport, setLocalImport] = useState<LocalSnapshotSummary | null>(null);
  useEffect(() => {
    if (!ready || !user || app.mode !== "supabase" || data.questionnaire || editMode) return;
    setLocalImport(localSnapshotFor(user.id));
  }, [ready, user, app.mode, data.questionnaire, editMode]);

  // Garde : il faut une session.
  useEffect(() => {
    if (ready && !user) router.replace("/auth");
  }, [ready, user, router]);

  // Restauration du brouillon (sauvegarde automatique) ou du questionnaire existant.
  useEffect(() => {
    if (!ready || !user || loaded) return;
    const key = `${DRAFT_KEY}.${user.id}`;
    let restored: { draft: Draft; index: number } | null = null;
    try {
      const raw = localStorage.getItem(key);
      if (raw) restored = JSON.parse(raw);
    } catch {
      /* brouillon illisible : on repart de zéro */
    }
    if (editMode && data.questionnaire) {
      const start = params.get("step");
      const i = start ? Math.max(0, SCREENS.findIndex((s) => s.id === start)) : 0;
      setDraft({ ...DEFAULTS, ...data.questionnaire });
      setIndex(i);
      setConsent(data.profile?.consentHealthData ?? false);
    } else if (restored) {
      setDraft({ ...DEFAULTS, ...restored.draft });
      setIndex(Math.min(restored.index, SCREENS.length - 1));
    } else {
      setDraft({ ...DEFAULTS, firstName: data.profile?.displayName ?? user.displayName ?? "" });
    }
    setConsent((c) => c || (data.profile?.consentHealthData ?? false));
    setLoaded(true);
  }, [ready, user, loaded, editMode, data.questionnaire, data.profile, params]);

  useEffect(() => {
    if (!loaded || !user || editMode) return;
    localStorage.setItem(`${DRAFT_KEY}.${user.id}`, JSON.stringify({ draft, index }));
  }, [draft, index, loaded, user, editMode]);

  useEffect(() => () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
  }, []);

  const visible = useMemo(() => SCREENS.filter((s) => !s.when || s.when(draft)), [draft]);
  const screen = visible[Math.min(index, visible.length - 1)];
  const sectionIdx = SECTIONS.indexOf(screen.section);
  const progress = ((index + 1) / visible.length) * 100;
  const valid = isValid(screen, draft, consent);
  const isLast = index === visible.length - 1;

  const go = useCallback(
    (delta: 1 | -1) => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      setDir(delta);
      setError(null);
      setIndex((i) => Math.max(0, Math.min(visible.length - 1, i + delta)));
      if (typeof window !== "undefined") window.scrollTo({ top: 0 });
    },
    [visible.length],
  );

  const update = (d: Draft, autoAdvance = false) => {
    // Cohérence : si le niveau change, l'ancienneté doit rester compatible.
    if (d.level !== draft.level && d.trainingYears) {
      const ok = { beginner: ["none", "lt1", "1to3"], intermediate: ["lt1", "1to3", "3to5", "gt5"], advanced: ["1to3", "3to5", "gt5"] }[d.level!];
      if (ok && !ok.includes(d.trainingYears)) d = { ...d, trainingYears: undefined };
    }
    if (d.sex === "male" && d.medical?.includes("pregnancy")) d = { ...d, medical: d.medical.filter((m) => m !== "pregnancy"), hipCm: undefined };
    setDraft(d);
    if (autoAdvance && !isLast) {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      advanceTimer.current = setTimeout(() => go(1), 280);
    }
  };

  async function finish() {
    setError(null);
    const q = toQuestionnaire(draft);
    const errs = validateQuestionnaire(q);
    if (errs.length) {
      setError(errs.join(" "));
      return;
    }
    setBusy(true);
    try {
      if (data.profile && (!data.profile.consentHealthData || data.profile.displayName !== q.firstName)) {
        await app.saveProfile({ ...data.profile, consentHealthData: true, displayName: q.firstName || data.profile.displayName });
      }
      await app.submitQuestionnaire(q);
      if (user) localStorage.removeItem(`${DRAFT_KEY}.${user.id}`);
      router.push("/onboarding/generating");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement) && valid) {
      e.preventDefault();
      if (isLast) void finish();
      else go(1);
    }
  }

  if (!ready || !loaded || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted" />
      </div>
    );
  }

  if (localImport) {
    return (
      <LocalImportCard
        summary={localImport}
        onDone={(imported) => {
          setLocalImport(null);
          if (imported) router.replace("/app");
        }}
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col" onKeyDown={onKey}>
      <header className="sticky top-0 z-20 border-b border-border/60 bg-bg/85 backdrop-blur-lg">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-3">
          <Logo href={data.questionnaire ? "/app" : "/"} />
          <div className="flex items-center gap-2 text-xs text-muted">
            {!editMode && (
              <span className="hidden items-center gap-1.5 sm:flex">
                <Save className="h-3.5 w-3.5" /> Sauvegarde automatique
              </span>
            )}
            {data.questionnaire && (
              <Button variant="ghost" size="sm" onClick={() => router.push("/app")}>
                <X /> Quitter
              </Button>
            )}
          </div>
        </div>
        <div className="mx-auto max-w-3xl px-5 pb-3">
          <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
            <span>
              <span className="font-semibold text-fg">{screen.section}</span> · étape {sectionIdx + 1}/{SECTIONS.length}
            </span>
            <span className="tabular-nums">{Math.round(progress)} %</span>
          </div>
          <Progress value={progress} className="h-1.5" />
          <div className="mt-2 hidden gap-1 sm:flex">
            {SECTIONS.map((s, i) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  const target = visible.findIndex((x) => x.section === s);
                  if (target >= 0 && (target <= index || editMode)) {
                    setDir(target > index ? 1 : -1);
                    setIndex(target);
                  }
                }}
                className={cn("flex-1 truncate rounded-md px-1 py-1 text-[10px] transition", i === sectionIdx ? "bg-surface-3 text-fg" : i < sectionIdx ? "text-muted hover:text-fg" : "text-subtle")}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 pb-36 pt-8 md:pt-12">
        <div key={screen.id} className={cn(dir === 1 ? "animate-fade-up" : "animate-fade-in")}>
          <h1 className="text-2xl font-semibold leading-tight tracking-tight md:text-3xl">{screen.title(draft)}</h1>
          {screen.subtitle && <p className="mt-2 text-sm text-muted">{screen.subtitle}</p>}
          <div className="mt-8">
            <ScreenBody screen={screen} draft={draft} update={update} consent={consent} setConsent={setConsent} />
          </div>
          {error && (
            <p role="alert" className="mt-6 flex gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </p>
          )}
        </div>
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border/60 bg-bg/90 backdrop-blur-lg">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-5 py-4">
          <Button variant="ghost" onClick={() => go(-1)} disabled={index === 0 || busy}>
            <ArrowLeft /> Retour
          </Button>
          <div className="flex items-center gap-2">
            {screen.optional && !isLast && (
              <Button variant="ghost" onClick={() => go(1)}>
                Passer
              </Button>
            )}
            {isLast ? (
              <Button size="lg" onClick={finish} disabled={!valid || busy}>
                {busy ? <Loader2 className="animate-spin" /> : <Check />} Générer mon plan
              </Button>
            ) : (
              <Button size="lg" onClick={() => go(1)} disabled={!valid}>
                Continuer <ArrowRight />
              </Button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}

function ScreenBody({ screen, draft, update, consent, setConsent }: { screen: Screen; draft: Draft; update: (d: Draft, auto?: boolean) => void; consent: boolean; setConsent: (v: boolean) => void }) {
  const k = screen.kind;
  switch (k.type) {
    case "text":
      return (
        <Input
          autoFocus
          value={(draft[k.field] as string) ?? ""}
          onChange={(e) => update({ ...draft, [k.field]: e.target.value.slice(0, 40) })}
          placeholder={k.placeholder}
          className="h-16 rounded-2xl text-xl"
          aria-label={screen.title(draft)}
        />
      );
    case "date": {
      const v = draft.birthDate ?? "";
      const age = v ? ageFromBirthDate(v) : NaN;
      return (
        <div>
          <Input type="date" value={v} max={new Date().toISOString().slice(0, 10)} min="1920-01-01" onChange={(e) => update({ ...draft, birthDate: e.target.value })} className="h-16 rounded-2xl text-xl" aria-label="Date de naissance" />
          {Number.isFinite(age) && (
            <p className={cn("mt-4 text-sm", age < 18 ? "text-danger" : "text-muted")}>
              {age < 18 ? "BodyGoalEasiely est réservé aux adultes (18 ans et plus)." : (
                <>Tu as <span className="font-semibold text-fg">{age} ans</span>.</>
              )}
            </p>
          )}
        </div>
      );
    }
    case "number":
      return (
        <NumberStepper value={draft[k.field]} onChange={(v) => update({ ...draft, [k.field]: v })} min={k.min} max={k.max} step={k.step} unit={k.unit} placeholder={k.placeholder} id={k.field} />
      );
    case "slider": {
      const v = draft[k.field] ?? 7;
      return (
        <div>
          <p className="text-center text-5xl font-semibold tabular-nums">
            {v.toLocaleString("fr-FR")}
            <span className="ml-1 text-xl text-muted">{k.unit}</span>
          </p>
          <input type="range" min={k.min} max={k.max} step={k.step} value={v} onChange={(e) => update({ ...draft, [k.field]: Number(e.target.value) })} className="mt-6 w-full" aria-label="Heures de sommeil" />
          <div className="mt-1 flex justify-between text-xs text-subtle">
            <span>{k.min} h</span>
            <span>{k.max} h et +</span>
          </div>
          {v < 6 && <p className="mt-4 rounded-xl border border-amber/30 bg-amber/10 px-4 py-3 text-xs text-amber">Moins de 6 h : la récupération et la régulation de l&apos;appétit peuvent en souffrir. Le programme en tiendra compte.</p>}
        </div>
      );
    }
    case "choice":
      return <ChoiceCards options={k.options(draft)} value={readField(draft, k.field)} onSelect={(v) => update(writeField(draft, k.field, v), true)} columns={k.columns} />;
    case "multi": {
      const values = (draft[k.field] as string[]) ?? [];
      return (
        <div>
          <MultiChips options={k.options(draft)} values={values} onChange={(v) => update({ ...draft, [k.field]: v } as Draft)} noneLabel={k.noneLabel} />
          {k.field === "medical" && values.length > 0 && (
            <div className="mt-6 space-y-4">
              <div className="flex gap-3 rounded-2xl border border-amber/30 bg-amber/10 p-4 text-sm">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber" />
                <p className="text-fg/90">
                  Merci de l&apos;avoir indiqué. Le plan sera volontairement plus prudent. Avant de modifier ton alimentation ou ton activité,
                  parle-en à ton médecin ou à un professionnel de santé qui connaît ta situation.
                </p>
              </div>
              {values.includes("other") && (
                <div>
                  <Label htmlFor="mednotes">Précise si tu le souhaites (facultatif)</Label>
                  <Input id="mednotes" value={draft.medicalNotes ?? ""} onChange={(e) => update({ ...draft, medicalNotes: e.target.value.slice(0, 200) })} placeholder="Ex. asthme, traitement en cours…" />
                </div>
              )}
            </div>
          )}
          {k.field === "injuries" && values.length > 0 && (
            <p className="mt-6 text-xs text-muted">
              Une douleur qui persiste, augmente ou s&apos;accompagne d&apos;un gonflement mérite l&apos;avis d&apos;un médecin ou d&apos;un kinésithérapeute.
            </p>
          )}
        </div>
      );
    }
    case "currentBody":
      return draft.sex ? <BodyGallery sex={draft.sex} value={draft.currentBody} onSelect={(v) => update({ ...draft, currentBody: v }, true)} /> : <NeedSex />;
    case "targetBody":
      return draft.sex ? <TargetPicker draft={draft} onSelect={(v) => update({ ...draft, targetBody: v })} /> : <NeedSex />;
    case "measurements":
      return <Measurements draft={draft} update={update} />;
    case "dislikes":
      return <Dislikes draft={draft} update={update} />;
    case "weekdays":
      return <WeekdayPicker draft={draft} update={update} />;
    case "notes":
      return (
        <div>
          <Textarea
            value={draft.extraNotes ?? ""}
            onChange={(e) => update({ ...draft, extraNotes: e.target.value.slice(0, 800) })}
            rows={6}
            placeholder="Ex. Je travaille en horaires décalés, la salle est bondée le soir, je n'aime pas le squat barre, je mange au self le midi…"
            aria-label="Informations complémentaires"
          />
          <p className="mt-2 text-right text-[11px] text-subtle">{(draft.extraNotes ?? "").length}/800</p>
        </div>
      );
    case "consent":
      return <Consent draft={draft} consent={consent} setConsent={setConsent} />;
  }
}

const WEEKDAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

function WeekdayPicker({ draft, update }: { draft: Draft; update: (d: Draft) => void }) {
  const target = draft.daysPerWeek ?? 3;
  const days = draft.trainingDays ?? [];
  const toggle = (i: number) => {
    const next = days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort((a, b) => a - b);
    update({ ...draft, trainingDays: next });
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {WEEKDAYS.map((d, i) => (
          <button
            key={d}
            type="button"
            aria-pressed={days.includes(i)}
            onClick={() => toggle(i)}
            className={cn("rounded-2xl border px-4 py-4 text-sm font-medium transition", days.includes(i) ? "border-accent bg-accent/10 text-fg" : "border-border bg-surface hover:border-border-strong")}
          >
            {d}
          </button>
        ))}
      </div>
      <p className={cn("mt-4 text-sm", days.length && days.length !== target ? "text-amber" : "text-muted")}>
        {days.length === 0
          ? `Choisis ${target} jours, ou passe : on répartira les séances avec des jours de repos intercalés.`
          : days.length === target
            ? `Parfait : ${target} séances placées sur ces jours.`
            : `Sélectionne exactement ${target} jours (${days.length} choisis), ou ajuste le nombre de séances à l'étape « jours par semaine ».`}
      </p>
    </div>
  );
}

function NeedSex() {
  return <p className="text-sm text-muted">Indique d&apos;abord ton sexe physiologique (étape Profil) pour afficher les silhouettes adaptées.</p>;
}

function Measurements({ draft, update }: { draft: Draft; update: (d: Draft) => void }) {
  const num = (s: string) => (s === "" ? undefined : Number(s.replace(",", ".")));
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold">Je connais mon taux de masse grasse</h2>
        <p className="mt-1 text-xs text-muted">Seules les mesures DEXA ou par plis cutanés sont jugées assez fiables pour la formule Katch-McArdle.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="bf">Masse grasse (%)</Label>
            <Input id="bf" inputMode="decimal" type="number" min={3} max={65} value={draft.measuredBodyFat ?? ""} onChange={(e) => update({ ...draft, measuredBodyFat: num(e.target.value) })} />
          </div>
          <div>
            <Label htmlFor="bfm">Méthode</Label>
            <Select id="bfm" value={draft.bodyFatMethod && draft.bodyFatMethod !== "navy" ? draft.bodyFatMethod : ""} onChange={(e) => update({ ...draft, bodyFatMethod: (e.target.value || undefined) as BodyFatMethod | undefined })}>
              <option value="">Choisir…</option>
              <option value="dexa">DEXA (scanner)</option>
              <option value="calipers">Plis cutanés (pince)</option>
              <option value="impedance">Balance à impédance</option>
            </Select>
          </div>
        </div>
      </section>
      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold">Ou mes tours (mètre ruban)</h2>
        <p className="mt-1 text-xs text-muted">Taille au niveau du nombril, cou sous la pomme d&apos;Adam{draft.sex === "female" ? ", hanches au plus large" : ""}. Méthode US Navy.</p>
        <div className={cn("mt-4 grid gap-3", draft.sex === "female" ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
          <div>
            <Label htmlFor="waist">Tour de taille (cm)</Label>
            <Input id="waist" inputMode="decimal" type="number" min={40} max={200} value={draft.waistCm ?? ""} onChange={(e) => update({ ...draft, waistCm: num(e.target.value) })} />
          </div>
          <div>
            <Label htmlFor="neck">Tour de cou (cm)</Label>
            <Input id="neck" inputMode="decimal" type="number" min={20} max={70} value={draft.neckCm ?? ""} onChange={(e) => update({ ...draft, neckCm: num(e.target.value) })} />
          </div>
          {draft.sex === "female" && (
            <div>
              <Label htmlFor="hip">Tour de hanches (cm)</Label>
              <Input id="hip" inputMode="decimal" type="number" min={50} max={220} value={draft.hipCm ?? ""} onChange={(e) => update({ ...draft, hipCm: num(e.target.value) })} />
            </div>
          )}
        </div>
      </section>
      <p className="text-xs text-subtle">Les photos de progression se gèrent plus tard, dans un espace privé, uniquement si tu le souhaites.</p>
    </div>
  );
}

function Dislikes({ draft, update }: { draft: Draft; update: (d: Draft) => void }) {
  const { content } = useApp();
  const [q, setQ] = useState("");
  const values = draft.dislikes ?? [];
  const list = content.foods.filter((f) => !f.custom && (q.length < 2 || f.name.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un aliment…" aria-label="Rechercher un aliment" />
      {values.length > 0 && <p className="mt-3 text-xs text-muted">{values.length} aliment(s) exclu(s)</p>}
      <div className="mt-4 flex max-h-[46vh] flex-wrap gap-2 overflow-y-auto pr-1">
        {list.map((f) => {
          const sel = values.includes(f.id);
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={sel}
              onClick={() => update({ ...draft, dislikes: sel ? values.filter((x) => x !== f.id) : [...values, f.id] })}
              className={cn("rounded-full border px-3 py-1.5 text-xs transition", sel ? "border-danger/50 bg-danger/10 text-danger line-through" : "border-border bg-surface text-muted hover:text-fg")}
            >
              {f.name.replace(/\s*\(.*\)$/, "")}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Consent({ draft, consent, setConsent }: { draft: Draft; consent: boolean; setConsent: (v: boolean) => void }) {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-surface p-5 text-sm text-muted">
        <div className="flex items-center gap-2 font-semibold text-fg">
          <ShieldCheck className="h-5 w-5 text-accent" /> Tes données, ton contrôle
        </div>
        <ul className="mt-3 list-disc space-y-1.5 pl-5">
          <li>Tes réponses (poids, mesures, douleurs, situation de santé) servent uniquement à calculer ton plan.</li>
          <li>Elles ne sont ni vendues ni partagées. Tu peux les exporter ou les supprimer à tout moment dans les paramètres.</li>
          <li>Les résultats sont des estimations, pas un avis médical, et aucune silhouette n&apos;est garantie.</li>
        </ul>
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-surface-2 p-4 text-sm">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-accent)]" />
        <span>
          J&apos;accepte que mes données de santé soient traitées pour générer et adapter mon plan{draft.firstName ? `, ${draft.firstName}` : ""}. Je peux retirer ce consentement à tout moment.
        </span>
      </label>
    </div>
  );
}

function isValid(s: Screen, d: Draft, consent: boolean): boolean {
  const k = s.kind;
  switch (k.type) {
    case "text":
      return !!d.firstName && d.firstName.trim().length >= 1;
    case "date": {
      if (!d.birthDate) return false;
      const a = ageFromBirthDate(d.birthDate);
      return Number.isFinite(a) && a >= 18 && a <= 100;
    }
    case "number": {
      const v = d[k.field];
      return typeof v === "number" && v >= k.min && v <= k.max;
    }
    case "slider":
      return true;
    case "choice": {
      const v = readField(d, k.field);
      return v !== undefined && k.options(d).some((o) => o.value === v);
    }
    case "multi":
      return k.field === "motivations" ? (d.motivations?.length ?? 0) > 0 : true;
    case "currentBody":
      return !!d.currentBody;
    case "targetBody":
      return !!d.targetBody;
    case "measurements": {
      if (d.measuredBodyFat !== undefined && (!(d.measuredBodyFat > 3 && d.measuredBodyFat < 65) || !d.bodyFatMethod)) return false;
      if (d.waistCm !== undefined && !(d.waistCm >= 40 && d.waistCm <= 200)) return false;
      if (d.neckCm !== undefined && !(d.neckCm >= 20 && d.neckCm <= 70)) return false;
      if (d.hipCm !== undefined && !(d.hipCm >= 50 && d.hipCm <= 220)) return false;
      return true;
    }
    case "dislikes":
      return true;
    case "weekdays":
      return !d.trainingDays?.length || d.trainingDays.length === d.daysPerWeek;
    case "notes":
      return true;
    case "consent":
      return consent;
  }
}

function toQuestionnaire(d: Draft): Questionnaire {
  const q = { ...d } as Questionnaire;
  q.firstName = (d.firstName ?? "").trim();
  q.obstacle = d.obstacle ?? "";
  q.demotivator = d.demotivator ?? "";
  q.reminders = !!d.reminders;
  if (q.measuredBodyFat === undefined) delete q.bodyFatMethod;
  if (q.sex === "male") delete q.hipCm;
  if (q.structure !== "structured" || q.trainingDays?.length !== q.daysPerWeek) delete q.trainingDays;
  if (q.location !== "gym") delete q.equipmentPref;
  if (!q.priorityMuscles?.length) delete q.priorityMuscles;
  q.maintainMuscles = q.maintainMuscles?.filter((g) => !(q.priorityMuscles ?? []).includes(g));
  if (!q.maintainMuscles?.length) delete q.maintainMuscles;
  q.extraNotes = d.extraNotes?.trim() || undefined;
  if (!q.extraNotes) delete q.extraNotes;
  return q;
}
