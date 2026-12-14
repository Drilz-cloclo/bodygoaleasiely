"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2, Pencil, Plus, RotateCcw, Search, ShieldAlert, Trash2 } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Badge, Button, Card, CardDescription, CardTitle, Dialog, Input, Select, Tabs, Textarea, useToast } from "@/components/ui";
import { buttonVariants } from "@/components/ui/variants";
import { useApp } from "@/components/providers/AppProvider";
import { ItemEditor } from "@/components/admin/ItemEditor";
import { EMPTY, KIND_LABEL } from "@/components/admin/schemas";
import { DEFAULT_ENGINE_CONFIG, validateRules } from "@/lib/engine/config";
import { TIER_INFO } from "@/lib/features";
import type { ContentData, ContentKind } from "@/lib/store/repository";
import type { Tier } from "@/lib/types";
import { fmt } from "@/lib/utils";

type Tab = "overview" | "users" | ContentKind | "rules";

export default function AdminPage() {
  const app = useApp();
  const [tab, setTab] = useState<Tab>("overview");

  if (!app.ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted" />
      </div>
    );
  }
  if (!app.user || app.data.profile?.role !== "admin") {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <Card className="max-w-md text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-amber" />
          <CardTitle className="mt-3">Accès réservé aux administrateurs</CardTitle>
          <CardDescription className="mt-1">Ton compte n&apos;a pas les droits nécessaires.</CardDescription>
          <Link href={app.user ? "/app" : "/auth"} className={buttonVariants({ variant: "outline", className: "mt-4" })}>
            {app.user ? "Retour à l'application" : "Se connecter"}
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <Logo href="/admin" />
            <Badge tone="violet">Administration</Badge>
          </div>
          <Link href="/app" className={buttonVariants({ variant: "ghost", size: "sm" })}><ArrowLeft /> Application</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-6">
        <Tabs
          value={tab}
          onChange={setTab}
          className="mb-5 overflow-x-auto"
          items={[
            { value: "overview", label: "Vue d'ensemble" },
            { value: "users", label: "Utilisateurs & abonnements" },
            { value: "exercises", label: "Exercices" },
            { value: "foods", label: "Aliments" },
            { value: "recipes", label: "Recettes" },
            { value: "models", label: "Modèles & images" },
            { value: "references", label: "Références" },
            { value: "rules", label: "Règles du moteur" },
          ]}
        />
        {tab === "overview" && <Overview />}
        {tab === "users" && <Users />}
        {(tab === "exercises" || tab === "foods" || tab === "recipes" || tab === "models" || tab === "references") && <ContentTab kind={tab} />}
        {tab === "rules" && <Rules />}
      </main>
    </div>
  );
}

function Overview() {
  const { content, mode } = useApp();
  const [status, setStatus] = useState<Record<string, boolean> | null>(null);
  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setStatus).catch(() => setStatus({}));
  }, []);
  const counts: [string, number][] = [
    ["Exercices", content.exercises.length],
    ["Aliments", content.foods.filter((f) => !f.custom).length],
    ["Recettes", content.recipes.filter((r) => !r.custom).length],
    ["Modèles physiques", content.models.length],
    ["Références", content.references.length],
  ];
  const integrations: [string, string, string][] = [
    ["supabase", "Base de données et comptes (Supabase)", "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY"],
    ["supabaseServer", "Opérations serveur (suppression de compte, webhooks)", "SUPABASE_SERVICE_ROLE_KEY"],
    ["coachLlm", "Coach IA (Anthropic)", "ANTHROPIC_API_KEY"],
    ["stripe", "Paiements (Stripe)", "STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_PREMIUM, STRIPE_PRICE_ELITE"],
    ["openFoodFacts", "Recherche Open Food Facts", "OFF_DISABLED=1 pour désactiver"],
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardTitle>Contenus</CardTitle>
        <CardDescription>Mode {mode === "local" ? "local : les modifications restent dans ce navigateur." : "Supabase : les modifications s'appliquent à tous les utilisateurs."}</CardDescription>
        <dl className="mt-4 grid grid-cols-2 gap-3">
          {counts.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-surface-2 p-3">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card>
        <CardTitle>Intégrations</CardTitle>
        <CardDescription>Configurées par variables d&apos;environnement côté serveur (voir README). Aucune clé n&apos;est affichée.</CardDescription>
        <ul className="mt-4 space-y-2.5">
          {integrations.map(([k, label, env]) => (
            <li key={k} className="flex items-start justify-between gap-3 text-sm">
              <div>
                <p>{label}</p>
                <p className="font-mono text-[11px] text-subtle">{env}</p>
              </div>
              <span className="shrink-0 whitespace-nowrap">{status === null ? <Badge>…</Badge> : status[k] ? <Badge tone="success">Actif</Badge> : <Badge>Non configuré</Badge>}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function Users() {
  const { contentRepo, mode } = useApp();
  const toast = useToast();
  const [users, setUsers] = useState<Awaited<ReturnType<NonNullable<typeof contentRepo.listUsers>>> | null>(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!contentRepo.listUsers) return;
    try {
      setUsers(await contentRepo.listUsers());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Chargement impossible");
    }
  }, [contentRepo]);
  useEffect(() => void load(), [load]);

  const tiers = Object.keys(TIER_INFO) as Tier[];
  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        {tiers.map((t) => (
          <Card key={t}>
            <p className="text-xs text-muted">{TIER_INFO[t].name}</p>
            <p className="text-2xl font-semibold tabular-nums">{users ? users.filter((u) => u.tier === t).length : "—"}</p>
            <p className="text-[11px] text-subtle">{TIER_INFO[t].price} · prix facturés définis dans Stripe</p>
          </Card>
        ))}
      </div>
      {mode === "local" || !contentRepo.listUsers ? (
        <Card>
          <CardTitle>Utilisateurs</CardTitle>
          <CardDescription>
            En mode local, il n&apos;existe qu&apos;un seul utilisateur (toi, sur ce navigateur). Configure Supabase pour gérer de vrais comptes, leurs forfaits et leurs abonnements.
          </CardDescription>
        </Card>
      ) : (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Utilisateurs</CardTitle>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un nom" className="w-60 pl-9" aria-label="Rechercher un utilisateur" />
            </div>
          </div>
          {err && <p className="mt-3 text-sm text-danger">{err}</p>}
          <p className="mt-2 text-xs text-muted">Changer un forfait ici l&apos;attribue manuellement (geste commercial, test). Un abonnement Stripe actif le remettra à jour à son prochain événement.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr><th className="py-2 font-medium">Nom</th><th className="font-medium">Inscription</th><th className="font-medium">Rôle</th><th className="font-medium">Forfait</th></tr>
              </thead>
              <tbody>
                {(users ?? [])
                  .filter((u) => u.displayName.toLowerCase().includes(q.toLowerCase()))
                  .map((u) => (
                    <tr key={u.id} className="border-t border-border">
                      <td className="py-2.5">{u.displayName || <span className="text-subtle">(sans nom)</span>}</td>
                      <td className="text-muted">{fmt.date(u.createdAt.slice(0, 10))}</td>
                      <td>{u.role === "admin" ? <Badge tone="violet">Admin</Badge> : <span className="text-muted">Utilisateur</span>}</td>
                      <td>
                        <Select
                          aria-label={`Forfait de ${u.displayName}`}
                          value={u.tier}
                          className="w-32"
                          onChange={async (e) => {
                            try {
                              await contentRepo.setUserTier!(u.id, e.target.value);
                              toast("Forfait mis à jour");
                              await load();
                            } catch (er) {
                              toast(er instanceof Error ? er.message : "Erreur", "error");
                            }
                          }}
                        >
                          {tiers.map((t) => <option key={t} value={t}>{TIER_INFO[t].name}</option>)}
                        </Select>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {users === null && !err && <p className="py-6 text-center text-sm text-muted">Chargement…</p>}
          </div>
        </Card>
      )}
    </div>
  );
}

function itemKey(kind: ContentKind, x: Record<string, unknown>) {
  return kind === "models" ? `${x.id}:${x.sex}` : String(x.id);
}

function ContentTab({ kind }: { kind: ContentKind }) {
  const app = useApp();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [toDelete, setToDelete] = useState<Record<string, unknown> | null>(null);

  // Les aliments et recettes personnels des utilisateurs ne sont pas administrés ici
  const items = useMemo(
    () => (app.content[kind] as unknown as Record<string, unknown>[]).filter((x) => !x.custom),
    [app.content, kind],
  );
  const existingIds = useMemo(() => new Set(items.map((x) => String(x.id))), [items]);
  const foodIds = useMemo(() => new Set(app.content.foods.map((f) => f.id)), [app.content.foods]);
  const title = (x: Record<string, unknown>) => String(x.name ?? x.label ?? x.title ?? x.id);
  const sub = (x: Record<string, unknown>): string => {
    if (kind === "exercises") return `${x.pattern} · ${(x.equipment as string[]).join(", ")}${x.mediaUrl ? " · média" : ""}`;
    if (kind === "foods") return `${x.kcal} kcal · P ${x.protein} · G ${x.carbs} · L ${x.fat} · ${x.source}`;
    if (kind === "recipes") return `${(x.ingredients as unknown[]).length} ingrédients · ${x.prepMinutes} min`;
    if (kind === "models") return `${x.sex === "male" ? "Homme" : "Femme"} · ${x.kind === "current" ? "actuel" : "visé"} · ${x.imageUrl ? "image importée" : "rendu dessiné"}`;
    return `${x.authors} (${x.year})`;
  };
  const filtered = items.filter((x) => `${title(x)} ${x.id}`.toLowerCase().includes(q.toLowerCase()));

  // Contenus qui dépendent de l'élément supprimé
  const dependents = (x: Record<string, unknown>): string[] => {
    if (kind === "foods") return app.content.recipes.filter((r) => r.ingredients.some((g) => g.foodId === x.id)).map((r) => r.name);
    return [];
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>{KIND_LABEL[kind]}</CardTitle>
          <CardDescription>{items.length} éléments{kind === "models" ? " · les identifiants sont fixes (utilisés par le moteur)" : ""}</CardDescription>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher" className="w-52 pl-9" aria-label="Rechercher" />
          </div>
          {kind !== "models" && (
            <Button onClick={() => { setIsNew(true); setEditing(EMPTY[kind]()); }}><Plus /> Ajouter</Button>
          )}
        </div>
      </div>
      <ul className="mt-4 divide-y divide-border">
        {filtered.map((x) => (
          <li key={itemKey(kind, x)} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{title(x)}</p>
              <p className="truncate text-xs text-muted">{sub(x)}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="sm" variant="ghost" aria-label={`Modifier ${title(x)}`} onClick={() => { setIsNew(false); setEditing(x); }}><Pencil /></Button>
              {kind !== "models" && (
                <Button size="sm" variant="ghost" aria-label={`Supprimer ${title(x)}`} onClick={() => setToDelete(x)}><Trash2 /></Button>
              )}
            </div>
          </li>
        ))}
        {filtered.length === 0 && <li className="py-6 text-center text-sm text-muted">Aucun résultat.</li>}
      </ul>

      <ItemEditor
        kind={kind}
        item={editing}
        isNew={isNew}
        existingIds={existingIds}
        foodIds={foodIds}
        onClose={() => setEditing(null)}
        onSave={async (it) => {
          await app.upsertContent(kind, it as unknown as ContentData[typeof kind][number]);
          toast("Enregistré");
          setEditing(null);
        }}
      />

      <Dialog open={!!toDelete} onClose={() => setToDelete(null)} title="Supprimer cet élément ?">
        {toDelete && (
          <>
            <p className="text-sm text-muted">« {title(toDelete)} » ne sera plus proposé. Les historiques des utilisateurs sont conservés.</p>
            {dependents(toDelete).length > 0 && (
              <p className="mt-3 rounded-lg border border-amber/30 bg-amber/10 p-3 text-xs text-amber">
                Utilisé dans {dependents(toDelete).length} recette(s) : {dependents(toDelete).slice(0, 5).join(", ")}. Modifie ces recettes d&apos;abord.
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setToDelete(null)}>Annuler</Button>
              <Button
                variant="danger"
                disabled={dependents(toDelete).length > 0}
                onClick={async () => {
                  try {
                    await app.removeContent(kind, String(toDelete.id));
                    toast("Supprimé");
                  } catch (e) {
                    toast(e instanceof Error ? e.message : "Erreur", "error");
                  }
                  setToDelete(null);
                }}
              >
                Supprimer
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </Card>
  );
}

function Rules() {
  const app = useApp();
  const toast = useToast();
  const [text, setText] = useState(() => JSON.stringify(app.content.rules ?? {}, null, 2));
  const [errors, setErrors] = useState<string[]>([]);
  const [showDefaults, setShowDefaults] = useState(false);

  async function save() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text || "{}");
    } catch {
      setErrors(["JSON invalide."]);
      return;
    }
    const errs = validateRules(parsed);
    setErrors(errs);
    if (errs.length) return;
    const empty = typeof parsed === "object" && parsed !== null && Object.keys(parsed).length === 0;
    await app.saveRules(empty ? null : (parsed as ContentData["rules"]));
    toast("Règles enregistrées : les nouveaux plans les utilisent");
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <Card>
        <CardTitle>Surcharges des règles algorithmiques</CardTitle>
        <CardDescription>
          N&apos;indique que les valeurs à modifier ; elles sont fusionnées avec les valeurs par défaut documentées dans ALGORITHM_RULES.md.
          Des garde-fous non modifiables empêchent toute valeur dangereuse (calories minimales, déficit maximal…).
        </CardDescription>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={18} className="mt-4 font-mono text-xs" spellCheck={false} aria-label="Règles JSON" />
        {errors.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-lg border border-danger/30 bg-danger/10 p-3 text-xs text-danger" role="alert">
            {errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={save}>Enregistrer</Button>
          <Button
            variant="outline"
            onClick={async () => {
              setText("{}");
              setErrors([]);
              await app.saveRules(null);
              toast("Valeurs par défaut rétablies");
            }}
          >
            <RotateCcw /> Rétablir les valeurs par défaut
          </Button>
          <Button variant="ghost" onClick={() => setShowDefaults((v) => !v)}>{showDefaults ? "Masquer" : "Voir"} les valeurs par défaut</Button>
        </div>
        <p className="mt-3 text-xs text-muted">Les plans déjà générés ne changent pas ; un utilisateur obtient les nouvelles règles en régénérant son plan.</p>
      </Card>
      <Card className={showDefaults ? "" : "hidden lg:block"}>
        <CardTitle>Exemple</CardTitle>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-surface-2 p-3 text-[11px] text-muted">{`{
  "goals": {
    "cutDeficitPct": { "normal": 0.18 }
  },
  "steps": { "cutBonus": 1500 }
}`}</pre>
        {showDefaults && (
          <pre className="mt-3 max-h-[480px] overflow-auto rounded-lg bg-surface-2 p-3 text-[11px] text-muted">{JSON.stringify(DEFAULT_ENGINE_CONFIG, null, 2)}</pre>
        )}
      </Card>
    </div>
  );
}
