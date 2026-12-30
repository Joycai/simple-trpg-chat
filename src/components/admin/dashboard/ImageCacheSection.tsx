"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Images, ChevronRight, TrendingUp } from "lucide-react";
import type { ImageCacheStatsView } from "@/app/actions/image-cache";
import { formatBytes, splitBytes } from "@/lib/format/bytes";

const BAR_TINTS = ["bg-primary", "bg-accent", "bg-ai"];

export function ImageCacheSection({ stats }: { stats: ImageCacheStatsView | null }) {
  const t = useTranslations("admin");

  return (
    <section aria-busy={!stats} className="bg-surface p-5 theme-border border border-border rounded-theme shadow-lg h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="font-bold text-text flex items-center gap-2 text-sm">
          <Images className="size-4 text-primary" aria-hidden />
          {t("imageCache")}
        </h2>
        <Link href="/admin/images" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          {t("imageCacheManage")} <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      {stats ? <CacheUsage stats={stats} /> : (
        <div aria-hidden className="space-y-3 motion-safe:animate-pulse">
          <div className="h-8 w-1/3 rounded bg-border/70" />
          <div className="h-2 rounded-full bg-border/50" />
          <div className="h-3 w-1/2 rounded bg-border/50" />
          <div className="grid gap-2 pt-3">
            {[1, 2, 3].map((i) => <div key={i} className="h-3 rounded bg-border/50" />)}
          </div>
        </div>
      )}
    </section>
  );
}

function CacheUsage({ stats }: { stats: ImageCacheStatsView }) {
  const t = useTranslations("admin");
  const { value, unit } = splitBytes(stats.totalBytes);
  const pct = stats.quotaBytes > 0 ? Math.min(100, (stats.totalBytes / stats.quotaBytes) * 100) : 0;
  const tint = pct >= 95 ? "bg-danger" : pct >= 80 ? "bg-warning" : "bg-gradient-to-r from-primary to-warning";
  const topRooms = stats.rooms.slice(0, 3);
  const maxBytes = topRooms[0]?.bytes || 1;

  return (
    <div className="flex flex-col gap-3 text-xs text-text-muted tabular-nums">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-3xl font-bold font-theme-display text-primary leading-none">{value}</span>
        <span className="text-sm">{unit}</span>
        <span>/ {formatBytes(stats.quotaBytes)} {t("imageCacheQuota")}</span>
        {pct >= 80 && (
          <span className={`ml-auto rounded-full px-2 py-1 font-medium ${pct >= 95 ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"}`}>
            {t("quotaWarning")}
          </span>
        )}
      </div>
      <div className="h-2 rounded-full overflow-hidden bg-surface-alt">
        <div className={`h-full rounded-full transition-[width] duration-300 ${tint}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span>{t("imageCacheCount", { count: stats.totalCount })}</span>
        {stats.bytesToday > 0 && (
          <span className="inline-flex items-center gap-1.5 text-success">
            <TrendingUp className="size-3.5" aria-hidden />
            {t("imageCacheToday", { size: formatBytes(stats.bytesToday) })}
          </span>
        )}
      </div>
      <div className="space-y-2 border-t border-border/60 pt-3">
        <h3 className="text-[11px] font-medium text-text-dim">{t("imageCacheTopRooms")}</h3>
        {topRooms.length === 0 && <p className="text-text-dim">{t("imageCacheEmpty")}</p>}
        {topRooms.map((room, i) => (
          <div key={room.roomId} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-2 sm:gap-3">
            <span className="truncate font-medium" title={room.name ?? undefined}>
              {room.name ?? t("imageCacheRoomFallback", { id: room.roomId })}
            </span>
            <div className="bg-surface-alt h-1.5 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${BAR_TINTS[i]}`} style={{ width: `${(room.bytes / maxBytes) * 100}%` }} />
            </div>
            <span className="font-theme-mono text-right min-w-16">{formatBytes(room.bytes)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
