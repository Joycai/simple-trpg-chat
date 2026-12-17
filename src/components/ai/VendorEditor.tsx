'use client';

import { useState } from 'react';
import { ChevronDown, Eye, EyeOff, Server } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Notice } from '@/components/shared/Notice';
import { saveAiVendor, type getAiCatalog } from '@/app/actions/ai-catalog';
import { useAsyncAction } from '@/lib/ui/useAsyncAction';
import { getVendor, vendorLabel, vendorOptions, COMPAT_VENDOR_ID } from '@/lib/ai/provider-presets';
import { PROTOCOLS, PROTOCOL_LABELS, presetRoutes, type VendorRoute } from '@/lib/ai/vendor-config';
import type { Protocol } from '@/lib/ai/protocol/types';
import { Action, Badge, Choice, Field, ModalLayout, Segmented, Toggle } from './ConfigControls';

type Vendor = Awaited<ReturnType<typeof getAiCatalog>>['vendors'][number];

function customizedRouteProtocols(routes: VendorRoute[]): Set<Protocol> {
  return new Set(
    routes
      .filter(r => r.endpointMode !== 'base' || r.auth !== undefined)
      .map(r => r.protocol),
  );
}

export function VendorEditor({
  vendor,
  used,
  onClose,
  onSaved,
}: {
  vendor?: Vendor;
  used: string[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations('aiCatalog');
  const c = useTranslations('common');
  const locale = useLocale();
  const [name, setName] = useState(vendor?.name ?? '');
  const [platform, setPlatform] = useState(vendor?.platform ?? COMPAT_VENDOR_ID);
  const [key, setKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [routes, setRoutes] = useState<VendorRoute[]>(vendor?.routes ?? presetRoutes(COMPAT_VENDOR_ID));
  const [openAdvanced, setOpenAdvanced] = useState<Set<Protocol>>(() =>
    customizedRouteProtocols(vendor?.routes ?? presetRoutes(COMPAT_VENDOR_ID)),
  );

  const save = useAsyncAction(
    async (close: () => void) => {
      const result = await saveAiVendor(vendor?.id ?? null, { name, platform, apiKey: key, routes });
      if (result.success) {
        await onSaved();
        close();
      }
      return result;
    },
    { fallbackError: t('saveFailed'), keepPendingOnSuccess: true },
  );

  const patch = (protocol: Protocol, changes: Partial<VendorRoute>) =>
    setRoutes(rs => rs.map(r => (r.protocol === protocol ? { ...r, ...changes } : r)));

  const hasMissingRequired = !name.trim() || routes.some(r => !r.endpoint.trim());
  const platformHintKey = getVendor(platform)?.hintKey;

  return (
    <ModalLayout
      title={t(vendor ? 'editVendor' : 'addVendor')}
      subtitle={t('vendorHint')}
      icon={<Server className="h-5 w-5" />}
      closeLabel={c('close')}
      busy={save.pending}
      maxWidth="2xl"
      onClose={onClose}
      error={save.error}
      footerLeft={hasMissingRequired ? t('missingVendorRequired') : undefined}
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
      {/* Section 1: Identity & Credentials */}
      <section className="space-y-4 rounded-theme border border-border bg-surface-alt/30 p-4">
        <h4 className="text-sm font-bold text-text">{t('sectionCredentials')}</h4>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Choice
            label={t('platform')}
            value={platform}
            disabled={save.pending}
            options={vendorOptions(vendor?.platform).map(v => ({
              id: v.id,
              label: vendorLabel(v, locale),
            }))}
            onChange={value => {
              setPlatform(value);
              if (!vendor) {
                setName(value === COMPAT_VENDOR_ID ? '' : vendorLabel(getVendor(value)!, locale));
                const nextRoutes = presetRoutes(value);
                setRoutes(nextRoutes);
                setOpenAdvanced(customizedRouteProtocols(nextRoutes));
              }
            }}
          />
          <Field
            label={t('vendorName')}
            value={name}
            maxLength={120}
            disabled={save.pending}
            onChange={e => setName(e.target.value)}
          />
        </div>

        {platformHintKey && <Notice variant="info">{t(platformHintKey)}</Notice>}

        <Field
          label={t('apiKey')}
          mono
          type={showKey ? 'text' : 'password'}
          autoComplete="new-password"
          value={key}
          disabled={save.pending}
          placeholder={t(vendor ? 'apiKeyPlaceholderKeep' : 'apiKeyPlaceholderNew')}
          onChange={e => setKey(e.target.value)}
          hint={
            vendor
              ? vendor.keyHint
                ? t('keepKey', { hint: vendor.keyHint })
                : t('keepKeyNoHint')
              : undefined
          }
          trailing={
            <button
              type="button"
              aria-pressed={showKey}
              aria-label={t(showKey ? 'hideKey' : 'showKey')}
              title={t(showKey ? 'hideKey' : 'showKey')}
              onClick={() => setShowKey(value => !value)}
              className="flex h-9 w-9 items-center justify-center rounded-theme text-text-muted transition-colors hover:bg-surface-alt hover:text-text outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              {showKey ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          }
        />
      </section>

      {/* Section 2: Protocol Routes */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-text">{t('routes')}</h4>
          <Badge tone="primary">
            {t('enabledRoutesCount', { count: routes.length, total: PROTOCOLS.length })}
          </Badge>
        </div>
        <p className="text-xs leading-5 text-text-dim">{t('routeHint')}</p>

        <div className="space-y-2.5">
          {PROTOCOLS.map(protocol => {
            const route = routes.find(r => r.protocol === protocol);
            const isUsed = used.includes(protocol);
            const authLabel = route?.auth ?? t('automatic');
            const modeLabel = route?.endpointMode === 'full' ? t('endpointModeShortFull') : t('endpointModeShortBase');

            return (
              <div
                key={protocol}
                className={`space-y-3 rounded-theme border p-3.5 transition-colors ${
                  route
                    ? 'border-border bg-surface-alt/40'
                    : 'border-border/60 bg-surface-alt/15 opacity-85'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Toggle
                    compact
                    label={PROTOCOL_LABELS[protocol]}
                    checked={!!route}
                    disabled={save.pending || (!!route && (isUsed || routes.length === 1))}
                    onChange={enabled =>
                      setRoutes(rs =>
                        enabled
                          ? [...rs, { protocol, endpoint: '', endpointMode: 'base' }]
                          : rs.filter(r => r.protocol !== protocol),
                      )
                    }
                  />
                  {isUsed ? (
                    <Badge tone="primary">{t('routeInUseBadge')}</Badge>
                  ) : route ? (
                    <Badge tone="success">{t('routeActive')}</Badge>
                  ) : (
                    <Badge tone="neutral">{t('routeOff')}</Badge>
                  )}
                </div>

                {route && (
                  <>
                    <Field
                      label={t('endpoint')}
                      mono
                      type="url"
                      value={route.endpoint}
                      disabled={save.pending}
                      placeholder="https://api.example.com/v1"
                      onChange={e => patch(protocol, { endpoint: e.target.value })}
                    />

                    <details
                      className="ai-disclosure rounded-theme border border-border/70 bg-surface/70"
                      open={openAdvanced.has(protocol)}
                      onToggle={e => {
                        const isOpen = e.currentTarget.open;
                        setOpenAdvanced(prev => {
                          const next = new Set(prev);
                          if (isOpen) next.add(protocol);
                          else next.delete(protocol);
                          return next;
                        });
                      }}
                    >
                      <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs text-text-muted transition hover:text-text select-none">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <ChevronDown className="ai-disclosure-chevron h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {t('advancedRouteOptions')}
                        </span>
                        <span className="truncate font-theme-mono text-[11px] text-text-dim">
                          {modeLabel} · {authLabel}
                        </span>
                      </summary>

                      <div className="space-y-3 border-t border-border/60 px-3 py-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Segmented
                            label={t('endpointMode')}
                            value={route.endpointMode}
                            disabled={save.pending}
                            options={[
                              { id: 'base', label: t('endpointModeShortBase') },
                              { id: 'full', label: t('endpointModeShortFull') },
                            ]}
                            hint={route.endpointMode === 'base' ? t('base') : t('full')}
                            onChange={v => patch(protocol, { endpointMode: v as VendorRoute['endpointMode'] })}
                          />
                          <Choice
                            label={t('auth')}
                            value={route.auth ?? 'auto'}
                            disabled={save.pending}
                            options={['auto', 'bearer', 'api-key', 'google-key', 'none'].map(id => ({
                              id,
                              label: id === 'auto' ? t('automatic') : id,
                            }))}
                            onChange={v =>
                              patch(protocol, {
                                auth: v === 'auto' ? undefined : (v as VendorRoute['auth']),
                              })
                            }
                          />
                        </div>
                        {isUsed && <p className="text-xs text-text-dim">{t('routeUsed')}</p>}
                      </div>
                    </details>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </ModalLayout>
  );
}
