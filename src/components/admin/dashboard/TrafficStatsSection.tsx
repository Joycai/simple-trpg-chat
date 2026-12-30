"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Users, TrendingUp, Eye, BarChart2 } from "lucide-react";

const ranges = {
  day: "rangeDay", week: "rangeWeek", month: "rangeMonth", "3month": "range3month", year: "rangeYear",
} as const;
export type StatsRange = keyof typeof ranges;

export interface StatsData {
  liveOnlineCount: number;
  today: { visitCount: number; peakOnline: number };
  series: { label: string; visitCount: number; peakOnline: number }[];
}

interface TrafficStatsSectionProps {
  statsData: StatsData | null;
  range: StatsRange;
  onRangeChange: (r: StatsRange) => void;
}

export function TrafficStatsSection({ statsData, range, onRangeChange }: TrafficStatsSectionProps) {
  const t = useTranslations("admin");
  const counters = [
    { label: t("liveOnline"), icon: Users, value: statsData?.liveOnlineCount, tint: "text-primary" },
    { label: t("todayVisits"), icon: Eye, value: statsData?.today.visitCount, tint: "text-accent" },
    { label: t("todayPeakOnline"), icon: TrendingUp, value: statsData?.today.peakOnline, tint: "text-success" },
  ];

  return (
    <section aria-busy={!statsData} className="bg-surface p-4 sm:p-5 theme-border border border-border rounded-theme shadow-lg flex flex-col gap-4 h-full">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="font-bold text-text flex items-center gap-2 text-sm">
          <BarChart2 className="size-4 text-accent" aria-hidden />
          {t("trafficStats")}
        </h2>
        <div className="overflow-x-auto no-scrollbar flex items-center gap-1 bg-surface-alt/70 border border-border rounded-theme p-1 max-w-full">
          {(Object.keys(ranges) as StatsRange[]).map((r) => (
            <button
              type="button"
              key={r}
              aria-pressed={range === r}
              onClick={() => onRangeChange(r)}
              className={`shrink-0 whitespace-nowrap px-2.5 min-h-8 text-xs cursor-pointer rounded-theme transition-[color,background-color,transform] active:scale-[0.97] ${
                range === r
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-text-muted hover:text-text hover:bg-surface"
              }`}
            >
              {t(ranges[r])}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {counters.map(({ label, icon: Icon, value, tint }) => (
          <div key={label} className="flex flex-col justify-between gap-1 min-w-0 p-2 sm:px-3 bg-surface-alt/50 border border-border/60 rounded-theme">
            <div className="flex items-center gap-1.5 text-[11px] text-text-muted">
              <Icon className={`hidden sm:block size-3.5 shrink-0 ${tint}`} aria-hidden />
              {label}
            </div>
            {value === undefined ? (
              <div className="h-7 w-2/3 rounded bg-border/60 motion-safe:animate-pulse" />
            ) : (
              <div className={`text-lg font-bold tabular-nums [overflow-wrap:anywhere] ${tint}`}>{value}</div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-auto text-xs text-text-muted tabular-nums">
        <div className="flex justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-accent" />{t("visitCount")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-success" />{t("peakOnline")}
          </span>
        </div>
        {statsData?.series.length ? (
          <TrafficChart key={range} points={statsData.series} />
        ) : (
          <div role="status" className="aspect-[5/2] flex flex-col justify-between px-4 py-5 motion-safe:animate-pulse">
            <span className="sr-only">{t("loadingChart")}</span>
            {[1, 2, 3, 4, 5].map((line) => (
              <div key={line} className="flex items-center gap-2">
                <div className="w-4 h-2 rounded bg-border/60" />
                <div className="h-px flex-1 bg-border/60" />
                <div className="w-4 h-2 rounded bg-border/60" />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

const width = 600;
const height = 240;
const paddingX = 50;
const paddingTop = 20;
const baseline = height - 32;
const chartWidth = width - 2 * paddingX;
const chartHeight = baseline - paddingTop;

function axisMax(value: number) {
  if (value <= 5) return 5;
  const step = value <= 50 ? 10 : value <= 100 ? 20 : value <= 500 ? 50 : value <= 1000 ? 100 : 500;
  return Math.ceil(value / step) * step;
}

function TrafficChart({ points }: { points: StatsData["series"] }) {
  const t = useTranslations("admin");
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const leftMax = axisMax(Math.max(...points.map((p) => p.visitCount)));
  const rightMax = axisMax(Math.max(...points.map((p) => p.peakOnline)));
  const columnWidth = chartWidth / Math.max(1, points.length - 1);
  const coords = points.map(({ visitCount, peakOnline }, i) => ({
    x: points.length === 1 ? width / 2 : paddingX + i * columnWidth,
    yVisit: baseline - (visitCount / leftMax) * chartHeight,
    yPeak: baseline - (peakOnline / rightMax) * chartHeight,
  }));
  const step = Math.ceil(points.length / 6);
  const active = activeIdx === null ? null : points[activeIdx];
  const point = activeIdx === null ? null : coords[activeIdx];
  const leftPct = point ? (point.x / width) * 100 : 0;
  const topPct = point ? (Math.min(point.yVisit, point.yPeak) / height) * 100 : 0;
  const anchor = leftPct < 22 ? "translate-x-0" : leftPct > 78 ? "-translate-x-full" : "-translate-x-1/2";
  const below = topPct < 52;
  const readout = active && (
    <>
      <strong className="text-text">{active.label}</strong>
      <span className="text-accent">{t("visitCount")} {active.visitCount}</span>
      <span className="text-success">{t("peakOnline")} {active.peakOnline}</span>
    </>
  );

  return (
    <>
      {/* Match the wrapper to the viewBox so SVG and HTML share the same origin and scale. */}
      <div className="relative w-full aspect-[5/2]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block w-full h-full select-none touch-pan-y"
          role="slider"
          tabIndex={0}
          aria-label={t("trafficStats")}
          aria-valuemin={0}
          aria-valuemax={points.length - 1}
          aria-valuenow={activeIdx ?? 0}
          aria-valuetext={active ? `${active.label} · ${t("visitCount")} ${active.visitCount} · ${t("peakOnline")} ${active.peakOnline}` : undefined}
          onFocus={() => setActiveIdx((idx) => idx ?? 0)}
          onBlur={() => setActiveIdx(null)}
          onKeyDown={(e) => {
            const idx = activeIdx ?? 0;
            switch (e.key) {
              case "ArrowRight": case "ArrowUp": setActiveIdx(Math.min(points.length - 1, idx + 1)); break;
              case "ArrowLeft": case "ArrowDown": setActiveIdx(Math.max(0, idx - 1)); break;
              case "Home": setActiveIdx(0); break;
              case "End": setActiveIdx(points.length - 1); break;
              default: return;
            }
            e.preventDefault();
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setActiveIdx(null);
          }}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = baseline - ratio * chartHeight;
            return (
              <g key={ratio} className="text-[17px] sm:text-[12px] font-theme-mono">
                <line x1={paddingX} y1={y} x2={width - paddingX} y2={y} className="stroke-border/60" strokeDasharray="4 4" />
                <text x={paddingX - 8} y={y + 4} textAnchor="end" className="fill-accent">{Math.round(ratio * leftMax)}</text>
                <text x={width - paddingX + 8} y={y + 4} className="fill-success">{Math.round(ratio * rightMax)}</text>
              </g>
            );
          })}

          {(["yVisit", "yPeak"] as const).map((key) => {
            const line = coords.map((p) => `${p.x},${p[key]}`).join(" ");
            return (
              <g key={key} className={key === "yVisit" ? "text-accent" : "text-success"}>
                <polygon points={`${coords[0].x},${baseline} ${line} ${coords[coords.length - 1].x},${baseline}`} fill="currentColor" fillOpacity={0.07} />
                <polyline points={line} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
              </g>
            );
          })}

          {coords.map(({ x, yVisit, yPeak }, i) => {
            const selected = activeIdx === i;
            const select = () => setActiveIdx(i);
            const last = points.length - 1;
            return (
              <g key={i}>
                {(i === last || (i % step === 0 && last - i >= step / 2)) && (
                  <text
                    x={x}
                    y={baseline + 22}
                    textAnchor="middle"
                    className={`text-[17px] sm:text-[12px] fill-text-dim font-theme-mono ${i !== last && i % (step * 2) !== 0 ? "hidden sm:block" : ""}`}
                  >
                    {points[i].label}
                  </text>
                )}
                {selected && (
                  <line x1={x} y1={paddingTop} x2={x} y2={baseline} className="stroke-text-muted" strokeDasharray="3 3" />
                )}
                <g strokeWidth={selected ? 2 : 1} className="stroke-surface">
                  <circle cx={x} cy={yVisit} r={selected ? 5.5 : 3.5} className="fill-accent" />
                  <circle cx={x} cy={yPeak} r={selected ? 5.5 : 3.5} className="fill-success" />
                </g>
                <rect
                  x={x - columnWidth / 2}
                  y={paddingTop}
                  width={columnWidth}
                  height={chartHeight}
                  fill="transparent"
                  className="cursor-pointer"
                  onPointerEnter={select}
                  onPointerMove={select}
                  onPointerDown={(e) => {
                    // Allow touch drags to enter the next column despite implicit pointer capture.
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                    select();
                  }}
                  onClick={select}
                />
              </g>
            );
          })}
        </svg>
        {active && (
          <div
            className={`pointer-events-none absolute hidden sm:flex flex-col gap-1 rounded-theme border border-border bg-surface/95 shadow-xl p-2 w-max max-w-[44%] [overflow-wrap:anywhere] ${anchor} ${below ? "" : "-translate-y-full"}`}
            style={{ left: `${leftPct}%`, top: `${below ? topPct + 4 : Math.max(4, topPct - 6)}%` }}
          >
            {readout}
          </div>
        )}
      </div>
      <div className="sm:hidden flex flex-wrap items-center justify-between gap-2 rounded-theme bg-surface-alt/60 px-2 py-2 text-[11px]">
        {readout ?? <span className="mx-auto text-text-dim">{t("tapChartHint")}</span>}
      </div>
    </>
  );
}
