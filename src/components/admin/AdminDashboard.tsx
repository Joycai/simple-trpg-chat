"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Activity, ChevronRight, Cpu, Home, RefreshCw, Users } from "lucide-react";
import { getServerLoadAction } from "@/app/actions/server-load";
import { getServerStatsAction } from "@/app/actions/stats";
import { getImageCacheStatsAction, type ImageCacheStatsView } from "@/app/actions/image-cache";
import { KpiCard } from "./dashboard/StatCards";
import { TrafficStatsSection, type StatsData, type StatsRange } from "./dashboard/TrafficStatsSection";
import { ServerLoadSection } from "./dashboard/ServerLoadSection";
import { ImageCacheSection } from "./dashboard/ImageCacheSection";

interface AdminDashboardProps {
  dbType: string;
  totalUsers: number;
  adminCount: number;
  hostCount: number;
  playerCount: number;
  botCount: number;
  roomCount: number;
  activeRoomCount?: number;
  aiEnabled: boolean;
}

export function AdminDashboard({
  dbType, totalUsers, adminCount, hostCount, playerCount,
  botCount, roomCount, activeRoomCount = roomCount, aiEnabled,
}: AdminDashboardProps) {
  const t = useTranslations("admin");
  const common = useTranslations("common");
  const router = useRouter();
  const [loadData, setLoadData] = useState<Awaited<ReturnType<typeof getServerLoadAction>> | null>(null);
  const [statsData, setStatsData] = useState<(StatsData & { range: StatsRange }) | null>(null);
  const [imageCache, setImageCache] = useState<ImageCacheStatsView | null>(null);
  const [range, setRange] = useState<StatsRange>("day");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const statsRequest = useRef(0);

  const fetchStats = useCallback(async (requestedRange: StatsRange) => {
    // A slow poll for the old range must not replace a newly selected series.
    const id = ++statsRequest.current;
    const stats = await getServerStatsAction(requestedRange);
    if (id === statsRequest.current) setStatsData({ ...stats, range: requestedRange });
  }, []);

  const refresh = useCallback(async (requestedRange: StatsRange) => {
    const results = await Promise.allSettled([
      getServerLoadAction().then(setLoadData),
      fetchStats(requestedRange),
      getImageCacheStatsAction().then(setImageCache),
    ]);
    const successful = results.every((result) => result.status === "fulfilled");
    if (successful) {
      setLastUpdated(new Date().toLocaleTimeString("en-GB", { hourCycle: "h23" }));
    }
    setFailed(!successful);
    setLoading(false);
  }, [fetchStats]);

  useEffect(() => {
    // Let Strict Mode cancel its probe mount before dispatching server actions.
    const initial = setTimeout(() => void refresh("day"), 0);
    const timer = setInterval(() => {
      void getServerLoadAction().then(setLoadData).catch(() => setFailed(true));
    }, 10000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [refresh]);

  useEffect(() => {
    const timer = setInterval(() => {
      void fetchStats(range).catch(() => setFailed(true));
    }, 15000);
    return () => clearInterval(timer);
  }, [range, fetchStats]);

  function changeRange(next: StatsRange) {
    if (next === range) return;
    setRange(next);
    void fetchStats(next).catch(() => setFailed(true));
  }

  function handleManualRefresh() {
    setLoading(true);
    router.refresh();
    void refresh(range);
  }

  const roles = [
    { label: t("roleAdmin"), count: adminCount, color: "bg-danger" },
    { label: t("roleHost"), count: hostCount, color: "bg-success" },
    { label: t("rolePlayer"), count: playerCount, color: "bg-primary" },
  ].map((role) => ({ ...role, pct: totalUsers ? (role.count / totalUsers) * 100 : 0 }));

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text font-theme-display">{t("dashboardTitle")}</h1>
          <p className="text-sm text-text-muted mt-1 tabular-nums">{t("dashboardDesc")}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
          <span role="status" className="text-xs tabular-nums">
            {failed ? (
              <span className="text-danger">{common("loadFailed")}</span>
            ) : lastUpdated && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border bg-surface text-text-muted">
                {t("lastUpdated", { time: lastUpdated })}
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-theme border border-border bg-surface text-sm font-medium text-text-muted hover:text-text hover:bg-surface-alt transition-[color,background-color,transform] active:scale-[0.97] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`size-4 ${loading ? "motion-safe:animate-spin" : ""}`} aria-hidden />
            {t("refresh")}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard
          icon={Activity}
          label={t("liveOnline")}
          accent="success"
          loading={!statsData}
          value={<>{statsData?.liveOnlineCount}<span className="size-2 rounded-full bg-success motion-safe:animate-pulse" /></>}
          subline={statsData && (
            <>
              <span className="inline-block">{t("todayVisits")} {statsData.today.visitCount}</span>
              {" · "}
              <span className="inline-block">{t("peakOnline")} {statsData.today.peakOnline}</span>
            </>
          )}
        />
        <KpiCard
          href="/admin/users"
          icon={Users}
          label={t("totalUsers")}
          accent="primary"
          value={totalUsers}
          subline={t("roleSummarySub", { admin: adminCount, host: hostCount, player: playerCount })}
        />
        <KpiCard
          href="/admin/rooms"
          icon={Home}
          label={t("rooms")}
          accent="accent"
          value={roomCount}
          subline={<>{t("activeRoomsCount", { count: activeRoomCount })} · {t("botCountSub", { count: botCount })}</>}
        />
        <KpiCard
          href="/admin/ai"
          icon={Cpu}
          label={t("aiFeature")}
          accent="ai"
          value={
            <span className={`px-3 py-1 rounded-full text-sm font-semibold ${aiEnabled ? "bg-success/10 text-success" : "bg-surface-alt text-text-muted"}`}>
              {aiEnabled ? t("enabled") : t("disabled")}
            </span>
          }
          subline={t("manageConfig")}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        <div className="lg:col-span-2 min-w-0">
          <TrafficStatsSection
            statsData={statsData?.range === range ? statsData : null}
            range={range}
            onRangeChange={changeRange}
          />
        </div>
        <div className="lg:col-span-1 min-w-0">
          <ServerLoadSection loadData={loadData} dbType={dbType} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <section className="lg:col-span-5 min-w-0 bg-surface theme-border border border-border rounded-theme shadow-lg p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-text flex items-center gap-2 text-sm">
              <Users className="size-4 text-primary" aria-hidden />
              {t("userDistribution")}
            </h2>
            <Link href="/admin/users" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              {t("viewDetails")} <ChevronRight className="size-3.5" aria-hidden />
            </Link>
          </div>
          <div aria-hidden className="h-2.5 rounded-full overflow-hidden flex bg-surface-alt">
            {roles.map(({ label, pct, color }) => (
              <span key={label} className={color} style={{ width: `${pct}%` }} />
            ))}
          </div>
          <ul className="grid flex-1 gap-3 text-sm tabular-nums">
            {roles.map(({ label, count, pct, color }) => (
              <li key={label} className="flex items-center gap-2">
                <span className={`size-2 rounded-full ${color}`} />
                <span className="text-text-muted">{label}</span>
                <span className="ml-auto font-semibold text-text">{count}</span>
                <span className="text-xs text-right w-12 text-text-dim">{Math.round(pct)}%</span>
              </li>
            ))}
          </ul>
        </section>
        <div className="lg:col-span-7 min-w-0">
          <ImageCacheSection stats={imageCache} />
        </div>
      </div>
    </div>
  );
}
