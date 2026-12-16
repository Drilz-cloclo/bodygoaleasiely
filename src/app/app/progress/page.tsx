"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Camera, ImagePlus, Loader2, Lock, Plus, Scale, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardDescription, CardTitle, EmptyState, Input, Label, Select, Switch, Tabs, useToast } from "@/components/ui";
import { PageHeader } from "@/components/app/AppShell";
import { FeatureGate } from "@/components/app/FeatureGate";
import { LineTrend } from "@/components/charts/LineTrend";
import { WeightChart } from "@/components/charts/WeightChart";
import { CheckInDialog } from "@/components/progress/CheckInDialog";
import { useApp } from "@/components/providers/AppProvider";
import { downscaleImage } from "@/lib/store/photoStore";
import { periodReview, weightSeries, weightTrendPerWeek, type PeriodReview } from "@/lib/engine";
import type { ProgressPhoto } from "@/lib/types";
import { cn, fmt, todayISO } from "@/lib/utils";

type Tab = "tracking" | "photos" | "reviews";
const POSE_LABEL = { front: "Face", side: "Profil", back: "Dos" } as const;

export default function ProgressPage() {
  return (
    <Suspense fallback={null}>
      <Progress />
    </Suspense>
  );
}

function Progress() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (params.get("tab") as Tab) || "tracking";
  const [checkIn, setCheckIn] = useState(false);
  return (
    <div>
      <PageHeader title="Progrès" subtitle="Tes mesures, tes photos et tes bilans." actions={<Button data-tour="pg-checkin" onClick={() => setCheckIn(true)}><Plus /> Point du jour</Button>} />
      <Tabs value={tab} onChange={(t) => router.replace(`/app/progress?tab=${t}`, { scroll: false })} items={[{ value: "tracking", label: "Suivi" }, { value: "photos", label: "Photos" }, { value: "reviews", label: "Bilans" }]} className="mb-5 w-fit" />
      {tab === "tracking" && <Tracking onAdd={() => setCheckIn(true)} />}
      {tab === "photos" && <Photos />}
      {tab === "reviews" && <Reviews />}
      <CheckInDialog open={checkIn} onClose={() => setCheckIn(false)} />
    </div>
  );
}

function Tracking({ onAdd }: { onAdd: () => void }) {
  const { data, deleteProgress } = useApp();
  const toast = useToast();
  const series = useMemo(() => weightSeries(data.progress), [data.progress]);
  const trend = useMemo(() => weightTrendPerWeek(data.progress, 28), [data.progress]);
  const waist = data.progress.filter((p) => p.waistCm).map((p) => ({ date: p.date, value: p.waistCm! }));
  const logs = [...data.progress].sort((a, b) => b.date.localeCompare(a.date));
  const [range, setRange] = useState<30 | 90 | 365>(90);
  const cut = new Date();
  cut.setDate(cut.getDate() - range);
  const shown = series.filter((p) => p.date >= todayISO(cut));

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Poids</CardTitle>
            <CardDescription>
              {trend && trend.points >= 4
                ? `Tendance sur 4 semaines : ${trend.slopeKgPerWeek > 0 ? "+" : ""}${trend.slopeKgPerWeek.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg / semaine (régression sur ${trend.points} pesées).`
                : "La tendance apparaît après quelques pesées réparties sur 2 semaines."}
            </CardDescription>
          </div>
          <Tabs value={String(range) as "30" | "90" | "365"} onChange={(v) => setRange(Number(v) as 30 | 90 | 365)} items={[{ value: "30", label: "30 j" }, { value: "90", label: "90 j" }, { value: "365", label: "1 an" }]} />
        </div>
        <div className="mt-4">
          {shown.length >= 2 ? <WeightChart series={shown} height={280} /> : <EmptyState icon={<Scale />} title="Pas assez de pesées sur la période" action={<Button size="sm" onClick={onAdd}>Ajouter une pesée</Button>} />}
        </div>
      </Card>
      {waist.length >= 2 && (
        <FeatureGate feature="full_stats" title="Courbe du tour de taille" compact>
          <Card>
            <CardTitle>Tour de taille</CardTitle>
            <CardDescription>Un bon indicateur complémentaire : il peut baisser même quand le poids stagne.</CardDescription>
            <div className="mt-4"><LineTrend data={waist} unit="cm" label="Tour de taille" color="var(--color-cyan)" /></div>
          </Card>
        </FeatureGate>
      )}
      <Card className="p-0">
        <div className="px-5 pt-5"><CardTitle>Historique</CardTitle></div>
        {logs.length === 0 ? (
          <div className="p-5"><EmptyState title="Aucune donnée" text="Ajoute ton premier point du jour : poids, pas, sommeil, énergie." /></div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wider text-muted">
                <tr className="border-b border-border">
                  <th className="px-5 py-2 font-medium">Date</th><th className="px-2 py-2 text-right font-medium">Poids</th><th className="px-2 py-2 text-right font-medium">Pas</th><th className="px-2 py-2 text-right font-medium">Sommeil</th><th className="px-2 py-2 text-right font-medium">Énergie</th><th className="px-2 py-2 text-right font-medium">Taille</th><th className="px-5 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.slice(0, 60).map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-2">{fmt.date(p.date, { weekday: "short", day: "numeric", month: "short" })}{p.note && <span className="block text-[11px] text-subtle">{p.note}</span>}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.weightKg ? fmt.kg(p.weightKg) : "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.steps !== undefined ? fmt.int(p.steps) : "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.sleepHours !== undefined ? `${p.sleepHours.toLocaleString("fr-FR")} h` : "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.energy ? `${p.energy}/5` : "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.waistCm ? `${p.waistCm} cm` : "—"}</td>
                    <td className="px-5 py-2 text-right"><button type="button" onClick={async () => { await deleteProgress(p.id); toast("Entrée supprimée"); }} className="rounded p-1 text-subtle hover:text-danger" aria-label="Supprimer l'entrée"><Trash2 className="h-3.5 w-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Photos() {
  const { data, saveProfile, addPhoto, deletePhoto } = useApp();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pose, setPose] = useState<ProgressPhoto["pose"]>("front");
  const [date, setDate] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const consent = data.profile?.consentPhotos ?? false;
  const photos = [...data.photos].sort((a, b) => b.date.localeCompare(a.date));

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Formats acceptés : images (JPEG, PNG, HEIC converti…)", "error");
    if (file.size > 15 * 1024 * 1024) return toast("Image trop lourde (15 Mo maximum).", "error");
    setBusy(true);
    try {
      const small = await downscaleImage(file); // recompression JPEG : supprime aussi les métadonnées (EXIF, GPS)
      await addPhoto(small, date, pose);
      toast("Photo ajoutée à ton espace privé");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Échec de l'envoi", "error");
    } finally {
      setBusy(false);
    }
  }

  if (!consent) {
    return (
      <Card className="mx-auto max-w-xl text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-3"><Lock className="h-5 w-5 text-accent" /></span>
        <CardTitle className="mt-4 text-base">Photos de progression (facultatif)</CardTitle>
        <p className="mt-2 text-sm text-muted">
          Tes photos sont stockées dans un espace privé, accessible uniquement par toi{data.profile && " "}: elles ne sont jamais partagées ni utilisées pour entraîner une IA. Les métadonnées (lieu, appareil) sont supprimées à l&apos;envoi.
        </p>
        <div className="mt-5 flex items-center justify-center gap-3 text-sm">
          <Switch checked={false} onChange={async () => { if (data.profile) { await saveProfile({ ...data.profile, consentPhotos: true }); toast("Consentement enregistré"); } }} label="Autoriser le stockage de mes photos" />
          J&apos;autorise le stockage privé de mes photos
        </div>
        <p className="mt-3 text-[11px] text-subtle">Tu peux retirer ce consentement à tout moment dans les paramètres (tes photos seront alors supprimées).</p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label htmlFor="ph-date">Date</Label>
            <Input id="ph-date" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} className="w-44" />
          </div>
          <div>
            <Label htmlFor="ph-pose">Angle</Label>
            <Select id="ph-pose" value={pose} onChange={(e) => setPose(e.target.value as ProgressPhoto["pose"])} className="w-36">
              <option value="front">Face</option><option value="side">Profil</option><option value="back">Dos</option>
            </Select>
          </div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
          <Button onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <ImagePlus />} Ajouter une photo</Button>
        </div>
        <p className="mt-3 text-[11px] text-subtle">Conseil : même lumière, même heure (le matin), même distance. Les variations de lumière changent beaucoup le rendu.</p>
      </Card>
      {photos.length === 0 ? (
        <EmptyState icon={<Camera />} title="Aucune photo" text="Une photo toutes les 2 à 4 semaines suffit pour visualiser l'évolution." />
      ) : (
        <>
          <FeatureGate feature="advanced_tracking" title="Comparateur avant / après">
            <Comparator photos={photos} />
          </FeatureGate>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((p) => (
              <figure key={p.id} className="group relative overflow-hidden rounded-2xl border border-border bg-surface">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`Photo ${POSE_LABEL[p.pose]} du ${fmt.date(p.date)}`} className="aspect-[3/4] w-full object-cover" />
                <figcaption className="flex items-center justify-between px-3 py-2 text-xs">
                  <span>{fmt.date(p.date, { day: "numeric", month: "short", year: "numeric" })} · {POSE_LABEL[p.pose]}</span>
                  <button type="button" onClick={async () => { await deletePhoto(p); toast("Photo supprimée"); }} className="rounded p-1 text-subtle hover:text-danger" aria-label="Supprimer la photo"><Trash2 className="h-3.5 w-3.5" /></button>
                </figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Comparator({ photos }: { photos: ProgressPhoto[] }) {
  const sorted = [...photos].sort((a, b) => a.date.localeCompare(b.date));
  const [a, setA] = useState(sorted[0]?.id);
  const [b, setB] = useState(sorted.at(-1)?.id);
  const [split, setSplit] = useState(50);
  const pa = sorted.find((p) => p.id === a);
  const pb = sorted.find((p) => p.id === b);
  const label = (p: ProgressPhoto) => `${fmt.date(p.date, { day: "numeric", month: "short", year: "numeric" })} · ${POSE_LABEL[p.pose]}`;
  return (
    <Card>
      <CardTitle>Avant / après</CardTitle>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Select value={a} onChange={(e) => setA(e.target.value)} aria-label="Photo avant">{sorted.map((p) => <option key={p.id} value={p.id}>Avant : {label(p)}</option>)}</Select>
        <Select value={b} onChange={(e) => setB(e.target.value)} aria-label="Photo après">{sorted.map((p) => <option key={p.id} value={p.id}>Après : {label(p)}</option>)}</Select>
      </div>
      {pa && pb && (
        <div className="relative mx-auto mt-4 aspect-[3/4] w-full max-w-md overflow-hidden rounded-2xl border border-border">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pb.url} alt="Après" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pa.url} alt="Avant" className="h-full w-full object-cover" />
          </div>
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${split}%` }} />
          <Badge className="absolute left-3 top-3">Avant</Badge>
          <Badge tone="accent" className="absolute right-3 top-3">Après</Badge>
        </div>
      )}
      <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} className="mx-auto mt-3 block w-full max-w-md" aria-label="Curseur de comparaison" />
    </Card>
  );
}

function Reviews() {
  const { data, foodsById } = useApp();
  const plan = data.plan!;
  const now = useMemo(() => new Date(), []);
  const week = useMemo(() => periodReview(data, plan, foodsById, now, 7), [data, plan, foodsById, now]);
  const month = useMemo(() => periodReview(data, plan, foodsById, now, 28), [data, plan, foodsById, now]);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <ReviewCard title="Bilan de la semaine" r={week} />
      <FeatureGate feature="deep_analysis" title="Bilan mensuel approfondi">
        <ReviewCard title="Bilan des 4 dernières semaines" r={month} />
      </FeatureGate>
    </div>
  );
}

function ReviewCard({ title, r }: { title: string; r: PeriodReview }) {
  const cells: [string, string][] = [
    ["Poids moyen", r.weightEndAvg !== null ? fmt.kg(r.weightEndAvg) : "—"],
    ["Variation", r.weightChangeKg !== null ? `${r.weightChangeKg > 0 ? "+" : ""}${r.weightChangeKg.toLocaleString("fr-FR")} kg` : "—"],
    ["Séances", `${r.workoutsDone} / ${r.workoutsPlanned}`],
    ["Séries", String(r.setsCompleted)],
    ["Calories (moy.)", r.avgKcal !== null ? `${fmt.int(r.avgKcal)} kcal` : "—"],
    ["Protéines (moy.)", r.avgProtein !== null ? `${r.avgProtein} g` : "—"],
    ["Pas (moy.)", r.avgSteps !== null ? fmt.int(r.avgSteps) : "—"],
    ["Sommeil (moy.)", r.avgSleep !== null ? `${r.avgSleep.toLocaleString("fr-FR")} h` : "—"],
  ];
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      <CardDescription>Du {fmt.date(r.start, { day: "numeric", month: "long" })} au {fmt.date(r.end, { day: "numeric", month: "long" })} · {r.weighIns} pesée(s), {r.foodDays} jour(s) de journal</CardDescription>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cells.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-surface-2 p-3">
            <dt className="text-[11px] text-muted">{k}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {r.highlights.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-success">Points positifs</p>
          <ul className="mt-1 space-y-1 text-sm text-muted">{r.highlights.map((h) => <li key={h}>• {h}</li>)}</ul>
        </div>
      )}
      {r.focus.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold text-amber">Pistes pour la suite</p>
          <ul className="mt-1 space-y-1 text-sm text-muted">{r.focus.map((h) => <li key={h}>• {h}</li>)}</ul>
        </div>
      )}
      <p className={cn("mt-4 text-[11px] text-subtle")}>Les moyennes de poids comparent le début et la fin de la période pour lisser les variations d&apos;eau.</p>
    </Card>
  );
}
