"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { getRandomColorForUser, getContrastColor } from "@/lib/ui/avatar-colors";
import { ViewportPopover } from "@/components/shared/ViewportPopover";
import { Icons } from "@/components/shared/icons";
import { useHostLabel } from "@/components/shared/host-label";
import { RESOURCE_ICON, DEFAULT_RESOURCE_COLOR } from "@/components/room/character/resource-visuals";
import type { StatusEntry } from "@/lib/rules";
import type { CompletionSummary } from "@/lib/character/completion";
import { canOpenMemberCard } from "@/lib/room/card-access";
import { CompletionMark } from "@/components/room/character/CompletionMark";

interface DMConversation {
  userId: number;
  nickname: string;
  isBot: boolean;
  unread: number;
  lastMessage?: string;
  isBotDisabled?: boolean;
  isProviderError?: boolean;
  isOnline?: boolean;
  /** The rule's headline number for this member (null → no bar at all). */
  vital?: StatusEntry | null;
  avatar?: string | null;
  avatarColor?: string | null;
  /** Required-field completion; shown to the host as a small mark. */
  completion?: CompletionSummary;
}

interface ConversationPanelProps {
  activeTab: "public" | number; // "public" or userId
  onTabChange: (tab: "public" | number) => void;
  dmConversations: DMConversation[];
  /** Live online count (non-bot members incl. self) — shared with the top bar so both "X 在线" labels match. */
  onlineCount: number;
  onStartDM: (userId: number) => void;
  onViewCard?: (userId: number, nickname: string) => void;
  isHost: boolean;
  roomId: number;
  userId: number;
  hostId: number;
  width: number;
  collapsed: boolean;
  onCloseDrawer?: () => void;
  /** Suppresses the width/transform transition while the user drags the resize handle. */
  resizing?: boolean;
}


export function ConversationPanel({
  activeTab,
  onTabChange,
  dmConversations,
  onlineCount,
  onStartDM,
  onViewCard,
  isHost,
  width,
  userId,
  hostId,
  collapsed,
  onCloseDrawer,
  resizing = false,
}: ConversationPanelProps) {
  const t = useTranslations("room");
  const tChar = useTranslations("character");
  const hostLabel = useHostLabel();
  const [openDropdown, setOpenDropdown] = useState<number | null>(null);
  const dropdownRef = useRef<HTMLButtonElement>(null);
  // The popover portals outside the inert drawer, including on keyboard collapse.
  if (collapsed && openDropdown !== null) setOpenDropdown(null);

  const channelClass = (active: boolean) =>
    `w-full text-left px-2.5 py-2 text-[13px] rounded-theme cursor-pointer transition-colors duration-150 conv-tab ${
      active ? "active font-semibold text-primary" : "text-text-muted hover:text-text"
    }`;

  return (
    // Outer animation shell — desktop collapses by animating width (chat reflows
    // smoothly); mobile is an overlay drawer that slides on translateX. The panel
    // stays mounted in both states so open/close can animate. overflow-hidden clips
    // the fixed-width inner column as the shell width shrinks to 0.
    <div
      style={{ "--sidebar-width": `${width}px` } as React.CSSProperties}
      aria-hidden={collapsed}
      inert={collapsed}
      className={`absolute inset-y-0 left-0 lg:relative z-30 h-full shrink-0 overflow-hidden shadow-2xl lg:shadow-none ${
        resizing ? "" : "conv-sidebar-anim"
      } ${
        collapsed
          ? "w-64 lg:w-0 -translate-x-full lg:translate-x-0 pointer-events-none"
          : "w-64 lg:w-[var(--sidebar-width)] translate-x-0"
      }`}
    >
    <div className="flex flex-col bg-surface-alt room-shell-frost border-r border-border h-full select-none conv-sidebar w-64 lg:w-[var(--sidebar-width)] pl-[env(safe-area-inset-left)]">
      <div className="lg:hidden shrink-0 flex items-center justify-between gap-2 px-3 py-2.5 border-b border-border">
        <h3 className="text-sm font-semibold text-text">{t("sidebarTitle")}</h3>
        <button
          type="button"
          onClick={onCloseDrawer}
          aria-label={t("sidebarClose")}
          className="w-10 h-10 flex items-center justify-center rounded-theme text-text-muted hover:text-text hover:bg-surface/60 transition cursor-pointer"
        >
          <Icons.X className="w-5 h-5" />
        </button>
      </div>

      {/* Channels section */}
      <div
        className="text-text-dim uppercase tracking-[1px]"
        style={{ padding: "10px 14px 4px", font: "600 10px/1 var(--theme-font-mono)" }}
      >
        {t("channels")}
      </div>
      <div className="flex flex-col gap-0.5 px-2 pt-0.5 pb-2.5 max-h-[40%] overflow-y-auto overscroll-contain">
        <button
          type="button"
          onClick={() => onTabChange("public")}
          className={channelClass(activeTab === "public")}
        >
          <span className="flex items-center gap-2">
            <Icons.Navigation className="w-4 h-4 shrink-0" />
            {t("publicChat")}
          </span>
        </button>

        {/* The full roster below is the entry point for other DMs. */}
        {dmConversations.filter(conv => activeTab === conv.userId || conv.unread > 0).map(conv => (
          <button
            type="button"
            key={conv.userId}
            onClick={() => onTabChange(conv.userId)}
            className={`relative ${channelClass(activeTab === conv.userId)}`}
          >
            <span className="flex items-center gap-1.5 pr-5 truncate">
              <Icons.Lock className="w-3.5 h-3.5 shrink-0 opacity-60" />
              <span className="truncate">{t("btnDm")} · {conv.nickname}</span>
              {conv.isBot && conv.isBotDisabled && (
                <span className="text-[8px] font-normal px-0.5 rounded-sm bg-danger/10 text-danger border border-danger/20 shrink-0">
                  {t("tagDisabled")}
                </span>
              )}
              {conv.isBot && !conv.isBotDisabled && conv.isProviderError && (
                <span className="text-[8px] font-normal px-0.5 rounded-sm bg-warning/10 text-warning border border-warning/20 shrink-0">
                  {t("tagProviderError")}
                </span>
              )}
            </span>
            {conv.unread > 0 && (
              <span key={conv.unread} className="absolute right-2.5 top-1/2 -translate-y-1/2 min-w-[16px] h-[16px] flex items-center justify-center rounded-full bg-danger text-danger-foreground text-[9px] font-bold px-1 badge-in">
                {conv.unread > 9 ? "9+" : conv.unread}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Divider — rain-droplet motif (per theme) */}
      <div className="conv-divider" />

      {/* Members section label + online count */}
      <div className="flex items-center justify-between" style={{ padding: "4px 14px" }}>
        <span className="text-text-dim uppercase tracking-[1px]" style={{ font: "600 10px/1 var(--theme-font-mono)" }}>
          {t("investigators")}
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] text-success font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-success" />
          {t("onlineCount", { count: onlineCount })}
        </span>
      </div>

      {/* Member list — avatar + name + HP bar + action dropdown */}
      <div className="flex-1 flex flex-col gap-[3px] overflow-y-auto overscroll-contain px-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {dmConversations.map(conv => {
          // Every member (bots included) shows their rule's primary vital — a
          // fill bar when it has a max, a bare count when it doesn't
          // (Triangle's 嘉奖), and nothing while the sheet is untouched.
          const vital = conv.vital ?? null;
          const hasBar = vital != null && vital.max != null && vital.max > 0;
          const vitalPct = hasBar
            ? Math.max(0, Math.min(100, (vital.current / vital.max!) * 100))
            : 100;
          const visual = vital ? RESOURCE_ICON[vital.key] : undefined;
          const vitalColor = hasBar && (visual?.ratioTone ?? vital.key === "hp")
            ? (vitalPct > 60 ? "rgb(var(--theme-success))" : vitalPct > 30 ? "rgb(var(--theme-warning, 245 158 11))" : "rgb(var(--theme-danger))")
            : `rgb(${visual?.color ?? DEFAULT_RESOURCE_COLOR})`;
          const VitalIcon = vital && vital.key !== "hp" ? visual?.Icon : undefined;
          const isSelf = conv.userId === userId;
          const isHostMember = conv.userId === hostId;
          const isDropdownOpen = openDropdown === conv.userId;
          const canViewCard = canOpenMemberCard({ id: userId, isHost }, conv.userId);
          const completion = isHost && conv.completion && conv.completion.requiredTotal > 0 ? conv.completion : null;
          const canDM = !isSelf;
          const memberClass = "flex-1 min-w-0 flex items-center gap-2 text-left rounded-md px-1 py-1";
          const details = (
            <>
              {/* Avatar with presence dot */}
              <span style={{ position: "relative", width: 24, height: 24, flexShrink: 0 }}>
                {conv.avatar ? (
                  // Avatar is a base64 data URL — next/image can't optimize these.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={conv.avatar}
                    alt=""
                    style={{ width: 24, height: 24, borderRadius: "50%", objectFit: "cover", display: "block" }}
                  />
                ) : (
                  <span
                    style={{
                      width: 24, height: 24, borderRadius: "50%",
                      background: conv.avatarColor || getRandomColorForUser(conv.userId),
                      color: getContrastColor(conv.avatarColor || getRandomColorForUser(conv.userId)),
                      fontSize: 11, fontWeight: 700,
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}
                  >
                    {conv.nickname.charAt(0).toUpperCase()}
                  </span>
                )}
                {!conv.isBot && (
                  <span
                    style={{
                      position: "absolute", bottom: -1, right: -1,
                      width: 8, height: 8, borderRadius: "50%",
                      background: conv.isOnline ? "rgb(var(--theme-success))" : "rgb(var(--theme-border))",
                      border: "1.5px solid rgb(var(--theme-surface-alt))",
                    }}
                  />
                )}
              </span>

              {/* Name + HP bar */}
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-xs">
                  <span className="text-text truncate">{conv.nickname}</span>
                  {isSelf && <span className="text-text-dim text-[10px] shrink-0">({t("you")})</span>}
                  {isHostMember && (
                    <span className="text-[8px] font-bold text-accent border border-accent/40 rounded px-1 leading-[1.4] shrink-0">{hostLabel}</span>
                  )}
                  {conv.isBot && (
                    <span className="text-[8px] font-bold text-ai border border-ai/40 rounded px-1 leading-[1.4] shrink-0">BOT</span>
                  )}
                  {vital && (
                    <span
                      className="ml-auto font-mono text-[10px] shrink-0 inline-flex items-center gap-0.5"
                      style={{ color: vitalColor }}
                      title={vital.labelKey ? tChar(vital.labelKey) : vital.label}
                    >
                      {VitalIcon && <VitalIcon className="w-2.5 h-2.5" />}
                      {hasBar ? `${vital.current}/${vital.max}` : vital.current}
                    </span>
                  )}
                </span>
                {(hasBar || completion) && (
                  <span className="mt-1 flex items-center gap-1.5">
                    {hasBar && (
                      <span className="flex-1 h-[3px] rounded-sm bg-border">
                        <span className="block" style={{ width: `${vitalPct}%`, height: "100%", borderRadius: 2, background: vitalColor, transition: "width 300ms var(--ease-emphasized)" }} />
                      </span>
                    )}
                    {/* Host only: required-field completion of this member. */}
                    <CompletionMark completion={completion} className={hasBar ? "" : "ml-auto"} />
                  </span>
                )}
              </span>
            </>
          );

          return (
            <div
              key={conv.userId}
              className={`group flex items-center gap-1 rounded-md border p-0.5 transition-colors duration-100 ${
                activeTab === conv.userId ? "bg-primary/10 border-primary/30"
                  : isSelf ? "bg-primary/10 border-primary/25" : "border-transparent hover:bg-surface/60"
              }`}
            >
              {canDM ? (
                <button
                  type="button"
                  onClick={() => onStartDM(conv.userId)}
                  title={t("clickToDm")}
                  className={`${memberClass} cursor-pointer`}
                >
                  {details}
                </button>
              ) : (
                <div className={memberClass}>{details}</div>
              )}

              {(canViewCard || canDM) && (
                <>
                  <button
                    type="button"
                    ref={isDropdownOpen ? dropdownRef : undefined}
                    onClick={() => setOpenDropdown(isDropdownOpen ? null : conv.userId)}
                    className="hover-reveal shrink-0 w-8 h-8 [@media(pointer:coarse)]:w-10 [@media(pointer:coarse)]:h-10 flex items-center justify-center rounded-theme hover:bg-border text-text-muted hover:text-text transition-[opacity,background-color,color] cursor-pointer"
                    title={t("memberOptions")}
                    aria-label={t("memberOptions")}
                    aria-expanded={isDropdownOpen}
                  >
                    ⋯
                  </button>
                  {isDropdownOpen && (
                    <ViewportPopover
                      anchorRef={dropdownRef}
                      align="end"
                      width={156}
                      onClose={() => setOpenDropdown(null)}
                      className="bg-surface theme-border rounded-theme shadow-xl py-1 overlay-pop"
                    >
                      {canViewCard && (
                        <button
                          onClick={() => { onViewCard?.(conv.userId, conv.nickname); setOpenDropdown(null); }}
                          className="w-full text-left px-3 py-1.5 text-xs text-text hover:bg-surface-alt cursor-pointer transition-colors"
                        >
                          {t("btnViewCard")}
                        </button>
                      )}
                      {canDM && (
                        <button
                          onClick={() => { onStartDM(conv.userId); setOpenDropdown(null); }}
                          className="w-full text-left px-3 py-1.5 text-xs text-text hover:bg-surface-alt cursor-pointer transition-colors"
                        >
                          {t("btnDm")}
                        </button>
                      )}
                    </ViewportPopover>
                  )}
                </>
              )}
            </div>
          );
        })}

        {dmConversations.length === 0 && (
          <div className="py-8 text-center text-text-dim text-[10px]">
            {t("noDmMembers")}
          </div>
        )}
      </div>
    </div>
    </div>
  );
}
