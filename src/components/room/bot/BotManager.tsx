"use client";

import { useState, useEffect, useCallback } from "react";
import { createBotAction, getRoomBotsAction, updateBotAction, triggerBotAction } from "@/app/actions/bot";
import { getImageProviders } from "@/app/actions/image-providers";
import { getMyProviders } from "@/app/actions/ai-providers";
import { getBotPresetsAction } from "@/app/actions/bot-presets";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PRESET_AVATAR_COLORS, getContrastColor, getRandomColorForUser } from "@/lib/ui/avatar-colors";
import { OverlayShell } from "@/components/shared/OverlayShell";
import { Notice } from "@/components/shared/Notice";
import { Icons } from "@/components/shared/icons";
import { BadgeDropdown, type BadgeDropdownItem } from "@/components/shared/BadgeDropdown";
import { SlidersHorizontal, AtSign, MousePointerClick, Sparkles } from "lucide-react";
import { BUILTIN_BOT_PRESETS } from "@/lib/ai/bot-preset-defaults";
import type { RoomBotSummary } from "@/lib/ai/bot-status";

const EMPTY_BOT_CONFIG: NonNullable<RoomBotSummary["config"]> = {};

interface BotManagerProps {
  roomId: number;
  isHost: boolean;
  onClose: () => void;
  aiEnabled: boolean;
  validProviderIds: number[];
}

export function BotManager({ roomId, isHost, onClose, aiEnabled, validProviderIds }: BotManagerProps) {
  const t = useTranslations("bots");
  const tCommon = useTranslations("common");
  const tp = useTranslations("adminProviders");
  const tChar = useTranslations("character");
  const tRoom = useTranslations("room");

  const [bots, setBots] = useState<RoomBotSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  // Create form
  const [botName, setBotName] = useState("");
  const [botNickname, setBotNickname] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [model, setModel] = useState("");
  const [activation, setActivation] = useState("@mention");
  const [enableTools, setEnableTools] = useState<string[]>(["roll_dice", "respond_check"]);
  const [editingBot, setEditingBot] = useState<RoomBotSummary | null>(null);
  const [botColor, setBotColor] = useState<string>("#f43f5e");
  const [providers, setProviders] = useState<{ id: number; name: string; model: string; isShared: boolean }[]>([]);
  const [imageProviders, setImageProviders] = useState<{ id: number; name: string }[]>([]);
  const [imageProviderId, setImageProviderId] = useState<number | null>(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [providerId, setProviderId] = useState<number | null>(null);

  useEffect(() => {
    if (isHost) getImageProviders(roomId).then(setImageProviders).catch(() => setImageLoadError(true));
  }, [roomId, isHost]);

  // Preset State
  const [presets, setPresets] = useState<{ id: number; name: string; defaultNickname: string; systemPrompt: string; allowEditPrompt: boolean }[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<number | string>("");
  const [allowEditPrompt, setAllowEditPrompt] = useState(true);

  // Create/update in flight — disables the form's buttons (and the edit
  // pencils, so the form can't be switched to another bot mid-request).
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [triggerError, setTriggerError] = useState<string | null>(null);
  // Bot whose manual trigger is in flight — the action bypasses the agent
  // cooldown, so a double click would start two generations.
  const [triggeringId, setTriggeringId] = useState<number | null>(null);

  useEffect(() => {
    getMyProviders().then(list => {
      setProviders(list);
      if (list.length > 0) {
        setProviderId(list[0].id);
        setModel(list[0].model || "gpt-4o");
      } else {
        setModel("gpt-4o-mini");
      }
    }).catch(() => setModel("gpt-4o-mini"));
  }, []);

  useEffect(() => {
    getBotPresetsAction().then(setPresets).catch(console.error);
  }, []);

  const loadBots = useCallback(async () => {
    try {
      const data = await getRoomBotsAction(roomId);
      setBots(data);
    } catch { /* */ }
    setLoading(false);
  }, [roomId]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadBots(); }, [loadBots]);

  const handlePresetChange = (presetIdVal: string) => {
    setSelectedPresetId(presetIdVal);
    if (!presetIdVal) {
      setAllowEditPrompt(true);
      return;
    }
    // Built-in presets carry a role-appropriate tool set; DB presets only
    // cover name/nickname/prompt and leave the tool toggles untouched.
    const builtin = BUILTIN_BOT_PRESETS.find(p => p.id === presetIdVal);
    if (builtin) {
      setBotName(builtin.name);
      setBotNickname(builtin.defaultNickname);
      setSystemPrompt(builtin.systemPrompt);
      setAllowEditPrompt(builtin.allowEditPrompt);
      setEnableTools([...builtin.enableTools]);
      return;
    }
    const preset = presets.find(p => p.id === parseInt(presetIdVal));
    if (preset) {
      setBotName(preset.name);
      setBotNickname(preset.defaultNickname);
      setSystemPrompt(preset.systemPrompt);
      setAllowEditPrompt(preset.allowEditPrompt);
    }
  };

  const resetForm = () => {
    setImageProviderId(null);
    setBotName("");
    setBotNickname("");
    setSystemPrompt("");
    setSelectedPresetId("");
    setAllowEditPrompt(true);
    setBotColor("#f43f5e");
  };

  const handleCreate = async () => {
    if (!botName || !botNickname || submitting) return;
    setSubmitting(true);
    setFormError(null);
    const parsedPresetId = typeof selectedPresetId === "string" && /^\d+$/.test(selectedPresetId)
      ? Number(selectedPresetId)
      : typeof selectedPresetId === "number" ? selectedPresetId : undefined;
    const res = await createBotAction(roomId, {
      name: botName,
      nickname: botNickname,
      systemPrompt: systemPrompt.trim() || t("defaultSystemPrompt"),
      model,
      activation,
      enableTools,
      providerId: providerId ?? undefined,
      imageProviderId: imageProviderId ?? undefined,
      avatarColor: botColor,
      presetId: parsedPresetId,
    }).catch(() => ({ success: false as const, error: tCommon("error") }));
    setSubmitting(false);
    if (!res.success) {
      setFormError(res.error);
      return;
    }
    resetForm();
    router.refresh();
    loadBots();
  };

  const handleUpdate = async () => {
    if (!editingBot || !botName || !botNickname || submitting) return;
    setSubmitting(true);
    setFormError(null);
    const res = await updateBotAction(roomId, editingBot.id, {
      name: botName,
      nickname: botNickname,
      systemPrompt: systemPrompt.trim() || t("defaultSystemPrompt"),
      model,
      activation,
      enableTools,
      providerId: providerId ?? undefined,
      imageProviderId: imageProviderId ?? undefined,
      avatarColor: botColor,
    }).catch(() => ({ success: false as const, error: tCommon("error") }));
    setSubmitting(false);
    if (!res.success) {
      setFormError(res.error);
      return;
    }
    setEditingBot(null);
    resetForm();
    router.refresh();
    loadBots();
  };

  const handleTrigger = async (botId: number) => {
    if (triggeringId !== null) return;
    setTriggeringId(botId);
    setTriggerError(null);
    const res = await triggerBotAction(roomId, botId)
      .catch(() => ({ success: false as const, error: tCommon("error") }));
    setTriggeringId(null);
    if (!res.success) {
      setTriggerError(res.error);
      return;
    }
    router.refresh();
  };

  const startEdit = (bot: RoomBotSummary) => {
    const cfg = bot.config ?? EMPTY_BOT_CONFIG;
    setFormError(null);
    setEditingBot(bot);
    setImageProviderId(cfg.imageProviderId ?? null);
    setBotName(bot.name ?? bot.nickname);
    setBotNickname(bot.nickname || "");
    setSystemPrompt(cfg.systemPrompt || "");
    setModel(cfg.model || "gpt-4o-mini");
    setActivation(cfg.activation || "@mention");
    setEnableTools(cfg.enableTools || ["roll_dice", "respond_check"]);
    // Restore the saved provider only if it still exists in the available list.
    // A stale id (e.g. the shared provider was deleted/recreated by an admin) would
    // leave the <select> showing the first option while state keeps the dead id —
    // a Save would then re-persist the broken provider. Fall back to the first
    // available provider so state matches what the dropdown actually displays.
    const savedProvider = cfg.providerId
      ? providers.find(p => p.id === cfg.providerId)
      : undefined;
    if (savedProvider) {
      setProviderId(savedProvider.id);
    } else if (providers.length > 0) {
      setProviderId(providers[0].id);
      setModel(providers[0].model || "gpt-4o");
    }
    setBotColor(bot.avatarColor || getRandomColorForUser(bot.id));
    setSelectedPresetId("");
    setAllowEditPrompt(cfg.allowEditPrompt ?? true);
  };

  const cancelEdit = () => {
    setFormError(null);
    setEditingBot(null);
    resetForm();
  };

  const fieldCls = "w-full px-3.5 py-3 border border-input-border bg-input-bg rounded-theme text-text text-sm outline-none transition focus:ring-[3px] focus:ring-primary/[0.18] focus:border-primary placeholder:text-text-dim";
  const labelCls = "text-sm text-text-muted mb-1.5 block";

  const TOOLS = [
    { key: "roll_dice", label: "toolRollDice" },
    { key: "respond_check", label: "toolRespondCheck" },
    { key: "roll_skill_check", label: "toolRollSkillCheck" },
    { key: "list_members", label: "toolListMembers" },
    { key: "give_item", label: "toolGiveItem" },
    { key: "reveal_clue", label: "toolRevealClue" },
    { key: "send_image", label: "toolSendImage" },
    { key: "imageGen", label: "toolImageGen" },
    { key: "inspect_item", label: "toolInspectItem" },
    { key: "my_inventory", label: "toolMyInventory" },
    { key: "my_clues", label: "toolMyClues" },
    { key: "my_character", label: "toolMyCharacter" },
    { key: "search_history", label: "toolSearchHistory" },
    { key: "set_character_card", label: "toolSetCharacterCard" },
  ] as const;

  return (
    <OverlayShell
      onClose={onClose}
      rootClassName="p-4"
      panelClassName="bg-surface theme-border rounded-theme shadow-2xl w-full max-w-lg max-h-[88dvh] flex flex-col overflow-hidden"
    >
      {(close) => (
        <>
        <div className="flex shrink-0 justify-between items-center gap-3 p-4 sm:p-6 border-b border-border">
          <h3 className="font-bold text-xl text-text font-theme-display">{t("title")}</h3>
          <button onClick={close} aria-label={tCommon("close")}
            className="p-1 rounded-theme text-text-muted hover:text-text hover:bg-surface-alt transition cursor-pointer">
            <Icons.X className="w-5 h-5" />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
        {loading ? (
          <div className="text-center text-text-muted py-8">{t("loading")}</div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* Existing bots */}
            {bots.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <h4 className="text-sm text-text-muted">{t("createdBots")}</h4>
                {triggerError && (
                  <Notice variant="error" onDismiss={() => setTriggerError(null)} dismissLabel={tCommon("close")}>
                    {triggerError}
                  </Notice>
                )}
                {bots.map(bot => {
                  const isBotDisabled = !aiEnabled;
                  const botProviderId = bot.providerId;
                  const isProviderError = !botProviderId || !validProviderIds.includes(botProviderId);
                  const color = bot.avatarColor || getRandomColorForUser(bot.id);
                  const initial = (bot.name || bot.nickname || "?").trim().charAt(0) || "?";
                  const activationLabel = bot.activation === "manual" ? t("activationManual") : t("activationMention");

                  return (
                    <div key={bot.id} className="bg-surface-alt/40 rounded-theme p-3 border border-border flex items-center gap-3">
                      <div className="w-11 h-11 rounded-theme flex items-center justify-center text-lg font-bold shrink-0 shadow-sm font-theme-display"
                        style={{ backgroundColor: color, color: getContrastColor(color) }}>
                        {initial}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center flex-wrap gap-2">
                          <span className="text-[15px] font-bold text-text truncate">{bot.nickname}</span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-ai border border-ai/40 bg-ai/10 rounded px-1.5 py-0.5 leading-none select-none">
                            <Icons.Lock className="w-3 h-3" /> BOT
                          </span>
                          {isBotDisabled && (
                            <span className="text-[10px] font-bold text-danger border border-danger/40 bg-danger/10 rounded px-1.5 py-0.5 leading-none select-none">
                              {tRoom("tagDisabled")}
                            </span>
                          )}
                          {!isBotDisabled && isProviderError && (
                            <span className="text-[10px] font-bold rounded px-1.5 py-0.5 leading-none select-none border text-warning border-warning/40 bg-warning/10">
                              {tRoom("tagProviderError")}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-text-muted truncate mt-0.5 font-theme-mono">
                          @{bot.nickname} · {bot.config?.model || "gpt-4o-mini"} · {activationLabel}
                        </div>
                      </div>
                      {isHost && (
                        <button onClick={() => handleTrigger(bot.id)} disabled={triggeringId !== null}
                          title={t("triggerManual")} aria-label={t("triggerManual")}
                          className="flex items-center justify-center w-9 h-9 rounded-theme bg-accent/10 text-accent hover:bg-accent/20 transition cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed">
                          <Icons.Zap className="w-4 h-4" />
                        </button>
                      )}
                      <button onClick={() => startEdit(bot)} disabled={submitting} title={t("edit")} aria-label={t("edit")}
                        className="flex items-center justify-center w-9 h-9 rounded-theme text-text-muted hover:text-primary hover:bg-surface-alt transition cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed">
                        <Icons.Pencil className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Create / Edit form */}
            {isHost && (
              <div className="bg-surface-alt/30 rounded-theme p-5 border border-ai/30 flex flex-col gap-4">
                <h4 className="font-bold text-ai text-base font-theme-display">{editingBot ? t("editBot") : t("createBot")}</h4>

                <div>
                  <label className={labelCls}>{t("presetSelect")}</label>
                  <BadgeDropdown
                    value={String(selectedPresetId)}
                    onChange={handlePresetChange}
                    headerText={t("presetHeader")}
                    tone="primary"
                    items={[
                      { id: "", label: t("manualPreset"), badge: { Icon: SlidersHorizontal } },
                      ...BUILTIN_BOT_PRESETS.map((p): BadgeDropdownItem => ({
                        id: p.id,
                        label: p.name,
                        badge: { Icon: Sparkles },
                      })),
                      ...presets.map((p): BadgeDropdownItem => ({
                        id: String(p.id),
                        label: p.name,
                        badge: { letters: p.name.slice(0, 2).toUpperCase() },
                      })),
                    ]}
                  />
                </div>

                {/* Name + nickname */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>{t("name")}</label>
                    <input value={botName} onChange={e => setBotName(e.target.value)} placeholder={t("namePlaceholder")} className={fieldCls} />
                  </div>
                  <div>
                    <label className={labelCls}>{t("nickname")}</label>
                    <input value={botNickname} onChange={e => setBotNickname(e.target.value)} placeholder={t("nicknamePlaceholder")} className={`${fieldCls} font-theme-mono`} />
                  </div>
                </div>

                {/* Avatar color */}
                <div>
                  <label className={labelCls}>{tChar("avatarColor")}</label>
                  <div className="flex flex-wrap gap-2 items-center">
                    {PRESET_AVATAR_COLORS.map(preset => {
                      const sel = botColor.toLowerCase() === preset.hex.toLowerCase();
                      return (
                        <button key={preset.hex} type="button" onClick={() => setBotColor(preset.hex)} title={preset.name}
                          className={`w-9 h-9 rounded-theme transition cursor-pointer relative ${sel ? "ring-2 ring-offset-2 ring-offset-surface ring-text" : "hover:scale-105"}`}
                          style={{ backgroundColor: preset.hex }}>
                          {sel && (
                            <span className="absolute inset-0 flex items-center justify-center" style={{ color: preset.text }}>
                              <Icons.Check className="w-4 h-4" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <div className="flex items-center gap-1.5 ml-1">
                      <input type="color" aria-label={t("colorPickerLabel")} value={botColor.startsWith("#") && botColor.length === 7 ? botColor : "#6366f1"}
                        onChange={e => setBotColor(e.target.value)}
                        className="w-9 h-9 border-0 p-0 rounded-theme cursor-pointer bg-transparent outline-none overflow-hidden" />
                      <input type="text" aria-label={t("colorHexLabel")} value={botColor} onChange={e => { if (e.target.value.length <= 7) setBotColor(e.target.value); }}
                        placeholder="#HEX" className="w-20 px-2 py-1.5 border border-input-border bg-input-bg rounded-theme text-xs text-text font-theme-mono outline-none" />
                    </div>
                  </div>
                </div>

                {/* System prompt */}
                <div>
                  <label className={labelCls}>{t("prompt")}</label>
                  <textarea value={systemPrompt} onChange={e => setSystemPrompt(e.target.value)} placeholder={t("promptPlaceholder")} rows={4}
                    disabled={!allowEditPrompt}
                    className={`${fieldCls} resize-none leading-relaxed ${!allowEditPrompt ? "opacity-60 cursor-not-allowed" : ""}`} />
                </div>

                {/* AI provider */}
                {providers.length > 0 && (
                  <div>
                    <label className={labelCls}>AI Provider</label>
                    <BadgeDropdown
                      value={String(providerId ?? "")}
                      onChange={id => {
                        const pid = parseInt(id); setProviderId(pid);
                        const p = providers.find(x => x.id === pid); if (p) setModel(p.model || "gpt-4o");
                      }}
                      headerText={t("providerHeader")}
                      tone="accent"
                      items={providers.map((p): BadgeDropdownItem => ({
                        id: String(p.id),
                        label: p.name,
                        description: `${p.model} · ${p.isShared ? tp("shared") : tp("private")}`,
                        descriptionMono: true,
                        badge: { letters: p.name.slice(0, 2).toUpperCase() },
                      }))}
                    />
                    {providerId && <p className="text-xs text-text-dim mt-1.5">{t("modelHint", { model })}</p>}
                  </div>
                )}

                {/* Trigger mode */}
                <div>
                  <label className={labelCls}>{t("activation")}</label>
                  <BadgeDropdown
                    value={activation}
                    onChange={setActivation}
                    headerText={t("activationHeader")}
                    tone="primary"
                    items={[
                      { id: "@mention", label: t("activationMention"), badge: { Icon: AtSign } },
                      { id: "manual", label: t("activationManual"), badge: { Icon: MousePointerClick } },
                    ]}
                  />
                </div>

                {/* Tools as toggle pills */}
                <div>
                  {enableTools.includes("imageGen") && <div className="mb-4">
                    <label className={labelCls} htmlFor="bot-image-provider">{t("imageProvider")}</label>
                    <BadgeDropdown
                      id="bot-image-provider"
                      className="min-w-0 max-w-full"
                      value={String(imageProviderId ?? "")}
                      onChange={id => setImageProviderId(id ? Number(id) : null)}
                      headerText={t("imageProvider")}
                      items={[
                        { id: "", label: t("chooseImageProvider"), badge: { Icon: Sparkles } },
                        ...(imageProviderId && !imageProviders.some(p => p.id === imageProviderId)
                          ? [{ id: String(imageProviderId), label: t("imageProviderMissing"), disabled: true, badge: { Icon: Sparkles } }] : []),
                        ...imageProviders.map(p => ({ id: String(p.id), label: p.name, badge: { Icon: Sparkles } })),
                      ]}
                    />
                    <p className="text-xs text-text-muted mt-1">{imageLoadError ? t("imageLoadFailed") : t("imageProviderHint")}</p>
                  </div>}
                  <label className={labelCls}>{t("tools")}</label>
                  <div className="flex flex-wrap gap-2">
                    {TOOLS.map(tool => {
                      const on = enableTools.includes(tool.key);
                      return (
                        <button key={tool.key} type="button" aria-pressed={on}
                          onClick={() => setEnableTools(on ? enableTools.filter(k => k !== tool.key) : [...enableTools, tool.key])}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                            on ? "border-primary/60 bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text hover:bg-surface-alt"
                          }`}>
                          {t(tool.label)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {formError && (
                  <Notice variant="error" onDismiss={() => setFormError(null)} dismissLabel={tCommon("close")}>
                    {formError}
                  </Notice>
                )}

                {/* Actions */}
                <div className="flex gap-3 pt-1">
                  {editingBot && (
                    <button onClick={cancelEdit} disabled={submitting}
                      className="flex-1 py-3 rounded-theme border border-border text-text-muted hover:text-text hover:bg-surface-alt font-bold text-sm cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed">
                      {tCommon("cancel")}
                    </button>
                  )}
                  <button onClick={editingBot ? handleUpdate : handleCreate} disabled={!botName || !botNickname || submitting}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-3 rounded-theme bg-gradient-to-b from-primary to-primary/85 text-primary-foreground font-bold text-sm transition hover:brightness-110 cursor-pointer disabled:opacity-40 disabled:shadow-none shadow-[var(--theme-glow)]">
                    {submitting && <Icons.Loader2 className="w-4 h-4 animate-spin" />}
                    {editingBot ? t("submitSave") : t("submitCreate")}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        </div>
        </>
      )}
    </OverlayShell>
  );
}
