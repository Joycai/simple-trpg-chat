"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import {
  useHostLabelResolver,
  usePlayerLabelResolver,
  useRuleLabelResolver,
} from "@/components/shared/host-label";
import { Icons } from "@/components/shared/icons";
import { PaneTransition } from "@/components/shared/PaneTransition";
import {
  filterLobbyRooms,
  getLobbyCounts,
  partitionLobbyRooms,
  type LobbyFilter,
  type LobbyRoom,
} from "@/lib/lobby/rooms";
import { CreateRoomModal } from "./CreateRoomModal";
import { RoomCard } from "./RoomCard";

interface LobbyClientProps {
  rooms: LobbyRoom[];
  isHost: boolean;
}

export function LobbyClient({ rooms, isHost }: LobbyClientProps) {
  const t = useTranslations("lobby");
  const hostLabelOf = useHostLabelResolver();
  const playerLabelOf = usePlayerLabelResolver();
  const ruleLabelOf = useRuleLabelResolver();
  const [showCreate, setShowCreate] = useState(false);
  const [joinRoomId, setJoinRoomId] = useState<number | null>(null);
  const [filter, setFilter] = useState<LobbyFilter>("all");
  const [query, setQuery] = useState("");
  const [ruleFilter, setRuleFilter] = useState("all");
  const searchRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => getLobbyCounts(rooms), [rooms]);
  const tabs = useMemo(() => isHost ? ([
    ["all", t("filterAll"), counts.all],
    ["mine", t("filterMine"), counts.mine],
    ["joined", t("filterJoined"), counts.joined],
  ] as const) : ([
    ["all", t("filterAll"), counts.all],
    ["joined", t("filterJoined"), counts.joined],
  ] as const), [isHost, t, counts]);
  const effectiveFilter = !isHost && filter === "mine" ? "all" : filter;
  const tabIndex = tabs.findIndex(([key]) => key === effectiveFilter);
  const presentRules = useMemo(() => [...new Set(rooms.map((room) => room.ruleTemplate))], [rooms]);
  const filteredRooms = useMemo(
    () => filterLobbyRooms(rooms, { filter: effectiveFilter, query, ruleFilter }),
    [rooms, effectiveFilter, query, ruleFilter],
  );
  const { myRooms, discoverRooms } = useMemo(() => partitionLobbyRooms(filteredRooms), [filteredRooms]);
  const hasActiveFilters = query.trim().length > 0 || ruleFilter !== "all";

  function selectTab(key: LobbyFilter) {
    setFilter(key);
    setJoinRoomId(null);
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = (tabIndex + tabs.length - 1) % tabs.length; break;
      case "ArrowRight": next = (tabIndex + 1) % tabs.length; break;
      case "Home": next = 0; break;
      case "End": next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    selectTab(tabs[next][0]);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  function renderGrid(list: LobbyRoom[]) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((room) => (
          <RoomCard
            key={room.id}
            room={room}
            isJoinOpen={joinRoomId === room.id}
            onOpenJoin={() => setJoinRoomId(room.id)}
            onCloseJoin={() => setJoinRoomId((id) => id === room.id ? null : id)}
            hostLabel={hostLabelOf(room.ruleTemplate)}
            playerLabel={playerLabelOf(room.ruleTemplate)}
            ruleLabel={ruleLabelOf(room.ruleTemplate)}
          />
        ))}
      </div>
    );
  }

  function renderSection(title: string, list: LobbyRoom[]) {
    return (
      <section>
        <h3 className="text-sm font-semibold text-text-muted flex items-center gap-2 mb-3">
          {title}
          <span className="text-[11px] font-theme-mono tabular-nums px-2 py-0.5 rounded-full bg-surface-alt text-text-dim">
            {list.length}
          </span>
        </h3>
        {renderGrid(list)}
      </section>
    );
  }

  function renderEmptyState() {
    const [Icon, title] = hasActiveFilters
      ? [Icons.Search, t("noSearchResults")]
      : effectiveFilter === "mine"
        ? [Icons.Home, t("noOwnRooms")]
        : effectiveFilter === "joined"
          ? [Icons.Key, t("noJoinedRooms")]
          : [Icons.Dices, t("noRooms")];
    const hint = hasActiveFilters
      ? t("noSearchResultsHint")
      : rooms.length === 0 && isHost ? t("noRoomsHint") : null;

    return (
      <div className="bg-surface/60 border border-dashed border-border rounded-theme py-14 px-6 text-center flex flex-col items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-surface-alt grid place-items-center text-text-muted">
          <Icon className="w-6 h-6" />
        </div>
        <p className="text-base font-semibold text-text">{title}</p>
        {hint && <p className="text-sm text-text-muted">{hint}</p>}
        {hasActiveFilters || effectiveFilter !== "all" ? (
          <button
            type="button"
            onClick={() => {
              if (hasActiveFilters) {
                setQuery("");
                setRuleFilter("all");
              } else {
                selectTab("all");
              }
            }}
            className="min-h-[44px] px-4 rounded-theme border border-border bg-surface text-text hover:bg-surface-alt text-sm font-medium transition-[background-color,transform] active:scale-[0.97] cursor-pointer"
          >
            {hasActiveFilters ? t("clearFilters") : t("viewAllRooms")}
          </button>
        ) : isHost && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary min-h-[44px] px-4 rounded-theme bg-primary hover:bg-primary-hover text-primary-foreground font-bold text-sm transition-[background-color,filter,transform] active:scale-[0.97] cursor-pointer"
          >
            {t("createRoom")}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl sm:text-3xl font-bold text-text font-theme-display">{t("title")}</h2>
          <p className="text-xs sm:text-sm text-text-muted mt-1 tabular-nums">
            {t("summary", { total: counts.all, joined: counts.myTotal })}
          </p>
        </div>
        {isHost && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 sm:px-5 rounded-theme bg-primary hover:bg-primary-hover text-primary-foreground font-bold text-sm transition-[background-color,box-shadow,filter,transform] active:scale-[0.97] shadow-[var(--theme-glow)] cursor-pointer shrink-0"
          >
            <Icons.Plus className="w-4 h-4 shrink-0" />
            <span>{t("createRoom")}</span>
          </button>
        )}
      </div>

      {rooms.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b border-border">
            <div
              role="tablist"
              aria-label={t("roomsTablistLabel")}
              className="filter-tabs-container relative flex w-full lg:w-auto lg:min-w-[340px]"
            >
              <div
                aria-hidden="true"
                className="filter-indicator absolute bottom-0 left-0 h-[2px] rounded-full transition-[transform,width] duration-200 ease-[var(--ease-spring-snappy)] motion-reduce:transition-none"
                style={{
                  width: `${100 / tabs.length}%`,
                  transform: `translateX(${tabIndex * 100}%)`,
                }}
              />
              {tabs.map(([key, label, count]) => {
                const isActive = effectiveFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    id={`lobby-tab-${key}`}
                    aria-selected={isActive}
                    aria-controls="lobby-rooms"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => selectTab(key)}
                    onKeyDown={handleTabKey}
                    className={`filter-tab flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 py-3 px-1 sm:px-3 text-xs sm:text-sm font-medium transition-[color,transform] active:scale-[0.97] cursor-pointer ${
                      isActive ? "filter-tab-active" : "text-text-muted hover:text-text"
                    }`}
                  >
                    <span>{label}</span>
                    <span className="tabular-nums text-[11px] px-1.5 py-0.5 rounded-full bg-surface-alt text-text-muted">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="relative w-full lg:w-72 lg:mb-1.5">
              <Icons.Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-dim pointer-events-none" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setJoinRoomId(null);
                }}
                placeholder={t("searchPlaceholder")}
                aria-label={t("searchPlaceholder")}
                className="w-full min-h-[40px] pl-9 pr-9 bg-input-bg border border-input-border rounded-theme text-base sm:text-sm text-text placeholder:text-text-dim outline-none focus:ring-[3px] focus:ring-primary/[0.18] focus:border-primary transition-[border-color,box-shadow] [&::-webkit-search-cancel-button]:appearance-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label={t("clearSearch")}
                  onClick={() => {
                    setQuery("");
                    searchRef.current?.focus();
                  }}
                  className="absolute right-0 top-1/2 -translate-y-1/2 w-10 h-10 grid place-items-center rounded-theme text-text-muted hover:text-text transition-[color,transform] active:scale-[0.97] cursor-pointer"
                >
                  <Icons.X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {presentRules.length >= 2 && (
            <div
              role="group"
              aria-label={t("ruleFilterLabel")}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
            >
              {["all", ...presentRules].map((ruleId) => (
                <button
                  type="button"
                  key={ruleId}
                  aria-pressed={ruleFilter === ruleId}
                  onClick={() => {
                    setRuleFilter(ruleId);
                    setJoinRoomId(null);
                  }}
                  className={`min-h-[34px] px-3 rounded-full border text-xs shrink-0 transition-[color,background-color,border-color,transform] active:scale-[0.97] cursor-pointer ${
                    ruleFilter === ruleId
                      ? "bg-primary/12 text-primary border-primary/40 font-semibold"
                      : "bg-surface text-text-muted border-border hover:text-text hover:bg-surface-alt"
                  }`}
                >
                  {ruleId === "all" ? t("filterRuleAll") : ruleLabelOf(ruleId)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div
        id="lobby-rooms"
        role={rooms.length ? "tabpanel" : undefined}
        aria-labelledby={rooms.length ? `lobby-tab-${effectiveFilter}` : undefined}
      >
        <PaneTransition paneKey={`${effectiveFilter}:${ruleFilter}`}>
          {filteredRooms.length === 0 ? renderEmptyState() : (
            effectiveFilter === "all" && myRooms.length > 0 && discoverRooms.length > 0 ? (
              <div className="space-y-8">
                {renderSection(t("sectionMyRooms"), myRooms)}
                {renderSection(t("sectionDiscoverRooms"), discoverRooms)}
              </div>
            ) : renderGrid(filteredRooms)
          )}
        </PaneTransition>
      </div>

      {showCreate && <CreateRoomModal onClose={() => setShowCreate(false)} />}
    </div>
  );
}
