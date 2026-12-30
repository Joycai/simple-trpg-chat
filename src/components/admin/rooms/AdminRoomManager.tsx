"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search } from "lucide-react";
import { deleteRoom, adminSetRoomFrozen, adminSetRoomStatus } from "@/app/actions/admin";
import { PaneTransition } from "@/components/shared/PaneTransition";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Notice } from "@/components/shared/Notice";

interface Room {
  id: number;
  name: string;
  status: string;
  frozen: boolean;
  createdAt: string;
  hostId: number;
  hostName: string | null;
  memberCount: number;
}

interface AdminRoomManagerProps {
  rooms: Room[];
}

type RoomState = "active" | "frozen" | "closed";
type RoomFilter = "all" | RoomState;

/** The destructive room action waiting on the admin's confirmation. */
type Pending = { kind: "close"; room: Room } | { kind: "delete"; room: Room };

// Closed wins over frozen; a live room is "frozen" only while still active.
const roomState = (r: Room): RoomState =>
  r.status !== "active" ? "closed" : r.frozen ? "frozen" : "active";

export function AdminRoomManager({ rooms }: AdminRoomManagerProps) {
  const t = useTranslations("admin");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<RoomFilter>("all");
  const [busy, setBusy] = useState<number | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { all: rooms.length, active: 0, frozen: 0, closed: 0 };
    for (const r of rooms) c[roomState(r)]++;
    return c;
  }, [rooms]);

  const visibleRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter(r => {
      if (filter !== "all" && roomState(r) !== filter) return false;
      if (q && !r.name.toLowerCase().includes(q) && !String(r.id).includes(q.replace("#", ""))) return false;
      return true;
    });
  }, [rooms, filter, search]);

  /** Run one room action; a failure (or an unexpected throw) lands in the notice. */
  const runAction = async (room: Room, action: Promise<{ success: true } | { success: false; error: string }>, fallback: string) => {
    setBusy(room.id);
    const res = await action.catch(() => ({ success: false as const, error: fallback }));
    setBusy(null);
    if (!res.success) {
      setNotice(res.error);
      return;
    }
    setNotice(null);
    router.refresh();
  };

  const handleFreeze = (room: Room) =>
    runAction(room, adminSetRoomFrozen(room.id, !room.frozen), t("operationFailed"));
  const handleClose = (room: Room) => setPending({ kind: "close", room });
  const handleDelete = (room: Room) => setPending({ kind: "delete", room });

  const runPending = () => {
    if (!pending) return;
    const { kind, room } = pending;
    setPending(null);
    return kind === "close"
      ? runAction(room, adminSetRoomStatus(room.id, "closed"), t("operationFailed"))
      : runAction(room, deleteRoom(room.id), t("roomDeletionFailed"));
  };

  const statusBadge: Record<RoomState, { label: string; cls: string; dot: string }> = {
    active: { label: t("statusActive"), cls: "text-success", dot: "bg-success" },
    frozen: { label: t("statusFrozen"), cls: "text-warning", dot: "bg-warning" },
    closed: { label: t("statusClosed"), cls: "text-text-dim", dot: "bg-text-dim" },
  };

  const renderRoomName = (room: Room) => (
    <div className="flex items-center gap-2 min-w-0 md:max-w-72">
      <Link
        href={`/rooms/${room.id}`}
        target="_blank"
        prefetch={false}
        className="font-bold text-text truncate hover:text-primary transition-colors"
      >
        {room.name}
      </Link>
      <span className="font-theme-mono text-xs text-text-dim tabular-nums shrink-0">#{room.id}</span>
    </div>
  );

  const renderStatus = (state: RoomState) => {
    const badge = statusBadge[state];
    return (
      <span className={`inline-flex items-center gap-1.5 text-xs md:text-sm font-medium shrink-0 ${badge.cls}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
        {badge.label}
      </span>
    );
  };

  const renderActions = (room: Room, isClosed: boolean) => {
    const disabled = busy === room.id;
    const button = "flex-1 min-h-[40px] md:flex-none md:min-h-0 md:px-3 md:py-1.5 rounded-theme text-xs font-medium border active:scale-[0.97] transition cursor-pointer disabled:opacity-50";
    return (
      <div className="flex items-center gap-2 md:justify-end">
        {!isClosed && (
          <>
            <button
              onClick={() => handleFreeze(room)}
              disabled={disabled}
              className={`${button} ${
                room.frozen
                  ? "border-success/40 text-success hover:bg-success/10"
                  : "border-warning/40 text-warning hover:bg-warning/10"
              }`}
            >
              {room.frozen ? t("unfreeze") : t("freeze")}
            </button>
            <button
              onClick={() => handleClose(room)}
              disabled={disabled}
              className={`${button} border-border text-text-muted hover:text-text hover:bg-surface-alt`}
            >
              {t("close")}
            </button>
          </>
        )}
        <button
          onClick={() => handleDelete(room)}
          disabled={disabled}
          className={`${button} border-danger/40 text-danger hover:bg-danger/10`}
        >
          {t("delete")}
        </button>
      </div>
    );
  };

  const filterTabs: { key: RoomFilter; label: string; count: number; tone: "primary" | "success" | "warning" | "muted" }[] = [
    { key: "all", label: t("filterAll"), count: counts.all, tone: "primary" },
    { key: "active", label: t("statusActive"), count: counts.active, tone: "success" },
    { key: "frozen", label: t("statusFrozen"), count: counts.frozen, tone: "warning" },
    { key: "closed", label: t("statusClosed"), count: counts.closed, tone: "muted" },
  ];

  const tabActive: Record<string, string> = {
    primary: "bg-primary/15 border-primary/50 text-primary shadow-[var(--theme-glow)]",
    success: "bg-success/15 border-success/50 text-success",
    warning: "bg-warning/15 border-warning/50 text-warning",
    muted: "bg-text-dim/15 border-text-dim/40 text-text-muted",
  };
  const tabIdle: Record<string, string> = {
    primary: "border-border text-text-muted hover:text-text hover:bg-surface-alt",
    success: "border-success/30 text-success/80 hover:bg-success/10",
    warning: "border-warning/30 text-warning/80 hover:bg-warning/10",
    muted: "border-border text-text-muted hover:text-text hover:bg-surface-alt",
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text font-theme-display">{t("roomManagement")}</h1>
          <p className="text-sm text-text-muted mt-1 tabular-nums">{t("roomSummary", { total: counts.all, active: counts.active })}</p>
        </div>
        <div className="relative w-full sm:w-auto">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-dim pointer-events-none" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            aria-label={t("searchRoom")}
            placeholder={t("searchRoom")}
            className="w-full sm:w-72 pl-9 pr-3 py-2.5 min-h-[42px] bg-surface border border-border rounded-theme text-text text-base sm:text-sm placeholder:text-text-dim outline-none transition focus:ring-[3px] focus:ring-primary/[0.18] focus:border-primary"
          />
        </div>
      </div>

      {notice && (
        <Notice variant="error" onDismiss={() => setNotice(null)} dismissLabel={tCommon("close")}>
          {notice}
        </Notice>
      )}

      {/* Filter pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap">
        {filterTabs.map(tab => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              aria-pressed={active}
              onClick={() => setFilter(tab.key)}
              className={`shrink-0 whitespace-nowrap min-h-[36px] active:scale-[0.97] tabular-nums px-3.5 py-1.5 rounded-theme text-sm font-medium border transition cursor-pointer ${
                active ? tabActive[tab.tone] : tabIdle[tab.tone]
              }`}
            >
              {tab.label} {tab.count}
            </button>
          );
        })}
      </div>

      {/* Room table */}
      <div className="bg-surface theme-border border border-border rounded-theme shadow-lg overflow-hidden">
        {/* Keep both layouts keyed to the status filter so typing never replays the transition. */}
        <PaneTransition paneKey={filter}>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead>
                <tr className="bg-surface-alt/50 text-text-dim text-xs border-b border-border">
                  <th className="px-5 py-3 font-medium">{t("roomName")}</th>
                  <th className="px-5 py-3 font-medium">{t("host")}</th>
                  <th className="px-5 py-3 font-medium">{t("members")}</th>
                  <th className="px-5 py-3 font-medium">{t("status")}</th>
                  <th className="px-5 py-3 font-medium text-right">{t("actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleRooms.length === 0 ? (
                  <tr><td colSpan={5} className="py-14 text-center text-text-dim text-sm">{t("noRooms")}</td></tr>
                ) : visibleRooms.map(room => {
                  const state = roomState(room);
                  const isClosed = state === "closed";
                  return (
                    <tr key={room.id} className={`transition-colors hover:bg-surface-alt/50 ${isClosed ? "opacity-60" : ""}`}>
                      <td className="px-5 py-3.5">{renderRoomName(room)}</td>
                      <td className="px-5 py-3.5 text-text-muted tabular-nums">{room.hostName || `#${room.hostId}`}</td>
                      <td className="px-5 py-3.5 text-text-muted font-theme-mono tabular-nums">{room.memberCount}</td>
                      <td className="px-5 py-3.5">{renderStatus(state)}</td>
                      <td className="px-5 py-3.5">{renderActions(room, isClosed)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="md:hidden divide-y divide-border">
            {visibleRooms.length === 0 ? (
              <div className="py-14 text-center text-text-dim text-sm">{t("noRooms")}</div>
            ) : visibleRooms.map(room => {
              const state = roomState(room);
              const isClosed = state === "closed";
              return (
                <article key={room.id} className={`p-4 flex flex-col gap-3 ${isClosed ? "opacity-65" : ""}`}>
                  <div className="flex items-center justify-between gap-3">
                    {renderRoomName(room)}
                    {renderStatus(state)}
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-theme bg-surface-alt/40 border border-border/60 px-3 py-2 text-xs text-text-muted">
                    <span className="truncate tabular-nums">
                      {t("host")} <span className="font-medium text-text">{room.hostName || `#${room.hostId}`}</span>
                    </span>
                    <span className="shrink-0">
                      {t("members")} <span className="font-theme-mono tabular-nums text-text">{room.memberCount}</span>
                    </span>
                  </div>
                  {renderActions(room, isClosed)}
                </article>
              );
            })}
          </div>
        </PaneTransition>
      </div>

      {pending && (
        <ConfirmDialog
          title={pending.kind === "close" ? t("closeRoomTitle") : t("deleteRoomTitle")}
          description={
            pending.kind === "close"
              ? t("confirmCloseRoom", { roomName: pending.room.name })
              : t("confirmDeleteRoom", { roomName: pending.room.name })
          }
          confirmLabel={pending.kind === "close" ? t("close") : t("delete")}
          onConfirm={runPending}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}
