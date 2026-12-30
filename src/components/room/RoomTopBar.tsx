"use client";

import { IdCard } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type ComponentPropsWithoutRef, type Dispatch, type SetStateAction } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Icons } from "@/components/shared/icons";
import { ViewportPopover } from "@/components/shared/ViewportPopover";
import { useRoomBgIntensity, setRoomBgIntensity } from "@/components/room/hooks/useRoomBgIntensity";
import { isImeComposing } from "@/lib/ui/ime";
import { formatHotkey } from "@/lib/ui/hotkeys";
import type { OverlayVisibility } from "@/components/room/hooks/useOverlayVisibility";
import type { Room } from "@/components/room/types";
import type { CheckMenuMode } from "@/lib/rules";
import { ROOM_NAME_MAX_LENGTH } from "@/lib/room/limits";
import { useHostLabel, useRoomRule } from "@/components/shared/host-label";
import { useFieldLabel } from "@/components/room/character/useFieldLabel";
import type { MissingField } from "@/lib/character/completion";

const NO_MISSING: ReadonlyArray<MissingField> = [];
/** How many missing field names the character button's tooltip lists. */
const MISSING_TOOLTIP_MAX = 8;

type CheckMode = null | "check" | "psychology" | "sancheck";

/**
 * Static UI mapping for each check-menu mode. The rule's capabilities
 * say which modes to expose; this map says how each one is rendered.
 * Adding a new mode means adding a row here AND in the closed VisualGrade
 * vocabulary in `@/lib/rules/types.ts`.
 */
const CHECK_MODE_UI: Record<CheckMenuMode, {
  Icon: typeof Icons.Target;
  tone: "primary" | "ai" | "accent";
  titleKey: string;
  descKey: string;
}> = {
  check:      { Icon: Icons.Target,  tone: "primary", titleKey: "btnCheckNormal", descKey: "btnCheckNormalDesc" },
  psychology: { Icon: Icons.Eye,     tone: "ai",      titleKey: "btnPsyCheck",    descKey: "btnPsyCheckDesc" },
  sancheck:   { Icon: Icons.Droplet, tone: "accent",  titleKey: "btnSanCheck",    descKey: "btnSanCheckDesc" },
};

// Thin vertical rule used to separate logical button groups in the top bar.
function ToolDivider() {
  return <div className="hidden lg:block w-px h-5 bg-border self-center shrink-0" aria-hidden />;
}

// Keep icon-only controls' accessible names in sync with their tooltips.
function ToolButton({ title, ...props }: ComponentPropsWithoutRef<"button"> & { title: string }) {
  return <button type="button" title={title} aria-label={title} {...props} />;
}

interface RoomTopBarProps {
  room: Room;
  isHost: boolean;
  nickname: string;
  status: "connecting" | "connected" | "error";
  /**
   * Check-menu modes exposed by the active rule's capabilities. When > 1, the
   * TopBar renders a dropdown; when exactly 1, a single direct button. Comes
   * straight from `rule.capabilities.checkMenuModes`.
   */
  checkMenuModes: ReadonlyArray<CheckMenuMode>;
  /** True while the host has a background set — gates the intensity slider in the gear menu. */
  hasBackground: boolean;
  playerCount: number;
  /** Live count of members currently online (non-bot, incl. self) — the "X 在线" label. */
  onlineCount: number;
  botCount: number;
  // Sidebar
  sidebarCollapsed: boolean;
  totalUnread: number;
  onToggleSidebar: () => void;
  // Inline room-name editing
  editingRoomName: boolean;
  roomNameDraft: string;
  savingRoomName: boolean;
  setRoomNameDraft: Dispatch<SetStateAction<string>>;
  setEditingRoomName: Dispatch<SetStateAction<boolean>>;
  onSaveRoomName: () => void;
  /** Required fields of the viewer's own sheet still unset (badge count, tooltip names; empty = none). */
  characterMissing?: ReadonlyArray<MissingField>;
  /** Host only: members whose required fields aren't all set (overview badge). */
  incompleteMembers?: number;
  unreadItems: number;
  onToggleInventory: () => void;
  // Events (事件) — unread badge on the player-facing panel toggle.
  unreadEvents: number;
  checkMode: CheckMode;
  setCheckMode: Dispatch<SetStateAction<CheckMode>>;
  showCheckMenu: boolean;
  setShowCheckMenu: Dispatch<SetStateAction<boolean>>;
  /** Open/closed state and setters for the room's panels and dropdowns. */
  overlays: OverlayVisibility;
  /** Opens the shortcut sheet (and retires the one-time hint toast). */
  onOpenHotkeyHelp: () => void;
}

/**
 * External store for the 事件管理 "新" badge. Persisted in localStorage and
 * read via useSyncExternalStore so there's no setState-in-effect (which the
 * lint config treats as a build error) and no hydration flash — the server
 * snapshot is always "seen" (badge hidden). `markSeen` notifies same-tab
 * subscribers directly, since the native `storage` event only fires cross-tab.
 */
const EVENT_BADGE_KEY = "strpg:event-manage-badge-seen";
const eventBadgeStore = {
  listeners: new Set<() => void>(),
  subscribe(cb: () => void) {
    eventBadgeStore.listeners.add(cb);
    window.addEventListener("storage", cb);
    return () => {
      eventBadgeStore.listeners.delete(cb);
      window.removeEventListener("storage", cb);
    };
  },
  getSnapshot(): boolean {
    try { return localStorage.getItem(EVENT_BADGE_KEY) === "1"; } catch { return true; }
  },
  getServerSnapshot(): boolean { return true; },
  markSeen() {
    try { localStorage.setItem(EVENT_BADGE_KEY, "1"); } catch { /* ignore */ }
    eventBadgeStore.listeners.forEach((l) => l());
  },
};

export function RoomTopBar({
  room,
  isHost,
  nickname,
  status,
  checkMenuModes,
  hasBackground,
  playerCount,
  onlineCount,
  botCount,
  sidebarCollapsed,
  totalUnread,
  onToggleSidebar,
  editingRoomName,
  roomNameDraft,
  savingRoomName,
  setRoomNameDraft,
  setEditingRoomName,
  onSaveRoomName,
  characterMissing = NO_MISSING,
  incompleteMembers = 0,
  unreadItems,
  onToggleInventory,
  unreadEvents,
  checkMode,
  setCheckMode,
  showCheckMenu,
  setShowCheckMenu,
  overlays,
  onOpenHotkeyHelp,
}: RoomTopBarProps) {
  const {
    shown: {
      character: showCharacter, inventory: showInventory, notebook: showNotebook,
      events: showEvents, itemManager: showItemManager, timeline: showTimeline, aiMenu: showAiMenu,
      systemMenu: showSystemMenu, hostSheets: showHostSheets,
    },
    setters: {
      character: setShowCharacter, notebook: setShowNotebook, events: setShowEvents,
      itemManager: setShowItemManager, eventManage: setShowEventManage, timeline: setShowTimeline,
      aiMenu: setShowAiMenu, aiImport: setShowAiImport, botManager: setShowBotManager,
      systemMenu: setShowSystemMenu, members: setShowMembers, roomInfo: setShowRoomInfo,
      export: setShowExport, settings: setShowSettings, userSettings: setShowUserSettings,
      hostSheets: setShowHostSheets,
    },
  } = overlays;
  const t = useTranslations("room");
  const tChar = useTranslations("character");
  // The character button's tooltip names what's missing — the first few, so
  // a fresh COC card doesn't produce a tooltip wider than the screen.
  const fieldLabel = useFieldLabel(useRoomRule());
  const missingCount = characterMissing.length;
  const shownMissing = characterMissing.slice(0, MISSING_TOOLTIP_MAX).map((m) => fieldLabel(m.kind, m.key));
  const missingTooltip = tChar("missingList", {
    count: missingCount,
    fields: shownMissing.join(tChar("listSeparator")) + (missingCount > MISSING_TOOLTIP_MAX ? "…" : ""),
  });
  const tn = useTranslations("nav");
  const ts = useTranslations("userSettings");
  const tb = useTranslations("roomBackground");
  const hostLabel = useHostLabel();
  const bgIntensity = useRoomBgIntensity();

  // Uniform sizing for every top-bar control, so heights and edges line up
  // regardless of group/color. Per-button classes only add the color variant.
  // Icon-only control used by the common (host + player) toolbar group.
  const iconBtn = "relative flex shrink-0 items-center justify-center w-9 h-9 [@media(pointer:coarse)]:w-10 [@media(pointer:coarse)]:h-10 rounded-theme border transition active:scale-95 cursor-pointer";
  const iconActive = "bg-primary/10 text-primary border-primary/40";
  const iconIdle = "text-text-muted hover:text-text hover:bg-surface-alt border-transparent";
  // Common (personal) group — 角色/背包/记事本/成员 share one cool "nav" identity,
  // so the cluster reads as a unit and stays distinct from both the neutral gear
  // and the host group's warm per-function colors (--theme-nav, themeable).
  const iconNavActive = "bg-nav/15 text-nav border-nav/45";
  const iconNavIdle = "text-nav/85 hover:text-nav hover:bg-nav/10 border-transparent";
  // Host-only variants — accent (gold) for 检定, primary (vermilion) for 道具,
  // ai (violet) for Bot/AI. 检定 and 道具 must read as distinct colors.
  const iconAccentActive = "bg-accent/15 text-accent border-accent/50";
  const iconAccentIdle = "text-accent/80 hover:text-accent hover:bg-accent/10 border-transparent";
  const iconPrimaryActive = "bg-primary/15 text-primary border-primary/50";
  const iconPrimaryIdle = "text-primary/80 hover:text-primary hover:bg-primary/10 border-transparent";
  const iconAiActive = "bg-ai/15 text-ai border-ai/50";
  const iconAiIdle = "text-ai/80 hover:text-ai hover:bg-ai/10 border-transparent";

  // Popovers anchor here but portal outside the frosted header.
  const checkRef = useRef<HTMLDivElement>(null);
  const aiRef = useRef<HTMLDivElement>(null);
  const sysRef = useRef<HTMLDivElement>(null);
  const itemMenuRef = useRef<HTMLDivElement>(null);
  const [showItemMenu, setShowItemMenu] = useState(false);
  // "新" badge on the 事件管理 row auto-dismisses once the host opens it.
  const eventBadgeSeen = useSyncExternalStore(
    eventBadgeStore.subscribe,
    eventBadgeStore.getSnapshot,
    eventBadgeStore.getServerSnapshot,
  );
  const markEventBadgeSeen = () => eventBadgeStore.markSeen();

  function closeOtherMenus(except: "system" | "check" | "item" | "ai") {
    if (except !== "system") setShowSystemMenu(false);
    if (except !== "check") setShowCheckMenu(false);
    if (except !== "item") setShowItemMenu(false);
    if (except !== "ai") setShowAiMenu(false);
  }

  // Alt+K bypasses the trigger. RoomClient closes the shared menus in that path.
  if (showCheckMenu && showItemMenu) setShowItemMenu(false);

  const statusLabel = status === "connected" ? t("statusConnected") : status === "connecting" ? t("statusConnecting") : t("statusError");
  const sidebarLabel = sidebarCollapsed ? t("tooltipExpandDm") : t("tooltipCollapseSidebar");
  const nameClass = "text-base sm:text-lg font-bold text-text leading-tight truncate max-w-[8rem] sm:max-w-[14rem] font-theme-display";
  const sidebarToggle = (mobile: boolean) => (
    <ToolButton
      onClick={onToggleSidebar}
      className={`${iconBtn} ${mobile ? "md:hidden" : "hidden md:flex"} ${!sidebarCollapsed ? iconNavActive : iconNavIdle}`}
      title={mobile ? sidebarLabel : `${sidebarLabel} (${formatHotkey("KeyM")})`}
      aria-pressed={!sidebarCollapsed}
    >
      <Icons.Users className="w-[18px] h-[18px]" />
      {totalUnread > 0 && (
        <span key={totalUnread} className="absolute -top-1 -right-1 bg-danger text-danger-foreground text-[9px] font-bold w-4.5 h-4.5 rounded-full flex items-center justify-center badge-in">
          {totalUnread > 9 ? "9+" : totalUnread}
        </span>
      )}
    </ToolButton>
  );

  return (
    <header className="bg-header-bg border-b border-header-border shadow-sm pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:pt-[max(0.75rem,env(safe-area-inset-top))] sm:pb-3 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-4 shrink-0 z-20 relative">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row gap-2 md:gap-4 justify-between items-stretch md:items-center">
        <div className="min-h-[40px] flex items-center justify-between gap-2 min-w-0 md:flex-1 md:min-w-min">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {sidebarToggle(true)}
            {isHost && editingRoomName ? (
              <input
                aria-label={t("editNameTooltip")}
                value={roomNameDraft}
                onChange={(e) => setRoomNameDraft(e.target.value)}
                onBlur={onSaveRoomName}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !isImeComposing(e)) { e.preventDefault(); onSaveRoomName(); }
                  else if (e.key === "Escape") { setRoomNameDraft(room.name); setEditingRoomName(false); }
                }}
                maxLength={ROOM_NAME_MAX_LENGTH}
                autoFocus
                disabled={savingRoomName}
                className="min-w-0 md:w-12 md:grow text-base sm:text-lg font-bold text-text leading-tight bg-input-bg border border-input-border rounded px-1.5 py-0.5 outline-none focus:ring-[3px] focus:ring-primary/[0.18] max-w-[12rem] disabled:opacity-60"
              />
            ) : isHost ? (
              <button
                type="button"
                className="group flex items-center gap-1.5 min-w-0 md:w-12 md:grow md:max-w-60 cursor-pointer text-left rounded-theme focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                onClick={() => { setRoomNameDraft(room.name); setEditingRoomName(true); }}
                title={t("editNameTooltip")}
              >
                <span className={`${nameClass} group-hover:text-primary transition`}>{room.name}</span>
                <Icons.Pencil className="w-3 h-3 text-text-muted opacity-60 md:opacity-0 md:group-hover:opacity-70 transition shrink-0" />
              </button>
            ) : (
              <h2 className={`${nameClass} md:w-12 md:grow`} title={room.name}>{room.name}</h2>
            )}
            <span className="hidden sm:inline text-xs font-mono text-text-dim shrink-0" title={tn("roomId", { id: room.id })}>#{room.id}</span>
            <span
              className="inline-flex items-center gap-1 shrink-0 text-xs text-text-muted"
              title={statusLabel}
              aria-label={`${statusLabel} · ${t("onlineCount", { count: onlineCount })}`}
            >
              <span className={`w-2 h-2 rounded-full transition-colors duration-200 ${status === "connected" ? "bg-success" : status === "connecting" ? "bg-accent animate-pulse" : "bg-danger"}`} />
              <span className="sm:hidden tabular-nums">{onlineCount}</span>
              <span className="hidden sm:inline">{t("onlineCount", { count: onlineCount })}</span>
            </span>
            {room.frozen && (
              <span className="inline-flex items-center gap-1 text-[10px] bg-text-dim/15 text-text-dim px-1.5 py-0.5 rounded font-bold uppercase tracking-wider select-none shrink-0">
                <Icons.Lock className="w-3 h-3" />{isHost ? t("frozenBadgeHost") : t("frozenBadge")}
              </span>
            )}
            {isHost && (
              <span className="md:hidden shrink-0 text-[10px] bg-accent/20 text-accent px-1.5 py-0.5 rounded font-bold uppercase tracking-wider select-none">
                {hostLabel}
              </span>
            )}
          </div>
          <Link
            href="/"
            className="md:hidden shrink-0 flex items-center justify-center w-9 h-9 [@media(pointer:coarse)]:w-10 [@media(pointer:coarse)]:h-10 rounded-theme border border-danger/30 bg-danger/5 text-danger hover:bg-danger/15 transition-colors"
            title={t("leave")}
            aria-label={t("leave")}
          >
            <Icons.LogOut className="w-[18px] h-[18px]" />
          </Link>
        </div>
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-1 pl-1 pr-6 py-0.5 [mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)] md:overflow-visible md:mx-0 md:pl-0 md:pr-0 md:py-0 md:[mask-image:none] md:flex-wrap items-center gap-1 md:gap-1.5">
          {/* Group 1: common controls (host + player) — icon bar */}
          <ToolButton
            onClick={() => setShowCharacter(!showCharacter)}
            className={`${iconBtn} ${showCharacter ? iconNavActive : iconNavIdle}`}
            title={`${t("tooltipCharacter")} · ${nickname}${missingCount > 0 ? ` · ${missingTooltip}` : ""} (${formatHotkey("KeyC")})`}
            aria-pressed={showCharacter}
          >
            <Icons.User className="w-[18px] h-[18px]" />
            {missingCount > 0 && (
              <span key={missingCount} className="absolute -top-1 -right-1 bg-danger text-danger-foreground text-[9px] font-bold min-w-4.5 h-4.5 px-1 rounded-full flex items-center justify-center badge-in shadow-md"
                aria-hidden="true">
                {missingCount > 9 ? "9+" : missingCount}
              </span>
            )}
          </ToolButton>
          <ToolButton
            onClick={onToggleInventory}
            className={`${iconBtn} ${showInventory ? iconNavActive : iconNavIdle}`}
            title={`${t("tooltipInventory")} (${formatHotkey("KeyB")})`}
            aria-pressed={showInventory}
          >
            <Icons.Package className="w-[18px] h-[18px]" />
            {unreadItems > 0 && (
              <span key={unreadItems} className="absolute -top-1 -right-1 bg-danger text-danger-foreground text-[9px] font-bold w-4.5 h-4.5 rounded-full flex items-center justify-center badge-in shadow-md">
                {unreadItems > 9 ? "9+" : unreadItems}
              </span>
            )}
          </ToolButton>
          <ToolButton
            onClick={() => setShowNotebook(!showNotebook)}
            className={`${iconBtn} ${showNotebook ? iconNavActive : iconNavIdle}`}
            title={`${t("tooltipNotebook")} (${formatHotkey("KeyN")})`}
            aria-pressed={showNotebook}
          >
            <Icons.NotebookPen className="w-[18px] h-[18px]" />
          </ToolButton>
          <ToolButton
            onClick={() => setShowEvents(!showEvents)}
            className={`${iconBtn} ${showEvents ? iconAccentActive : iconAccentIdle}`}
            title={`${t("tooltipEvents")} (${formatHotkey("KeyV")})`}
            aria-pressed={showEvents}
          >
            <Icons.Flag className="w-[18px] h-[18px]" />
            {unreadEvents > 0 && (
              <span key={unreadEvents} className="absolute -top-1 -right-1 bg-danger text-danger-foreground text-[9px] font-bold w-4.5 h-4.5 rounded-full flex items-center justify-center badge-in shadow-md">
                {unreadEvents > 9 ? "9+" : unreadEvents}
              </span>
            )}
          </ToolButton>
          {sidebarToggle(false)}

          {/* Group 2: 系统菜单 (gear) — common */}
          <ToolDivider />
          <div className="relative shrink-0" ref={sysRef}>
            <ToolButton
              onClick={() => { closeOtherMenus("system"); setShowSystemMenu(!showSystemMenu); }}
              className={`${iconBtn} ${showSystemMenu ? iconActive : iconIdle}`}
              title={t("tooltipSystem")}
              aria-expanded={showSystemMenu}
            >
              <Icons.Settings className="w-[18px] h-[18px]" />
            </ToolButton>
            {showSystemMenu && (
              <ViewportPopover anchorRef={sysRef} onClose={() => setShowSystemMenu(false)} className="bg-surface theme-border rounded-theme shadow-xl py-1.5 overlay-pop" onClick={() => setShowSystemMenu(false)}>
                <button onClick={() => { setShowMembers(true); }}
                  className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-text hover:bg-surface-alt transition">
                  <Icons.Users className="w-4 h-4" /> {t("menuMembers")} <span className="ml-auto text-xs text-text-muted">{playerCount + botCount}</span>
                </button>
                <button onClick={() => { setShowRoomInfo(true); }}
                  className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-text hover:bg-surface-alt transition">
                  <Icons.Info className="w-4 h-4" /> {t("menuInfo")}
                </button>

                {isHost && (
                  <div className="border-t border-border mt-1 pt-1">
                    <button onClick={() => { setShowExport(true); }}
                      className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-text hover:bg-surface-alt transition">
                      <Icons.Download className="w-4 h-4" /> {t("menuExport")}
                    </button>
                    <button onClick={() => { setShowSettings(true); }}
                      className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-text hover:bg-surface-alt transition">
                      <Icons.Settings className="w-4 h-4" /> {t("menuSettings")}
                    </button>
                  </div>
                )}

                {/* Personal Settings / Dashboard */}
                <div className="border-t border-border mt-1 pt-1">
                  <button onClick={() => { setShowUserSettings(true); }}
                    className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-text hover:bg-surface-alt transition">
                    <Icons.User className="w-4 h-4" /> {ts("title")}
                  </button>
                  <button onClick={() => { onOpenHotkeyHelp(); }}
                    className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-text hover:bg-surface-alt transition">
                    <Icons.Keyboard className="w-4 h-4" /> {t("menuHotkeys")} <span className="ml-auto text-xs text-text-muted font-mono">{formatHotkey("Slash")}</span>
                  </button>
                  {/* Player-local background intensity — only offered while the host
                      has a background set. stopPropagation keeps the wrapper's
                      close-on-click from firing while dragging the slider. */}
                  {hasBackground && (
                    <div className="px-4 pt-1.5 pb-1.5 w-60" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2.5 text-sm text-text">
                        <Icons.Image className="w-4 h-4 shrink-0" />
                        <span>{tb("intensityLabel")}</span>
                        <span className="ml-auto text-xs text-text-muted font-mono">
                          {bgIntensity === 0 ? tb("intensityOff") : `${bgIntensity}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={bgIntensity}
                        onChange={(e) => setRoomBgIntensity(parseInt(e.target.value, 10))}
                        className="w-full accent-primary cursor-pointer mt-2"
                        aria-label={tb("intensityLabel")}
                      />
                      <p className="text-[11px] text-text-dim mt-1 leading-snug">{tb("intensityHint")}</p>
                    </div>
                  )}
                </div>
              </ViewportPopover>
            )}
          </div>

          {/* Group 3: Host 专属功能 — 主持人标识 + 检定 + 道具管理 + AI */}
          {isHost && (
            <>
              <ToolDivider />
              <span className="hidden md:inline-flex items-center h-9 px-1.5 lg:px-2.5 rounded-theme border border-accent/50 text-accent text-xs font-bold tracking-wide select-none shrink-0">
                {hostLabel}
              </span>
              <ToolButton
                onClick={() => setShowHostSheets(!showHostSheets)}
                className={`${iconBtn} ${showHostSheets ? iconAccentActive : iconAccentIdle}`}
                title={`${tChar("overviewTooltip")}${incompleteMembers > 0 ? ` · ${tChar("overviewIncompleteBadge", { count: incompleteMembers })}` : ""}`}
                aria-pressed={showHostSheets}
              >
                <IdCard className="w-[18px] h-[18px]" />
                {incompleteMembers > 0 && (
                  <span key={incompleteMembers} className="absolute -top-1 -right-1 bg-warning text-bg text-[9px] font-bold min-w-4.5 h-4.5 px-1 rounded-full flex items-center justify-center badge-in shadow-md"
                    aria-hidden="true">
                    {incompleteMembers > 9 ? "9+" : incompleteMembers}
                  </span>
                )}
              </ToolButton>
              {checkMenuModes.length > 1 ? (
                /* Multi-mode rule (e.g. COC): a 检定 dropdown enumerating the
                   rule's exposed modes. Each row uses the static UI mapping
                   from CHECK_MODE_UI. */
                <div className="relative shrink-0" ref={checkRef}>
                  <ToolButton
                    onClick={() => { closeOtherMenus("check"); setShowCheckMenu(!showCheckMenu); }}
                    className={`${iconBtn} ${checkMode || showCheckMenu ? iconAccentActive : iconAccentIdle}`}
                    title={`${t("tooltipCheck")} (${formatHotkey("KeyK")})`}
                    aria-expanded={showCheckMenu}
                  >
                    <Icons.Crosshair className="w-[18px] h-[18px]" />
                  </ToolButton>
                  {showCheckMenu && (
                      <ViewportPopover anchorRef={checkRef} onClose={() => setShowCheckMenu(false)} className="bg-surface theme-border rounded-theme shadow-xl p-1.5 overlay-pop" onClick={() => setShowCheckMenu(false)}>
                        <div className="px-2.5 pt-1.5 pb-2 text-[11px] font-bold text-text-dim uppercase tracking-wider select-none">
                          {t("checkMenuTitle")}
                        </div>
                        <div className="flex flex-col">
                          {checkMenuModes.map((mode) => {
                            const { Icon, tone, titleKey, descKey } = CHECK_MODE_UI[mode];
                            return (
                              <button key={mode} onClick={() => setCheckMode(mode)}
                                className="group w-full text-left flex items-center gap-3 px-2.5 py-2.5 rounded-theme hover:bg-surface-alt transition cursor-pointer">
                                <span className={`flex items-center justify-center w-10 h-10 rounded-theme shrink-0 ${
                                  tone === "primary" ? "bg-primary/12 text-primary" : tone === "ai" ? "bg-ai/12 text-ai" : "bg-accent/12 text-accent"
                                }`}>
                                  <Icon className="w-5 h-5" />
                                </span>
                                <span className="min-w-0">
                                  <span className="block text-sm font-bold text-text">{t(titleKey)}</span>
                                  {/* Some descriptions name the host (「仅{host}可见」), so every
                                      row gets the rule's title whether it uses it or not. */}
                                  <span className="block text-xs text-text-muted truncate">{t(descKey, { host: hostLabel })}</span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </ViewportPopover>
                  )}
                </div>
              ) : checkMenuModes.length === 1 ? (
                /* Single-mode rule (basic): a single direct 发起检定 button. */
                <ToolButton
                  onClick={() => setCheckMode(checkMode === "check" ? null : "check")}
                  className={`${iconBtn} ${checkMode === "check" ? iconAccentActive : iconAccentIdle}`}
                  title={`${t("tooltipCheck")} (${formatHotkey("KeyK")})`}
                  aria-pressed={checkMode === "check"}
                >
                  <Icons.Crosshair className="w-[18px] h-[18px]" />
                </ToolButton>
              ) : null /* No-check rule (triangle): hide the button entirely. */}
              <div className="relative shrink-0" ref={itemMenuRef}>
                <ToolButton
                  onClick={() => { closeOtherMenus("item"); setShowItemMenu(!showItemMenu); }}
                  className={`${iconBtn} ${showItemManager || showItemMenu ? iconPrimaryActive : iconPrimaryIdle}`}
                  title={t("tooltipItemEvent")}
                  aria-expanded={showItemMenu}
                >
                  <Icons.ClipboardList className="w-[18px] h-[18px]" />
                  {!eventBadgeSeen && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-accent" aria-hidden="true" />
                  )}
                </ToolButton>
                {showItemMenu && (
                  <ViewportPopover anchorRef={itemMenuRef} onClose={() => setShowItemMenu(false)} className="bg-surface theme-border rounded-theme shadow-xl p-1.5 overlay-pop" onClick={() => setShowItemMenu(false)}>
                    <button onClick={() => setShowItemManager(true)}
                      className="group w-full text-left flex items-center gap-3 px-2.5 py-2.5 rounded-theme hover:bg-surface-alt transition cursor-pointer">
                      <span className="flex items-center justify-center w-10 h-10 rounded-theme shrink-0 bg-primary/12 text-primary">
                        <Icons.ClipboardList className="w-5 h-5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-text">{t("menuItemManage")}</span>
                        <span className="block text-xs text-text-muted truncate">{t("menuItemManageDesc")}</span>
                      </span>
                    </button>
                    <button onClick={() => { setShowEventManage(true); markEventBadgeSeen(); }}
                      className="group w-full text-left flex items-center gap-3 px-2.5 py-2.5 rounded-theme hover:bg-surface-alt transition cursor-pointer">
                      <span className="flex items-center justify-center w-10 h-10 rounded-theme shrink-0 bg-accent/12 text-accent">
                        <Icons.Flag className="w-5 h-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="text-sm font-bold text-text">{t("menuEventManage")}</span>
                          {!eventBadgeSeen && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-accent/15 text-accent shrink-0">{t("menuNewBadge")}</span>
                          )}
                        </span>
                        <span className="block text-xs text-text-muted truncate">{t("menuEventManageDesc")}</span>
                      </span>
                    </button>
                  </ViewportPopover>
                )}
              </div>
              <ToolButton
                onClick={() => setShowTimeline(!showTimeline)}
                className={`${iconBtn} ${showTimeline ? iconAccentActive : iconAccentIdle}`}
                title={`${t("tooltipTimeline")} (${formatHotkey("KeyT")})`}
                aria-pressed={showTimeline}
              >
                <Icons.Sunrise className="w-[18px] h-[18px]" />
              </ToolButton>
              <div className="relative shrink-0" ref={aiRef}>
                <ToolButton
                  onClick={() => { closeOtherMenus("ai"); setShowAiMenu(!showAiMenu); }}
                  className={`${iconBtn} ${showAiMenu ? iconAiActive : iconAiIdle}`}
                  title={t("tooltipAiMenu")}
                  aria-expanded={showAiMenu}
                >
                  <Icons.Bot className="w-[18px] h-[18px]" />
                </ToolButton>
                {showAiMenu && (
                    <ViewportPopover anchorRef={aiRef} onClose={() => setShowAiMenu(false)} className="bg-surface theme-border rounded-theme shadow-xl py-1.5 overlay-pop" onClick={() => setShowAiMenu(false)}>
                      <button onClick={() => setShowAiImport(true)}
                        className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-ai hover:bg-surface-alt transition">
                        <Icons.Download className="w-4 h-4" /> {t("btnImport")}
                      </button>
                      <button onClick={() => setShowBotManager(true)}
                        className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-ai hover:bg-surface-alt transition">
                        <Icons.Bot className="w-4 h-4" /> {t("btnBot")}
                      </button>
                    </ViewportPopover>
                )}
              </div>
            </>
          )}

          {/* Leave room → back to lobby */}
          <ToolDivider />
          <Link
            href="/"
            className="hidden md:flex items-center justify-center gap-1.5 md:max-lg:w-9 h-9 md:max-lg:[@media(pointer:coarse)]:w-10 [@media(pointer:coarse)]:h-10 lg:px-3 rounded-theme border border-danger/30 bg-danger/5 text-danger hover:bg-danger/15 text-xs font-bold transition-colors cursor-pointer shrink-0"
            title={t("leave")}
            aria-label={t("leave")}
          >
            <Icons.LogOut className="w-4 h-4" />
            <span className="hidden lg:inline">{t("leave")}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
