"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Bell, Check, CreditCard, Download, ShieldCheck, Trash2, User } from "lucide-react";
import { Badge, Button, Card, CardDescription, CardTitle, Dialog, Input, Label, Switch, Tabs, useToast } from "@/components/ui";
import { buttonVariants } from "@/components/ui/variants";
import { PageHeader } from "@/components/app/AppShell";
import { InstallApp } from "@/components/app/InstallApp";
import { useApp } from "@/components/providers/AppProvider";
import { PAYWALL_ENABLED, TIER_INFO } from "@/lib/features";
import { notificationsSupported, readReminders, writeReminders, type ReminderSettings } from "@/lib/services/reminders";
import { getSupabase } from "@/lib/supabase/client";
import { cn, downloadJson } from "@/lib/utils";
import type { Tier } from "@/lib/types";

type Tab = "profile" | "privacy" | "reminders" | "subscription";
const TABS: Tab[] = ["profile", "privacy", "reminders", "subscription"];

export default function SettingsPage() {
  return (
    <Suspense>
      <Settings />
    </Suspense>
  );
}

function Settings() {
  const params = useSearchParams();
  const router = useRouter();
  const initial = params.get("tab") as Tab | null;
  const [tab, setTab] = useState<Tab>(initial && TABS.includes(initial) ? initial : "profile");
  useEffect(() => {
    const t = params.get("tab") as Tab | null;
    if (t && TABS.includes(t)) setTab(t);
  }, [params]);

  return (
    <div>
      <PageHeader title="Paramètres" subtitle={PAYWALL_ENABLED ? "Profil, confidentialité, rappels et abonnement." : "Profil, confidentialité et rappels."} />
      <Tabs
        value={tab}
        onChange={(t) => {
          setTab(t);
          router.replace(`/app/settings?tab=${t}`, { scroll: false });
        }}
        items={[
          { value: "profile", label: "Profil" },
          { value: "privacy", label: "Confidentialité" },
          { value: "reminders", label: "Rappels" },
          ...(PAYWALL_ENABLED ? [{ value: "subscription" as Tab, label: "Abonnement" }] : []),
        ]}
        className="mb-5"
      />
      {tab === "profile" && <ProfileTab />}
      {tab === "privacy" && <PrivacyTab />}
      {tab === "reminders" && <RemindersTab />}
      {tab === "subscription" && (PAYWALL_ENABLED ? <SubscriptionTab /> : <ProfileTab />)}
    </div>
  );
}

function ProfileTab() {
  const app = useApp();
  const toast = useToast();
  const p = app.data.profile!;
  const [name, setName] = useState(p.displayName);
  const [saving, setSaving] = useState(false);
  const valid = name.trim().length >= 1 && name.trim().length <= 60;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardTitle className="flex items-center gap-2"><User className="h-4 w-4 text-accent" /> Identité</CardTitle>
        <div className="mt-4 space-y-3">
          <div>
            <Label htmlFor="name">Prénom ou pseudo</Label>
            <Input id="name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </div>
          {app.user?.email && (
            <div>
              <Label>Adresse e-mail</Label>
              <p className="text-sm text-muted">{app.user.email}</p>
            </div>
          )}
          <p className="text-xs text-muted">Mode : {app.mode === "local" ? "données stockées dans ce navigateur" : "compte synchronisé (Supabase)"}</p>
          <Button
            disabled={!valid || saving || name.trim() === p.displayName}
            onClick={async () => {
              setSaving(true);
              try {
                await app.saveProfile({ ...p, displayName: name.trim() });
                toast("Profil enregistré");
              } catch (e) {
                toast(e instanceof Error ? e.message : "Erreur", "error");
              } finally {
                setSaving(false);
              }
            }}
          >
            Enregistrer
          </Button>
        </div>
      </Card>
      <InstallApp />
      <Card>
        <CardTitle>Objectif et questionnaire</CardTitle>
        <CardDescription>Ton plan est recalculé à partir de tes nouvelles réponses. Ton historique est conservé.</CardDescription>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/onboarding?edit=1&step=targetBody" className={buttonVariants({ variant: "primary" })}>Changer de physique visé</Link>
          <Link href="/onboarding?edit=1" className={buttonVariants({ variant: "outline" })}>Modifier toutes mes réponses</Link>
          <Link href="/app/plan" className={buttonVariants({ variant: "ghost" })}>Voir mon plan</Link>
        </div>
      </Card>
    </div>
  );
}

function PrivacyTab() {
  const app = useApp();
  const toast = useToast();
  const p = app.data.profile!;
  const [confirmPhotos, setConfirmPhotos] = useState(false);
  const [confirmHealth, setConfirmHealth] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [busy, setBusy] = useState(false);

  async function exportData() {
    try {
      const data = await app.repo.exportAll();
      downloadJson(`bodygoaleasily-export-${new Date().toISOString().slice(0, 10)}.json`, data);
      toast("Export téléchargé");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Export impossible", "error");
    }
  }

  async function withdrawPhotos() {
    setBusy(true);
    try {
      for (const ph of app.data.photos) await app.deletePhoto(ph);
      await app.saveProfile({ ...p, consentPhotos: false });
      toast("Consentement retiré, photos supprimées");
      setConfirmPhotos(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erreur", "error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    setBusy(true);
    try {
      await app.repo.deleteAccount();
      // Rechargement complet : évite que la garde de l'espace connecté redirige vers /auth entre-temps
      window.location.replace("/?deleted=1");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Suppression impossible", "error");
      setBusy(false);
      // Si la session a été fermée pendant la suppression, on quitte l'espace connecté.
      await app.refresh();
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-accent" /> Consentements</CardTitle>
        <CardDescription>Tu peux retirer chaque consentement à tout moment. Chaque changement est horodaté.</CardDescription>
        <div className="mt-4 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Données de santé</p>
              <p className="text-xs text-muted">Poids, mensurations, contraintes médicales : nécessaires pour calculer ton plan.</p>
            </div>
            <Switch
              checked={p.consentHealthData}
              onChange={(v) => (v ? app.saveProfile({ ...p, consentHealthData: true }) : setConfirmHealth(true))}
              label="Données de santé"
            />
          </div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Photos de progression</p>
              <p className="text-xs text-muted">{app.data.photos.length} photo(s) stockée(s). Retirer le consentement les supprime.</p>
            </div>
            <Switch
              checked={p.consentPhotos}
              onChange={(v) => (v ? app.saveProfile({ ...p, consentPhotos: true }) : setConfirmPhotos(true))}
              label="Photos"
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardTitle>Tes données</CardTitle>
        <CardDescription>
          {app.mode === "local"
            ? "Tout est stocké dans ce navigateur : rien n'est envoyé à un serveur, sauf tes questions au coach IA et tes recherches d'aliments (sans donnée personnelle)."
            : "Tes données sont protégées par des règles d'accès par utilisateur. Tes photos sont dans un espace privé."}
        </CardDescription>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportData}><Download /> Exporter mes données (JSON)</Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}><Trash2 /> Supprimer mon compte</Button>
        </div>
        <p className="mt-3 text-xs text-muted">
          <Link href="/legal/privacy" className="underline underline-offset-2 hover:text-fg">Politique de confidentialité</Link>
        </p>
      </Card>

      <Dialog open={confirmPhotos} onClose={() => setConfirmPhotos(false)} title="Retirer le consentement photos ?">
        <p className="text-sm text-muted">Tes {app.data.photos.length} photo(s) seront définitivement supprimées.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmPhotos(false)}>Annuler</Button>
          <Button variant="danger" disabled={busy} onClick={withdrawPhotos}>Retirer et supprimer</Button>
        </div>
      </Dialog>

      <Dialog open={confirmHealth} onClose={() => setConfirmHealth(false)} title="Retirer le consentement santé ?">
        <p className="text-sm text-muted">
          Sans ce consentement, l&apos;application ne peut plus personnaliser ton plan. Tes données restent stockées tant que tu ne les supprimes pas :
          pour les effacer, supprime ton compte.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmHealth(false)}>Annuler</Button>
          <Button
            variant="danger"
            onClick={async () => {
              await app.saveProfile({ ...p, consentHealthData: false });
              setConfirmHealth(false);
              toast("Consentement retiré");
            }}
          >
            Retirer
          </Button>
        </div>
      </Dialog>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Supprimer définitivement ton compte">
        <p className="text-sm text-muted">
          Profil, questionnaire, plans, séances, journal, mesures et photos seront supprimés. Cette action est irréversible. Pense à exporter tes données avant.
        </p>
        <Label htmlFor="confirm-del" className="mt-4 block">Tape SUPPRIMER pour confirmer</Label>
        <Input id="confirm-del" value={deleteText} onChange={(e) => setDeleteText(e.target.value)} autoComplete="off" />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Annuler</Button>
          <Button variant="danger" disabled={deleteText !== "SUPPRIMER" || busy} onClick={deleteAccount}>Supprimer</Button>
        </div>
      </Dialog>
    </div>
  );
}

function RemindersTab() {
  const app = useApp();
  const toast = useToast();
  const uid = app.user!.id;
  const [s, setS] = useState<ReminderSettings>({ enabled: false, time: "19:00" });
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  useEffect(() => {
    setS(readReminders(uid));
    setPerm(notificationsSupported() ? Notification.permission : "unsupported");
  }, [uid]);

  function save(next: ReminderSettings) {
    setS(next);
    writeReminders(uid, next);
  }

  async function toggle(v: boolean) {
    if (v && perm !== "granted" && perm !== "unsupported") {
      const r = await Notification.requestPermission();
      setPerm(r);
      if (r !== "granted") {
        toast("Notifications refusées par le navigateur : le rappel s'affichera dans l'application.", "error");
      }
    }
    save({ ...s, enabled: v });
    await app.repo.recordConsent("reminders", v).catch(() => undefined);
    toast(v ? "Rappels activés" : "Rappels désactivés");
  }

  return (
    <Card className="max-w-xl">
      <CardTitle className="flex items-center gap-2"><Bell className="h-4 w-4 text-accent" /> Rappel quotidien</CardTitle>
      <CardDescription>
        Un seul rappel par jour, uniquement si tu n&apos;as encore rien noté. Il s&apos;affiche quand l&apos;application est ouverte dans ton navigateur.
      </CardDescription>
      <div className="mt-4 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm">Activer le rappel</span>
          <Switch checked={s.enabled} onChange={toggle} label="Rappel quotidien" />
        </div>
        <div>
          <Label htmlFor="rtime">Heure</Label>
          <Input id="rtime" type="time" value={s.time} disabled={!s.enabled} onChange={(e) => e.target.value && save({ ...s, time: e.target.value, lastShown: undefined })} className="w-36" />
        </div>
        <p className="text-xs text-muted">
          Notifications du navigateur :{" "}
          {perm === "granted" ? "autorisées" : perm === "denied" ? "bloquées (modifiable dans les réglages du navigateur)" : perm === "unsupported" ? "non prises en charge" : "pas encore demandées"}
        </p>
      </div>
    </Card>
  );
}

function SubscriptionTab() {
  const app = useApp();
  const toast = useToast();
  const [stripe, setStripe] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<Tier | null>(null);
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((j) => setStripe(Boolean(j.stripe)))
      .catch(() => setStripe(false));
  }, []);

  async function checkout(t: Tier) {
    setBusy(t);
    try {
      const { data } = await getSupabase().auth.getSession();
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ tier: t }),
      });
      const j = await res.json();
      if (!res.ok || !j.url) throw new Error(j.error ?? "Paiement indisponible");
      window.location.href = j.url;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Paiement indisponible", "error");
      setBusy(null);
    }
  }

  async function portal() {
    setBusy("free");
    try {
      const { data } = await getSupabase().auth.getSession();
      const res = await fetch("/api/stripe/portal", { method: "POST", headers: { authorization: `Bearer ${data.session?.access_token ?? ""}` } });
      const j = await res.json();
      if (!res.ok || !j.url) throw new Error(j.error ?? "Portail indisponible");
      window.location.href = j.url;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Portail indisponible", "error");
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {app.mode === "local" && (
        <Card className="border-violet/30 bg-violet/[0.05]">
          <p className="text-sm">
            <strong>Mode local (démonstration).</strong> Aucun paiement : tu peux changer de forfait librement pour tester les fonctionnalités.
            En production, le forfait est attribué par le paiement Stripe ou par un administrateur.
          </p>
        </Card>
      )}
      {app.mode === "supabase" && stripe === false && (
        <Card>
          <p className="text-sm text-muted">Le paiement en ligne n&apos;est pas encore activé sur cette instance. Un administrateur peut attribuer un forfait depuis l&apos;espace d&apos;administration.</p>
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {(Object.keys(TIER_INFO) as Tier[]).map((t) => {
          const info = TIER_INFO[t];
          const current = app.tier === t;
          return (
            <Card key={t} className={cn("flex flex-col", current && "border-accent/50")}>
              <div className="flex items-center justify-between">
                <CardTitle>{info.name}</CardTitle>
                {current && <Badge tone="accent">Forfait actuel</Badge>}
              </div>
              <p className="mt-1 text-2xl font-semibold">{info.price}</p>
              <p className="text-xs text-muted">{info.tagline}</p>
              <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                {info.perks.map((perk) => (
                  <li key={perk} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{perk}</li>
                ))}
              </ul>
              <div className="mt-4">
                {current ? null : app.mode === "local" ? (
                  <Button variant="outline" className="w-full" onClick={async () => { await app.setLocalTier(t); toast(`Forfait ${info.name} activé (démo)`); }}>
                    Passer en {info.name} (démo)
                  </Button>
                ) : stripe && t !== "free" ? (
                  <Button className="w-full" disabled={busy !== null} onClick={() => checkout(t)}>
                    <CreditCard /> Choisir {info.name}
                  </Button>
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>
      {app.mode === "supabase" && stripe && app.tier !== "free" && (
        <Button variant="outline" disabled={busy !== null} onClick={portal}>Gérer ou résilier mon abonnement</Button>
      )}
      <p className="text-xs text-muted">Les résultats physiques dépendent de nombreux facteurs : aucun forfait ne garantit un résultat précis.</p>
    </div>
  );
}
