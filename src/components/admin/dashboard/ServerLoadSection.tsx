"use client";

import { useTranslations } from "next-intl";
import { Activity, Cpu, MemoryStick } from "lucide-react";
import type { getServerLoadAction } from "@/app/actions/server-load";

type LoadData = Awaited<ReturnType<typeof getServerLoadAction>>;

export function ServerLoadSection({ loadData, dbType = "postgresql" }: { loadData: LoadData | null; dbType?: string }) {
  const t = useTranslations("admin");
  const uptime = loadData?.uptime;
  const metrics = [
    { icon: Cpu, label: t("cpu"), pct: loadData?.cpuUsage, warning: 50, danger: 80 },
    { icon: MemoryStick, label: t("memory"), pct: loadData?.memory.percentage, warning: 60, danger: 85,
      detail: loadData && `${loadData.memory.used} / ${loadData.memory.total} GB` },
  ];
  const metadata = [
    {
      label: t("uptime"),
      value: uptime && (
        <>
          {uptime.days > 0 && t("uptimeDays", { count: uptime.days })}
          {t("uptimeHoursMinutes", { hours: uptime.hours, minutes: uptime.minutes })}
        </>
      ),
    },
    { label: t("processMemory"), value: loadData && `${loadData.processMemory} MB` },
    { label: t("dbType"), value: dbType === "postgresql" ? "PostgreSQL" : "SQLite" },
    { label: t("os"), value: loadData && `${loadData.os.platform} / ${loadData.os.arch}`, title: loadData?.os.release },
  ];

  return (
    <section aria-busy={!loadData} className="bg-surface theme-border border border-border rounded-theme shadow-lg p-5 flex flex-col gap-4 h-full">
      <h2 className="font-bold text-text flex items-center gap-2 text-sm">
        <Activity className="size-4 text-accent" aria-hidden />
        {t("serverHealth")}
      </h2>
      {metrics.map(({ icon: Icon, label, pct, warning, danger, detail }) => (
        <div key={label} className="my-auto space-y-2 text-xs tabular-nums">
          <div className="flex flex-wrap justify-between items-center gap-1">
            <span className="flex items-center gap-1.5 font-medium text-text-muted">
              <Icon className="size-3.5" aria-hidden />
              {label}
            </span>
            {pct === undefined ? (
              <span className="h-4 w-10 rounded bg-border/60 motion-safe:animate-pulse" />
            ) : (
              <span className="font-semibold text-text">{pct}%</span>
            )}
          </div>
          <div className="h-2 rounded-full overflow-hidden bg-surface-alt">
            {pct === undefined ? (
              <div className="h-full rounded-full bg-border/60 motion-safe:animate-pulse" />
            ) : (
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${pct > danger ? "bg-danger" : pct > warning ? "bg-warning" : "bg-success"}`}
                style={{ width: `${pct}%` }}
              />
            )}
          </div>
          {detail && <p className="text-right text-text-dim">{detail}</p>}
        </div>
      ))}
      <dl className="grid grid-cols-2 gap-2.5">
        {metadata.map(({ label, value, title }) => (
          <div key={label} className="p-3 rounded-theme bg-surface-alt/50 border border-border/60 min-w-0 flex flex-col gap-1.5">
            <dt className="text-[11px] text-text-muted">{label}</dt>
            <dd title={title} className="mt-auto text-xs font-semibold text-text tabular-nums [overflow-wrap:anywhere]">
              {loadData ? value : <div className="h-4 w-3/4 rounded bg-border/60 motion-safe:animate-pulse" />}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
