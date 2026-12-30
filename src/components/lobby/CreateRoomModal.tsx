"use client";

import { useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { createLucideIcon } from "lucide-react";
import { createRoomAction } from "@/app/actions/room";
import { BadgeDropdown } from "@/components/shared/BadgeDropdown";
import { Icons } from "@/components/shared/icons";
import { Notice } from "@/components/shared/Notice";
import { OverlayShell } from "@/components/shared/OverlayShell";
import { RuleTemplateSelect } from "@/components/shared/RuleTemplateSelect";
import { ROOM_NAME_MAX_LENGTH } from "@/lib/room/limits";
import { DEFAULT_RULE_ID } from "@/lib/rules";
import { THEME_LIST, getThemeDesc, getThemeName } from "@/themes/types";
import { RoomKeyCopyButton } from "./RoomCard";

const FIELD_CLS =
  "w-full min-h-[44px] px-3 py-2.5 bg-input-bg border border-input-border rounded-theme outline-none text-base sm:text-sm placeholder:text-text-dim focus:ring-[3px] focus:ring-primary/[0.18] focus:border-primary transition-[border-color,box-shadow]";

// Stable swatch icons let both pickers share BadgeDropdown's portaled, flipping
// listbox, Escape stack, keyboard navigation and hidden form input.
const themeOptions = THEME_LIST.map((tm) => ({
  ...tm,
  Icon: createLucideIcon(`Swatch-${tm.id}`, [
    ["circle", { cx: 12, cy: 12, r: 10, fill: tm.swatch.bg, stroke: tm.swatch.border, key: tm.id }],
  ]),
}));

function RoomThemeSelect({ id, name, value, onChange, headerText, disabled }: {
  id: string;
  name: string;
  value: string;
  onChange: (id: string) => void;
  headerText: string;
  disabled: boolean;
}) {
  const locale = useLocale();
  return (
    <BadgeDropdown
      id={id}
      name={name}
      value={value}
      onChange={onChange}
      headerText={headerText}
      disabled={disabled}
      items={themeOptions.map((tm) => ({
        id: tm.id,
        label: getThemeName(tm.id, locale),
        description: getThemeDesc(tm.id, locale),
        badge: { Icon: tm.Icon },
      }))}
    />
  );
}

export function CreateRoomModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations("lobby");
  const tc = useTranslations("createRoom");
  const common = useTranslations("common");
  const router = useRouter();
  const nameRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState("default");
  const [ruleTemplate, setRuleTemplate] = useState<string>(DEFAULT_RULE_ID);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState("");
  const [created, setCreated] = useState<{ roomId: number; secretKey: string } | null>(null);

  function generateRandomKey() {
    const input = keyRef.current;
    if (!input) return;
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    input.value = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
    input.focus();
  }

  async function handleCreate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const formData = new FormData(event.currentTarget);
    setSubmitting(true);
    setCreateError("");
    try {
      const result = await createRoomAction(formData);
      if (result.success && result.roomId && result.secretKey) {
        setCreated({ roomId: result.roomId, secretKey: result.secretKey });
        router.refresh();
      } else {
        setCreateError(result.error || common("error"));
      }
    } catch {
      setCreateError(common("error"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <OverlayShell
      portal
      layerClassName="z-50"
      ariaLabelledBy="create-room-title"
      panelClassName="bg-surface rounded-theme theme-border shadow-2xl border border-border w-full max-w-lg mx-4 max-h-[90dvh] overflow-y-auto overscroll-contain p-5 sm:p-7"
      onClose={onClose}
      closeOnBackdrop={!submitting}
      onEntered={() => {
        // OverlayShell initially focuses its panel. Respect any intervening user focus.
        const input = nameRef.current;
        if (input?.closest('[role="dialog"]') === document.activeElement) input.focus();
      }}
    >
      {(close) => (
        <>
          <div className="flex items-center justify-between gap-3 mb-5">
            <h3 id="create-room-title" className="text-xl sm:text-2xl font-bold text-text font-theme-display">
              {created ? (
                <span className="flex items-center gap-2" role="status">
                  <span className="w-9 h-9 grid place-items-center rounded-full bg-success/10 text-success shrink-0">
                    <Icons.Check className="w-5 h-5" />
                  </span>
                  {tc("created")}
                </span>
              ) : tc("title")}
            </h3>
            <button
              type="button"
              onClick={close}
              disabled={submitting}
              aria-label={common("close")}
              className="min-w-[40px] min-h-[40px] grid place-items-center rounded-theme text-text-muted hover:text-text hover:bg-surface-alt transition-[color,background-color,transform] active:scale-[0.97] cursor-pointer disabled:opacity-50"
            >
              <Icons.X className="w-5 h-5" />
            </button>
          </div>
          {created ? (
            <>
              <div className="bg-surface-alt rounded-theme border border-border p-4">
                <p className="text-sm text-text-muted">{tc("keyCopied")}</p>
                <div className="flex items-center gap-2 mt-2">
                  <code className="flex-1 min-w-0 break-all font-theme-mono font-bold text-lg tracking-widest text-accent select-all">
                    {created.secretKey}
                  </code>
                  <RoomKeyCopyButton secretKey={created.secretKey} />
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 mt-5">
                <Link
                  href={`/rooms/${created.roomId}`}
                  className="btn-primary flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-theme bg-primary hover:bg-primary-hover text-primary-foreground font-bold text-sm transition-[background-color,filter,transform] active:scale-[0.97] shadow-[var(--theme-glow)]"
                >
                  {tc("enterNow")}
                  <Icons.ChevronRight className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={close}
                  className="sm:w-auto inline-flex items-center justify-center min-h-[44px] px-5 rounded-theme border border-border bg-surface-alt/60 hover:bg-surface-alt text-text font-medium text-sm transition-[background-color,transform] active:scale-[0.97] cursor-pointer"
                >
                  {tc("stayInLobby")}
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={handleCreate} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="roomName" className="text-xs text-text-muted font-medium">{tc("name")}</label>
                <input
                  ref={nameRef}
                  id="roomName"
                  name="name"
                  type="text"
                  required
                  maxLength={ROOM_NAME_MAX_LENGTH}
                  autoFocus
                  disabled={submitting}
                  placeholder={tc("namePlaceholder")}
                  className={`${FIELD_CLS} text-text`}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="roomKey" className="text-xs text-text-muted font-medium">{tc("key")}</label>
                <div className="flex gap-2">
                  <input
                    ref={keyRef}
                    id="roomKey"
                    name="key"
                    type="text"
                    required
                    minLength={1}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    disabled={submitting}
                    placeholder={tc("keyPlaceholder")}
                    className={`${FIELD_CLS} flex-1 min-w-0 font-theme-mono text-accent`}
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={generateRandomKey}
                    title={tc("randomKey")}
                    aria-label={tc("randomKey")}
                    className="min-w-[44px] min-h-[44px] grid place-items-center shrink-0 bg-accent/10 hover:bg-accent/20 border border-accent/40 rounded-theme text-accent transition-[background-color,transform] active:scale-[0.95] cursor-pointer disabled:opacity-50"
                  >
                    <Icons.Dices className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 [&_button]:active:scale-[0.97]">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <label htmlFor="roomTheme" className="text-xs text-text-muted font-medium">{tc("theme")}</label>
                  <RoomThemeSelect
                    id="roomTheme"
                    name="theme"
                    value={theme}
                    onChange={setTheme}
                    headerText={tc("themeSelectHeader")}
                    disabled={submitting}
                  />
                </div>
                <div className="flex flex-col gap-1.5 min-w-0">
                  <label htmlFor="ruleTemplate" className="text-xs text-text-muted font-medium">{tc("ruleTemplate")}</label>
                  <RuleTemplateSelect
                    id="ruleTemplate"
                    name="ruleTemplate"
                    value={ruleTemplate}
                    onChange={setRuleTemplate}
                    t={tc}
                    disabled={submitting}
                  />
                </div>
              </div>
              {createError && <Notice variant="error">{createError}</Notice>}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={close}
                  className="min-h-[44px] px-4 rounded-theme border border-border text-sm font-medium text-text-muted hover:text-text hover:bg-surface-alt transition-[color,background-color,transform] active:scale-[0.97] cursor-pointer disabled:opacity-50"
                >
                  {t("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-theme bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-bold transition-[background-color,filter,transform] active:scale-[0.97] cursor-pointer disabled:opacity-50"
                >
                  {submitting && <Icons.Loader2 className="w-4 h-4 animate-spin" />}
                  {submitting ? tc("creating") : tc("submit")}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </OverlayShell>
  );
}
