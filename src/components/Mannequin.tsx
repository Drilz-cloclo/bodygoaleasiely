"use client";

import { useId } from "react";
import type { PhysicalModel, Sex } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Mannequin procédural (vue de face, posture neutre, éclairage identique pour tous les modèles).
 * Paramètres : sexe, adiposité (0..1) et développement musculaire (0..1).
 * Un rendu 3D importé via l'administration (imageUrl) remplace automatiquement ce rendu.
 */

type P = [number, number];

function smooth(points: P[], closed = true): string {
  const n = points.length;
  const get = (i: number) => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1: P = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return closed ? d + " Z" : d;
}

export function fatFromBodyFat(sex: Sex, bf: number): number {
  return sex === "male" ? Math.max(0, Math.min(1, (bf - 6) / 36)) : Math.max(0, Math.min(1, (bf - 14) / 38));
}

export function bodyParamsFromModel(m: Pick<PhysicalModel, "sex" | "bodyFatRange" | "muscle">) {
  const mid = (m.bodyFatRange[0] + m.bodyFatRange[1]) / 2;
  return { sex: m.sex, fat: fatFromBodyFat(m.sex, mid), muscle: m.muscle };
}

export function Mannequin({
  sex,
  fat,
  muscle,
  className,
  highlight = false,
  unknown = false,
  imageUrl,
  label,
}: {
  sex: Sex;
  fat: number;
  muscle: number;
  className?: string;
  highlight?: boolean;
  unknown?: boolean;
  imageUrl?: string;
  label?: string;
}) {
  const uidRaw = useId();
  const id = uidRaw.replace(/:/g, "");
  if (imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={imageUrl} alt={label ?? "Mannequin"} className={cn("h-full w-full object-contain", className)} />;
  }
  const M = sex === "male";
  const f = fat, m = muscle;
  const neck = (M ? 7.5 : 6.5) + m * (M ? 5 : 2) + f * 3;
  const shoulder = (M ? 40 : 34) + m * (M ? 17 : 8) + f * 5;
  const chest = (M ? 34 : 30) + m * (M ? 9 : 4) + f * (M ? 10 : 9);
  const waist = (M ? 28 : 23) + f * (M ? 28 : 21) + m * 2;
  const hip = (M ? 31 : 36) + f * (M ? 14 : 20) + m * 2;
  const thigh = (M ? 13.5 : 15.5) + f * (M ? 8 : 10) + m * (M ? 8 : 4.5);
  const knee = 8.2 + f * 3 + m * 1;
  const calf = (M ? 9.2 : 9) + f * 4 + m * (M ? 4 : 2.5);
  const ankle = 4.8 + f * 1.5;
  const legX = Math.max(hip * 0.5, 15.5);
  const lx = 100 - legX;
  const inner = (x: number) => Math.min(x, 99.4);

  const left: P[] = [
    [100 - neck, 60],
    [100 - neck - 1, 73],
    [100 - shoulder * 0.62, 80],
    [100 - shoulder + 6, 89],
    [100 - chest - 1, 114],
    [100 - chest - f * 2, 134],
    [100 - waist, 168 + f * 4],
    [100 - hip, 206],
    [lx - thigh, 246],
    [lx - thigh * 0.86, 284],
    [lx - knee, 326],
    [lx - calf, 362],
    [lx - ankle, 404],
    [lx - ankle - 5, 428],
    [lx + ankle + 2, 431],
    [lx + ankle * 0.9, 406],
    [inner(lx + calf * 0.72), 360],
    [inner(lx + knee * 0.95), 326],
    [inner(lx + thigh * 0.85), 282],
    [99.5, 242],
  ];
  const right: P[] = left.map(([x, y]) => [200 - x, y] as P).reverse();
  const body = smooth([...left, [100, 240], ...right]);

  const arm = (side: 1 | -1) => {
    const sx = 100 - side * (shoulder - 7);
    const up = 6.5 + m * (M ? 9 : 5) + f * 5;
    const fore = 5.5 + m * (M ? 4.5 : 2.5) + f * 3;
    const wr = 3.8 + f * 1.2;
    const spread = 8 + f * 16 + m * 5;
    const ex = sx - side * spread;
    const wx = ex - side * (3 + f * 3);
    const pts: P[] = [
      [sx + side * up * 0.2, 84],
      [sx - side * (up + 2 + m * 3), 104],
      [ex - side * (fore + 1.5), 176],
      [wx - side * wr, 246],
      [wx + side * wr, 248],
      [ex + side * fore, 178],
      [sx + side * up * 0.7, 122],
    ];
    return { d: smooth(pts), hand: [wx, 258] as P, delt: [sx - side * (up * 0.6), 100] as P, side, up };
  };
  const arms = [arm(1), arm(-1)];
  const def = Math.max(0, Math.min(1, m * Math.pow(1 - f, 1.6) * 1.25));
  const line = (a: number) => `rgba(10,12,16,${(a * def).toFixed(3)})`;
  const bellyFold = Math.max(0, f - 0.42);

  return (
    <svg viewBox="0 0 200 440" className={cn("h-full w-full", className)} role="img" aria-label={label ?? `Mannequin ${M ? "masculin" : "féminin"}`}>
      <defs>
        <linearGradient id={`skin-${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#3f4650" />
          <stop offset="0.28" stopColor="#aab3be" />
          <stop offset="0.5" stopColor="#d4dae1" />
          <stop offset="0.72" stopColor="#9aa3ae" />
          <stop offset="1" stopColor="#353b44" />
        </linearGradient>
        <radialGradient id={`light-${id}`} cx="0.38" cy="0.28" r="0.75">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="0.6" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`head-${id}`} cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#e3e7ec" />
          <stop offset="0.7" stopColor="#9aa3ae" />
          <stop offset="1" stopColor="#4a515b" />
        </radialGradient>
        <radialGradient id={`bust-${id}`} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#dfe4ea" />
          <stop offset="1" stopColor="#8f98a3" />
        </radialGradient>
        <radialGradient id={`floor-${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={highlight ? "#c6f45e" : "#000"} stopOpacity={highlight ? 0.35 : 0.6} />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="100" cy="432" rx="62" ry="7" fill={`url(#floor-${id})`} />

      <g opacity={unknown ? 0.35 : 1}>
        {/* bras (derrière le buste pour la jonction) */}
        {arms.map((a) => (
          <g key={a.side}>
            <path d={a.d} fill={`url(#skin-${id})`} stroke="rgba(0,0,0,0.35)" strokeWidth="0.6" />
            <ellipse cx={a.hand[0]} cy={a.hand[1]} rx={5.2 + f * 1.2} ry={10} fill={`url(#skin-${id})`} stroke="rgba(0,0,0,0.3)" strokeWidth="0.5" />
            {def > 0.15 && <path d={`M ${a.delt[0]} ${a.delt[1] - 10} q ${-a.side * 3} 12 ${a.side * 2} 24`} stroke={line(0.6)} strokeWidth="1" fill="none" />}
          </g>
        ))}

        {/* corps */}
        <path d={body} fill={`url(#skin-${id})`} stroke="rgba(0,0,0,0.4)" strokeWidth="0.7" />
        <path d={body} fill={`url(#light-${id})`} />

        {/* tête */}
        <ellipse cx="100" cy="38" rx={M ? 16.5 + f * 2 : 15 + f * 2} ry={M ? 21 : 20} fill={`url(#head-${id})`} stroke="rgba(0,0,0,0.35)" strokeWidth="0.6" />
        <path d={`M ${100 - (M ? 11 : 9)} 52 Q 100 ${62 + f * 3} ${100 + (M ? 11 : 9)} 52`} stroke="rgba(0,0,0,0.18)" strokeWidth="1.2" fill="none" />

        {/* poitrine */}
        {!M && (
          <g>
            {[-1, 1].map((s) => (
              <ellipse key={s} cx={100 + s * chest * 0.44} cy={126 + f * 2} rx={9.5 + f * 7} ry={8.5 + f * 6} fill={`url(#bust-${id})`} stroke="rgba(0,0,0,0.22)" strokeWidth="0.6" />
            ))}
          </g>
        )}
        {M && def > 0.1 && (
          <g fill="none" strokeLinecap="round">
            <path d={`M ${100 - chest * 0.86} ${124} Q ${100 - chest * 0.45} ${138} 100 ${132}`} stroke={line(0.9)} strokeWidth="1.3" />
            <path d={`M ${100 + chest * 0.86} ${124} Q ${100 + chest * 0.45} ${138} 100 ${132}`} stroke={line(0.9)} strokeWidth="1.3" />
            <path d="M 100 98 L 100 132" stroke={line(0.5)} strokeWidth="0.8" />
          </g>
        )}
        {M && f > 0.55 && (
          <g fill="none">
            <path d={`M ${100 - chest * 0.8} ${128 + f * 6} Q ${100 - chest * 0.4} ${140 + f * 6} 100 ${134 + f * 5}`} stroke="rgba(0,0,0,0.16)" strokeWidth="1.2" />
            <path d={`M ${100 + chest * 0.8} ${128 + f * 6} Q ${100 + chest * 0.4} ${140 + f * 6} 100 ${134 + f * 5}`} stroke="rgba(0,0,0,0.16)" strokeWidth="1.2" />
          </g>
        )}

        {/* abdominaux */}
        {def > 0.22 && (
          <g fill="none" strokeLinecap="round">
            <path d="M 100 140 L 100 196" stroke={line(0.75)} strokeWidth="1" />
            {[152, 165, 178].map((y) => (
              <path key={y} d={`M ${100 - waist * 0.42} ${y} Q 100 ${y + 2} ${100 + waist * 0.42} ${y}`} stroke={line(0.55)} strokeWidth="0.9" />
            ))}
            <path d={`M ${100 - waist * 0.8} 186 Q ${100 - 14} 212 ${100 - 6} 228`} stroke={line(0.6)} strokeWidth="1" />
            <path d={`M ${100 + waist * 0.8} 186 Q ${100 + 14} 212 ${100 + 6} 228`} stroke={line(0.6)} strokeWidth="1" />
          </g>
        )}
        <ellipse cx="100" cy={182 + f * 6} rx="1.4" ry="2" fill="rgba(0,0,0,0.35)" />
        {bellyFold > 0 && (
          <path d={`M ${100 - waist * 0.75} ${200 + f * 4} Q 100 ${214 + f * 10} ${100 + waist * 0.75} ${200 + f * 4}`} stroke={`rgba(0,0,0,${0.12 + bellyFold * 0.35})`} strokeWidth={1.4 + bellyFold * 2} fill="none" />
        )}

        {/* jambes */}
        {def > 0.2 &&
          [-1, 1].map((s) => {
            const cx = 100 + s * legX;
            return (
              <g key={s} fill="none" strokeLinecap="round">
                <path d={`M ${cx - s * thigh * 0.35} 262 Q ${cx + s * 2} 300 ${cx + s * knee * 0.35} 318`} stroke={line(0.55)} strokeWidth="1" />
                <path d={`M ${cx + s * thigh * 0.55} 266 Q ${cx + s * thigh * 0.4} 300 ${cx + s * knee * 0.6} 322`} stroke={line(0.4)} strokeWidth="0.9" />
              </g>
            );
          })}
        {[-1, 1].map((s) => (
          <ellipse key={s} cx={100 + s * legX} cy="328" rx={knee * 0.55} ry="5" fill="none" stroke="rgba(0,0,0,0.15)" strokeWidth="0.8" />
        ))}
      </g>

      {unknown && (
        <text x="100" y="230" textAnchor="middle" fontSize="64" fontWeight="700" fill="#c6f45e" fontFamily="inherit">
          ?
        </text>
      )}
    </svg>
  );
}

export function ModelMannequin({ model, className, highlight }: { model: PhysicalModel; className?: string; highlight?: boolean }) {
  const p = bodyParamsFromModel(model);
  return <Mannequin {...p} className={className} highlight={highlight} imageUrl={model.imageUrl} label={`${model.label} — repère visuel`} />;
}
