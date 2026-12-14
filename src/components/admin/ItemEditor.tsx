"use client";

import { useEffect, useState } from "react";
import { Button, Chip, Dialog, Input, Label, Select, Switch, Textarea } from "@/components/ui";
import type { ContentKind } from "@/lib/store/repository";
import { SCHEMAS, validateItem, type Field } from "./schemas";

type Raw = Record<string, string>;

function toRaw(fields: Field[], item: Record<string, unknown>): Raw {
  const raw: Raw = {};
  for (const f of fields) {
    const v = item[f.key];
    if (f.type === "lines") raw[f.key] = Array.isArray(v) ? v.join("\n") : "";
    else if (f.type === "json") raw[f.key] = JSON.stringify(v ?? [], null, 2);
    else if (f.type === "pair") {
      raw[`${f.key}.0`] = Array.isArray(v) ? String(v[0]) : "";
      raw[`${f.key}.1`] = Array.isArray(v) ? String(v[1]) : "";
    } else if (f.type === "number" || (f.type === "select" && f.numeric)) raw[f.key] = v === undefined || v === null ? "" : String(v);
    else if (f.type === "text" || f.type === "textarea" || f.type === "url" || f.type === "select") raw[f.key] = (v as string) ?? "";
  }
  return raw;
}

/** Reconstruit l'objet typé à partir du formulaire. Renvoie une erreur si un JSON est invalide. */
function fromRaw(fields: Field[], base: Record<string, unknown>, raw: Raw): { item: Record<string, unknown>; error?: string } {
  const item: Record<string, unknown> = { ...base };
  for (const f of fields) {
    const r = raw[f.key];
    if (f.type === "lines") item[f.key] = (r ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
    else if (f.type === "json") {
      try {
        item[f.key] = JSON.parse(r || "[]");
      } catch {
        return { item, error: `« ${f.label} » : JSON invalide.` };
      }
    } else if (f.type === "pair") {
      const a = raw[`${f.key}.0`], b = raw[`${f.key}.1`];
      item[f.key] = a === "" && b === "" ? undefined : [Number(a), Number(b)];
    } else if (f.type === "number" || (f.type === "select" && f.numeric)) item[f.key] = r === "" || r === undefined ? undefined : Number(r);
    else if (f.type === "text" || f.type === "textarea" || f.type === "select") item[f.key] = (r ?? "").trim();
    else if (f.type === "url") item[f.key] = (r ?? "").trim() || undefined;
  }
  return { item };
}

export function ItemEditor({
  kind,
  item,
  isNew,
  existingIds,
  foodIds,
  onClose,
  onSave,
}: {
  kind: ContentKind;
  item: Record<string, unknown> | null;
  isNew: boolean;
  existingIds: Set<string>;
  foodIds: Set<string>;
  onClose: () => void;
  onSave: (item: Record<string, unknown>) => Promise<void>;
}) {
  const fields = SCHEMAS[kind];
  const [base, setBase] = useState<Record<string, unknown>>({});
  const [raw, setRaw] = useState<Raw>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (item) {
      setBase(item);
      setRaw(toRaw(fields, item));
      setErrors([]);
    }
  }, [item, fields]);

  const set = (k: string, v: string) => setRaw((r) => ({ ...r, [k]: v }));
  const setBaseKey = (k: string, v: unknown) => setBase((b) => ({ ...b, [k]: v }));

  async function save() {
    const { item: built, error } = fromRaw(fields, base, raw);
    const errs = error ? [error] : validateItem(kind, built, { isNew, existingIds, foodIds });
    setErrors(errs);
    if (errs.length) return;
    setSaving(true);
    try {
      // Nettoyage : pas de clés indéfinies dans le stockage
      const clean = Object.fromEntries(Object.entries(built).filter(([, v]) => v !== undefined));
      await onSave(clean);
    } catch (e) {
      setErrors([e instanceof Error ? e.message : "Enregistrement impossible"]);
    } finally {
      setSaving(false);
    }
  }

  const preview = (kind === "models" || kind === "exercises") && /^https:\/\//.test(raw.imageUrl ?? raw.mediaUrl ?? "") ? (raw.imageUrl ?? raw.mediaUrl) : null;

  return (
    <Dialog open={!!item} onClose={onClose} title={isNew ? "Ajouter" : `Modifier — ${String(base.name ?? base.label ?? base.title ?? base.id ?? "")}`} className="max-w-2xl">
      <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
        {fields.map((f) => {
          const id = `f-${f.key}`;
          const disabled = f.immutable && !isNew;
          return (
            <div key={f.key}>
              {f.type !== "bool" && <Label htmlFor={id}>{f.label}{f.required && " *"}</Label>}
              {f.type === "text" || f.type === "url" ? (
                <Input id={id} value={raw[f.key] ?? ""} disabled={disabled} onChange={(e) => set(f.key, e.target.value)} />
              ) : f.type === "number" ? (
                <Input id={id} type="number" inputMode="decimal" value={raw[f.key] ?? ""} min={f.min} max={f.max} step={f.step ?? 1} onChange={(e) => set(f.key, e.target.value)} />
              ) : f.type === "textarea" ? (
                <Textarea id={id} rows={3} value={raw[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} />
              ) : f.type === "lines" ? (
                <Textarea id={id} rows={4} value={raw[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} />
              ) : f.type === "json" ? (
                <Textarea id={id} rows={8} className="font-mono text-xs" value={raw[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} spellCheck={false} />
              ) : f.type === "select" ? (
                <Select id={id} value={raw[f.key] ?? ""} disabled={disabled} onChange={(e) => set(f.key, e.target.value)}>
                  {f.options!.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              ) : f.type === "multi" ? (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {f.options!.map((o) => {
                    const arr = (base[f.key] as string[] | undefined) ?? [];
                    const sel = arr.includes(o.value);
                    return (
                      <Chip key={o.value} selected={sel} onClick={() => setBaseKey(f.key, sel ? arr.filter((x) => x !== o.value) : [...arr, o.value])}>
                        {o.label}
                      </Chip>
                    );
                  })}
                </div>
              ) : f.type === "bool" ? (
                <div className="flex items-center justify-between">
                  <span className="text-sm">{f.label}</span>
                  <Switch checked={!!base[f.key]} onChange={(v) => setBaseKey(f.key, v)} label={f.label} />
                </div>
              ) : f.type === "pair" ? (
                <div className="flex items-center gap-2">
                  <Input id={id} type="number" aria-label={`${f.label} minimum`} className="w-28" value={raw[`${f.key}.0`] ?? ""} min={f.min} max={f.max} onChange={(e) => set(`${f.key}.0`, e.target.value)} />
                  <span className="text-muted">à</span>
                  <Input type="number" aria-label={`${f.label} maximum`} className="w-28" value={raw[`${f.key}.1`] ?? ""} min={f.min} max={f.max} onChange={(e) => set(`${f.key}.1`, e.target.value)} />
                </div>
              ) : null}
              {f.help && <p className="mt-1 text-[11px] text-subtle">{f.help}</p>}
            </div>
          );
        })}
        {preview && (
          <div>
            <Label>Aperçu</Label>
            {/\.(mp4|webm)$/i.test(preview) ? (
              <video src={preview} className="mt-1 max-h-48 rounded-lg" controls muted />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Aperçu" className="mt-1 max-h-48 rounded-lg border border-border object-contain" />
            )}
          </div>
        )}
      </div>
      {errors.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-lg border border-danger/30 bg-danger/10 p-3 text-xs text-danger" role="alert">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Annuler</Button>
        <Button onClick={save} disabled={saving}>Enregistrer</Button>
      </div>
    </Dialog>
  );
}
