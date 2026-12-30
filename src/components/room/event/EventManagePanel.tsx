"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Icons } from "@/components/shared/icons";
import { OverlayShell } from "@/components/shared/OverlayShell";
import { LoadFailed } from "@/components/shared/LoadFailed";
import {
  getRoomEventsAction,
  reorderEventAction,
  retractEventAction,
  deleteEventAction,
  type EventView,
  type ReorderOp,
} from "@/app/actions/event";
import { EventEditor } from "./EventEditor";
import { EventPublishDialog } from "./EventPublishDialog";
import { StatusBadge, EventTimeLabel, EventBodyPreview } from "./EventBadges";
import type { EventPlayer } from "./event-types";
import { useRoomCatalogEntities } from "@/components/room/hooks/useRoomCatalogEntities";

interface ManagedEvent {
  id: number;
  title: string;
  description: string;
  timePayload: string | null;
  images: string[];
  status: "unpublished" | "partial" | "full";
  sortOrder: number;
  knowers: { userId: number; nickname: string }[];
}

interface EventManagePanelProps {
  roomId: number;
  players: EventPlayer[];
  refreshKey: number;
  onClose: () => void;
  onChanged: () => void;
  /** Open an event's detail modal — the host's surface for retract / viewers. */
  onOpenEvent: (eventId: number) => void;
}

/** Pure client-side mirror of the server reorder, for optimistic updates. */
function reorderList(list: ManagedEvent[], id: number, op: ReorderOp): ManagedEvent[] {
  const from = list.findIndex((e) => e.id === id);
  if (from < 0) return list;
  const len = list.length;
  let to: number;
  if (op === "top") to = 0;
  else if (op === "bottom") to = len - 1;
  else if (op === "up") to = Math.max(0, from - 1);
  else if (op === "down") to = Math.min(len - 1, from + 1);
  else to = Math.min(Math.max((op.index | 0) - 1, 0), len - 1);
  if (to === from) return list;
  const next = list.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function EventManagePanel({ roomId, players, refreshKey, onClose, onChanged, onOpenEvent }: EventManagePanelProps) {
  const t = useTranslations("event");
  const tCommon = useTranslations("common");
  // Host authoring: `@` can reference the whole room catalog, not just held items.
  const entities = useRoomCatalogEntities(roomId, true, refreshKey);

  const [events, setEvents] = useState<ManagedEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  /** Retry counter for the error state — re-runs the fetch without touching the
   *  room-wide key (which would also reload every other panel). */
  const [localRefresh, setLocalRefresh] = useState(0);

  // FLIP reorder animation: remember each row's on-screen box, and after the
  // order changes, invert the delta then transition it away so rows glide.
  const rowEls = useRef<Map<number, HTMLElement>>(new Map());
  const prevRects = useRef<Map<number, DOMRect>>(new Map());
  const registerRow = useCallback((id: number, el: HTMLElement | null) => {
    if (el) rowEls.current.set(id, el);
    else rowEls.current.delete(id);
  }, []);

  useLayoutEffect(() => {
    const prev = prevRects.current;
    const next = new Map<number, DOMRect>();
    const moving: HTMLElement[] = [];
    rowEls.current.forEach((el, id) => {
      const rect = el.getBoundingClientRect();
      next.set(id, rect);
      const old = prev.get(id);
      if (old) {
        const dy = old.top - rect.top;
        if (Math.abs(dy) > 1) {
          el.style.transition = "none";
          el.style.transform = `translateY(${dy}px)`;
          moving.push(el);
        }
      }
    });
    prevRects.current = next;
    if (moving.length) {
      requestAnimationFrame(() => {
        for (const el of moving) {
          el.style.transition = "transform 250ms var(--ease-spring-smooth)";
          el.style.transform = "";
        }
      });
    }
  }, [events]);
  const [editing, setEditing] = useState<EventView | "new" | null>(null);
  const [publishFor, setPublishFor] = useState<{ event: EventView; variant: "publish" | "add"; known: number[] } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "retract" | "delete"; event: ManagedEvent } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  /** Inline error strip — replaces blocking `alert()`, matching how the
   *  editor and publish dialog in this same module already report failures. */
  const [banner, setBanner] = useState<string | null>(null);
  const [positionFor, setPositionFor] = useState<{ event: ManagedEvent; value: string } | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      // `loading` is only ever cleared, never re-raised: a refreshKey bump keeps
      // the current rows on screen. Swapping them for a spinner unregisters
      // every FLIP row mid-flight and stutters the reorder animation — and the
      // host's own reorder does bump the key, via its `events_updated` echo.
      try {
        const rows = await getRoomEventsAction(roomId);
        if (!alive) return;
        setEvents(rows as ManagedEvent[]);
        setError(false);
      } catch {
        if (alive) setError(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [roomId, refreshKey, localRefresh]);

  const toView = (e: ManagedEvent): EventView => ({
    id: e.id, title: e.title, description: e.description, timePayload: e.timePayload,
    images: e.images, status: e.status, sortOrder: e.sortOrder, updated: false,
  });

  const doReorder = async (id: number, op: ReorderOp) => {
    // Reorder locally first so the FLIP animation starts immediately; the server
    // persists the same order, so no refetch is needed on success (a refetch
    // mid-animation would measure transformed rows and stutter). Restore on error.
    setEvents((list) => reorderList(list, id, op));
    const res = await reorderEventAction(roomId, id, op).catch(() => null);
    if (!res?.success) {
      setBanner(res?.error ?? tCommon("error"));
      onChanged();
    }
  };
  /** Opens the themed position dialog. This was a `window.prompt`, the only one
   *  left in the room UI — unthemed, and blocking on mobile. */
  const askPosition = (e: ManagedEvent, index: number) => setPositionFor({ event: e, value: String(index + 1) });
  const submitPosition = () => {
    if (!positionFor) return;
    const n = parseInt(positionFor.value, 10);
    setPositionFor(null);
    if (Number.isFinite(n)) doReorder(positionFor.event.id, { index: n });
  };
  const doConfirm = async () => {
    if (!confirm || confirmBusy) return;
    setConfirmBusy(true);
    try {
      const res = confirm.kind === "retract"
        ? await retractEventAction(roomId, confirm.event.id)
        : await deleteEventAction(roomId, confirm.event.id);
      if (!res.success) {
        setBanner(res.error);
        return;
      }
      onChanged();
      setConfirm(null);
    } catch {
      setBanner(tCommon("error"));
    } finally {
      setConfirmBusy(false);
    }
  };
  return (
    <OverlayShell onClose={onClose} variant="drawer" ariaLabel={t("manageTitle")} panelClassName="w-full max-w-2xl h-full bg-surface border-l border-border shadow-2xl flex flex-col overflow-hidden">
      {(close) => (
        <>
          <div className="flex items-center gap-2.5 px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] border-b border-border shrink-0">
            <Icons.Flag className="w-5 h-5 text-accent" />
            <h3 className="font-bold text-text text-lg font-theme-display flex-1">{t("manageTitle")}</h3>
            <button
              onClick={() => setEditing("new")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-theme bg-primary text-primary-foreground text-sm font-bold shadow-[var(--theme-glow)] hover:bg-primary-hover transition cursor-pointer"
            >
              <Icons.Plus className="w-4 h-4" /> {t("newEvent")}
            </button>
            <button onClick={close} aria-label={tCommon("close")} className="p-1.5 rounded-theme hover:bg-surface-alt text-text-muted hover:text-text cursor-pointer ml-1"><Icons.X className="w-5 h-5" /></button>
          </div>

          {banner && (
            <div role="alert" className="mx-4 mt-3 flex items-start gap-2 rounded-theme border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger shrink-0">
              <Icons.AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span className="flex-1">{banner}</span>
              <button onClick={() => setBanner(null)} className="shrink-0 hover:opacity-70 cursor-pointer" aria-label={tCommon("close")}>
                <Icons.X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-3">
            {loading ? (
              <div className="flex items-center justify-center py-10 text-text-muted"><Icons.Loader2 className="w-6 h-6 animate-spin" /></div>
            ) : error && events.length === 0 ? (
              // Never fall through to "no events yet" on a failed load — a host
              // who believes their events are gone will recreate them.
              <LoadFailed onRetry={() => setLocalRefresh((k) => k + 1)} />
            ) : events.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center gap-2 text-text-dim">
                <Icons.Flag className="w-10 h-10 opacity-50" />
                <p className="text-sm">{t("emptyManage")}</p>
              </div>
            ) : (
              events.map((e, i) => (
                <EventRow
                  key={e.id}
                  rowRef={(el) => registerRow(e.id, el)}
                  index={i}
                  total={events.length}
                  event={e}
                  onOrd={() => askPosition(e, i)}
                  onReorder={(op) => doReorder(e.id, op)}
                  onOpen={() => onOpenEvent(e.id)}
                  onEdit={() => setEditing(toView(e))}
                  onPublish={() => setPublishFor({ event: toView(e), variant: "publish", known: [] })}
                  onAdd={() => setPublishFor({ event: toView(e), variant: "add", known: e.knowers.map((k) => k.userId) })}
                  onDelete={() => setConfirm({ kind: "delete", event: e })}
                />
              ))
            )}
          </div>

          {editing && (
            <EventEditor
              roomId={roomId}
              event={editing === "new" ? null : editing}
              entities={entities}
              onClose={() => setEditing(null)}
              onSaved={onChanged}
            />
          )}
          {publishFor && (
            <EventPublishDialog
              roomId={roomId}
              event={publishFor.event}
              players={players}
              variant={publishFor.variant}
              knownIds={publishFor.known}
              onClose={() => setPublishFor(null)}
              onDone={onChanged}
            />
          )}
          {confirm && (
            <OverlayShell onClose={() => setConfirm(null)} portal panelClassName="w-full max-w-sm mx-4 bg-surface theme-border rounded-theme shadow-2xl overflow-hidden">
              {(c) => (
                <div className="p-5">
                  <div className="flex items-center gap-3 mb-3">
                    <span className="w-11 h-11 rounded-theme shrink-0 flex items-center justify-center bg-danger/12 text-danger border border-danger/30">
                      {confirm.kind === "retract" ? <Icons.Undo2 className="w-5 h-5" /> : <Icons.Trash2 className="w-5 h-5" />}
                    </span>
                    <h4 className="font-bold text-text text-lg font-theme-display">{confirm.kind === "retract" ? t("retractConfirmTitle") : t("deleteConfirmTitle")}</h4>
                  </div>
                  <p className="text-sm text-text-muted leading-6 mb-5">
                    {confirm.kind === "retract" ? t("retractConfirm", { title: confirm.event.title }) : t("deleteConfirm", { title: confirm.event.title })}
                  </p>
                  <div className="flex justify-end gap-2">
                    <button onClick={c} className="px-4 py-2 rounded-theme border border-border text-text text-sm font-bold hover:bg-surface-alt transition cursor-pointer">{tCommon("cancel")}</button>
                    <button
                      onClick={doConfirm}
                      disabled={confirmBusy}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-theme bg-danger text-danger-foreground text-sm font-bold hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
                    >
                      {confirmBusy && <Icons.Loader2 className="w-4 h-4 animate-spin" />}
                      {confirm.kind === "retract" ? t("retractConfirmAction") : t("delete")}
                    </button>
                  </div>
                </div>
              )}
            </OverlayShell>
          )}

          {/* Position dialog — the themed replacement for window.prompt. */}
          {positionFor && (
            <OverlayShell onClose={() => setPositionFor(null)} portal panelClassName="w-full max-w-xs mx-4 bg-surface theme-border rounded-theme shadow-2xl overflow-hidden">
              {(closeDialog) => (
                <div className="p-5">
                  <label htmlFor="event-position" className="block text-sm text-text mb-3">
                    {t("positionPrompt", { count: events.length })}
                  </label>
                  <input
                    id="event-position"
                    type="number"
                    min={1}
                    max={events.length}
                    autoFocus
                    value={positionFor.value}
                    onChange={(e) => setPositionFor((p) => (p ? { ...p, value: e.target.value } : p))}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitPosition(); } }}
                    className="w-full bg-input-bg border border-input-border rounded-theme px-3.5 py-2.5 text-base font-theme-mono text-text outline-none focus:ring-[3px] focus:ring-primary/[0.18] focus:border-primary/50"
                  />
                  <div className="flex gap-2 mt-4">
                    <button onClick={closeDialog} className="flex-1 h-9 rounded-theme border border-border text-sm text-text-muted hover:bg-surface-alt transition cursor-pointer">
                      {tCommon("cancel")}
                    </button>
                    <button onClick={submitPosition} className="flex-1 h-9 rounded-theme bg-primary text-primary-foreground text-sm font-bold hover:bg-primary-hover transition cursor-pointer">
                      {tCommon("confirm")}
                    </button>
                  </div>
                </div>
              )}
            </OverlayShell>
          )}
        </>
      )}
    </OverlayShell>
  );
}

function EventRow({
  rowRef, index, total, event, onOrd, onReorder, onOpen, onEdit, onPublish, onAdd, onDelete,
}: {
  rowRef: (el: HTMLDivElement | null) => void;
  index: number;
  total: number;
  event: ManagedEvent;
  onOrd: () => void;
  onReorder: (op: ReorderOp) => void;
  onOpen: () => void;
  onEdit: () => void;
  onPublish: () => void;
  onAdd: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("event");
  const isFirst = index === 0;
  const isLast = index === total - 1;

  // Vertical reorder gutter (left): to-top / up / [position] / down / to-bottom.
  const gnav = "w-7 h-7 flex items-center justify-center text-text-dim hover:text-primary transition cursor-pointer disabled:opacity-25 disabled:hover:text-text-dim disabled:cursor-default";

  return (
    <div ref={rowRef} className={`flex gap-3 p-3 rounded-theme border ${event.status === "unpublished" ? "border-dashed border-border" : "border-border"} bg-surface-alt/40`}>
      {/* reorder gutter */}
      <div className="flex flex-col items-center shrink-0 self-stretch justify-center rounded-theme border border-border/60 bg-surface/40 px-0.5 py-1">
        <button onClick={() => onReorder("top")} disabled={isFirst} className={gnav} title={t("moveTop")}><Icons.ArrowUpToLine className="w-3.5 h-3.5" /></button>
        <button onClick={() => onReorder("up")} disabled={isFirst} className={gnav} title={t("moveUp")}><Icons.ChevronUp className="w-4 h-4" /></button>
        <button onClick={onOrd} title={t("positionTooltip")} className="w-7 h-7 font-theme-mono text-sm font-bold text-text-muted hover:text-primary transition cursor-pointer">{index + 1}</button>
        <button onClick={() => onReorder("down")} disabled={isLast} className={gnav} title={t("moveDown")}><Icons.ChevronDown className="w-4 h-4" /></button>
        <button onClick={() => onReorder("bottom")} disabled={isLast} className={gnav} title={t("moveBottom")}><Icons.ArrowDownToLine className="w-3.5 h-3.5" /></button>
      </div>

      {/* cover + content — clicking opens the detail modal (host's retract/viewers surface) */}
      <div
        onClick={onOpen}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
        className="flex-1 min-w-0 flex gap-3 text-left cursor-pointer group"
      >
        <span className="w-14 h-14 rounded-theme shrink-0 border border-border overflow-hidden flex items-center justify-center bg-surface-alt relative">
          {event.images[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={event.images[0]} alt="" className="w-full h-full object-cover" />
          ) : (
            <Icons.Flag className="w-6 h-6 text-text-dim" />
          )}
          {event.images.length > 1 && (
            <span className="absolute right-0.5 bottom-0.5 text-[9px] font-theme-mono bg-scrim/55 text-on-scrim px-1 rounded">{event.images.length}</span>
          )}
        </span>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`font-bold group-hover:text-primary transition ${event.status === "unpublished" ? "text-text-muted" : "text-text"}`}>{event.title}</span>
            <StatusBadge status={event.status} knowerCount={event.status === "partial" ? event.knowers.length : undefined} />
          </div>
          <div className="flex items-center gap-1.5 mt-1 text-xs text-text-muted">
            <EventTimeLabel payload={event.timePayload} />
          </div>
          {/* first line only, markdown-styled */}
          <EventBodyPreview content={event.description} lines={1} className="mt-1.5" />
        </div>
      </div>

      {/* fixed action column — same width on every row so cards stay aligned */}
      <div className="flex flex-col gap-1.5 shrink-0 self-start w-[104px]">
        {event.status === "unpublished" ? (
          <button onClick={onPublish} className="inline-flex items-center justify-center gap-1.5 h-8 rounded-theme bg-accent text-accent-foreground text-xs font-bold shadow-[var(--theme-glow)] hover:opacity-90 transition cursor-pointer">
            <Icons.Eye className="w-3.5 h-3.5" /> {t("publish")}
          </button>
        ) : event.status === "partial" ? (
          <button onClick={onAdd} className="inline-flex items-center justify-center gap-1.5 h-8 rounded-theme border border-warning/50 text-warning text-xs font-bold hover:bg-warning/10 transition cursor-pointer">
            <Icons.UserPlus className="w-3.5 h-3.5" /> {t("addViewers")}
          </button>
        ) : (
          <span className="inline-flex items-center justify-center gap-1.5 h-8 rounded-theme border border-success/45 bg-success/8 text-success text-xs font-bold">
            <Icons.CheckCheck className="w-3.5 h-3.5" /> {t("publishedBadge")}
          </span>
        )}
        <div className="flex gap-1.5">
          <button onClick={onEdit} title={t("edit")} className="flex-1 h-8 rounded-theme border border-border text-text-muted hover:text-text hover:border-text-muted flex items-center justify-center transition cursor-pointer"><Icons.Pencil className="w-4 h-4" /></button>
          <button onClick={onDelete} title={t("delete")} className="flex-1 h-8 rounded-theme border border-border text-text-muted hover:text-danger hover:border-danger/50 flex items-center justify-center transition cursor-pointer"><Icons.Trash2 className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
}
