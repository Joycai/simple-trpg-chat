"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { joinRoomAction } from "@/app/actions/room";
import { Icons } from "@/components/shared/icons";
import type { LobbyRoom } from "@/lib/lobby/rooms";
import { useAsyncAction } from "@/lib/ui/useAsyncAction";
import { getThemeName, THEMES } from "@/themes/types";

interface RoomCardProps {
  room: LobbyRoom;
  isJoinOpen: boolean;
  onOpenJoin: () => void;
  onCloseJoin: () => void;
  hostLabel: string;
  playerLabel: string;
  ruleLabel: string;
}

/** Shared by the owner's card and the creation confirmation. */
export function RoomKeyCopyButton({ secretKey }: { secretKey: string }) {
  const t = useTranslations("lobby");
  const tc = useTranslations("createRoom");
  const [copies, setCopies] = useState(0);
  const copied = copies > 0;

  useEffect(() => {
    if (!copies) return;
    const timer = window.setTimeout(() => setCopies(0), 2000);
    return () => window.clearTimeout(timer);
  }, [copies]);

  async function copyKey() {
    try {
      if (!navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(secretKey);
      setCopies((count) => count + 1);
    } catch {
      // Clipboard access can be denied. The visible key remains selectable.
      setCopies(0);
    }
  }

  return (
    <button
      type="button"
      onClick={copyKey}
      aria-live="polite"
      className={`min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-theme border text-xs font-medium transition-[color,background-color,border-color,transform] active:scale-[0.95] cursor-pointer shrink-0 ${
        copied
          ? "border-success/40 bg-success/10 text-success"
          : "border-accent/35 bg-accent/10 text-accent hover:bg-accent/20"
      }`}
    >
      {copied ? <Icons.Check className="w-3.5 h-3.5" /> : <Icons.Copy className="w-3.5 h-3.5" />}
      {copied ? t("copied") : tc("copyKey")}
    </button>
  );
}

/** Switching cards unmounts this form and discards its draft key and errors. */
function JoinRoomForm({ roomId, onCloseJoin }: { roomId: number; onCloseJoin: () => void }) {
  const t = useTranslations("lobby");
  const router = useRouter();
  const [joinKey, setJoinKey] = useState("");
  const { pending: submitting, error: joinError, clearError, run } = useAsyncAction(
    async (formData: FormData) => {
      const result = await joinRoomAction(formData);
      if (!result.success) return { success: false, error: result.error || t("joinFailed") };
    },
    { fallbackError: t("joinFailed") },
  );

  function cancel() {
    setJoinKey("");
    clearError();
    onCloseJoin();
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (submitting || !joinKey.trim()) return;
        if (await run(new FormData(event.currentTarget))) {
          cancel();
          router.refresh();
        }
      }}
    >
      <input type="hidden" name="roomId" value={roomId} />
      <input
        name="key"
        type="text"
        value={joinKey}
        onChange={(event) => {
          setJoinKey(event.target.value);
          if (joinError) clearError();
        }}
        placeholder={t("keyPlaceholder")}
        aria-label={t("keyPlaceholder")}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        enterKeyHint="go"
        disabled={submitting}
        autoFocus
        className="w-full min-h-[42px] px-3 py-2 bg-input-bg border border-input-border rounded-theme text-base sm:text-sm font-theme-mono text-text placeholder:text-text-dim outline-none focus:ring-[3px] focus:ring-primary/[0.18] focus:border-primary transition-[border-color,box-shadow]"
      />
      {joinError && <p role="alert" className="text-xs text-danger">{joinError}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={submitting}
          onClick={cancel}
          className="flex-1 min-h-[40px] px-3 rounded-theme border border-border text-xs font-medium text-text-muted hover:text-text hover:bg-surface-alt transition-[color,background-color,transform] active:scale-[0.97] cursor-pointer disabled:opacity-50"
        >
          {t("cancel")}
        </button>
        <button
          type="submit"
          disabled={submitting || !joinKey.trim()}
          className="btn-primary flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-theme bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-bold transition-[background-color,filter,transform] active:scale-[0.97] cursor-pointer disabled:opacity-50"
        >
          {submitting && <Icons.Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {submitting ? t("joining") : t("join")}
        </button>
      </div>
    </form>
  );
}

export function RoomCard({
  room, isJoinOpen, onOpenJoin, onCloseJoin, hostLabel, playerLabel, ruleLabel,
}: RoomCardProps) {
  const t = useTranslations("lobby");
  const locale = useLocale();
  const themeMeta = THEMES[room.theme] ?? THEMES.default;
  const themeName = getThemeName(themeMeta.id, locale);
  const [keyVisible, setKeyVisible] = useState(false);

  return (
    <article
      className={`flex flex-col h-full bg-surface rounded-theme theme-border border shadow-sm p-5 transition-[border-color,box-shadow] hover:shadow-md ${
        room.isOwner
          ? "border-success/35"
          : room.isJoined
            ? "border-primary/35"
            : "border-border"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center flex-wrap gap-1.5 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full border shrink-0"
            style={{ backgroundColor: themeMeta.swatch.bg, borderColor: themeMeta.swatch.border }}
            title={t("roomThemeLabel", { name: themeName })}
            aria-hidden="true"
          />
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-surface-alt text-text-muted text-[11px] font-medium">
            <Icons.Dices className="w-3 h-3 shrink-0" />
            {ruleLabel}
          </span>
          {room.frozen && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-warning/35 bg-warning/15 text-warning text-[11px] font-semibold">
              <Icons.Ban className="w-3 h-3 shrink-0" />
              {t("frozenBadge")}
            </span>
          )}
        </div>
        <span className="font-theme-mono tabular-nums text-xs text-text-dim shrink-0">#{room.id}</span>
      </div>

      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base sm:text-lg font-bold text-text leading-snug line-clamp-2 wrap-anywhere" title={room.name}>
          {room.name}
        </h3>
        {room.isOwner ? (
          <span className="shrink-0 bg-success/10 text-success border border-success/30 px-2 py-0.5 rounded-full text-[11px] font-semibold">
            {hostLabel}
          </span>
        ) : room.isJoined && (
          <span className="shrink-0 bg-primary/10 text-primary border border-primary/30 px-2 py-0.5 rounded-full text-[11px] font-semibold">
            {t("joined")}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-text-muted mt-2.5 tabular-nums">
        <span className="inline-flex items-center gap-1 min-w-0">
          <Icons.User className="w-3.5 h-3.5 text-text-dim shrink-0" />
          <span className="truncate max-w-[12rem]">
            {t("hostBy", { host: hostLabel, name: room.hostName || t("unknownHost") })}
          </span>
        </span>
        <span className="inline-flex items-center gap-1">
          <Icons.Users className="w-3.5 h-3.5 text-text-dim shrink-0" />
          {t("playerCount", { player: playerLabel, count: room.memberCount })}
        </span>
        <span className="text-text-dim">{themeName}</span>
      </div>

      {room.isOwner && room.secretKey && (
        <div className="mt-3 px-2.5 py-2 bg-surface-alt/80 border border-border rounded-theme flex items-center gap-2 min-w-0">
          <Icons.Key className="w-3.5 h-3.5 text-accent shrink-0" />
          <code
            aria-hidden={!keyVisible}
            className={`flex-1 min-w-0 truncate text-xs font-theme-mono font-bold text-accent ${keyVisible ? "select-all" : "select-none"}`}
          >
            {keyVisible ? room.secretKey : "••••••••"}
          </code>
          <button
            type="button"
            aria-label={keyVisible ? t("hideKey") : t("showKey")}
            aria-pressed={keyVisible}
            onClick={() => setKeyVisible((visible) => !visible)}
            className="min-w-[36px] min-h-[36px] grid place-items-center rounded-theme text-text-muted hover:text-text hover:bg-surface transition-[color,background-color,transform] active:scale-[0.95] cursor-pointer"
          >
            {keyVisible ? <Icons.EyeOff className="w-4 h-4" /> : <Icons.Eye className="w-4 h-4" />}
          </button>
          <RoomKeyCopyButton secretKey={room.secretKey} />
        </div>
      )}

      <div className="mt-auto pt-4">
        {room.isJoined || room.isOwner ? (
          <Link
            href={`/rooms/${room.id}`}
            className="btn-primary inline-flex w-full items-center justify-center gap-1.5 min-h-[44px] bg-primary hover:bg-primary-hover text-primary-foreground px-4 py-2.5 rounded-theme font-bold text-sm transition-[background-color,box-shadow,transform,filter] active:scale-[0.97] shadow-[var(--theme-glow)]"
          >
            {t("enterRoom")}
            <Icons.ChevronRight className="w-4 h-4 shrink-0" />
          </Link>
        ) : isJoinOpen ? (
          <JoinRoomForm roomId={room.id} onCloseJoin={onCloseJoin} />
        ) : (
          <button
            type="button"
            onClick={onOpenJoin}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 border border-border bg-surface-alt/60 hover:bg-surface-alt hover:border-primary/40 text-text px-4 py-2.5 rounded-theme font-medium text-sm transition-[color,background-color,border-color,transform] active:scale-[0.97] cursor-pointer"
          >
            <Icons.Lock className="w-4 h-4 shrink-0 text-text-muted" />
            {t("joinWithKey")}
          </button>
        )}
      </div>
    </article>
  );
}
