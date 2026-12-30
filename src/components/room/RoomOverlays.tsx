"use client";

import { HostSheetOverview } from "@/components/room/character/HostSheetOverview";
import { CharacterPanel } from "@/components/room/character/CharacterPanel";
import { RoomSettings } from "@/components/room/RoomSettings";
import { InventoryPanel } from "@/components/room/inventory/InventoryPanel";
import { NotebookPanel } from "@/components/room/notebook/NotebookPanel";
import { EventPanel } from "@/components/room/event/EventPanel";
import { EventManagePanel } from "@/components/room/event/EventManagePanel";
import { EventDetailModal } from "@/components/room/event/EventDetailModal";
import { BotManager } from "@/components/room/bot/BotManager";
import { AiImportPanel } from "@/components/room/bot/AiImportPanel";
import { ExportButton } from "@/components/room/ExportButton";
import { RoomInfoPanel } from "@/components/room/RoomInfoPanel";
import { HostCheckDialog } from "@/components/room/chat/HostCheckDialog";
import { TimelineDividerDialog } from "@/components/room/chat/TimelineDividerDialog";
import { SkillSetPrompt } from "@/components/room/character/SkillSetPrompt";
import { CharacterRuleGate } from "@/components/room/character/CharacterRuleGate";
import { BonusDicePrompt } from "@/components/room/chat/BonusDicePrompt";
import { getRuleForRoom } from "@/lib/rules";
import { UserSettingsPanel } from "@/components/user/UserSettingsPanel";
import { OverlayShell } from "@/components/shared/OverlayShell";
import { MembersDialog } from "@/components/room/MembersDialog";
import type { OverlayVisibility } from "@/components/room/hooks/useOverlayVisibility";
import type { Room, PlayerEntry, MentionTarget, CheckMode, PendingSkillCheck } from "@/components/room/types";
import type { ThemeId, StoredThemeMode } from "@/themes/types";
import type { CompletionSummary } from "@/lib/character/completion";

const NO_ONE_ONLINE: ReadonlySet<number> = new Set();

interface RoomOverlaysProps {
  room: Room;
  userId: number;
  isHost: boolean;
  nickname: string;
  characterData?: string | null;
  readOnly: boolean;
  players: PlayerEntry[];
  aiEnabled: boolean;
  validProviderIds: number[];
  userName: string;
  userRole: string;
  roomTheme?: ThemeId;
  roomThemeMode?: StoredThemeMode;
  inventoryRefreshKey: number;
  skillRefreshKey: number;
  onSkillsChanged?: () => void;
  mentionTargets: MentionTarget[];
  onlineUserIds?: Set<number>;
  playerCount: number;
  botCount: number;
  /** Required-field completion per member (the host's member-list marks). */
  completions: ReadonlyMap<number, CompletionSummary>;
  activeTab: "public" | number;

  // Viewing another player's character card
  viewingPlayerId: number | null;
  viewingPlayerNickname: string;
  viewingPlayerCharData: string | null;
  loadingPlayerCard: boolean;
  /** Bumped when someone else changes the viewed card (reloads its skills). */
  viewedCardRefreshKey: number;
  /** Bumped when any sheet changes elsewhere (reloads the host overview). */
  sheetsRefreshKey: number;
  onCloseViewingPlayer: () => void;

  eventsRefreshKey: number;
  /** Re-fetch the shared event list (host mutations, and closing the log). */
  onEventsChanged: () => void;
  /** Refresh only the unread badge — used after marking events read, so the
   *  "已更新" highlights survive for as long as the player has the log open. */
  onEventBadgeChanged: () => void;
  /** Event whose detail modal is open (from a chat card), or null. */
  eventDetailId: number | null;
  setEventDetailId: (v: number | null) => void;

  checkMode: CheckMode | null;
  setCheckMode: (v: CheckMode | null) => void;

  pendingSkillCheck: PendingSkillCheck | null;
  setPendingSkillCheck: (v: PendingSkillCheck | null) => void;
  onConfirmSkillSet: (value: number) => void;

  /** Rule-specialized check response: message awaiting the player's 加骰 count. */
  pendingBonusDice: { messageId: number } | null;
  setPendingBonusDice: (v: { messageId: number } | null) => void;
  onConfirmBonusDice: (bonusDice: number) => void;

  onNicknameChange: (newNick: string) => void;
  onViewPlayerCard: (targetUserId: number, targetNickname: string) => void;
  onStartDM: (tab: "public" | number) => void;
  /** Open/closed state and setters for the room's panels and dialogs. */
  overlays: OverlayVisibility;
}

/* The room's modal/overlay layer — every panel rendered on top of the chat.
   Extracted from RoomClient so the parent renders just <RoomOverlays {...} />. */
export function RoomOverlays(props: RoomOverlaysProps) {
  const {
    room, userId, isHost, nickname, characterData, readOnly, players,
    aiEnabled, validProviderIds, userName, userRole, roomTheme, roomThemeMode,
    inventoryRefreshKey, skillRefreshKey, onSkillsChanged, mentionTargets, onlineUserIds, playerCount, botCount, completions, activeTab,
    viewingPlayerId, viewingPlayerNickname, viewingPlayerCharData, loadingPlayerCard, viewedCardRefreshKey, sheetsRefreshKey, onCloseViewingPlayer,
    eventsRefreshKey, onEventsChanged, onEventBadgeChanged,
    eventDetailId, setEventDetailId,
    checkMode, setCheckMode, pendingSkillCheck, setPendingSkillCheck, onConfirmSkillSet,
    pendingBonusDice, setPendingBonusDice, onConfirmBonusDice,
    onNicknameChange, onViewPlayerCard, onStartDM,
    overlays,
  } = props;
  const {
    shown: {
      character: showCharacter, botManager: showBotManager, aiImport: showAiImport,
      members: showMembers, inventory: showInventory, notebook: showNotebook,
      itemManager: showItemManager, events: showEvents, eventManage: showEventManage,
      timeline: showTimeline, settings: showSettings, roomInfo: showRoomInfo, export: showExport,
      userSettings: showUserSettings, hostSheets: showHostSheets,
    },
    setters: {
      character: setShowCharacter, botManager: setShowBotManager, aiImport: setShowAiImport,
      members: setShowMembers, inventory: setShowInventory, notebook: setShowNotebook,
      itemManager: setShowItemManager, events: setShowEvents, eventManage: setShowEventManage,
      timeline: setShowTimeline, settings: setShowSettings, roomInfo: setShowRoomInfo,
      export: setShowExport, userSettings: setShowUserSettings, hostSheets: setShowHostSheets,
    },
  } = overlays;

  const checkRequestOptions = getRuleForRoom(room).capabilities.checkRequestOptions;

  const memberOf = (uid: number | null) =>
    players.find((p) => (p.users?.id || p.user_id || p.user?.id) === uid)?.room_members;

  const inventoryPlayers = players.map((m) => {
    const id = (m.users?.id || m.user_id) ?? 0;
    return {
      id,
      username: m.users?.username || "",
      nickname: m.room_members?.nickname || m.nickname || "",
      isOnline: onlineUserIds?.has(id) ?? false,
      avatarColor: m.room_members?.avatarColor ?? null,
      isBot: !!(m.users?.isBot || m.user?.isBot),
    };
  });

  return (
    <>
      {/* Seeds a missing sheet / prompts when the room's rule no longer matches it. */}
      <CharacterRuleGate
        roomId={room.id}
        userId={userId}
        roomRuleTemplate={room.ruleTemplate || "basic"}
        disabled={readOnly}
      />
      {showCharacter && (
        <CharacterPanel
          roomId={room.id}
          userId={userId}
          currentNickname={nickname}
          characterData={characterData}
          roomRuleTemplate={room.ruleTemplate || "basic"}
          onClose={() => setShowCharacter(false)}
          onNicknameChange={onNicknameChange}
          readOnly={readOnly}
          refreshKey={skillRefreshKey}
          onSkillsChanged={onSkillsChanged}
          avatarColor={memberOf(userId)?.avatarColor}
          avatar={memberOf(userId)?.avatar}
        />
      )}
      {viewingPlayerId !== null && (
        <CharacterPanel
          roomId={room.id}
          userId={viewingPlayerId}
          currentNickname={viewingPlayerNickname}
          characterData={viewingPlayerCharData}
          roomRuleTemplate={room.ruleTemplate || "basic"}
          onClose={onCloseViewingPlayer}
          onNicknameChange={() => {}}
          targetUserId={viewingPlayerId}
          loading={loadingPlayerCard}
          refreshKey={viewedCardRefreshKey}
          avatarColor={memberOf(viewingPlayerId)?.avatarColor}
          avatar={memberOf(viewingPlayerId)?.avatar}
          isGM={isHost}
        />
      )}
      {showHostSheets && isHost && (
        <HostSheetOverview
          roomId={room.id}
          refreshKey={sheetsRefreshKey}
          onlineUserIds={onlineUserIds ?? NO_ONE_ONLINE}
          onClose={() => setShowHostSheets(false)}
          onOpenCard={onViewPlayerCard}
        />
      )}
      {showBotManager && (
        <BotManager roomId={room.id} isHost={isHost} onClose={() => setShowBotManager(false)} aiEnabled={aiEnabled} validProviderIds={validProviderIds} />
      )}
      {showAiImport && (
        <AiImportPanel roomId={room.id} onClose={() => setShowAiImport(false)} />
      )}
      {checkMode && (
        <HostCheckDialog
          roomId={room.id}
          mode={checkMode}
          players={activeTab === "public" ? mentionTargets : mentionTargets.filter(p => p.id === activeTab)}
          isPrivate={activeTab !== "public"}
          channelTargetUserId={activeTab !== "public" ? activeTab : undefined}
          checkOptions={checkRequestOptions}
          onClose={() => setCheckMode(null)}
        />
      )}
      {pendingSkillCheck && (
        <SkillSetPrompt
          skillName={pendingSkillCheck.skillName}
          onConfirm={onConfirmSkillSet}
          onClose={() => setPendingSkillCheck(null)}
        />
      )}
      {pendingBonusDice && (
        <BonusDicePrompt
          max={checkRequestOptions?.responderBonusDice?.max ?? 20}
          onConfirm={onConfirmBonusDice}
          onClose={() => setPendingBonusDice(null)}
        />
      )}
      {showMembers && (
        <MembersDialog
          players={players}
          userId={userId}
          hostId={room.hostId}
          isHost={isHost}
          aiEnabled={aiEnabled}
          validProviderIds={validProviderIds}
          playerCount={playerCount}
          botCount={botCount}
          onViewPlayerCard={onViewPlayerCard}
          onStartDM={onStartDM}
          completions={completions}
          onClose={() => setShowMembers(false)}
        />
      )}
      {showInventory && (
        <InventoryPanel view="backpack" roomId={room.id} userId={userId} isHost={isHost} hostId={room.hostId} refreshKey={inventoryRefreshKey} players={inventoryPlayers} onClose={() => setShowInventory(false)} readOnly={readOnly} />
      )}
      {showNotebook && (
        <NotebookPanel roomId={room.id} userId={userId} players={inventoryPlayers} readOnly={readOnly} onOpenEvent={(id) => setEventDetailId(id)} onClose={() => setShowNotebook(false)} />
      )}
      {showItemManager && isHost && (
        <InventoryPanel view="manage" roomId={room.id} userId={userId} isHost={isHost} hostId={room.hostId} refreshKey={inventoryRefreshKey} players={inventoryPlayers} onClose={() => setShowItemManager(false)} readOnly={readOnly} />
      )}
      {showEvents && (
        // Closing the log is when the read state is folded back into the list,
        // so the highlights stay put for the whole time it is open.
        <EventPanel roomId={room.id} onClose={() => { setShowEvents(false); onEventsChanged(); }} onChanged={onEventBadgeChanged} onOpenEvent={(id) => setEventDetailId(id)} />
      )}
      {showEventManage && isHost && (
        <EventManagePanel roomId={room.id} players={inventoryPlayers.filter((p) => p.id !== room.hostId)} refreshKey={eventsRefreshKey} onClose={() => setShowEventManage(false)} onChanged={onEventsChanged} onOpenEvent={(id) => setEventDetailId(id)} />
      )}
      {eventDetailId != null && (
        <EventDetailModal roomId={room.id} eventId={eventDetailId} isHost={isHost} players={inventoryPlayers.filter((p) => p.id !== room.hostId)} refreshKey={eventsRefreshKey} onClose={() => setEventDetailId(null)} onViewed={onEventBadgeChanged} onChanged={onEventsChanged} />
      )}
      {showTimeline && isHost && (
        <TimelineDividerDialog roomId={room.id} onClose={() => setShowTimeline(false)} />
      )}
      {showSettings && (
        <RoomSettings roomId={room.id} roomName={room.name} currentTheme={roomTheme || "default"} currentThemeMode={roomThemeMode || "auto"} currentRuleTemplate={room.ruleTemplate || "basic"} isHost={isHost} onClose={() => setShowSettings(false)} />
      )}
      {showRoomInfo && (
        <RoomInfoPanel room={{ ...room, ruleTemplate: room.ruleTemplate ?? "basic", createdAt: room.createdAt ?? "" }} isHost={isHost} userId={userId} onClose={() => setShowRoomInfo(false)} />
      )}
      {showExport && (
        <OverlayShell
          onClose={() => setShowExport(false)}
          panelClassName="bg-surface theme-border rounded-theme shadow-2xl w-full max-w-md max-h-[88dvh] overflow-y-auto overscroll-contain"
        >
          {(close) => <ExportButton roomId={room.id} roomName={room.name} onClose={close} />}
        </OverlayShell>
      )}
      {showUserSettings && (
        <UserSettingsPanel userName={userName} userRole={userRole} onClose={() => setShowUserSettings(false)} />
      )}
    </>
  );
}
