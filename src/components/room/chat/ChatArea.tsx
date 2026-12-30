"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { ChatMessage } from "@/components/room/chat/ChatMessage";
import { ChatInput } from "@/components/room/chat/ChatInput";
import { Icons } from "@/components/shared/icons";
import type { Message, PlayerEntry, TypingBots, MentionTarget } from "@/components/room/types";

interface ChatAreaProps {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  tabMessages: Message[];
  /** Message id → arrival time for live-arrived messages (SSE / catch-up / local
   *  error pills). A message only plays its entrance animation when it is here
   *  and arrived less than 3s ago — history loads, pagination and tab switches
   *  mount silently. */
  liveEnterRef: React.MutableRefObject<Map<string, number>>;
  players: PlayerEntry[];
  userId: number;
  isHost: boolean;
  roomId: number;
  hostId: number;
  typingBots: TypingBots;
  activeTab: "public" | number;
  showScrollButton: boolean;
  unreadBelowCount?: number;
  scrollToBottom: (smooth?: boolean) => void;
  dmConversations: { userId: number; nickname: string }[];
  mentionTargets: MentionTarget[];
  readOnly: boolean;
  /** Custom notice shown in place of the input when readOnly (defaults to the frozen-room notice). */
  readOnlyNotice?: string;
  /** Rule-driven quick-insert command chips shown above the input (capabilities.quickRolls). */
  quickCommands: ReadonlyArray<string>;
  /** Active rule's default dice (capabilities.defaultRollExpression) — seeds the 🎲 panel. */
  defaultRollExpression?: string;
  onViewCharacter: (targetUserId: number, targetNickname: string) => void;
  onStartDM: (tab: "public" | number) => void;
  onCheckRequest: (messageId: number, skillName: string, opts?: { bonusDicePrompt?: boolean }) => void;
  /** Host proxy roll: roll the pending check on behalf of an absent player. */
  onProxyCheckRequest?: (messageId: number, onBehalfOfUserId: number) => void;
  /** Load the pending targets + skill values for a check request's proxy popover. */
  onLoadProxyTargets?: (messageId: number) => Promise<{
    success: boolean; error?: string; skillName?: string; isSanityCheck?: boolean;
    targets?: Array<{ userId: number; nickname: string; value: number | null }>;
  }>;
  /** Opens the backpack (inventory panel). Wired to the CTA on receipt pills. */
  onOpenInventory: () => void;
  /** Host-only: withdraw (delete) a timeline-divider message by id. */
  onWithdrawTimeline?: (messageId: number) => void | Promise<void>;
  /** Event ids the viewer may read — an event card renders locked unless its id is here. */
  visibleEventIds?: Set<number>;
  /** Opens an event's detail modal (from event cards / receipts). */
  onOpenEvent?: (eventId: number) => void;
  onSendMessage: (content: string, type: "text" | "dice" | "image" | "sticker", diceDetail?: string, isPrivate?: boolean, targetUserId?: number) => void;
}

export function ChatArea({
  scrollRef, onScroll, tabMessages, liveEnterRef, players, userId, isHost, roomId, hostId,
  typingBots, activeTab, showScrollButton, unreadBelowCount = 0, scrollToBottom, dmConversations,
  mentionTargets, readOnly, readOnlyNotice, quickCommands, defaultRollExpression, onViewCharacter, onStartDM, onCheckRequest, onProxyCheckRequest, onLoadProxyTargets, onOpenInventory, onWithdrawTimeline, visibleEventIds, onOpenEvent, onSendMessage,
}: ChatAreaProps) {
  const t = useTranslations("room");

  // O(1) sender lookup per message — the per-row `players.find` was
  // O(messages × members) on every list render, with the tolerant multi-key
  // probe making each miss non-trivial.
  const playersById = useMemo(() => {
    const map = new Map<number, PlayerEntry>();
    for (const p of players) {
      const uid = p.users?.id ?? p.user?.id ?? p.user_id;
      if (uid !== undefined) map.set(uid, p);
    }
    return map;
  }, [players]);

  return (
    <div className="flex-1 flex flex-col relative min-w-0">
      <div className="flex-1 relative min-h-0 flex flex-col">
        <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-4 py-3 sm:py-4 scroll-smooth">
          <div className="max-w-4xl mx-auto flex flex-col gap-1">
            {/* eslint-disable-next-line react-hooks/refs -- deliberate render-time
                read of liveEnterRef (see the entrance-gate comment below) */}
            {tabMessages.map((msg) => {
              const playerData = playersById.get(msg.userId);
              // Entrance gate: animate only messages that arrived live within the
              // last 3s. ChatMessage captures the flag once on mount, so a later
              // re-render flipping this back to false never restarts the animation.
              // Render-time ref read + Date.now() are deliberate: the map entry is
              // written before the setMessages that schedules this render, and the
              // flag is only consumed at the child's mount, so staleness on later
              // renders is harmless (and intended — no animation replay).
              const enteredAt = liveEnterRef.current.get(String(msg.id));
              // eslint-disable-next-line react-hooks/purity
              const enter = enteredAt !== undefined && Date.now() - enteredAt < 3000;
              return (
                <ChatMessage
                  key={msg.id}
                  enter={enter}
                  nickname={msg.nickname}
                  content={msg.content}
                  type={msg.type as "text" | "dice" | "system" | "clue" | "image" | "check_request"}
                  systemKind={msg.systemKind}
                  diceDetail={msg.diceDetail}
                  isPrivate={msg.isPrivate}
                  audience={msg.audience}
                  createdAt={msg.createdAt}
                  isOwn={msg.userId === userId}
                  userId={userId}
                  senderId={msg.userId}
                  isHost={isHost}
                  onViewCharacter={onViewCharacter}
                  onStartDM={onStartDM}
                  onCheckRequest={onCheckRequest}
                  onProxyCheckRequest={onProxyCheckRequest}
                  onLoadProxyTargets={onLoadProxyTargets}
                  onOpenInventory={onOpenInventory}
                  onWithdrawTimeline={onWithdrawTimeline}
                  visibleEventIds={visibleEventIds}
                  onOpenEvent={onOpenEvent}
                  messageId={msg.id}
                  isBot={!!playerData?.users?.isBot}
                  roomId={roomId}
                  hostId={hostId}
                  avatarColor={playerData?.room_members?.avatarColor}
                  avatar={playerData?.room_members?.avatar}
                  players={players}
                />
              );
            })}
            {Object.entries(typingBots)
              .filter(([botId, bot]) => {
                if (bot.isPrivate) {
                  return activeTab === Number(botId);
                } else {
                  return activeTab === "public";
                }
              })
              .map(([botId, bot]) => (
                <div key={botId} className="flex items-center gap-2 px-3 py-1.5 text-[11px] text-text-dim bg-surface/50 border border-border/40 rounded-theme max-w-max animate-pulse my-1 font-mono">
                  <Icons.Bot className="w-3.5 h-3.5" />
                  <span>{t("botThinking", { nickname: bot.nickname })}</span>
                </div>
              ))}
            {tabMessages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-text-muted opacity-50 py-20">
                {activeTab === "public"
                  ? <Icons.Navigation className="w-10 h-10 mb-4" />
                  : <Icons.Lock className="w-10 h-10 mb-4" />}
                <p>{activeTab === "public" ? t("publicEmpty") : t("dmEmpty")}</p>
              </div>
            )}
          </div>
        </div>

        {/* Always mounted, visibility driven by data-visible rather than a
            conditional render. The 150px threshold in useChatScroll has no
            hysteresis, so scrolling along the boundary toggles this repeatedly —
            a transition damps that flicker where mount/unmount amplifies it.
            Deliberately fast (140ms in / 120ms out): this fires tens of times a
            day, and anything slower would read as the button lagging the scroll.
            `aria-hidden` + `pointer-events-none` keep the hidden state out of the
            tab order and off the hit-test, exactly as unmounting did. */}
        <button
          onClick={() => scrollToBottom(true)}
          data-visible={showScrollButton ? "true" : undefined}
          aria-hidden={!showScrollButton}
          tabIndex={showScrollButton ? undefined : -1}
          className={`chat-scroll-fab absolute bottom-3 right-3 sm:bottom-4 sm:right-6 z-10 bg-scroll-btn hover:opacity-90 text-primary-foreground h-10 rounded-full inline-flex items-center justify-center shadow-2xl transform hover:scale-110 active:scale-95 group ${
            unreadBelowCount > 0 ? "px-3 gap-1.5 text-xs font-bold" : "w-10"
          }`}
          title={t("scrollToBottom")}
        >
          {unreadBelowCount > 0 ? (
            <>
              <Icons.ArrowDown className="w-4 h-4 shrink-0" />
              {t("newMessagesCount", { count: unreadBelowCount > 99 ? "99+" : unreadBelowCount })}
            </>
          ) : (
            <Icons.ArrowDown className="w-5 h-5" />
          )}
        </button>
      </div>

      <div className="bg-surface-alt room-shell-frost border-t border-border px-3 sm:px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
        <div className="max-w-4xl mx-auto">
          {activeTab !== "public" && (
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-accent uppercase tracking-widest bg-accent/5 py-1 px-2 rounded-md border border-accent/20">
              <span className="min-w-0 truncate">{t("dmPrefix", { nickname: dmConversations.find(c => c.userId === activeTab)?.nickname ?? "" })}</span>
              <button onClick={() => onStartDM("public")} className="ml-auto shrink-0 min-h-8 px-2 rounded-theme text-text-muted hover:text-accent font-bold cursor-pointer">{t("dmExit")}</button>
            </div>
          )}
          <ChatInput isPrivateLocked={activeTab !== "public"} onSendMessage={onSendMessage} roomId={roomId} mentions={mentionTargets} readOnly={readOnly} readOnlyNotice={readOnlyNotice} quickCommands={quickCommands} defaultRollExpression={defaultRollExpression} />
        </div>
      </div>
    </div>
  );
}
