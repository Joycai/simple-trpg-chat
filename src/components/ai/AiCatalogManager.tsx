'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Plus,
  Server,
  Cpu,
  Pencil,
  Trash2,
  PlugZap,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  Search,
  Share2,
  KeyRound,
  Settings2,
  X,
} from 'lucide-react';
import {
  getAiCatalog,
  deleteAiVendor,
  deleteAiModel,
  testAiModel,
  updateSharedModelAdmin,
} from '@/app/actions/ai-catalog';
import { useAsyncAction } from '@/lib/ui/useAsyncAction';
import { Notice } from '@/components/shared/Notice';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { parseProtocolConfig } from '@/lib/ai/protocol/config';
import { PROTOCOL_LABELS } from '@/lib/ai/vendor-config';
import { getVendor, shortHost, vendorLabel } from '@/lib/ai/provider-presets';
import { Action, Badge, Field, ModalLayout, Toggle } from './ConfigControls';
import { VendorEditor } from './VendorEditor';
import { ModelEditor } from './ModelEditor';

type Catalog = Awaited<ReturnType<typeof getAiCatalog>>;
type ModelRow = Catalog['models'][number];

function formatTokenCount(value?: number): string | null {
  if (!value || value <= 0) return null;
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${Number.isInteger(m) ? m : Number(m.toFixed(1))}M`;
  }
  if (value >= 1000) {
    const k = value / 1000;
    return `${Number.isInteger(k) ? k : Number(k.toFixed(1))}k`;
  }
  return String(value);
}

function SharedModelAdminDialog({
  model,
  onClose,
  onSaved,
}: {
  model: ModelRow;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations('aiCatalog');
  const c = useTranslations('common');
  const [shared, setShared] = useState(model.isShared);
  const [rates, setRates] = useState(
    [model.tokenRateInput ?? 0, model.tokenRateCached ?? 0, model.tokenRateOutput ?? 0].map(String),
  );
  const save = useAsyncAction(
    async (close: () => void) => {
      const result = await updateSharedModelAdmin(model.id, {
        isShared: shared,
        tokenRateInput: Number(rates[0]),
        tokenRateCached: Number(rates[1]),
        tokenRateOutput: Number(rates[2]),
      });
      if (result.success) {
        await onSaved();
        close();
      }
      return result;
    },
    { fallbackError: t('saveFailed'), keepPendingOnSuccess: true },
  );

  return (
    <ModalLayout
      title={model.name}
      eyebrow={model.model}
      icon={<Share2 className="h-5 w-5" />}
      closeLabel={c('close')}
      busy={save.pending}
      maxWidth="lg"
      onClose={onClose}
      error={save.error}
      footerActions={close => (
        <>
          <Action variant="ghost" onClick={close} disabled={save.pending}>
            {c('cancel')}
          </Action>
          <Action primary disabled={save.pending} onClick={() => void save.run(close)}>
            {t(save.pending ? 'saving' : 'save')}
          </Action>
        </>
      )}
    >
      <p className="text-xs leading-5 text-text-muted">{t('sharedAdminHint')}</p>
      <Toggle label={t('shared')} description={t('sharedDesc')} checked={shared} onChange={setShared} disabled={save.pending} />
      <div className="space-y-3 rounded-theme border border-border bg-surface-alt/40 p-4">
        <p className="text-xs leading-5 text-text-dim">{t('ratesHint')}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {(['rateInput', 'rateCached', 'rateOutput'] as const).map((key, i) => (
            <Field
              key={key}
              label={t(key)}
              mono
              inputMode="decimal"
              value={rates[i]}
              disabled={save.pending}
              onChange={e => setRates(rs => rs.map((r, j) => (i === j ? e.target.value : r)))}
            />
          ))}
        </div>
      </div>
    </ModalLayout>
  );
}

export function AiCatalogManager() {
  const t = useTranslations('aiCatalog');
  const locale = useLocale();
  const [catalog, setCatalog] = useState<Catalog>();
  const [loadError, setLoadError] = useState(false);
  const [editVendor, setEditVendor] = useState<number | 'new' | null>(null);
  const [editModel, setEditModel] = useState<{ vendorId: number; id?: number }>();
  const [editSharedModel, setEditSharedModel] = useState<ModelRow>();
  const [remove, setRemove] = useState<{ kind: 'vendor' | 'model'; id: number; name: string }>();
  const [testResult, setTestResult] = useState<{ id: number; ok: boolean; durationMs?: number; error?: string }>();
  const [testingModelId, setTestingModelId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedVendors, setCollapsedVendors] = useState<Set<number>>(() => new Set());

  const load = useCallback(async () => {
    try {
      setCatalog(await getAiCatalog());
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const deletion = useAsyncAction(
    async () => {
      if (!remove) return;
      const result = remove.kind === 'vendor' ? await deleteAiVendor(remove.id) : await deleteAiModel(remove.id);
      if (result.success) {
        setRemove(undefined);
        await load();
      }
      return result;
    },
    { fallbackError: t('saveFailed') },
  );

  const test = useAsyncAction(
    async (id: number) => {
      setTestResult(undefined);
      setTestingModelId(id);
      const started = performance.now();
      try {
        const result = await testAiModel(id);
        const durationMs = Math.round(performance.now() - started);
        setTestResult(result.success ? { id, ok: true, durationMs } : { id, ok: false, error: result.error });
        return result;
      } finally {
        setTestingModelId(current => (current === id ? null : current));
      }
    },
    {
      fallbackError: t('testFailed'),
      onError: () => {
        /* Displayed on the tested model row via testResult when returned; fallback below. */
      },
    },
  );

  const openRemove = (target: { kind: 'vendor' | 'model'; id: number; name: string }) => {
    deletion.clearError();
    setRemove(target);
  };

  const ownedModels = useMemo(() => catalog?.models.filter(m => m.isOwner) ?? [], [catalog]);
  const sharedModels = useMemo(() => catalog?.models.filter(m => !m.isOwner) ?? [], [catalog]);
  const showToolbar = (catalog?.vendors.length ?? 0) >= 2 || (catalog?.models.length ?? 0) >= 4;
  const trimmedQuery = searchQuery.trim().toLowerCase();

  const matchesModel = useCallback(
    (m: ModelRow, q: string) => {
      if (!q) return true;
      const cfg = parseProtocolConfig(m.protocolConfig);
      return (
        m.name.toLowerCase().includes(q) ||
        m.model.toLowerCase().includes(q) ||
        PROTOCOL_LABELS[cfg.protocol].toLowerCase().includes(q)
      );
    },
    [],
  );

  const visibleVendors = useMemo(() => {
    if (!catalog) return [];
    return catalog.vendors.flatMap(v => {
      const allModels = ownedModels.filter(m => m.vendorId === v.id);
      if (!trimmedQuery) return [{ vendor: v, models: allModels }];
      const preset = getVendor(v.platform);
      const vendorMatches =
        v.name.toLowerCase().includes(trimmedQuery) ||
        (preset ? vendorLabel(preset, locale).toLowerCase().includes(trimmedQuery) : false) ||
        v.routes.some(
          r =>
            PROTOCOL_LABELS[r.protocol].toLowerCase().includes(trimmedQuery) ||
            r.endpoint.toLowerCase().includes(trimmedQuery),
        );
      const filteredModels = allModels.filter(m => matchesModel(m, trimmedQuery));
      if (filteredModels.length > 0) return [{ vendor: v, models: filteredModels }];
      if (vendorMatches) return [{ vendor: v, models: allModels }];
      return [];
    });
  }, [catalog, ownedModels, trimmedQuery, locale, matchesModel]);

  const visibleSharedModels = useMemo(() => {
    if (!trimmedQuery) return sharedModels;
    return sharedModels.filter(m => matchesModel(m, trimmedQuery));
  }, [sharedModels, trimmedQuery, matchesModel]);

  const allCollapsed =
    visibleVendors.length > 0 && visibleVendors.every(({ vendor }) => collapsedVendors.has(vendor.id));

  const toggleVendorCollapsed = (id: number) => {
    setCollapsedVendors(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllCollapsed = () => {
    if (allCollapsed) {
      setCollapsedVendors(new Set());
    } else {
      setCollapsedVendors(new Set(visibleVendors.map(({ vendor }) => vendor.id)));
    }
  };

  const renderModelRow = (m: ModelRow) => {
    const config = parseProtocolConfig(m.protocolConfig);
    const contextLabel = formatTokenCount(config.contextWindow);
    const maxOutputLabel = formatTokenCount(config.maxOutputTokens);
    const isTestingThis = test.pending && testingModelId === m.id;
    const hasRates =
      m.isShared ||
      (m.tokenRateInput ?? 0) > 0 ||
      (m.tokenRateCached ?? 0) > 0 ||
      (m.tokenRateOutput ?? 0) > 0;
    const reasoningEffort = config.reasoning?.effort;
    const reasoningBudget = config.reasoning?.budgetTokens;
    const wireEffort = reasoningEffort ? config.capabilities?.effortMap?.[reasoningEffort] : undefined;

    return (
      <div key={m.id} className="border-t border-border px-4 py-3.5 transition-colors hover:bg-surface-alt/25">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-theme border border-border bg-ai/10 text-ai">
              <Cpu className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="break-words font-semibold text-text">{m.name}</p>
                {m.isShared && <Badge tone="accent">{t('sharedBadge')}</Badge>}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="break-all rounded-theme border border-border bg-surface-alt/70 px-1.5 py-0.5 text-xs font-theme-mono text-text-muted">
                  {m.model}
                </span>
                <Badge tone="ai">{PROTOCOL_LABELS[config.protocol]}</Badge>
                {reasoningEffort && (
                  <Badge tone="primary" mono>
                    {wireEffort !== undefined && wireEffort !== reasoningEffort
                      ? `${reasoningEffort} → ${wireEffort}`
                      : reasoningEffort}
                  </Badge>
                )}
                {!reasoningEffort && reasoningBudget !== undefined && (
                  <Badge tone="primary" mono>
                    budget {reasoningBudget}
                  </Badge>
                )}
                {!reasoningEffort && config.reasoning?.enabled === true && (
                  <Badge tone="primary">{t('reasoningEnabledBadge')}</Badge>
                )}
                {config.stream === true && <Badge tone="neutral">{t('streamShortOn')}</Badge>}
                {config.multimodalInput === true && <Badge tone="neutral">{t('multimodal')}</Badge>}
                {contextLabel && (
                  <Badge tone="neutral" mono>
                    {t('contextBadge', { value: contextLabel })}
                  </Badge>
                )}
                {maxOutputLabel && (
                  <Badge tone="neutral" mono>
                    {t('maxOutputBadge', { value: maxOutputLabel })}
                  </Badge>
                )}
                {hasRates && (
                  <Badge tone="neutral" mono>
                    {t('rateSummary', {
                      input: m.tokenRateInput ?? 0,
                      cached: m.tokenRateCached ?? 0,
                      output: m.tokenRateOutput ?? 0,
                    })}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {m.isOwner && m.vendorId ? (
            <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
              <Action size="sm" disabled={test.pending} onClick={() => void test.run(m.id)}>
                {isTestingThis ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {t(isTestingThis ? 'testing' : 'test')}
              </Action>
              <Action size="sm" onClick={() => setEditModel({ vendorId: m.vendorId!, id: m.id })}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                {t('edit')}
              </Action>
              <Action size="sm" variant="danger" onClick={() => openRemove({ kind: 'model', id: m.id, name: m.name })}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t('delete')}
              </Action>
            </div>
          ) : !m.isOwner && catalog?.admin ? (
            <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
              <Action size="sm" onClick={() => setEditSharedModel(m)}>
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t('manageShared')}
              </Action>
              <Action size="sm" variant="danger" onClick={() => openRemove({ kind: 'model', id: m.id, name: m.name })}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t('delete')}
              </Action>
            </div>
          ) : null}
        </div>

        {testResult?.id === m.id && (
          <div
            role={testResult.ok ? 'status' : 'alert'}
            className={`mt-2.5 flex items-center justify-between gap-2 rounded-theme border px-3 py-2 text-xs ${
              testResult.ok
                ? 'border-success/35 bg-success/10 text-success'
                : 'border-danger/35 bg-danger/10 text-danger'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="min-w-0 break-words text-text">
                {testResult.ok
                  ? testResult.durationMs !== undefined
                    ? t('testSuccessLatency', { ms: testResult.durationMs })
                    : t('testSuccess')
                  : testResult.error || t('testFailed')}
              </span>
            </span>
            <button
              type="button"
              aria-label={t('dismiss')}
              onClick={() => setTestResult(undefined)}
              className="shrink-0 rounded-theme p-0.5 text-text-muted transition hover:bg-surface-alt hover:text-text cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const selectedVendor = catalog?.vendors.find(v => v.id === editModel?.vendorId);

  return (
    <section className="min-w-0 space-y-4 rounded-theme border border-border bg-surface p-4 font-theme theme-border shadow-lg sm:p-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-theme border border-primary/25 bg-primary/10 text-primary">
            <Server className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-theme-display text-lg font-bold text-text">{t('title')}</h3>
            <p className="mt-0.5 text-sm text-text-muted">{t('intro')}</p>
          </div>
        </div>
        <Action primary onClick={() => setEditVendor('new')}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('addVendor')}
        </Action>
      </div>

      {loadError ? (
        <Notice variant="error">
          <span className="flex flex-wrap items-center gap-3">
            <span>{t('loadFailed')}</span>
            <Action size="sm" onClick={() => void load()}>
              {t('retry')}
            </Action>
          </span>
        </Notice>
      ) : !catalog ? (
        <div className="space-y-3 py-2" aria-busy="true">
          <p className="text-sm text-text-dim">{t('loading')}</p>
          <div className="h-20 animate-pulse rounded-theme border border-border bg-surface-alt/50" />
          <div className="h-20 animate-pulse rounded-theme border border-border bg-surface-alt/40" />
        </div>
      ) : (
        <>
          {/* Summary & Filter Toolbar */}
          {(catalog.vendors.length > 0 || sharedModels.length > 0) && (
            <div className="flex flex-col gap-2.5 rounded-theme border border-border/80 bg-surface-alt/35 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="neutral">{t('summaryVendors', { count: catalog.vendors.length })}</Badge>
                <Badge tone="ai">{t('summaryModels', { count: ownedModels.length })}</Badge>
                {sharedModels.length > 0 && (
                  <Badge tone="accent">{t('summaryShared', { count: sharedModels.length })}</Badge>
                )}
              </div>
              {showToolbar && (
                <div className="flex flex-wrap items-center gap-2">
                  <search className="relative min-w-0 flex-1 sm:w-64 sm:flex-initial">
                    <label htmlFor="ai-catalog-search" className="sr-only">
                      {t('searchLabel')}
                    </label>
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-dim"
                      aria-hidden="true"
                    />
                    <input
                      id="ai-catalog-search"
                      type="search"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder={t('searchPlaceholder')}
                      className="w-full min-w-0 appearance-none rounded-theme border border-input-border bg-input-bg py-1.5 pl-8 pr-7 text-xs text-text placeholder:text-text-dim outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        aria-label={t('clearSearch')}
                        onClick={() => setSearchQuery('')}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-theme p-0.5 text-text-dim hover:text-text cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </search>
                  {visibleVendors.length >= 2 && (
                    <Action size="sm" variant="ghost" onClick={toggleAllCollapsed}>
                      {t(allCollapsed ? 'expandAll' : 'collapseAll')}
                    </Action>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Empty state with quick-start guide */}
          {!catalog.vendors.length && (
            <div className="space-y-4 rounded-theme border border-dashed border-border bg-surface-alt/25 p-5">
              <p className="text-center text-sm text-text-muted">{t('empty')}</p>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  [t('emptyStep1Title'), t('emptyStep1Desc')],
                  [t('emptyStep2Title'), t('emptyStep2Desc')],
                  [t('emptyStep3Title'), t('emptyStep3Desc')],
                ].map(([title, desc]) => (
                  <div key={title} className="rounded-theme border border-border/80 bg-surface p-3">
                    <p className="text-xs font-semibold text-text">{title}</p>
                    <p className="mt-1 text-xs leading-5 text-text-dim">{desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* No search matches */}
          {catalog.vendors.length > 0 && trimmedQuery && visibleVendors.length === 0 && visibleSharedModels.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-theme border border-dashed border-border p-5 text-sm text-text-muted">
              <span>{t('noMatches', { query: searchQuery.trim() })}</span>
              <Action size="sm" onClick={() => setSearchQuery('')}>
                {t('clearSearch')}
              </Action>
            </div>
          )}

          {/* Vendor Cards */}
          {visibleVendors.map(({ vendor: v, models }) => {
            const preset = getVendor(v.platform);
            const presetName = preset ? vendorLabel(preset, locale) : v.platform;
            const collapsed = !trimmedQuery && collapsedVendors.has(v.id);
            const allNoAuth = v.routes.every(r => r.auth === 'none');
            const totalOwnedForVendor = ownedModels.filter(m => m.vendorId === v.id).length;

            return (
              <article key={v.id} className="overflow-hidden rounded-theme border border-border bg-surface">
                <div className="flex flex-col gap-3 bg-surface-alt/50 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-theme border border-accent/35 bg-accent/10 text-xs font-bold font-theme-mono text-accent">
                      {preset?.badgeLetters ?? 'AI'}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="break-words font-bold text-text">{v.name}</h4>
                        {presetName !== v.name && <Badge tone="neutral">{presetName}</Badge>}
                        {v.keyHint ? (
                          <Badge tone="success" mono>
                            <KeyRound className="h-3 w-3" aria-hidden="true" />
                            {t('keyConfigured', { hint: v.keyHint })}
                          </Badge>
                        ) : allNoAuth ? (
                          <Badge tone="neutral">{t('keyNone')}</Badge>
                        ) : (
                          <Badge tone="warning">{t('keyMissing')}</Badge>
                        )}
                        <Badge tone="neutral">{t('modelCount', { count: totalOwnedForVendor })}</Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {v.routes.map(r => (
                          <Badge key={r.protocol} tone="neutral" mono>
                            <span className="font-theme font-semibold text-text">{PROTOCOL_LABELS[r.protocol]}</span>
                            <span className="text-text-dim">·</span>
                            <span className="truncate max-w-[16rem]">{shortHost(r.endpoint)}</span>
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    <Action variant="accent" size="sm" onClick={() => setEditModel({ vendorId: v.id })}>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('addModel')}
                    </Action>
                    <Action size="sm" onClick={() => setEditVendor(v.id)}>
                      <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('editVendor')}
                    </Action>
                    <Action
                      size="sm"
                      variant="danger"
                      disabled={totalOwnedForVendor > 0}
                      title={totalOwnedForVendor > 0 ? t('vendorNotEmpty') : undefined}
                      onClick={() => openRemove({ kind: 'vendor', id: v.id, name: v.name })}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('delete')}
                    </Action>
                    {totalOwnedForVendor > 0 && !trimmedQuery && (
                      <button
                        type="button"
                        aria-expanded={!collapsed}
                        aria-label={t(collapsed ? 'expandVendor' : 'collapseVendor')}
                        title={t(collapsed ? 'expandVendor' : 'collapseVendor')}
                        onClick={() => toggleVendorCollapsed(v.id)}
                        className="rounded-theme border border-border bg-surface p-1.5 text-text-muted transition hover:bg-surface-alt hover:text-text cursor-pointer"
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform duration-150 ${collapsed ? '-rotate-90' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                </div>

                {!collapsed &&
                  (models.length > 0 ? (
                    <div>{models.map(renderModelRow)}</div>
                  ) : (
                    <p className="border-t border-border px-4 py-5 text-center text-sm text-text-dim">
                      {t('noModels')}
                    </p>
                  ))}
              </article>
            );
          })}

          {/* Shared Models Section */}
          {visibleSharedModels.length > 0 && (
            <div className="overflow-hidden rounded-theme border border-accent/35 bg-surface">
              <div className="flex flex-wrap items-start justify-between gap-2 bg-accent/5 px-4 py-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-theme border border-accent/35 bg-accent/10 text-accent">
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-text">{t('sharedModels')}</h4>
                      <Badge tone="accent">{t('modelCount', { count: visibleSharedModels.length })}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-text-dim">
                      {t(catalog.admin ? 'sharedAdminHint' : 'sharedReadOnly')}
                    </p>
                  </div>
                </div>
              </div>
              {visibleSharedModels.map(renderModelRow)}
            </div>
          )}

          {catalog.models.some(m => m.isOwner && !m.vendorId) && (
            <Notice variant="error">{t('migrationRequired')}</Notice>
          )}
        </>
      )}

      {test.error && !testResult && <Notice variant="error">{test.error}</Notice>}

      {editVendor !== null && (
        <VendorEditor
          key={editVendor}
          vendor={catalog?.vendors.find(v => v.id === editVendor)}
          used={
            catalog?.models
              .filter(m => m.vendorId === editVendor)
              .map(m => parseProtocolConfig(m.protocolConfig).protocol) ?? []
          }
          onClose={() => setEditVendor(null)}
          onSaved={load}
        />
      )}

      {editModel && selectedVendor && (
        <ModelEditor
          key={`${editModel.vendorId}:${editModel.id ?? 'new'}`}
          vendor={selectedVendor}
          model={catalog?.models.find(m => m.id === editModel.id)}
          admin={catalog?.admin ?? false}
          onClose={() => setEditModel(undefined)}
          onSaved={load}
        />
      )}

      {editSharedModel && (
        <SharedModelAdminDialog
          key={editSharedModel.id}
          model={editSharedModel}
          onClose={() => setEditSharedModel(undefined)}
          onSaved={load}
        />
      )}

      {remove && (
        <ConfirmDialog
          title={t('deleteTitle')}
          description={
            <>
              {t(remove.kind === 'model' ? 'deleteModelHint' : 'deleteVendorHint', { name: remove.name })}
              {deletion.error && (
                <span role="alert" className="mt-2 block text-danger">
                  {deletion.error}
                </span>
              )}
            </>
          }
          confirmLabel={t('delete')}
          busy={deletion.pending}
          onConfirm={() => void deletion.run()}
          onCancel={() => {
            if (!deletion.pending) {
              deletion.clearError();
              setRemove(undefined);
            }
          }}
        />
      )}
    </section>
  );
}
