"use client";

import { useApp } from "@/components/providers/AppProvider";

/** Liste des références, telle qu'administrée (base de données ou contenu local). */
export function ReferenceList() {
  const { content } = useApp();
  const refs = [...content.references].sort((a, b) => a.authors.localeCompare(b.authors));
  return (
    <ul>
      {refs.map((r) => (
        <li key={r.id}>
          <strong>{r.authors} ({r.year}).</strong> {r.title}. <em>{r.source}</em>.{" "}
          {r.url && (
            <a href={r.url} target="_blank" rel="noopener noreferrer">Lien</a>
          )}
          <br />
          <span className="text-xs">Utilisé pour : {r.usedFor}</span>
        </li>
      ))}
    </ul>
  );
}
