"use client";

import { useState, useRef, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Globe, ShieldAlert, Monitor, Sun, Moon, X, RotateCcw, Save, Upload, ImageIcon, Ticket } from "lucide-react";
import { updateSystemConfigBatch } from "@/app/actions/ai";
import { setSiteTheme, setSiteThemeMode } from "@/app/actions/theme";
import { AdminFaviconConfig } from "./AdminFaviconConfig";
import { useAsyncAction } from "@/lib/ui/useAsyncAction";
import { DEFAULT_SENSITIVE_WORD_GROUPS } from "@/lib/security/sensitive-words-constants";
import { THEME_LIST, getThemeName, getThemeDesc, THEME_MODES, type ThemeId, type ThemeMode } from "@/themes/types";

interface AdminConfigClientProps {
  initialTitle: string;
  initialIcp: string;
  initialIcpUrl: string;
  initialPoliceIcon: string;
  initialPoliceHtml: string;
  initialFavicon: string;
  initialSensitiveEnabled: boolean;
  initialCustomWords: string[];
  initialRegistrationEnabled: boolean;
  /** Raw config string ("4") — validated/clamped on save. */
  initialInviteDefaultQuota: string;
  currentTheme: ThemeId;
  currentMode: ThemeMode;
}

const MODE_ICONS: Record<ThemeMode, typeof Monitor> = {
  auto: Monitor,
  light: Sun,
  dark: Moon,
};

export function AdminConfigClient({
  initialTitle,
  initialIcp,
  initialIcpUrl,
  initialPoliceIcon,
  initialPoliceHtml,
  initialFavicon,
  initialSensitiveEnabled,
  initialCustomWords,
  initialRegistrationEnabled,
  initialInviteDefaultQuota,
  currentTheme,
  currentMode,
}: AdminConfigClientProps) {
  const t = useTranslations("admin");
  const tm = useTranslations("themeMode");
  const locale = useLocale();
  const router = useRouter();

  // Editable text/toggle config (saved together via the bottom bar).
  const [baseline, setBaseline] = useState({
    title: initialTitle,
    icp: initialIcp,
    icpUrl: initialIcpUrl,
    policeIcon: initialPoliceIcon,
    policeHtml: initialPoliceHtml,
    enabled: initialSensitiveEnabled,
    customList: initialCustomWords,
    registrationEnabled: initialRegistrationEnabled,
    inviteQuota: initialInviteDefaultQuota,
  });
  const [draft, setDraft] = useState(baseline);
  const { title, icp, icpUrl, policeIcon, policeHtml, enabled, customList, registrationEnabled, inviteQuota } = draft;
  const isDirty =
    title !== baseline.title ||
    icp !== baseline.icp ||
    icpUrl !== baseline.icpUrl ||
    policeIcon !== baseline.policeIcon ||
    policeHtml !== baseline.policeHtml ||
    enabled !== baseline.enabled ||
    customList.join("\n") !== baseline.customList.join("\n") ||
    registrationEnabled !== baseline.registrationEnabled ||
    inviteQuota !== baseline.inviteQuota;

  const policeIconInputRef = useRef<HTMLInputElement>(null);
  const [wordInput, setWordInput] = useState("");

  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState<"success" | "error">("success");

  // Theme / mode apply instantly (matches the rest of the app).
  const [theme, setTheme] = useState<ThemeId>(currentTheme);
  const [mode, setMode] = useState<ThemeMode>(currentMode);
  // Last values the server accepted (the rollback target) and a per-picker
  // request counter: with quick successive clicks only the latest request may
  // move the picker, so it never lands on an unsaved intermediate pick.
  const savedTheme = useRef<ThemeId>(currentTheme);
  const savedMode = useRef<ThemeMode>(currentMode);
  const themeSeq = useRef(0);
  const modeSeq = useRef(0);

  const edit = (changes: Partial<typeof draft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setMsg("");
  };

  const addWord = () => {
    const w = wordInput.trim();
    if (!w) return;
    if (!customList.includes(w)) edit({ customList: [...customList, w] });
    setWordInput("");
  };

  const removeWord = (w: string) => edit({ customList: customList.filter((x) => x !== w) });

  const handlePoliceIconChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > 512 * 1024) {
      setMsg(t("faviconFileTooLarge"));
      setMsgType("error");
      return;
    }
    setMsg("");

    const reader = new FileReader();
    reader.onload = () => edit({ policeIcon: reader.result as string });
    reader.readAsDataURL(file);
  };

  // Optimistic: the picker moves at once and snaps back if the save fails.
  const handleThemeChange = async (id: ThemeId) => {
    const seq = ++themeSeq.current;
    setTheme(id);
    const res = await setSiteTheme(id)
      .catch(() => ({ success: false as const, error: t("operationFailed") }));
    if (res.success) savedTheme.current = id;
    if (seq !== themeSeq.current) return; // a newer pick owns the picker now
    if (!res.success) {
      setTheme(savedTheme.current);
      setMsg(res.error);
      setMsgType("error");
      return;
    }
    if (msgType === "error") setMsg("");
    router.refresh();
  };

  const handleModeChange = async (m: ThemeMode) => {
    const seq = ++modeSeq.current;
    setMode(m);
    const res = await setSiteThemeMode(m)
      .catch(() => ({ success: false as const, error: t("operationFailed") }));
    if (res.success) savedMode.current = m;
    if (seq !== modeSeq.current) return; // a newer pick owns the picker now
    if (!res.success) {
      setMode(savedMode.current);
      setMsg(res.error);
      setMsgType("error");
      return;
    }
    if (msgType === "error") setMsg("");
    router.refresh();
  };

  // `msg` is shared with the theme / mode pickers and the police-icon check,
  // so the result is written there rather than read from the hook.
  const save = useAsyncAction(async () => {
    // Clamp the default invite quota to a sane 0–99 integer before saving.
    const quotaNum = Math.min(99, Math.max(0, Math.floor(Number(inviteQuota)) || 0));
    const saved = {
      ...draft,
      title: title.trim(),
      icp: icp.trim(),
      icpUrl: icpUrl.trim(),
      policeHtml: policeHtml.trim(),
      inviteQuota: String(quotaNum),
    };
    await updateSystemConfigBatch({
      site_title: saved.title,
      site_icp: saved.icp,
      site_icp_url: saved.icpUrl,
      site_police_icon: policeIcon,
      site_police_html: saved.policeHtml,
      sensitive_words: customList.join("\n"),
      sensitive_words_enabled: enabled ? "1" : "0",
      invite_registration_enabled: registrationEnabled ? "1" : "0",
      invite_default_quota: saved.inviteQuota,
    });
    setBaseline(saved);
    // Apply normalization only to fields that haven't changed during the request.
    setDraft((current) => ({
      ...current,
      title: current.title === title ? saved.title : current.title,
      icp: current.icp === icp ? saved.icp : current.icp,
      icpUrl: current.icpUrl === icpUrl ? saved.icpUrl : current.icpUrl,
      policeHtml: current.policeHtml === policeHtml ? saved.policeHtml : current.policeHtml,
      inviteQuota: current.inviteQuota === inviteQuota ? saved.inviteQuota : current.inviteQuota,
    }));
    router.refresh();
  }, {
    fallbackError: t("saveFailed"),
    onSuccess: () => {
      setMsg(t("saveSuccess"));
      setMsgType("success");
    },
    onError: (error) => {
      setMsg(error);
      setMsgType("error");
    },
  });
  const saving = save.pending;

  const handleSave = () => {
    setMsg("");
    void save.run();
  };

  const handleReset = () => {
    setDraft(baseline);
    setWordInput("");
    setMsg("");
  };

  const inputCls =
    "w-full px-4 py-3 bg-input-bg border border-input-border rounded-theme text-base sm:text-sm min-h-[44px] text-text placeholder-text-dim outline-none focus:ring-1 focus:ring-primary focus:border-primary transition";

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-text font-theme-display">{t("systemConfig")}</h1>
        <p className="text-sm text-text-muted mt-1">{t("systemConfigSubtitle")}</p>
      </div>

      {/* Row: site info + favicon */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-surface theme-border rounded-theme border border-border shadow-lg p-5 sm:p-6 flex flex-col gap-5">
          <h3 className="font-bold text-text font-theme-display">{t("siteInfoTitle")}</h3>

          <div className="flex flex-col gap-2">
            <label className="text-xs text-text-muted">{t("siteTitleLabel")}</label>
            <input
              type="text"
              value={title}
              onChange={(e) => edit({ title: e.target.value })}
              placeholder={t("siteTitlePlaceholder")}
              className={inputCls}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-xs text-text-muted">{t("icpLabel")}</label>
            <input
              type="text"
              value={icp}
              onChange={(e) => edit({ icp: e.target.value })}
              placeholder={t("icpPlaceholder")}
              className={inputCls}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label className="text-xs text-text-muted">{t("icpUrlLabel")}</label>
              <span className="text-[10px] text-text-dim">{t("icpUrlHint")}</span>
            </div>
            <input
              type="text"
              value={icpUrl}
              onChange={(e) => edit({ icpUrl: e.target.value })}
              placeholder="https://beian.miit.gov.cn/"
              className={`${inputCls} font-theme-mono`}
            />
          </div>
        </section>

        <AdminFaviconConfig initialFavicon={initialFavicon} />
      </div>

      {/* Public security (公安) filing */}
      <section className="bg-surface theme-border rounded-theme border border-border shadow-lg p-5 sm:p-6 flex flex-col gap-5">
        <div>
          <h3 className="font-bold text-text font-theme-display">{t("policeTitle")}</h3>
          <p className="text-xs text-text-muted mt-1">{t("policeDesc")}</p>
        </div>

        <div className="flex flex-col gap-2">
          <label className="text-xs text-text-muted">{t("policeIconLabel")}</label>
          <div className="flex flex-wrap items-center gap-4">
            <div className="w-12 h-12 rounded-theme border border-border bg-surface-alt flex items-center justify-center overflow-hidden shrink-0">
              {policeIcon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={policeIcon} alt="police filing icon preview" className="w-8 h-8 object-contain" />
              ) : (
                <ImageIcon className="w-5 h-5 text-text-dim" />
              )}
            </div>
            <input
              ref={policeIconInputRef}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/svg+xml"
              onChange={handlePoliceIconChange}
              className="hidden"
            />
            <button
              onClick={() => policeIconInputRef.current?.click()}
              className="inline-flex items-center gap-2 border border-border bg-surface-alt hover:bg-surface text-text font-medium px-4 py-2.5 rounded-theme text-sm transition cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {t("policeIconUpload")}
            </button>
            {policeIcon && (
              <button
                onClick={() => edit({ policeIcon: "" })}
                className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-danger transition"
              >
                <X className="w-3.5 h-3.5" />
                {t("policeIconRemove")}
              </button>
            )}
          </div>
          <p className="text-xs text-text-dim">{t("policeIconHint")}</p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="text-xs text-text-muted">{t("policeHtmlLabel")}</label>
            <span className="text-[10px] text-text-dim">{t("policeHtmlHint")}</span>
          </div>
          <textarea
            value={policeHtml}
            onChange={(e) => edit({ policeHtml: e.target.value })}
            placeholder={t("policeHtmlPlaceholder")}
            rows={4}
            className={`${inputCls} font-theme-mono resize-y`}
          />
        </div>
      </section>

      {/* Default theme */}
      <section className="bg-surface theme-border rounded-theme border border-border shadow-lg p-5 sm:p-6 flex flex-col gap-5">
        <div>
          <h3 className="font-bold text-text font-theme-display">{t("defaultThemeTitle")}</h3>
          <p className="text-xs text-text-muted mt-1">{t("defaultThemeDesc")}</p>
        </div>

        <div className="flex flex-col gap-3">
          <label className="text-xs text-text-muted">{t("themeLabel")}</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {THEME_LIST.map((tmeta) => {
              const active = theme === tmeta.id;
              return (
                <button
                  key={tmeta.id}
                  onClick={() => handleThemeChange(tmeta.id)}
                  aria-pressed={active}
                  aria-label={getThemeName(tmeta.id, locale)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-theme border text-left transition active:scale-[0.98] cursor-pointer ${
                    active
                      ? "border-primary/60 bg-primary/10 shadow-[var(--theme-glow)]"
                      : "border-border bg-surface-alt hover:bg-surface"
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-full border-[3px] shrink-0"
                    style={{ backgroundColor: tmeta.swatch.bg, borderColor: tmeta.swatch.border }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-medium truncate ${active ? "text-primary" : "text-text"}`}>
                      {getThemeName(tmeta.id, locale)}
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-[11px] text-text-dim">
                      {getThemeDesc(tmeta.id, locale)}
                    </span>
                  </span>
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      active ? "border-primary" : "border-text-dim"
                    }`}
                  >
                    {active && <span className="w-2 h-2 rounded-full bg-primary" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <label className="text-xs text-text-muted">{t("colorModeLabel")}</label>
          <div className="grid grid-cols-3 gap-3 max-w-md">
            {THEME_MODES.map((m) => {
              const Icon = MODE_ICONS[m];
              const active = mode === m;
              return (
                <button
                  key={m}
                  onClick={() => handleModeChange(m)}
                  aria-pressed={active}
                  className={`flex flex-col items-center justify-center gap-2 px-2 sm:px-4 py-4 rounded-theme border transition min-h-[72px] active:scale-[0.98] cursor-pointer ${
                    active
                      ? "border-primary/60 bg-primary/10 text-primary shadow-[var(--theme-glow)]"
                      : "border-border bg-surface-alt text-text-muted hover:bg-surface hover:text-text"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-xs font-medium">{tm(m)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Registration & invites */}
      <section className="bg-surface theme-border rounded-theme border border-border shadow-lg p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-primary/10 text-primary rounded-theme shrink-0">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-text font-theme-display">{t("inviteRegTitle")}</h3>
              <p className="text-xs text-text-muted mt-0.5">{t("inviteRegDesc")}</p>
            </div>
          </div>
          <button
            role="switch"
            aria-checked={registrationEnabled}
            aria-label={t("inviteRegTitle")}
            onClick={() => edit({ registrationEnabled: !registrationEnabled })}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
              registrationEnabled ? "bg-primary shadow-[var(--theme-glow)]" : "bg-surface-alt border border-border"
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-surface shadow transition-transform ${
                registrationEnabled ? "translate-x-5" : ""
              }`}
            />
          </button>
        </div>

        <div className="flex flex-col gap-2 max-w-xs">
          <div className="flex items-center justify-between">
            <label className="text-xs text-text-muted">{t("inviteDefaultQuotaLabel")}</label>
            <span className="text-[10px] text-text-dim">{t("inviteDefaultQuotaHint")}</span>
          </div>
          <input
            type="number"
            min={0}
            max={99}
            step={1}
            value={inviteQuota}
            onChange={(e) => edit({ inviteQuota: e.target.value })}
            className={`${inputCls} font-theme-mono tabular-nums`}
          />
        </div>
      </section>

      {/* Sensitive words */}
      <section className="bg-surface theme-border rounded-theme border border-border shadow-lg p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-danger/10 text-danger rounded-theme shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-text font-theme-display">{t("sensitiveFilterTitle")}</h3>
              <p className="text-xs text-text-muted mt-0.5">{t("sensitiveFilterDesc")}</p>
            </div>
          </div>
          <button
            role="switch"
            aria-checked={enabled}
            aria-label={t("sensitiveFilterTitle")}
            onClick={() => edit({ enabled: !enabled })}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
              enabled ? "bg-primary shadow-[var(--theme-glow)]" : "bg-surface-alt border border-border"
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-surface shadow transition-transform ${
                enabled ? "translate-x-5" : ""
              }`}
            />
          </button>
        </div>

        {/* Add custom word */}
        <div className="flex gap-3">
          <input
            type="text"
            value={wordInput}
            onChange={(e) => setWordInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addWord();
              }
            }}
            placeholder={t("sensitiveAddPlaceholder")}
            className={`${inputCls} min-w-0 flex-1`}
          />
          <button
            onClick={addWord}
            className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary-hover text-primary-foreground font-medium px-5 rounded-theme text-sm transition shrink-0"
          >
            {t("btnAdd")}
          </button>
        </div>

        {/* Custom words chips */}
        {customList.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {customList.map((w) => (
              <span
                key={w}
                className="inline-flex items-center gap-1.5 text-xs bg-surface-alt border border-border text-text px-2.5 py-1.5 rounded-theme"
              >
                {w}
                <button onClick={() => removeWord(w)} className="text-text-dim hover:text-danger transition">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <span className="text-xs text-text-dim ml-1 tabular-nums">{t("sensitiveCount", { count: customList.length })}</span>
          </div>
        )}

        {/* System default groups (type summary, words hidden) */}
        <div className="flex flex-col gap-2.5 border-t border-border pt-4">
          <div className="flex items-center gap-1.5 text-xs text-text-muted">
            <Globe className="w-3.5 h-3.5 text-text-dim" />
            {t("systemGroupsLabel")}
          </div>
          <div className="flex flex-wrap gap-2">
            {DEFAULT_SENSITIVE_WORD_GROUPS.map((g) => (
              <span
                key={g.key}
                className="inline-flex items-center gap-1.5 text-xs bg-danger/5 border border-danger/20 text-danger/70 px-2.5 py-1.5 rounded-theme"
              >
                {t(`swGroup_${g.key}`)}
                <span className="text-[10px] text-text-dim font-theme-mono tabular-nums">{g.words.length}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Footer save bar */}
      <div
        className={`sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-theme border transition-[border-color,box-shadow,background-color] backdrop-blur-md ${
          isDirty ? "bg-surface/95 border-primary/50 shadow-xl" : "bg-surface/85 border-border shadow-md"
        }`}
      >
        <div role="status" className="text-xs empty:hidden">
          {msg && (msgType === "error" || !isDirty) ? (
            <span className={`font-semibold ${msgType === "success" ? "text-success" : "text-danger"}`}>
              {msg}
            </span>
          ) : isDirty && (
            <span className="flex items-center gap-2 text-text-muted">
              <span className="w-2 h-2 rounded-full bg-warning motion-safe:animate-pulse" />
              {t("unsavedChanges")}
            </span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={handleReset}
            disabled={saving}
            title={t("discardChanges")}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] text-sm text-text-muted hover:text-text hover:bg-surface-alt rounded-theme font-medium px-2 sm:px-4 py-2 transition active:scale-[0.97] cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            {t("resetBtn")}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] bg-primary hover:bg-primary-hover text-primary-foreground font-bold px-3 sm:px-5 py-2.5 rounded-theme text-sm shadow-[var(--theme-glow)] transition active:scale-[0.97] cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4 shrink-0" />
            {saving ? t("saving") : t("saveConfig")}
          </button>
        </div>
      </div>
    </div>
  );
}
