'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Brain, Cpu, RefreshCw, Share2, SlidersHorizontal } from 'lucide-react';
import { Notice } from '@/components/shared/Notice';
import { saveAiModel, fetchVendorModels, type getAiCatalog } from '@/app/actions/ai-catalog';
import { useAsyncAction } from '@/lib/ui/useAsyncAction';
import { parseProtocolConfig, type ProtocolConfig } from '@/lib/ai/protocol/config';
import {
  EFFORTS,
  PROTOCOL_LABELS,
  settingsForProtocol,
  selectReasoningEffort,
  setThinkingEnabled,
  setEffortMapping,
  setTemperatureCapability,
  setReasoningOption,
  sanitizeModelSettings,
} from '@/lib/ai/vendor-config';
import type { Effort, Protocol } from '@/lib/ai/protocol/types';
import { Action, Badge, Choice, Field, ModalLayout, Segmented, Toggle } from './ConfigControls';

type Catalog = Awaited<ReturnType<typeof getAiCatalog>>;
type Model = Catalog['models'][number];

function parseOptionalInt(raw: string, prev: number | undefined): number | undefined {
  if (raw === '') return undefined;
  return /^\d+$/.test(raw) ? Number(raw) : prev;
}

export function ModelEditor({
  vendor,
  model,
  admin,
  onClose,
  onSaved,
}: {
  vendor: Catalog['vendors'][number];
  model?: Model;
  admin: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations('aiCatalog');
  const c = useTranslations('common');
  const initial = model
    ? parseProtocolConfig(model.protocolConfig)
    : { version: 1 as const, protocol: vendor.routes[0].protocol, endpointMode: 'base' as const };
  const [name, setName] = useState(model?.name ?? '');
  const [modelId, setModelId] = useState(model?.model ?? '');
  const [protocol, setProtocol] = useState<Protocol>(initial.protocol);
  const [settings, setSettings] = useState<Partial<Record<Protocol, ProtocolConfig>>>({
    ...((model?.protocolSettings as Partial<Record<Protocol, ProtocolConfig>> | undefined) ?? {}),
    [initial.protocol]: initial,
  });
  const config = settingsForProtocol(settings, protocol);
  const patch = (value: Partial<ProtocolConfig>) =>
    setSettings(s => ({ ...s, [protocol]: { ...settingsForProtocol(s, protocol), ...value } }));

  const [shared, setShared] = useState(model?.isShared ?? false);
  const [rates, setRates] = useState(
    [model?.tokenRateInput ?? 0, model?.tokenRateCached ?? 0, model?.tokenRateOutput ?? 0].map(String),
  );
  const [models, setModels] = useState<string[]>([]);
  const [modelFilter, setModelFilter] = useState('');

  const fetchModels = useAsyncAction(async () => {
    const result = await fetchVendorModels(vendor.id, protocol);
    if ('error' in result) return { success: false as const, error: result.error };
    setModels(result.models);
    setModelFilter('');
    return { success: true as const };
  }, { fallbackError: t('fetchFailed') });

  const save = useAsyncAction(
    async (close: () => void) => {
      const result = await saveAiModel(vendor.id, model?.id ?? null, {
        name,
        model: modelId,
        protocol,
        settings: sanitizeModelSettings(settings, protocol),
        isShared: admin && shared,
        tokenRateInput: admin ? Number(rates[0]) : 0,
        tokenRateCached: admin ? Number(rates[1]) : 0,
        tokenRateOutput: admin ? Number(rates[2]) : 0,
      });
      if (result.success) {
        await onSaved();
        close();
      }
      return result;
    },
    { fallbackError: t('saveFailed'), keepPendingOnSuccess: true },
  );

  const dialects =
    protocol === 'chat'
      ? ['auto', 'thinking', 'enable_thinking']
      : protocol === 'responses' || protocol === 'interactions'
        ? ['auto']
        : protocol === 'messages'
          ? ['auto', 'adaptive', 'budget', 'thinking']
          : ['auto', 'level', 'budget'];

  const dialect = config.capabilities?.thinkingDialect;
  const effort = config.reasoning?.effort;
  const geminiNeedsDialect = protocol === 'gemini' && !dialect;
  const activeRoute = vendor.routes.find(r => r.protocol === protocol);

  const filteredModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    if (!q) return models;
    return models.filter(id => id.toLowerCase().includes(q));
  }, [models, modelFilter]);

  const currentBudget =
    typeof config.reasoning?.budgetTokens === 'number'
      ? config.reasoning.budgetTokens
      : effort && typeof config.capabilities?.effortMap?.[effort] === 'number'
        ? (config.capabilities.effortMap[effort] as number)
        : undefined;

  const wireEffort = effort ? config.capabilities?.effortMap?.[effort] : undefined;
  const reasoningBadge = (() => {
    if (dialect === 'budget' && currentBudget !== undefined) {
      return { tone: 'primary' as const, label: `budget: ${currentBudget}`, mono: true };
    }
    if (effort) {
      return {
        tone: 'primary' as const,
        label: wireEffort !== undefined && wireEffort !== effort ? `${effort} → ${wireEffort}` : effort,
        mono: true,
      };
    }
    if (config.reasoning?.enabled === true) {
      return { tone: 'primary' as const, label: t('reasoningEnabledBadge'), mono: false };
    }
    if (config.reasoning?.enabled === false) {
      return { tone: 'neutral' as const, label: t('reasoningDisabledBadge'), mono: false };
    }
    return { tone: 'neutral' as const, label: t('reasoningUnset'), mono: false };
  })();

  const hasMissingRequired = !name.trim() || !modelId.trim();

  return (
    <ModalLayout
      title={t(model ? 'editModel' : 'addModel')}
      eyebrow={vendor.name}
      icon={<Cpu className="h-5 w-5" />}
      headerExtra={<Badge tone="ai">{PROTOCOL_LABELS[protocol]}</Badge>}
      closeLabel={c('close')}
      busy={save.pending}
      maxWidth="2xl"
      onClose={onClose}
      error={save.error}
      footerLeft={hasMissingRequired ? t('missingModelRequired') : undefined}
      footerActions={close => (
        <>
          <Action variant="ghost" onClick={close} disabled={save.pending}>
            {c('cancel')}
          </Action>
          <Action
            primary
            disabled={save.pending || hasMissingRequired}
            onClick={() => void save.run(close)}
          >
            {t(save.pending ? 'saving' : 'save')}
          </Action>
        </>
      )}
    >
      {/* Section 1: Identity & Protocol */}
      <section className="space-y-4 rounded-theme border border-border bg-surface-alt/30 p-4">
        <h4 className="text-sm font-bold text-text">{t('sectionIdentity')}</h4>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field
            label={t('modelName')}
            value={name}
            disabled={save.pending}
            placeholder={t('modelNamePlaceholder')}
            onChange={e => setName(e.target.value)}
          />
          <Field
            label={t('modelId')}
            mono
            value={modelId}
            disabled={save.pending}
            placeholder={t('modelIdPlaceholder')}
            onChange={e => setModelId(e.target.value)}
          />
        </div>

        <Choice
          label={t('protocol')}
          value={protocol}
          options={vendor.routes.map(r => ({
            id: r.protocol,
            label: PROTOCOL_LABELS[r.protocol],
            description: r.endpoint,
          }))}
          onChange={p => {
            setProtocol(p as Protocol);
            setModels([]);
            setModelFilter('');
          }}
          disabled={save.pending || fetchModels.pending}
        />

        {activeRoute && (
          <div className="flex flex-wrap items-center gap-2 rounded-theme border border-border/80 bg-surface px-3 py-2 text-xs">
            <span className="font-medium text-text-muted">{t('activeRouteLabel')}</span>
            <span className="min-w-0 flex-1 break-all font-theme-mono text-text">{activeRoute.endpoint}</span>
            <Badge tone="neutral" mono>
              {activeRoute.endpointMode} · {activeRoute.auth ?? t('automatic')}
            </Badge>
          </div>
        )}

        <p className="text-xs leading-5 text-text-dim">{t('switchHint')}</p>

        <div className="flex flex-wrap items-center gap-2">
          <Action size="sm" onClick={() => void fetchModels.run()} disabled={fetchModels.pending || save.pending}>
            <RefreshCw className={`h-3.5 w-3.5 ${fetchModels.pending ? 'animate-spin' : ''}`} aria-hidden="true" />
            {t(fetchModels.pending ? 'fetching' : 'fetchModels')}
          </Action>
          {models.length > 0 && (
            <Badge tone="success">{t('modelsFetchedCount', { count: models.length })}</Badge>
          )}
        </div>

        {fetchModels.error && <Notice variant="error">{fetchModels.error}</Notice>}

        {models.length > 0 && (
          <div className="space-y-2.5 rounded-theme border border-border bg-surface p-3">
            {models.length > 8 && (
              <input
                type="search"
                value={modelFilter}
                onChange={e => setModelFilter(e.target.value)}
                placeholder={t('filterModelsPlaceholder')}
                className="w-full min-w-0 appearance-none rounded-theme border border-input-border bg-input-bg px-3 py-1.5 text-xs text-text placeholder:text-text-dim outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            )}
            <Choice
              label={t('availableModels')}
              value={filteredModels.includes(modelId) ? modelId : ''}
              options={[
                { id: '', label: t('chooseModel') },
                ...filteredModels.map(id => ({ id, label: id })),
              ]}
              onChange={id => {
                if (id) {
                  setModelId(id);
                  if (!name) setName(id);
                }
              }}
            />
          </div>
        )}
      </section>

      {/* Section 2: Capabilities & Limits */}
      <section className="space-y-4 rounded-theme border border-border bg-surface-alt/30 p-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
          <h4 className="text-sm font-bold text-text">{t('capabilities')}</h4>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Segmented
            label={t('stream')}
            value={config.stream === undefined ? 'auto' : String(config.stream)}
            disabled={save.pending}
            options={[
              { id: 'auto', label: t('streamShortAuto') },
              { id: 'true', label: t('streamShortOn') },
              { id: 'false', label: t('streamShortOff') },
            ]}
            onChange={v => patch({ stream: v === 'auto' ? undefined : v === 'true' })}
          />
          <Segmented
            label={t('multimodal')}
            value={config.multimodalInput === undefined ? 'auto' : String(config.multimodalInput)}
            disabled={save.pending}
            options={[
              { id: 'auto', label: t('unspecified') },
              { id: 'true', label: t('supported') },
              { id: 'false', label: t('unsupported') },
            ]}
            onChange={v => patch({ multimodalInput: v === 'auto' ? undefined : v === 'true' })}
          />
          <Field
            label={t('contextWindow')}
            mono
            inputMode="numeric"
            value={config.contextWindow ?? ''}
            disabled={save.pending}
            placeholder={t('optional')}
            onChange={e => patch({ contextWindow: parseOptionalInt(e.target.value, config.contextWindow) })}
          />
          <Field
            label={t('maxOutput')}
            mono
            inputMode="numeric"
            value={config.maxOutputTokens ?? ''}
            disabled={save.pending}
            placeholder={t('optional')}
            onChange={e => patch({ maxOutputTokens: parseOptionalInt(e.target.value, config.maxOutputTokens) })}
          />
          <Segmented
            label={t('temperature')}
            value={config.capabilities?.temperature === undefined ? 'auto' : String(config.capabilities.temperature)}
            disabled={save.pending}
            options={[
              { id: 'auto', label: t('unspecified') },
              { id: 'true', label: t('supported') },
              { id: 'false', label: t('unsupported') },
            ]}
            onChange={v => patch(setTemperatureCapability(config, v === 'auto' ? undefined : v === 'true'))}
          />
          {protocol === 'chat' && (
            <Segmented
              label={t('outputField')}
              value={config.outputTokenField ?? 'max_tokens'}
              disabled={save.pending}
              options={[
                { id: 'max_tokens', label: 'max_tokens' },
                { id: 'max_completion_tokens', label: 'max_completion_tokens' },
              ]}
              hint={t('outputFieldHint')}
              onChange={v => patch({ outputTokenField: v as ProtocolConfig['outputTokenField'] })}
            />
          )}
        </div>

        <p className="text-xs leading-5 text-text-dim">{t('capabilityHint')}</p>
      </section>

      {/* Section 3: Reasoning */}
      <section className="space-y-4 rounded-theme border border-border bg-surface-alt/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-primary" aria-hidden="true" />
            <h4 className="text-sm font-bold text-text">{t('reasoning')}</h4>
          </div>
          <Badge tone={reasoningBadge.tone} mono={reasoningBadge.mono}>
            {reasoningBadge.label}
          </Badge>
        </div>

        <p className="text-xs leading-5 text-text-dim">{t('effortHint')}</p>

        {dialects.length > 1 ? (
          <Segmented
            label={t('dialect')}
            value={dialect ?? 'auto'}
            disabled={save.pending}
            options={dialects.map(id => ({ id, label: id === 'auto' ? t('unspecified') : id }))}
            onChange={v =>
              patch({
                reasoning: undefined,
                capabilities: {
                  ...config.capabilities,
                  thinkingDialect:
                    v === 'auto'
                      ? undefined
                      : (v as NonNullable<ProtocolConfig['capabilities']>['thinkingDialect']),
                  effortMap: undefined,
                },
              })
            }
          />
        ) : (
          <p className="rounded-theme border border-border/70 bg-surface px-3 py-2 text-xs leading-5 text-text-muted">
            {t('nativeReasoningHint')}
          </p>
        )}

        {geminiNeedsDialect ? (
          <Notice variant="info">{t('geminiDialectRequired')}</Notice>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Choice
              label={t('effort')}
              value={effort ?? 'auto'}
              disabled={save.pending}
              options={[
                { id: 'auto', label: t('unspecified') },
                ...EFFORTS.filter(e => dialect !== 'enable_thinking' || e === 'off').map(id => ({
                  id,
                  label: id,
                })),
              ]}
              onChange={v => patch(selectReasoningEffort(config, v === 'auto' ? undefined : (v as Effort)))}
            />
            {dialect === 'budget' ? (
              <Field
                label={t('budget')}
                mono
                inputMode="numeric"
                value={config.reasoning?.budgetTokens ?? (effort ? config.capabilities?.effortMap?.[effort] : undefined) ?? ''}
                disabled={save.pending}
                onChange={e => {
                  const value = parseOptionalInt(e.target.value, currentBudget);
                  if (effort) {
                    const next = setEffortMapping(config, effort, value);
                    patch({ ...next, reasoning: { ...config.reasoning, budgetTokens: undefined } });
                  } else {
                    patch({ reasoning: value === undefined ? undefined : { ...config.reasoning, budgetTokens: value } });
                  }
                }}
              />
            ) : effort ? (
              <Field
                label={t('wireEffort')}
                mono
                value={config.capabilities?.effortMap?.[effort] ?? ''}
                disabled={save.pending}
                onChange={e => patch(setEffortMapping(config, effort, e.target.value))}
              />
            ) : null}
          </div>
        )}

        {dialect && dialect !== 'level' && protocol !== 'responses' && protocol !== 'interactions' && (
          <Segmented
            label={t('thinking')}
            value={config.reasoning?.enabled === undefined ? 'auto' : String(config.reasoning.enabled)}
            disabled={save.pending}
            options={['auto', 'true', 'false'].map(id => ({
              id,
              label: t(id === 'auto' ? 'unspecified' : id === 'true' ? 'enabled' : 'disabled'),
            }))}
            onChange={v => patch(setThinkingEnabled(config, v === 'auto' ? undefined : v === 'true'))}
          />
        )}

        {protocol === 'responses' && (
          <Segmented
            label={t('reasoningSummary')}
            value={config.reasoning?.summary ?? 'unset'}
            disabled={save.pending}
            options={[
              { id: 'unset', label: t('unspecified') },
              { id: 'auto', label: t('summaryAuto') },
              { id: 'concise', label: t('summaryConcise') },
              { id: 'detailed', label: t('summaryDetailed') },
            ]}
            onChange={v =>
              patch(
                setReasoningOption(config, {
                  summary:
                    v === 'unset'
                      ? undefined
                      : (v as NonNullable<ProtocolConfig['reasoning']>['summary']),
                }),
              )
            }
          />
        )}

        {(protocol === 'gemini' || protocol === 'interactions') && (
          <Segmented
            label={t('includeThoughts')}
            value={config.reasoning?.includeThoughts === undefined ? 'unset' : String(config.reasoning.includeThoughts)}
            disabled={save.pending}
            options={[
              { id: 'unset', label: t('unspecified') },
              { id: 'true', label: t('enabled') },
              { id: 'false', label: t('disabled') },
            ]}
            onChange={v =>
              patch(
                setReasoningOption(config, {
                  includeThoughts: v === 'unset' ? undefined : v === 'true',
                }),
              )
            }
          />
        )}

        {protocol === 'messages' && !!dialect && (
          <Segmented
            label={t('thinkingDisplay')}
            value={config.reasoning?.display ?? 'unset'}
            disabled={save.pending}
            options={[
              { id: 'unset', label: t('unspecified') },
              { id: 'summarized', label: t('displaySummarized') },
              { id: 'omitted', label: t('displayOmitted') },
            ]}
            onChange={v =>
              patch(
                setReasoningOption(config, {
                  display:
                    v === 'unset'
                      ? undefined
                      : (v as NonNullable<ProtocolConfig['reasoning']>['display']),
                }),
              )
            }
          />
        )}
      </section>

      {/* Section 4: Admin Sharing & Billing */}
      {admin && (
        <section
          className={`space-y-4 rounded-theme border p-4 transition-colors ${
            shared ? 'border-accent/45 bg-accent/[0.04]' : 'border-border bg-surface-alt/25'
          }`}
        >
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-accent" aria-hidden="true" />
            <h4 className="text-sm font-bold text-text">{t('sectionSharing')}</h4>
          </div>

          <Toggle
            label={t('shared')}
            description={t('sharedDesc')}
            checked={shared}
            disabled={save.pending}
            onChange={setShared}
          />

          <div className="space-y-2.5">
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
        </section>
      )}
    </ModalLayout>
  );
}
