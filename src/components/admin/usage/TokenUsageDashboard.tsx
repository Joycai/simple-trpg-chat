"use client";

import { useState, useMemo } from "react";
import { Search, Globe, Lock, Cpu, ArrowDownToLine, ArrowUpFromLine, Database, BarChart3, Layers, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { PaneTransition } from "@/components/shared/PaneTransition";

interface UsageRecord {
  id: number;
  day: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  userName: string;
  username: string;
  providerName: string;
  model: string;
  isShared: boolean;
}

interface TokenUsageDashboardProps {
  usages: UsageRecord[];
}

type RangeKey = "all" | "today" | "week" | "month";

// Stable "today" snapshot computed once (avoids Date.now() in render — purity lint).
function todayParts() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const todayStr = `${y}-${m}-${day}`;
  // Monday as week start
  const dow = (d.getDay() + 6) % 7; // 0 = Monday
  const monday = new Date(d);
  monday.setDate(d.getDate() - dow);
  const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
  return { todayStr, mondayStr, monthPrefix: `${y}-${m}` };
}

function DailyChart({ rows, max }: { rows: { day: string; value: number }[]; max: number }) {
  const t = useTranslations("tokenUsage");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [previewDay, setPreviewDay] = useState<string | null>(null);
  const active = rows.find(row => row.day === (previewDay ?? selectedDay));

  return (
    <div className="lg:col-span-2 bg-surface theme-border border border-border rounded-theme shadow-lg p-4 sm:p-5 @container">
      <div className="flex flex-col @[28rem]:flex-row @[28rem]:items-center justify-between gap-2 mb-4">
        <h3 className="flex items-center gap-2 font-semibold text-text font-theme-display">
          <BarChart3 className="w-4 h-4 text-primary" />
          {t("dailyTitle")}
        </h3>
        {rows.length > 0 && (
          <div className="min-h-7 flex items-center">
            {active && (
              <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 border border-primary/20 px-2.5 py-1 font-theme-mono text-xs tabular-nums">
                <span className="text-text-muted">{active.day}</span>
                <strong className="text-primary">{active.value.toLocaleString()}</strong>
              </span>
            )}
          </div>
        )}
      </div>
      {rows.length > 0 ? (
        <div className="flex items-end h-44">
          {rows.map(({ day, value }) => {
            const highlighted = active?.day === day;
            return (
              <button
                key={day}
                type="button"
                aria-label={`${day} · ${t("statsTotal")} ${value.toLocaleString()}`}
                aria-pressed={selectedDay === day}
                onPointerEnter={e => { if (e.pointerType === "mouse") setPreviewDay(day); }}
                onPointerLeave={() => setPreviewDay(null)}
                onFocus={() => setPreviewDay(day)}
                onBlur={() => setPreviewDay(null)}
                onClick={() => setSelectedDay(day)}
                className="flex-1 flex flex-col items-center gap-2 min-w-0 rounded-theme focus-visible:outline-primary cursor-pointer active:opacity-90"
              >
                <span className="w-full flex items-end justify-center h-36 px-0.5 @[28rem]:px-1">
                  <span
                    className={`w-full max-w-[2.75rem] rounded-t-md bg-gradient-to-t from-primary/30 to-primary shadow-[var(--theme-glow)] transition-[height,filter,box-shadow] duration-200 ${
                      highlighted ? "brightness-110 ring-2 ring-primary/60" : ""
                    }`}
                    style={{ height: `${max > 0 ? Math.max(4, (value / max) * 100) : 0}%` }}
                  />
                </span>
                <span className={`text-[10px] font-theme-mono tabular-nums ${highlighted ? "font-bold text-primary" : "text-text-dim"}`}>
                  <span className={rows.length > 7 ? "hidden @[32rem]:inline" : ""}>{day.slice(5, 8)}</span>
                  {day.slice(8)}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="h-44 flex items-center justify-center text-sm text-text-dim">{t("empty")}</div>
      )}
    </div>
  );
}

export function TokenUsageDashboard({ usages }: TokenUsageDashboardProps) {
  const t = useTranslations("tokenUsage");
  const tProviders = useTranslations("adminProviders");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState<"all" | "shared" | "private">("all");
  const [range, setRange] = useState<RangeKey>("all");
  const [today] = useState(todayParts);

  // Range filter (by day string) — shared by every aggregate below.
  const inRange = useMemo(() => {
    return usages.filter((r) => {
      if (range === "all") return true;
      if (range === "today") return r.day === today.todayStr;
      if (range === "month") return r.day.startsWith(today.monthPrefix);
      // week
      return r.day >= today.mondayStr && r.day <= today.todayStr;
    });
  }, [usages, range, today]);

  // Detail-table records: range + search + type.
  const filteredUsages = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return inRange.filter((record) => {
      const matchesSearch =
        !q ||
        record.userName.toLowerCase().includes(q) ||
        record.username.toLowerCase().includes(q) ||
        record.providerName.toLowerCase().includes(q) ||
        record.model.toLowerCase().includes(q);
      const matchesType =
        filterType === "all" ||
        (filterType === "shared" && record.isShared) ||
        (filterType === "private" && !record.isShared);
      return matchesSearch && matchesType;
    });
  }, [inRange, searchTerm, filterType]);

  // Aggregate stat cards (based on range only — the headline numbers).
  const stats = useMemo(() => {
    let input = 0,
      cached = 0,
      output = 0;
    inRange.forEach((r) => {
      input += r.inputTokens;
      cached += r.cachedInputTokens;
      output += r.outputTokens;
    });
    return { input, cached, output, total: input + output };
  }, [inRange]);

  // Daily token consumption (input + output per day).
  const daily = useMemo(() => {
    const map = new Map<string, number>();
    inRange.forEach((r) => {
      map.set(r.day, (map.get(r.day) ?? 0) + r.inputTokens + r.outputTokens);
    });
    const rows = Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .slice(-14)
      .map(([day, value]) => ({ day, value }));
    const max = rows.reduce((m, r) => Math.max(m, r.value), 0);
    return { rows, max };
  }, [inRange]);

  // By-model share.
  const byModel = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    inRange.forEach((r) => {
      const v = r.inputTokens + r.outputTokens;
      map.set(r.model, (map.get(r.model) ?? 0) + v);
      total += v;
    });
    return Array.from(map.entries())
      .map(([model, value]) => ({ model, value, pct: total > 0 ? (value / total) * 100 : 0 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [inRange]);

  // Consumption ranking by user.
  const ranking = useMemo(() => {
    const map = new Map<string, { name: string; value: number }>();
    inRange.forEach((r) => {
      const cur = map.get(r.username) ?? { name: r.userName, value: 0 };
      cur.value += r.inputTokens + r.outputTokens;
      map.set(r.username, cur);
    });
    return Array.from(map.values())
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [inRange]);

  const fmt = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toLocaleString();
  };

  const cards = [
    { label: t("statsTotal"), value: stats.total, color: "text-primary", icon: Cpu },
    { label: t("statsInput"), value: stats.input, color: "text-success", icon: ArrowDownToLine },
    { label: t("statsOutput"), value: stats.output, color: "text-accent", icon: ArrowUpFromLine },
    { label: t("statsCached"), value: stats.cached, color: "text-ai", icon: Database },
  ];

  const ranges: { key: RangeKey; label: string }[] = [
    { key: "all", label: t("rangeAll") },
    { key: "today", label: t("rangeToday") },
    { key: "week", label: t("rangeWeek") },
    { key: "month", label: t("rangeMonth") },
  ];

  const renderUser = (record: UsageRecord) => (
    <div className="flex flex-col min-w-0">
      <span className="text-sm font-semibold text-text truncate">{record.userName}</span>
      <span className="font-theme-mono text-xs text-text-dim truncate">@{record.username}</span>
    </div>
  );

  const renderProvider = (record: UsageRecord) => (
    <div className="flex items-center justify-between md:justify-start gap-2">
      <div className="flex flex-col min-w-0">
        <span className="text-sm font-medium text-text truncate">{record.providerName}</span>
        <span className="font-theme-mono text-xs text-text-dim truncate">{record.model}</span>
      </div>
      {record.isShared ? (
        <span className="shrink-0 text-[10px] bg-accent/10 text-accent border border-accent/30 px-1.5 py-0.5 rounded-full flex items-center gap-0.5 font-medium">
          <Globe className="w-2.5 h-2.5" /> {t("lblShared")}
        </span>
      ) : (
        <span className="shrink-0 text-[10px] bg-border text-text-muted px-1.5 py-0.5 rounded-full flex items-center gap-0.5 font-medium">
          <Lock className="w-2.5 h-2.5" /> {t("lblPrivate")}
        </span>
      )}
    </div>
  );

  const metrics = [
    { label: t("thInput"), value: (r: UsageRecord) => r.inputTokens, color: "text-text" },
    { label: t("thCached"), value: (r: UsageRecord) => r.cachedInputTokens > 0 ? r.cachedInputTokens : null, color: "text-success" },
    { label: t("thOutput"), value: (r: UsageRecord) => r.outputTokens, color: "text-text" },
    { label: t("thTotal"), value: (r: UsageRecord) => r.inputTokens + r.outputTokens, color: "font-bold text-primary" },
  ];

  return (
    <div className="flex flex-col gap-6 font-theme">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text font-theme-display">{t("title")}</h1>
          <p className="text-sm text-text-muted mt-1">{t("description")}</p>
        </div>
        <div className="flex bg-surface-alt theme-border p-1 rounded-theme overflow-x-auto no-scrollbar max-w-full">
          {ranges.map((r) => (
            <button
              key={r.key}
              aria-pressed={range === r.key}
              onClick={() => setRange(r.key)}
              className={`shrink-0 whitespace-nowrap min-h-[36px] px-3.5 py-1.5 text-xs font-medium rounded-theme transition-[color,background-color,box-shadow,scale] active:scale-[0.97] ${
                range === r.key
                  ? "bg-primary text-primary-foreground shadow-[var(--theme-glow)]"
                  : "text-text-muted hover:text-text"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Overview cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-surface theme-border border border-border rounded-theme shadow-lg p-3 sm:p-5 flex flex-col justify-between gap-2 transition-shadow hover:shadow-[var(--theme-glow)]"
            >
              <div className="text-xs text-text-dim flex items-center gap-1.5">
                <Icon className={`w-3.5 h-3.5 shrink-0 ${c.color}`} />
                {c.label}
              </div>
              <div className={`text-xl sm:text-3xl font-bold font-theme-display tabular-nums break-all ${c.color}`}>{fmt(c.value)}</div>
            </div>
          );
        })}
      </div>

      {/* Daily chart + by-model */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <DailyChart key={range} rows={daily.rows} max={daily.max} />

        {/* By model */}
        <div className="bg-surface theme-border border border-border rounded-theme shadow-lg p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-5">
            <Layers className="w-4 h-4 text-ai" />
            <h3 className="font-semibold text-text font-theme-display">{t("byModelTitle")}</h3>
          </div>
          {byModel.length > 0 ? (
            <div className="flex flex-col gap-4">
              {byModel.map((m) => (
                <div key={m.model} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-text font-theme-mono truncate">{m.model}</span>
                    <span className="text-text-muted tabular-nums">{m.pct.toFixed(0)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-alt overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-primary to-ai"
                      style={{ width: `${m.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center text-sm text-text-dim">{t("empty")}</div>
          )}
        </div>
      </div>

      {/* Consumption ranking */}
      <div className="bg-surface theme-border border border-border rounded-theme shadow-lg p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-4">
          <Trophy className="w-4 h-4 text-accent" />
          <h3 className="font-semibold text-text font-theme-display">{t("rankingTitle")}</h3>
        </div>
        {ranking.length > 0 ? (
          <div className="flex flex-col">
            {ranking.map((u, i) => (
              <div
                key={u.name + i}
                className="flex items-center gap-4 py-3 border-b border-border last:border-0"
              >
                <span
                  className={`w-6 text-center font-bold font-theme-mono tabular-nums ${
                    i === 0 ? "text-accent" : "text-text-dim"
                  }`}
                >
                  {i + 1}
                </span>
                <span className="flex-1 text-text font-medium truncate">{u.name}</span>
                <span className="font-theme-mono tabular-nums text-sm text-primary">{u.value.toLocaleString()}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-text-dim">{t("empty")}</div>
        )}
      </div>

      {/* Detail table */}
      <div className="bg-surface theme-border border border-border rounded-theme shadow-lg overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 flex flex-wrap gap-3 items-center justify-between border-b border-border">
          <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-dim" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label={t("searchPlaceholder")}
              placeholder={t("searchPlaceholder")}
              className="w-full pl-9 pr-4 py-2 bg-input-bg border border-input-border rounded-theme text-base sm:text-sm min-h-[40px] text-text placeholder:text-text-dim outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-[border-color,box-shadow]"
            />
          </div>
          <div className="flex bg-surface-alt theme-border p-0.5 rounded-theme overflow-x-auto no-scrollbar max-w-full">
            <button
              aria-pressed={filterType === "all"}
              onClick={() => setFilterType("all")}
              className={`shrink-0 whitespace-nowrap min-h-[36px] px-3 py-1 text-xs font-medium rounded-theme transition-[color,background-color,scale] active:scale-[0.97] ${
                filterType === "all" ? "bg-primary text-primary-foreground" : "text-text-muted hover:text-text"
              }`}
            >
              {t("filterAll")}
            </button>
            <button
              aria-pressed={filterType === "shared"}
              onClick={() => setFilterType("shared")}
              className={`shrink-0 whitespace-nowrap min-h-[36px] px-3 py-1 text-xs font-medium rounded-theme transition-[color,background-color,scale] active:scale-[0.97] flex items-center gap-1 ${
                filterType === "shared" ? "bg-primary text-primary-foreground" : "text-text-muted hover:text-text"
              }`}
            >
              <Globe className="w-3 h-3" />
              {t("filterShared")}
            </button>
            <button
              aria-pressed={filterType === "private"}
              onClick={() => setFilterType("private")}
              className={`shrink-0 whitespace-nowrap min-h-[36px] px-3 py-1 text-xs font-medium rounded-theme transition-[color,background-color,scale] active:scale-[0.97] flex items-center gap-1 ${
                filterType === "private" ? "bg-primary text-primary-foreground" : "text-text-muted hover:text-text"
              }`}
            >
              <Lock className="w-3 h-3" />
              {t("filterPrivate")}
            </button>
          </div>
        </div>

        {/* Only the type filter replays the transition, never search or range changes. */}
        <PaneTransition paneKey={filterType}>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left whitespace-nowrap tabular-nums">
              <thead>
                <tr className="bg-surface-alt/50 border-b border-border text-xs text-text-dim">
                  <th className="px-5 py-3 font-medium">{t("thDate")}</th>
                  <th className="px-5 py-3 font-medium">{t("thUser")}</th>
                  <th className="px-5 py-3 font-medium">{tProviders("providerModalTitle")}</th>
                  {metrics.map(metric => (
                    <th key={metric.label} className="px-5 py-3 font-medium text-right">{metric.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm text-text">
                {filteredUsages.length === 0 ? (
                  <tr><td colSpan={7} className="py-14 text-center text-text-dim">{t("empty")}</td></tr>
                ) : filteredUsages.map(record => (
                  <tr key={record.id} className="hover:bg-surface-alt/50 transition-colors">
                    <td className="px-5 py-3.5 font-medium font-theme-mono text-xs">{record.day}</td>
                    <td className="px-5 py-3.5">{renderUser(record)}</td>
                    <td className="px-5 py-3.5">{renderProvider(record)}</td>
                    {metrics.map(metric => {
                      const value = metric.value(record);
                      return (
                        <td key={metric.label} className={`px-5 py-3.5 text-right font-theme-mono ${value === null ? "text-text-dim" : metric.color}`}>
                          {value?.toLocaleString() ?? "-"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden divide-y divide-border">
            {filteredUsages.length === 0 ? (
              <div className="py-14 text-center text-text-dim text-sm">{t("empty")}</div>
            ) : filteredUsages.map(record => (
              <article key={record.id} className="p-4 flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-3">
                  {renderUser(record)}
                  <time dateTime={record.day} className="shrink-0 font-theme-mono text-xs text-text-dim tabular-nums">{record.day}</time>
                </div>
                {renderProvider(record)}
                <dl className="grid grid-cols-4 gap-1.5 rounded-theme bg-surface-alt/40 border border-border/60 p-2 text-center font-theme-mono tabular-nums">
                  {metrics.map(metric => {
                    const value = metric.value(record);
                    return (
                      <div key={metric.label} className="row-span-2 grid grid-rows-subgrid">
                        <dt className="self-end font-theme text-[10px] text-text-dim">{metric.label}</dt>
                        <dd className={`wrap-anywhere ${value === null ? "text-text-dim" : metric.color} ${value !== null && value >= 10_000_000 ? "text-[10px] tracking-tight sm:text-xs" : "text-xs"}`}>
                          {value ?? "-"}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </article>
            ))}
          </div>
        </PaneTransition>
      </div>
    </div>
  );
}
