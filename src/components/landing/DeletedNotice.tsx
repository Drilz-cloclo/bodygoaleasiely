"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { X } from "lucide-react";

/** Confirmation affichée après la suppression du compte (/?deleted=1). */
export function DeletedNotice() {
  const params = useSearchParams();
  const [open, setOpen] = useState(true);
  if (params.get("deleted") !== "1" || !open) return null;
  return (
    <div role="status" className="relative z-20 mx-auto mt-3 flex max-w-6xl items-center justify-between gap-3 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
      Ton compte et toutes tes données ont été supprimés.
      <button type="button" aria-label="Fermer" onClick={() => setOpen(false)} className="text-success/80 hover:text-success"><X className="h-4 w-4" /></button>
    </div>
  );
}
