"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { HardDrive, Loader2, Mail, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button, Card, Input, Label, Tabs, useToast } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";

export default function AuthPage() {
  return (
    <Suspense fallback={null}>
      <AuthInner />
    </Suspense>
  );
}

function AuthInner() {
  const { ready, user, data, mode, repo, refresh } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [tab, setTab] = useState<"signup" | "login">(params.get("mode") === "login" ? "login" : "signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmSent, setConfirmSent] = useState(false);

  useEffect(() => {
    if (!ready || !user) return;
    router.replace(data.questionnaire ? "/app" : "/onboarding");
  }, [ready, user, data.questionnaire, router]);

  const canSignup = adult && terms && name.trim().length >= 2;

  async function onLocal(e: React.FormEvent) {
    e.preventDefault();
    if (!canSignup) return;
    setBusy(true);
    try {
      await repo.createLocalAccount(name.trim());
      await repo.recordConsent("terms", true);
      await refresh();
      toast("Espace créé sur cet appareil");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function onEmail(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (tab === "signup") {
        if (!canSignup) throw new Error("Merci de compléter le formulaire et d'accepter les conditions.");
        if (password.length < 8) throw new Error("Le mot de passe doit contenir au moins 8 caractères.");
        const { needsConfirmation } = await repo.signUp(email.trim(), password, name.trim());
        if (needsConfirmation) {
          setConfirmSent(true);
        } else {
          await repo.recordConsent("terms", true);
          await refresh();
        }
      } else {
        await repo.signIn(email.trim(), password);
        await refresh();
      }
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col">
      <div className="pointer-events-none absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_center,black_10%,transparent_65%)]" />
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <Link href="/" className="text-sm text-muted hover:text-fg">
          Retour
        </Link>
      </header>
      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-16">
        <h1 className="text-2xl font-semibold tracking-tight">{tab === "login" ? "Bon retour" : "Crée ton espace"}</h1>
        <p className="mt-1 text-sm text-muted">
          {tab === "login" ? "Connecte-toi pour retrouver ton plan." : "Trois minutes de questions et ton plan est prêt."}
        </p>

        <Card className="mt-6 p-6">
          {mode === "supabase" ? (
            confirmSent ? (
              <div className="py-4 text-center">
                <Mail className="mx-auto h-8 w-8 text-accent" />
                <p className="mt-3 font-semibold">Vérifie ta boîte mail</p>
                <p className="mt-1 text-sm text-muted">Un lien de confirmation vient d&apos;être envoyé à {email}. Clique dessus puis reviens te connecter.</p>
                <Button variant="secondary" className="mt-5" onClick={() => { setConfirmSent(false); setTab("login"); }}>
                  J&apos;ai confirmé, me connecter
                </Button>
              </div>
            ) : (
              <form onSubmit={onEmail} className="space-y-4">
                <Tabs
                  value={tab}
                  onChange={(v) => { setTab(v); setError(null); }}
                  items={[{ value: "signup", label: "Inscription" }, { value: "login", label: "Connexion" }]}
                  className="w-full [&>button]:flex-1"
                />
                {tab === "signup" && (
                  <div>
                    <Label htmlFor="name">Prénom ou pseudo</Label>
                    <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" required minLength={2} maxLength={40} />
                  </div>
                )}
                <div>
                  <Label htmlFor="email">E-mail</Label>
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
                </div>
                <div>
                  <Label htmlFor="password">Mot de passe</Label>
                  <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={tab === "signup" ? "new-password" : "current-password"} required minLength={tab === "signup" ? 8 : 1} />
                </div>
                {tab === "signup" && <Consents adult={adult} setAdult={setAdult} terms={terms} setTerms={setTerms} />}
                {tab === "signup" && (
                  <p className="text-[11px] text-subtle">
                    Tu utilisais déjà l&apos;appli sans compte ? Crée-le depuis le même appareil et le même navigateur : ton programme et ton suivi seront récupérés.
                  </p>
                )}
                {error && <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger" role="alert">{error}</p>}
                <Button type="submit" className="w-full" size="lg" disabled={busy || (tab === "signup" && !canSignup)}>
                  {busy && <Loader2 className="animate-spin" />}
                  {tab === "signup" ? "Créer mon compte" : "Se connecter"}
                </Button>
              </form>
            )
          ) : (
            <form onSubmit={onLocal} className="space-y-4">
              <div className="flex gap-3 rounded-xl border border-border bg-surface-2 p-3 text-xs text-muted">
                <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
                <p>
                  <span className="font-semibold text-fg">Mode local.</span> Tes données restent dans ce navigateur, sur cet appareil. La
                  connexion par e-mail et la synchronisation s&apos;activent dès que Supabase est configuré (voir README).
                </p>
              </div>
              <div>
                <Label htmlFor="name">Prénom ou pseudo</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" required minLength={2} maxLength={40} placeholder="Ex. Alex" />
              </div>
              <Consents adult={adult} setAdult={setAdult} terms={terms} setTerms={setTerms} />
              {error && <p className="text-xs text-danger" role="alert">{error}</p>}
              <Button type="submit" className="w-full" size="lg" disabled={busy || !canSignup}>
                {busy && <Loader2 className="animate-spin" />}
                Créer mon espace
              </Button>
            </form>
          )}
        </Card>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-subtle">
          <ShieldCheck className="h-3.5 w-3.5" /> Données exportables et supprimables à tout moment.
        </p>
      </main>
    </div>
  );
}

function Consents({ adult, setAdult, terms, setTerms }: { adult: boolean; setAdult: (v: boolean) => void; terms: boolean; setTerms: (v: boolean) => void }) {
  return (
    <div className="space-y-2.5 text-xs text-muted">
      <label className="flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-accent)]" />
        <span>J&apos;ai 18 ans ou plus.</span>
      </label>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-accent)]" />
        <span>
          J&apos;accepte les{" "}
          <Link href="/legal/terms" target="_blank" className="text-fg underline underline-offset-2">conditions d&apos;utilisation</Link> et la{" "}
          <Link href="/legal/privacy" target="_blank" className="text-fg underline underline-offset-2">politique de confidentialité</Link>. Je comprends que l&apos;app ne remplace pas un avis médical.
        </span>
      </label>
    </div>
  );
}

function translateAuthError(err: unknown): string {
  const m = err instanceof Error ? err.message : String(err);
  if (/invalid login credentials/i.test(m)) return "E-mail ou mot de passe incorrect.";
  if (/already registered|already exists/i.test(m)) return "Un compte existe déjà avec cet e-mail. Connecte-toi.";
  if (/email not confirmed/i.test(m)) return "Confirme d'abord ton adresse e-mail (lien reçu par mail).";
  if (/rate limit/i.test(m)) return "Trop de tentatives. Réessaie dans quelques minutes.";
  return m;
}
