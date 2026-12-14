"use client";

import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import type { WeightPoint } from "@/lib/engine";
import { fmt } from "@/lib/utils";

// Pesées quotidiennes (points discrets) + moyenne mobile 7 jours (ligne) : un seul axe, deux séries légendées.
// La moyenne lisse les variations d'eau et de glycogène : c'est elle qu'il faut regarder.
export function WeightChart({ series, height = 240 }: { series: WeightPoint[]; height?: number }) {
  const data = series.map((p) => ({ ...p, t: new Date(p.date + "T12:00:00").getTime() }));
  const values = series.flatMap((p) => [p.weight, p.avg7]);
  const min = Math.floor(Math.min(...values) - 1);
  const max = Math.ceil(Math.max(...values) + 1);
  return (
    <div>
      <div className="mb-2 flex gap-4 text-[11px] text-muted" aria-hidden="true">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-muted" /> Pesée du jour</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-accent" /> Moyenne 7 jours</span>
      </div>
      <div style={{ height }} role="img" aria-label={`Évolution du poids : ${series.length} pesées, dernière moyenne ${series.at(-1)?.avg7 ?? "—"} kg`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 6" vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
              tick={{ fill: "var(--color-muted)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis domain={[min, max]} tick={{ fill: "var(--color-muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={44} tickFormatter={(v) => `${v}`} />
            <Tooltip
              cursor={{ stroke: "var(--color-border-strong)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as (typeof data)[number];
                return (
                  <div className="rounded-xl border border-border bg-surface-2/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
                    <p className="font-semibold">{fmt.date(p.date, { weekday: "short", day: "numeric", month: "short" })}</p>
                    <p className="mt-1 text-muted">Pesée : <span className="text-fg">{fmt.kg(p.weight)}</span></p>
                    <p className="text-muted">Moyenne 7 j : <span className="text-fg">{fmt.kg(p.avg7)}</span></p>
                  </div>
                );
              }}
            />
            <Scatter dataKey="weight" fill="var(--color-muted)" shape={(props: { cx?: number; cy?: number }) => <circle cx={props.cx} cy={props.cy} r={3.5} fill="var(--color-muted)" stroke="var(--color-surface)" strokeWidth={2} />} isAnimationActive={false} />
            <Line dataKey="avg7" type="monotone" stroke="var(--color-accent)" strokeWidth={2} dot={false} activeDot={{ r: 5, fill: "var(--color-accent)", stroke: "var(--color-surface)", strokeWidth: 2 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
