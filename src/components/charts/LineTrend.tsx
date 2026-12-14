"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmt } from "@/lib/utils";

/** Courbe simple à une série (ex. 1RM estimé), crosshair + infobulle. */
export function LineTrend({ data, unit, label, height = 220, color = "var(--color-accent)" }: { data: { date: string; value: number }[]; unit: string; label: string; height?: number; color?: string }) {
  const values = data.map((d) => d.value);
  const pad = Math.max(1, (Math.max(...values) - Math.min(...values)) * 0.15);
  return (
    <div style={{ height }} role="img" aria-label={`${label} : ${data.length} points, dernier ${data.at(-1)?.value ?? "—"} ${unit}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 6" vertical={false} />
          <XAxis dataKey="date" tickFormatter={(d) => fmt.date(d)} tick={{ fill: "var(--color-muted)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis domain={[Math.floor(Math.min(...values) - pad), Math.ceil(Math.max(...values) + pad)]} tick={{ fill: "var(--color-muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
          <Tooltip
            cursor={{ stroke: "var(--color-border-strong)", strokeWidth: 1 }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <div className="rounded-xl border border-border bg-surface-2/95 px-3 py-2 text-xs shadow-xl">
                  <p className="font-semibold">{fmt.date(payload[0].payload.date, { day: "numeric", month: "long" })}</p>
                  <p className="mt-0.5 text-muted">{label} : <span className="text-fg">{payload[0].payload.value.toLocaleString("fr-FR")} {unit}</span></p>
                </div>
              ) : null
            }
          />
          <Line dataKey="value" type="monotone" stroke={color} strokeWidth={2} dot={{ r: 4, fill: color, stroke: "var(--color-surface)", strokeWidth: 2 }} activeDot={{ r: 6, stroke: "var(--color-surface)", strokeWidth: 2 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
