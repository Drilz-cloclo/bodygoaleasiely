"use client";

import { useEffect, useState } from "react";

const COLORS = ["#c6f35b", "#4cc9f0", "#a78bfa", "#f5c542", "#ff7a59"];

/** Pluie de confettis brève (décorative, ignorée par les lecteurs d'écran). */
export function Confetti({ fire }: { fire: number }) {
  const [pieces, setPieces] = useState<{ id: number; left: number; color: string; delay: number; dur: number; dx: number; rot: number }[]>([]);
  useEffect(() => {
    if (!fire) return;
    setPieces(
      Array.from({ length: 70 }, (_, i) => ({
        id: fire * 1000 + i,
        left: Math.random() * 100,
        color: COLORS[i % COLORS.length],
        delay: Math.random() * 0.5,
        dur: 2 + Math.random() * 1.4,
        dx: (Math.random() - 0.5) * 200,
        rot: 360 + Math.random() * 540,
      })),
    );
    const t = setTimeout(() => setPieces([]), 4200);
    return () => clearTimeout(t);
  }, [fire]);
  if (!pieces.length) return null;
  return (
    <div aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={{ left: `${p.left}%`, background: p.color, ["--delay" as string]: `${p.delay}s`, ["--dur" as string]: `${p.dur}s`, ["--dx" as string]: `${p.dx}px`, ["--rot" as string]: `${p.rot}deg` }}
        />
      ))}
    </div>
  );
}
