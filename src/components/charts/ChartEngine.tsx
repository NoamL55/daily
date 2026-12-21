"use client";

import { Table2 } from "lucide-react";
import { useId, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Chart } from "@/lib/schema/briefing";

export const PALETTE = ["var(--tone)", "var(--accent-2)", "var(--gold)", "var(--ok)", "var(--bad)", "var(--info)", "#f472b6", "#94a3b8"];

type Row = Record<string, string | number | null>;

function fmt(value: unknown, unit?: string): string {
  if (value === null || value === undefined || value === "") return "–";
  const text = typeof value === "number" ? new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value) : String(value);
  return unit ? `${text} ${unit}`.trim() : text;
}

function GlassTooltip({ active, payload, label, unit }: { active?: boolean; payload?: Array<{ name?: string; value?: number | string; color?: string; payload?: Row }>; label?: string | number; unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-thick !rounded-[14px] px-3 py-2 text-[12.5px]" style={{ minWidth: 120 }}>
      {label !== undefined && label !== "" ? <div className="mb-1 font-semibold">{label}</div> : null}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-fg2"><span className="dot !size-[7px]" style={{ color: p.color }} />{p.name}</span>
          <span className="num font-semibold">{fmt(p.value, unit)}</span>
        </div>
      ))}
    </div>
  );
}

function DataTable({ chart, xKey, series }: { chart: Chart; xKey: string; series: Array<{ key: string; label: string }> }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[13px]">
        <caption className="sr-only">{chart.title}</caption>
        <thead>
          <tr className="text-fg3">
            <th scope="col" className="py-1.5 pr-3 font-medium">{xKey === "label" ? "" : xKey}</th>
            {series.map((s) => <th key={s.key} scope="col" className="px-2 py-1.5 text-right font-medium">{s.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {chart.data.map((row, i) => (
            <tr key={i} className="border-t border-line">
              <th scope="row" className="py-1.5 pr-3 font-medium">{fmt(row[xKey])}</th>
              {series.map((s) => <td key={s.key} className="num px-2 py-1.5 text-right">{fmt(row[s.key], chart.unit)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const AXIS = { tick: { fill: "var(--fg-3)", fontSize: 11.5 }, axisLine: false as const, tickLine: false as const };
const ANIM = { isAnimationActive: true, animationDuration: 700, animationEasing: "ease-out" as const };

function Plot({ chart, xKey, series, height }: { chart: Chart; xKey: string; series: Array<{ key: string; label: string; color: string }>; height: number }) {
  const data = chart.data as Row[];
  const gid = useId().replace(/:/g, "");
  const tooltip = <Tooltip content={<GlassTooltip unit={chart.unit} />} cursor={{ fill: "var(--fill)", stroke: "var(--line)" }} />;
  const grid = <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" vertical={false} />;
  const legend = series.length > 1 ? <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--fg-2)", paddingTop: 6 }} /> : null;
  const margin = { top: 8, right: 8, bottom: 0, left: -18 };

  switch (chart.type) {
    case "line":
      return (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={data} margin={margin}>
            {grid}<XAxis dataKey={xKey} {...AXIS} minTickGap={18} /><YAxis {...AXIS} width={52} domain={["auto", "auto"]} />{tooltip}{legend}
            {series.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.5} dot={data.length <= 14 ? { r: 3, strokeWidth: 0, fill: s.color } : false} activeDot={{ r: 5 }} connectNulls {...ANIM} />)}
          </LineChart>
        </ResponsiveContainer>
      );
    case "area":
      return (
        <ResponsiveContainer width="100%" height={height}>
          <AreaChart data={data} margin={margin}>
            <defs>{series.map((s, i) => (<linearGradient key={s.key} id={`${gid}-${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity={0.45} /><stop offset="1" stopColor={s.color} stopOpacity={0} /></linearGradient>))}</defs>
            {grid}<XAxis dataKey={xKey} {...AXIS} minTickGap={18} /><YAxis {...AXIS} width={52} domain={["auto", "auto"]} />{tooltip}{legend}
            {series.map((s, i) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.5} fill={`url(#${gid}-${i})`} connectNulls {...ANIM} />)}
          </AreaChart>
        </ResponsiveContainer>
      );
    case "bar":
    case "comparison":
    case "stacked-bar":
      return (
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} margin={margin} barCategoryGap="22%">
            {grid}<XAxis dataKey={xKey} {...AXIS} interval="preserveStartEnd" /><YAxis {...AXIS} width={52} />{tooltip}{legend}
            {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={chart.type === "stacked-bar" ? 0 : [6, 6, 0, 0]} stackId={chart.type === "stacked-bar" ? "stack" : undefined} maxBarSize={46} {...ANIM} />)}
          </BarChart>
        </ResponsiveContainer>
      );
    case "horizontal-bar":
      return (
        <ResponsiveContainer width="100%" height={Math.max(height, data.length * 38 + 30)}>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 4 }} barCategoryGap="24%">
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" horizontal={false} />
            <XAxis type="number" {...AXIS} /><YAxis type="category" dataKey={xKey} {...AXIS} width={108} tick={{ fill: "var(--fg-2)", fontSize: 12 }} />{tooltip}{legend}
            {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[0, 6, 6, 0]} maxBarSize={22} {...ANIM} />)}
          </BarChart>
        </ResponsiveContainer>
      );
    case "pie": {
      const key = series[0].key;
      return (
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Tooltip content={<GlassTooltip unit={chart.unit} />} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--fg-2)" }} />
            <Pie data={data} dataKey={key} nameKey={xKey} innerRadius="52%" outerRadius="82%" paddingAngle={2} stroke="none" {...ANIM}>
              {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      );
    }
    case "sparkline":
      return (
        <ResponsiveContainer width="100%" height={64}>
          <LineChart data={data} margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
            <Tooltip content={<GlassTooltip unit={chart.unit} />} cursor={false} />
            <Line type="monotone" dataKey={series[0].key} name={series[0].label} stroke={series[0].color} strokeWidth={2.5} dot={false} {...ANIM} />
          </LineChart>
        </ResponsiveContainer>
      );
    default:
      return null;
  }
}

function Progress({ chart, xKey, valueKey }: { chart: Chart; xKey: string; valueKey: string }) {
  const values = chart.data.map((r) => Number(r[valueKey]) || 0);
  const max = chart.max ?? Math.max(...values, 1);
  return (
    <ul className="space-y-3">
      {chart.data.map((row, i) => {
        const value = Number(row[valueKey]) || 0;
        const pct = Math.max(0, Math.min(100, (value / max) * 100));
        return (
          <li key={i}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-[13.5px]"><span className="text-fg2">{fmt(row[xKey])}</span><span className="num font-semibold">{fmt(value, chart.unit)}</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-fill2" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={String(row[xKey] ?? "")}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${PALETTE[i % PALETTE.length]}, color-mix(in srgb, ${PALETTE[i % PALETTE.length]} 55%, #fff))`, transition: "width 800ms cubic-bezier(.2,.8,.2,1)" }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function StatCards({ chart, xKey, valueKey }: { chart: Chart; xKey: string; valueKey: string }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {chart.data.map((row, i) => (
        <div key={i} className="well px-3.5 py-3">
          <div className="text-[12.5px] text-fg3">{fmt(row[xKey])}</div>
          <div className="num text-[24px] font-semibold tracking-tight">{fmt(row[valueKey])}{chart.unit ? <span className="ml-1 text-[13px] font-medium text-fg3">{chart.unit}</span> : null}</div>
          {row.note ? <div className="text-[12px] text-fg3">{String(row.note)}</div> : null}
        </div>
      ))}
    </div>
  );
}

function TimelineChart({ chart, xKey, valueKey }: { chart: Chart; xKey: string; valueKey: string }) {
  return (
    <ol className="relative space-y-4 pl-5 before:absolute before:bottom-1 before:left-[5px] before:top-1 before:w-px before:bg-line">
      {chart.data.map((row, i) => (
        <li key={i} className="relative">
          <span className="absolute -left-5 top-1.5 size-[11px] rounded-full" style={{ background: "var(--tone)", boxShadow: "0 0 0 3px color-mix(in srgb, var(--tone) 25%, transparent)" }} aria-hidden />
          <div className="num text-[12.5px] text-fg3">{fmt(row[xKey])}</div>
          <div className="text-[14.5px] font-medium">{fmt(row[valueKey])}</div>
          {row.note ? <div className="text-[13.5px] text-fg2">{String(row.note)}</div> : null}
        </li>
      ))}
    </ol>
  );
}

/**
 * Moteur de visualisation générique : un graphique est entièrement décrit par
 * une configuration JSON (type, séries, données, unité, source). Aucun graphique
 * n'est codé pour un article en particulier.
 */
export function ChartEngine({ chart, height = 250, bare }: { chart: Chart; height?: number; bare?: boolean }) {
  const [showTable, setShowTable] = useState(false);
  const xKey = chart.xKey ?? "label";
  const series = (chart.series?.length ? chart.series : [{ key: "value", label: chart.unit ? chart.title : "Valeur" }]).map((s, i) => ({ ...s, color: ("color" in s && s.color) || PALETTE[i % PALETTE.length] }));
  const valueKey = series[0].key;
  const plotted = ["line", "area", "bar", "comparison", "stacked-bar", "horizontal-bar", "pie", "sparkline"].includes(chart.type);

  if (!chart.data.length) {
    return <figure className={bare ? "" : "well p-4"}><figcaption className="title text-[15px]">{chart.title}</figcaption><p className="mt-2 text-[13.5px] text-fg3">Aucune donnée fournie pour ce graphique.</p></figure>;
  }

  return (
    <figure className={bare ? "" : "well p-4"}>
      <figcaption className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="title text-[15px]">{chart.title}</div>
          {chart.description ? <p className="mt-0.5 text-[13px] text-fg3">{chart.description}</p> : null}
        </div>
        {plotted ? (
          <button type="button" onClick={() => setShowTable((v) => !v)} aria-pressed={showTable} className="pressable inline-flex flex-none items-center gap-1.5 rounded-full bg-fill2 px-2.5 py-1 text-[12px] font-medium text-fg2">
            <Table2 size={13} aria-hidden />{showTable ? "Graphique" : "Données"}
          </button>
        ) : null}
      </figcaption>
      {showTable || chart.type === "table" ? (
        <DataTable chart={chart} xKey={xKey} series={series} />
      ) : chart.type === "progress" ? (
        <Progress chart={chart} xKey={xKey} valueKey={valueKey} />
      ) : chart.type === "stat-cards" ? (
        <StatCards chart={chart} xKey={xKey} valueKey={valueKey} />
      ) : chart.type === "timeline" ? (
        <TimelineChart chart={chart} xKey={xKey} valueKey={valueKey} />
      ) : (
        <div role="img" aria-label={`${chart.title}. ${chart.description ?? ""} Les données sont disponibles sous forme de tableau avec le bouton Données.`}>
          <Plot chart={chart} xKey={xKey} series={series} height={height} />
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-fg3">
        <span>Source : {chart.source.url ? <a href={chart.source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{chart.source.name}</a> : chart.source.name}</span>
        <span>Données au {chart.asOf}</span>
      </div>
    </figure>
  );
}
