"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { DiceRoller } from "@/components/room/chat/DiceRoller";
import { QuickCheckPanel } from "@/components/room/chat/QuickCheckPanel";
import { StickerPicker } from "@/components/room/chat/StickerPicker";
import { Icons } from "@/components/shared/icons";
import { ThemedSelect } from "@/components/shared/ThemedSelect";
import { useRoomRule } from "@/components/shared/host-label";
import { useTranslations } from "next-intl";
import { isRollCommand, normalizeRollCommand } from "@/lib/commands/roll-command";
import { recordRollCommand, useRecentRollCommands } from "@/components/room/hooks/useRecentRollCommands";
import { isImeComposing } from "@/lib/ui/ime";
import { CHAT_INPUT_ATTR, TOGGLE_DICE_EVENT, TOGGLE_QUICK_CHECK_EVENT } from "@/lib/ui/hotkeys";

interface MentionTarget {
  id: number;
  nickname: string;
  isBot: boolean;
  isBotDisabled?: boolean;
  isProviderError?: boolean;
}

interface ChatInputProps {
  onSendMessage: (content: string, type: "text" | "dice" | "image" | "sticker", diceDetail?: string, isPrivate?: boolean, targetUserId?: number) => void;
  roomId: number;
  mentions?: MentionTarget[];
  isPrivateLocked?: boolean;
  readOnly?: boolean;
  /** Custom notice shown when readOnly (defaults to the frozen-room notice). */
  readOnlyNotice?: string;
  /** Rule-driven quick-insert command chips shown above the input (capabilities.quickRolls). */
  quickCommands?: ReadonlyArray<string>;
  /** Active rule's default dice (capabilities.defaultRollExpression) — seeds the 🎲 panel. */
  defaultRollExpression?: string;
}

// Keep in sync with CHAT_IMAGE_MAX_BYTES in src/lib/media/uploads.ts
const IMAGE_MAX_BYTES = 1024 * 1024;

export function ChatInput({ onSendMessage, roomId, mentions = [], isPrivateLocked = false, readOnly = false, readOnlyNotice, quickCommands = [], defaultRollExpression }: ChatInputProps) {
  const t = useTranslations("chat");
  const tRoom = useTranslations("room");
  // Rule-gated quick-check entry: no `quickCheckPanel` capability (triangle)
  // → no button, no panel, no hotkey response.
  const quickCheckSpec = useRoomRule().capabilities.quickCheckPanel;
  const [message, setMessage] = useState("");
  const [activePopover, setActivePopover] = useState<null | "dice" | "quickCheck" | "stickers">(null);
  /** Last expression built in the dice panel, offered back as a "↺ 上次" preset. */
  const [lastRollExpression, setLastRollExpression] = useState<string | undefined>(undefined);
  const recentRolls = useRecentRollCommands(roomId);
  const [dismissedAtIndex, setDismissedAtIndex] = useState<number | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  // Private chat states
  const [isPrivate, setIsPrivate] = useState(isPrivateLocked);
  const [privateTargetId, setPrivateTargetId] = useState<number | null>(null);

  // Image upload states
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const composerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const focusInputIfFinePointer = () => {
    if (typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches) {
      inputRef.current?.focus();
    }
  };

  // Sync isPrivate with isPrivateLocked prop
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsPrivate(isPrivateLocked);
    if (isPrivateLocked) setPrivateTargetId(null); // When locked to a tab, we don't need the local target selector
  }, [isPrivateLocked]);

  useEffect(() => {
    focusInputIfFinePointer();
  }, []);

  // Alt+R / Alt+Q (useRoomHotkeys) ask for the dice / quick-check panel via
  // window events — both panels' open state is local to this component, and
  // they share the space above the input, so opening one closes the other.
  useEffect(() => {
    if (readOnly) return;
    const onToggleDice = () => {
      setActivePopover((current) => current === "dice" ? null : "dice");
    };
    const onToggleQuickCheck = () => {
      if (!quickCheckSpec) return;
      setActivePopover((current) => current === "quickCheck" ? null : "quickCheck");
    };
    window.addEventListener(TOGGLE_DICE_EVENT, onToggleDice);
    window.addEventListener(TOGGLE_QUICK_CHECK_EVENT, onToggleQuickCheck);
    return () => {
      window.removeEventListener(TOGGLE_DICE_EVENT, onToggleDice);
      window.removeEventListener(TOGGLE_QUICK_CHECK_EVENT, onToggleQuickCheck);
    };
  }, [readOnly, quickCheckSpec]);

  // Auto-resize textarea height based on content
  useEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [message]);

  // Detect @mention query
  const mentionMatch = useMemo(() => {
    const idx = message.lastIndexOf("@");
    if (idx === -1) return null;
    const afterAt = message.slice(idx + 1);
    if (afterAt.includes(" ")) return null;
    return { start: idx, query: afterAt.toLowerCase() };
  }, [message]);

  const filteredMentions = useMemo(() => {
    if (!mentionMatch) return [];
    const q = mentionMatch.query;
    return mentions
      .filter(m => !q || m.nickname.toLowerCase().includes(q))
      .slice(0, 5);
  }, [mentionMatch, mentions]);

  const visibleMentions = mentionMatch && mentionMatch.start !== dismissedAtIndex ? filteredMentions : [];
  if (dismissedAtIndex !== null && mentionMatch?.start !== dismissedAtIndex) {
    setDismissedAtIndex(null);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMentionIndex(0);
  }, [mentionMatch?.query, mentionMatch?.start]);

  const applyMention = (nickname: string) => {
    if (!mentionMatch) return;
    setMessage(message.slice(0, mentionMatch.start) + `@${nickname} `);
    setDismissedAtIndex(null);
    inputRef.current?.focus();
  };

  const handleSend = () => {
    const trimmed = message.trim();
    if (!trimmed) return;

    // Remember roll commands for the recent-rolls chips. Recorded on send,
    // not on server success — a failed roll is still worth retrying via chip.
    if (isRollCommand(trimmed)) {
      const normalized = normalizeRollCommand(trimmed);
      if (!quickCommands.includes(normalized)) recordRollCommand(roomId, normalized);
    }

    // If not locked to a specific tab, but private mode is toggled, ensure target is selected
    let finalTargetId = privateTargetId;
    if (!isPrivateLocked && isPrivate && !finalTargetId) {
      if (!mentions.length) return;
      finalTargetId = mentions[0].id;
    }

    onSendMessage(trimmed, "text", undefined, isPrivate, finalTargetId || undefined);
    setMessage("");
    setDismissedAtIndex(null);

    // If not locked, auto-exit private mode after sending
    if (!isPrivateLocked) {
      setIsPrivate(false);
      setPrivateTargetId(null);
    }
    focusInputIfFinePointer();
  };

  const insertQuick = (cmd: string) => {
    setMessage(cmd + " ");
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isImeComposing(e)) return;
    if (!activePopover && mentionMatch && visibleMentions.length > 0) {
      if (e.key === "Tab" || e.key === "Enter") {
        e.preventDefault();
        applyMention((visibleMentions[mentionIndex] ?? visibleMentions[0]).nickname);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionIndex(i => Math.min(i + 1, visibleMentions.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionIndex(i => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setDismissedAtIndex(mentionMatch.start);
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  /**
   * The dice panel builds an expression and nothing else — it is submitted as
   * the very command a user could have typed, so mixed dice, modifiers and
   * `kN` all resolve through the one server-side parser
   * (`parseAndRollExpression`) instead of a second client-side implementation.
   * `.rh` is already "hidden roll", which is exactly what 暗骰 means.
   */
  const handleDiceRoll = (expression: string, hidden: boolean) => {
    setLastRollExpression(expression);
    // Submitted exactly like a typed command, private-chat routing included.
    let finalTargetId = privateTargetId;
    if (!isPrivateLocked && isPrivate && !finalTargetId && mentions.length > 0) {
      finalTargetId = mentions[0].id;
    }
    onSendMessage(`.${hidden ? "rh" : "r"} ${expression}`, "text", undefined, isPrivate, finalTargetId || undefined);
    // The panel closes itself (animated) after rolling — unmounting it here
    // would cut its exit transition off.
    focusInputIfFinePointer();
  };

  /**
   * The quick-check panel hands over a finished `.rc`-family command (built by
   * the rule's `buildCheckCommand`) — submitted exactly like typed input, so
   * the server-side check flow stays the single resolver.
   */
  const handleQuickCheck = (command: string) => {
    let finalTargetId = privateTargetId;
    if (!isPrivateLocked && isPrivate && !finalTargetId && mentions.length > 0) {
      finalTargetId = mentions[0].id;
    }
    onSendMessage(command, "text", undefined, isPrivate, finalTargetId || undefined);
    // The panel closes itself (animated) after rolling.
    focusInputIfFinePointer();
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset the input so selecting the same file again re-triggers onChange.
    e.target.value = "";
    if (!file) return;

    setUploadError(null);

    if (!file.type.startsWith("image/")) {
      setUploadError(t("imageInvalidType"));
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      setUploadError(t("imageTooLarge"));
      return;
    }

    // Resolve private target the same way handleSend does.
    let finalTargetId = privateTargetId;
    if (!isPrivateLocked && isPrivate && !finalTargetId && mentions.length > 0) {
      finalTargetId = mentions[0].id;
    }
    if (!isPrivateLocked && isPrivate && !finalTargetId) {
      setUploadError(t("selectMember"));
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/rooms/${roomId}/images`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || t("imageUploadFailed"));
      }
      const { url } = await res.json();
      onSendMessage(url, "image", undefined, isPrivate, finalTargetId || undefined);

      if (!isPrivateLocked) {
        setIsPrivate(false);
        setPrivateTargetId(null);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : t("imageUploadFailed"));
    } finally {
      setUploading(false);
      focusInputIfFinePointer();
    }
  };

  const handleStickerPick = (url: string): boolean => {
    setUploadError(null);

    // Resolve the private target the same way handleSend / handleImageSelect do.
    let finalTargetId = privateTargetId;
    if (!isPrivateLocked && isPrivate && !finalTargetId && mentions.length > 0) {
      finalTargetId = mentions[0].id;
    }
    if (!isPrivateLocked && isPrivate && !finalTargetId) {
      setUploadError(t("selectMember"));
      // Rejected — the picker stays open so the target can be chosen.
      return false;
    }

    onSendMessage(url, "sticker", undefined, isPrivate, finalTargetId || undefined);
    // The picker closes itself (animated); unmounting it here would cut the
    // exit transition off.

    if (!isPrivateLocked) {
      setIsPrivate(false);
      setPrivateTargetId(null);
    }
    focusInputIfFinePointer();
    return true;
  };

  if (readOnly) {
    return (
      <div className="flex items-center justify-center gap-2 bg-input-bg border border-input-border rounded-theme p-3 text-text-muted text-sm select-none">
        <Icons.Lock className="w-4 h-4" />
        <span>{readOnlyNotice ?? tRoom("frozenNotice")}</span>
      </div>
    );
  }

  return (
    <div ref={composerRef} className="relative">
      {/* On short landscape screens the two-row composer can occupy more
          than 38dvh. Subtract its full height (100% of this containing block)
          and leave space for the shell padding, popover gap and top inset. */}
      {activePopover && (
        <div className={`absolute bottom-full left-0 mb-2 flex flex-col max-h-[calc(100dvh-100%-2rem-env(safe-area-inset-bottom)-env(safe-area-inset-top))] ${
          activePopover === "stickers" ? "z-30" : "right-0 z-10"
        }`}>
          {activePopover === "stickers" && (
            <StickerPicker
              onPick={handleStickerPick}
              onClose={() => setActivePopover((current) => current === "stickers" ? null : current)}
            />
          )}
          {activePopover === "dice" && (
            <DiceRoller
              onRoll={handleDiceRoll}
              onClose={() => setActivePopover((current) => current === "dice" ? null : current)}
              defaultExpression={defaultRollExpression}
              lastExpression={lastRollExpression}
            />
          )}
          {activePopover === "quickCheck" && quickCheckSpec && (
            <QuickCheckPanel
              roomId={roomId}
              onSubmit={handleQuickCheck}
              onClose={() => setActivePopover((current) => current === "quickCheck" ? null : current)}
            />
          )}
        </div>
      )}

      {/* @mention autocomplete */}
      {!activePopover && visibleMentions.length > 0 && (
        <div className="absolute bottom-full left-0 mb-1 z-20 bg-surface border border-border rounded-theme shadow-lg py-1 min-w-[200px] max-w-full">
          {visibleMentions.map((m, i) => (
            <button
              key={m.id + "-" + i}
              onClick={() => applyMention(m.nickname)}
              className={`w-full text-left px-3 py-2 text-sm flex items-center gap-2 transition ${
                i === mentionIndex ? "bg-primary/10 text-primary" : "text-text hover:bg-surface-alt"
              }`}
            >
              <span className="shrink-0 inline-flex items-center">
                {m.isBot ? (m.isBotDisabled ? <Icons.Ban className="w-3.5 h-3.5" /> : m.isProviderError ? <Icons.AlertTriangle className="w-3.5 h-3.5" /> : <Icons.Bot className="w-3.5 h-3.5" />) : <Icons.User className="w-3.5 h-3.5" />}
              </span>
              <span className="font-mono flex-1 truncate text-left">@{m.nickname}</span>
              {m.isBot && m.isBotDisabled && (
                <span className="text-[9px] px-1 rounded-sm bg-danger/10 text-danger border border-danger/20 select-none scale-90 shrink-0 inline-flex items-center gap-0.5">
                  <Icons.Ban className="w-2.5 h-2.5" /> {tRoom("tagDisabled")}
                </span>
              )}
              {m.isBot && !m.isBotDisabled && m.isProviderError && (
                <span className="text-[9px] px-1 rounded-sm bg-warning/10 text-warning border border-warning/20 select-none scale-90 shrink-0 animate-pulse inline-flex items-center gap-0.5">
                  <Icons.AlertTriangle className="w-2.5 h-2.5" /> {tRoom("tagProviderError")}
                </span>
              )}
            </button>
          ))}
          <div className="text-[10px] text-text-dim px-3 pt-1 border-t border-border mt-1">
            {t("mentionTip")}
          </div>
        </div>
      )}

      {/* Private Chat Target Selector (Only show if manually toggled, not locked to tab) */}
      {!isPrivateLocked && isPrivate && !activePopover && visibleMentions.length === 0 && (
        <div className="absolute bottom-full left-0 right-0 sm:right-auto sm:left-0 max-w-full mb-2 z-10 animate-in slide-in-from-bottom-2">
          <div className="bg-private-bg border border-private-border rounded-theme shadow-lg p-2 flex items-center gap-2">
            <span className="text-[10px] font-bold text-accent uppercase tracking-wider ml-1">{t("privateChatTarget")}</span>
            <ThemedSelect
              value={privateTargetId || ""}
              onChange={(e) => setPrivateTargetId(Number(e.target.value))}
              wrapperClassName="min-w-0 flex-1"
              className="truncate bg-surface border-private-border rounded px-2 py-1 pr-7 text-xs focus:ring-1 focus:ring-accent focus:border-private-border"
              chevronClassName="w-3 h-3 right-1.5"
            >
              <option value="" disabled>{t("selectMember")}</option>
              {mentions.map(m => (
                <option key={m.id} value={m.id}>
                  {m.isBot ? (m.isBotDisabled ? "🚫" : m.isProviderError ? "⚠️" : "🤖") : "👤"}{" "}
                  {m.nickname}
                  {m.isBot && m.isBotDisabled ? ` [${tRoom("tagDisabled")}]` : ""}
                  {m.isBot && !m.isBotDisabled && m.isProviderError ? ` [${tRoom("tagProviderError")}]` : ""}
                </option>
              ))}
            </ThemedSelect>
            <button
              onClick={() => { setIsPrivate(false); setPrivateTargetId(null); }}
              className="text-text-muted hover:text-danger p-1 transition"
              aria-label="×"
            >
              <Icons.X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Image upload error */}
      {uploadError && (
        <div className="absolute bottom-full left-0 mb-1 z-20 bg-surface border border-danger/40 rounded-theme shadow-lg px-3 py-2 text-xs text-danger flex items-center gap-2">
          <Icons.Info className="w-3.5 h-3.5 shrink-0" />
          <span>{uploadError}</span>
          <button onClick={() => setUploadError(null)} className="text-text-muted hover:text-text" aria-label="×">
            <Icons.X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Quick command chips */}
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 mb-2">
        {quickCommands.map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => insertQuick(cmd)}
            className="shrink-0 px-2.5 py-1 rounded-theme border border-primary/30 bg-primary/5 text-primary text-xs font-theme-mono hover:bg-primary/15 transition cursor-pointer"
          >
            {cmd}
          </button>
        ))}
        {/* Recent roll history — filtered against the static chips so stale
            stored values can never render a duplicate. */}
        {recentRolls.filter((cmd) => !quickCommands.includes(cmd)).map((cmd) => (
          <button
            key={`recent-${cmd}`}
            type="button"
            onClick={() => insertQuick(cmd)}
            title={t("recentRollChip")}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-theme border border-border bg-surface-alt text-text-muted text-xs font-theme-mono hover:bg-primary/10 hover:text-primary transition cursor-pointer"
          >
            <Icons.Clock className="w-3 h-3" />
            {cmd}
          </button>
        ))}
      </div>

      {/* Input row */}
      {/* Private-mode toggle recolors the border and ring — 200ms: a color
          change on a control this visible should track the toggle, not trail it. */}
      <div className={`flex flex-col sm:flex-row sm:items-end gap-1.5 bg-input-bg border rounded-theme p-2 shadow-sm transition-[border-color,box-shadow] duration-200 ${
        isPrivate ? "border-private-border ring-2 ring-private-border/20" : "border-input-border"
      }`}>
        <div className="flex items-end gap-1.5 sm:contents">
          <textarea
            ref={inputRef}
            {...{ [CHAT_INPUT_ATTR]: "" }}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isPrivate ? t("whisperingPlaceholder") : t("inputPlaceholder")}
            className="flex-1 min-w-0 px-2 py-2 border-0 outline-none text-base sm:text-sm bg-transparent text-text resize-none overflow-y-auto max-h-32 min-h-[36px] sm:order-2"
            enterKeyHint="send"
            rows={1}
          />

          <button
            onClick={handleSend}
            disabled={!message.trim() || (!isPrivateLocked && isPrivate && !privateTargetId)}
            title={t("send")}
            aria-label={t("send")}
            className={`sm:order-4 flex items-center justify-center w-10 h-10 rounded-theme font-bold transition active:scale-95 shrink-0 shadow-[var(--theme-glow)] ${
              isPrivate
                ? "bg-accent hover:bg-accent-hover text-accent-foreground"
                : "bg-primary hover:bg-primary-hover disabled:bg-text-dim disabled:shadow-none text-primary-foreground"
            }`}
          >
            <Icons.Send className="w-[18px] h-[18px]" />
          </button>
        </div>
        <div className="flex items-center gap-1 sm:contents">
          {quickCheckSpec && (
            <button
              data-composer-trigger
              onClick={() => setActivePopover((current) => current === "quickCheck" ? null : "quickCheck")}
              className={`sm:order-1 flex items-center justify-center w-9 h-9 rounded-theme transition active:scale-95 shrink-0 ${
                activePopover === "quickCheck" ? "bg-accent text-accent-foreground" : "bg-transparent text-text-muted hover:bg-surface-alt hover:text-text"
              }`}
              title={t("btnQuickCheckTooltip")}
              aria-label={t("btnQuickCheckTooltip")}
            >
              <Icons.Target className="w-[18px] h-[18px]" />
            </button>
          )}
          <button
            data-composer-trigger
            onClick={() => {
              setActivePopover(null);
              imageInputRef.current?.click();
            }}
            disabled={uploading}
            className="sm:order-3 flex items-center justify-center w-9 h-9 rounded-theme transition active:scale-95 shrink-0 bg-transparent text-text-muted hover:bg-surface-alt hover:text-text disabled:opacity-50"
            title={t("btnImageTooltip")}
            aria-label={t("btnImageTooltip")}
          >
            {uploading
              ? <Icons.Loader2 className="w-[18px] h-[18px] animate-spin" />
              : <Icons.ImagePlus className="w-[18px] h-[18px]" />}
          </button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageSelect}
            className="hidden"
          />

          <button
            data-composer-trigger
            onClick={() => setActivePopover((current) => current === "stickers" ? null : "stickers")}
            className={`sm:order-3 flex items-center justify-center w-9 h-9 rounded-theme transition active:scale-95 shrink-0 ${
              activePopover === "stickers" ? "bg-accent text-accent-foreground" : "bg-transparent text-text-muted hover:bg-surface-alt hover:text-text"
            }`}
            title={t("btnStickerTooltip")}
            aria-label={t("btnStickerTooltip")}
          >
            <Icons.Smile className="w-[18px] h-[18px]" />
          </button>

          <button
            data-composer-trigger
            onClick={() => setActivePopover((current) => current === "dice" ? null : "dice")}
            className={`sm:order-3 flex items-center justify-center w-9 h-9 rounded-theme transition active:scale-95 shrink-0 ${
              activePopover === "dice" ? "bg-accent text-accent-foreground" : "bg-transparent text-text-muted hover:bg-surface-alt hover:text-text"
            }`}
            title={t("btnRollTooltip")}
            aria-label={t("btnRollTooltip")}
          >
            <Icons.Dices className="w-[18px] h-[18px]" />
          </button>

          {!isPrivateLocked && (
            <button
              data-composer-trigger
              onClick={() => {
                setActivePopover(null);
                setPrivateTargetId(isPrivate ? null : privateTargetId ?? mentions[0]?.id ?? null);
                setIsPrivate(!isPrivate);
              }}
              className={`sm:order-3 flex items-center justify-center w-9 h-9 rounded-theme transition active:scale-95 shrink-0 ${
                isPrivate ? "bg-private-bg text-accent border border-private-border" : "bg-transparent text-text-muted hover:bg-surface-alt hover:text-text"
              }`}
              title={t("btnPrivateTooltip")}
              aria-label={t("btnPrivateTooltip")}
              aria-pressed={isPrivate}
            >
              <Icons.MessageSquareLock className="w-[18px] h-[18px]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
