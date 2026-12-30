"use client";

import { useTranslations } from "next-intl";
import { Icons } from "@/components/shared/icons";
import { OverlayShell } from "@/components/shared/OverlayShell";
import { LoadFailed } from "@/components/shared/LoadFailed";
import { markEventsViewedAction, type EventView } from "@/app/actions/event";
import { useEventData } from "./EventDataContext";
import { EventTimeLabel, EventBodyPreview } from "./EventBadges";

interface EventPanelProps {
  roomId: number;
  onClose: () => void;
  /** Clears the top-bar unread badge after we mark viewed. Deliberately does
   *  NOT re-fetch the list — see below. */
  onChanged: () => void;
  /** Opens an event's detail modal — rendered at the room's top level (centered),
   *  NOT inside this drawer, so a transformed drawer ancestor can't trap it. */
  onOpenEvent: (eventId: number) => void;
}

export function EventPanel({ roomId, onClose, onChanged, onOpenEvent }: EventPanelProps) {
  const t = useTranslations("event");
  const tCommon = useTranslations("common");
  // Content comes from the room-wide fetch (EventDataContext), so opening the
  // log costs no request and the rows keep whatever `updated` flags the last
  // refresh saw.
  const { eventsOrdered: events, error, retry } = useEventData();

  // Mark read once per open; refresh the badge only. Re-fetching here would
  // immediately clear every `updated` flag we just rendered the highlight for.
  //
  // Routed through `onEntered` rather than a mount effect: the action ends in
  // `revalidatePath`, so `onChanged` re-renders off a response carrying a fresh
  // payload for the whole room — the largest single stall if it lands inside
  // the drawer's slide.
  const markRead = () => {
    markEventsViewedAction(roomId).then(() => onChanged()).catch(() => {});
  };

  return (
    <OverlayShell onClose={onClose} variant="drawer" ariaLabel={t("logTitle")} onEntered={markRead} panelClassName="w-full max-w-xl h-full bg-surface border-l border-border shadow-2xl flex flex-col overflow-hidden">
      {(close) => (
        <>
          <div className="flex items-center gap-2.5 px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] border-b border-border shrink-0">
            <Icons.Flag className="w-5 h-5 text-accent" />
            <h3 className="font-bold text-text text-lg font-theme-display flex-1">{t("logTitle")}</h3>
            <button onClick={close} aria-label={tCommon("close")} className="p-1.5 rounded-theme hover:bg-surface-alt text-text-muted hover:text-text cursor-pointer"><Icons.X className="w-5 h-5" /></button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-5">
            {error && events.length === 0 ? (
              <LoadFailed onRetry={retry} />
            ) : events.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center gap-2 text-text-dim">
                <Icons.Flag className="w-10 h-10 opacity-50" />
                <p className="text-sm">{t("emptyMine")}</p>
              </div>
            ) : (
              // Timeline: a single rail down the left, one node per event, cards ordered
              // by acquisition time (newest first — server-sorted for the player view).
              <div className="relative flex flex-col gap-3">
                <span aria-hidden className="absolute left-[5px] top-3 bottom-3 w-px bg-border/70" />
                {events.map((e) => (
                  <div key={e.id} className="relative flex gap-4">
                    <span className="relative z-10 mt-4 shrink-0">
                      <span className={`block w-[11px] h-[11px] rounded-full border-2 ${e.updated ? "bg-warning border-warning shadow-[var(--theme-glow)]" : "bg-surface border-border"}`} />
                    </span>
                    <EventLogCard event={e} onOpen={() => onOpenEvent(e.id)} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {events.length > 0 && (
            <div className="px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-border/60 shrink-0 text-center text-xs text-text-dim">
              {t("logFooter", { count: events.length })}
            </div>
          )}
        </>
      )}
    </OverlayShell>
  );
}

/** Timeline entry — time header, title, two-line body preview; flags updates + limited scope. */
function EventLogCard({ event, onOpen }: { event: EventView; onOpen: () => void }) {
  const t = useTranslations("event");
  return (
    <div
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
      className={`flex-1 min-w-0 text-left rounded-theme border p-3.5 transition cursor-pointer ${
        event.updated
          ? "border-warning/45 bg-warning/[0.06] hover:border-warning/70"
          : "border-border bg-surface/50 hover:border-primary/40 hover:bg-surface-alt/50"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <EventTimeLabel payload={event.timePayload} className="text-xs text-text-muted" />
        <span className="flex items-center gap-2 shrink-0">
          {event.status === "partial" && (
            <span className="text-[10px] font-bold text-warning border border-warning/45 rounded-full px-2 py-0.5">{t("onlyYou")}</span>
          )}
          {event.updated && <span className="w-2 h-2 rounded-full bg-warning shadow-[var(--theme-glow)]" />}
        </span>
      </div>
      <h4 className="font-theme-display font-bold text-text mt-1.5 truncate">{event.title}</h4>
      <EventBodyPreview content={event.description} lines={2} className="mt-1" />
    </div>
  );
}
