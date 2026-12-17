'use client';

import { useId, type InputHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { BadgeDropdown } from '@/components/shared/BadgeDropdown';
import { OverlayShell } from '@/components/shared/OverlayShell';
import { Notice } from '@/components/shared/Notice';

export type ActionVariant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
export type ActionSize = 'sm' | 'md';

const ACTION_VARIANTS: Record<ActionVariant, string> = {
  primary: 'border-primary bg-primary text-primary-foreground hover:bg-primary-hover shadow-[var(--theme-glow)]',
  secondary: 'border-border bg-surface text-text hover:bg-surface-alt hover:border-text-dim/40',
  accent: 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/20',
  ghost: 'border-transparent bg-transparent text-text-muted hover:bg-surface-alt hover:text-text',
  danger: 'border-danger/35 bg-danger/5 text-danger hover:bg-danger/15',
};

const ACTION_SIZES: Record<ActionSize, string> = {
  sm: 'px-2.5 py-1.5 text-xs',
  md: 'px-3.5 py-2 text-sm',
};

export function Action({
  children,
  primary,
  variant,
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  primary?: boolean;
  variant?: ActionVariant;
  size?: ActionSize;
}) {
  const resolved = variant ?? (primary ? 'primary' : 'secondary');
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-theme border font-medium whitespace-nowrap transition outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${ACTION_VARIANTS[resolved]} ${ACTION_SIZES[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  trailing,
  mono,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  trailing?: ReactNode;
  mono?: boolean;
}) {
  const id = useId();
  const hintId = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-text-muted">
        {label}
      </label>
      <div className="relative">
        <input
          spellCheck={mono ? false : undefined}
          autoCapitalize={mono ? 'none' : undefined}
          autoCorrect={mono ? 'off' : undefined}
          {...props}
          id={id}
          aria-describedby={hint ? hintId : props['aria-describedby']}
          className={`w-full min-w-0 appearance-none rounded-theme border border-input-border bg-input-bg px-3 py-2.5 text-sm text-text placeholder:text-text-dim outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-[3px] focus:ring-primary/[0.18] disabled:opacity-50 ${mono ? 'font-theme-mono' : ''} ${trailing ? 'pr-12' : ''} ${className}`}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {hint && (
        <p id={hintId} className="text-xs leading-5 text-text-dim">
          {hint}
        </p>
      )}
    </div>
  );
}

export interface ChoiceOption {
  id: string;
  label: string;
  description?: string;
  badgeLetters?: string;
}

export function Choice({
  label,
  value,
  options,
  onChange,
  disabled,
  hint,
  tone = 'primary',
}: {
  label: string;
  value: string;
  options: ChoiceOption[];
  onChange: (v: string) => void;
  disabled?: boolean;
  hint?: string;
  tone?: 'primary' | 'accent';
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-text-muted">
        {label}
      </label>
      <BadgeDropdown
        id={id}
        headerText={label}
        value={value}
        onChange={onChange}
        disabled={disabled}
        tone={tone}
        items={options.map(o => ({
          id: o.id,
          label: o.label,
          description: o.description,
          badge: { letters: o.badgeLetters ?? o.label.slice(0, 2) },
        }))}
      />
      {hint && <p className="text-xs leading-5 text-text-dim">{hint}</p>}
    </div>
  );
}

export function Segmented({
  label,
  value,
  options,
  onChange,
  disabled,
  hint,
}: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (v: string) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const labelId = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span id={labelId} className="text-xs font-medium text-text-muted">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="flex flex-wrap gap-1 rounded-theme border border-input-border bg-input-bg p-1"
      >
        {options.map(opt => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(opt.id)}
              className={`min-w-0 flex-1 basis-auto rounded-theme border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                active
                  ? 'border-primary/40 bg-primary/15 text-primary font-semibold'
                  : 'border-transparent text-text-muted hover:text-text hover:bg-surface-alt/70'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      {hint && <p className="text-xs leading-5 text-text-dim">{hint}</p>}
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  disabled,
  description,
  compact = false,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  description?: string;
  compact?: boolean;
}) {
  const labelId = useId();
  const descId = useId();
  const pill = (
    <span
      aria-hidden="true"
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
        checked ? 'border-primary bg-primary' : 'border-input-border bg-surface-alt'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-[18px] bg-primary-foreground' : 'translate-x-[2px] bg-text-muted'
        }`}
      />
    </span>
  );

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      aria-describedby={description ? descId : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex items-center gap-2.5 rounded-theme border text-left transition outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        compact
          ? 'border-transparent px-1 py-0.5 text-sm font-medium text-text hover:text-primary'
          : checked
            ? 'w-full justify-between border-primary/40 bg-primary/5 px-3.5 py-2.5 text-sm text-text'
            : 'w-full justify-between border-input-border bg-input-bg px-3.5 py-2.5 text-sm text-text hover:bg-surface-alt/60'
      }`}
    >
      {compact ? (
        <>
          {pill}
          <span id={labelId} className="font-semibold">
            {label}
          </span>
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1">
            <span id={labelId} className="block font-medium text-text">
              {label}
            </span>
            {description && (
              <span id={descId} className="mt-0.5 block text-xs leading-5 text-text-dim">
                {description}
              </span>
            )}
          </span>
          {pill}
        </>
      )}
    </button>
  );
}

export type BadgeTone = 'neutral' | 'primary' | 'accent' | 'ai' | 'success' | 'warning' | 'danger';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'border-border bg-surface-alt/70 text-text-muted',
  primary: 'border-primary/35 bg-primary/10 text-primary',
  accent: 'border-accent/35 bg-accent/10 text-accent',
  ai: 'border-ai/35 bg-ai/10 text-ai',
  success: 'border-success/35 bg-success/10 text-success',
  warning: 'border-warning/35 bg-warning/10 text-warning',
  danger: 'border-danger/35 bg-danger/10 text-danger',
};

export function Badge({
  children,
  tone = 'neutral',
  mono = false,
  className = '',
}: {
  children: ReactNode;
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 rounded-theme border px-2 py-0.5 text-[11px] font-medium leading-4 ${BADGE_TONES[tone]} ${mono ? 'font-theme-mono' : ''} ${className}`}
    >
      {children}
    </span>
  );
}

const MODAL_WIDTHS = {
  lg: 'max-w-lg',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
} as const;

export function ModalLayout({
  title,
  eyebrow,
  subtitle,
  icon,
  headerExtra,
  closeLabel,
  busy = false,
  maxWidth = '2xl',
  onClose,
  footerLeft,
  footerActions,
  error,
  children,
}: {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  icon?: ReactNode;
  headerExtra?: ReactNode;
  closeLabel: string;
  busy?: boolean;
  maxWidth?: keyof typeof MODAL_WIDTHS;
  onClose: () => void;
  footerLeft?: ReactNode;
  footerActions: (close: () => void) => ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <OverlayShell
      portal
      ariaLabelledBy={titleId}
      onClose={onClose}
      onDismiss={close => {
        if (!busy) close();
      }}
      rootClassName="p-3 sm:p-4"
      panelClassName={`w-full ${MODAL_WIDTHS[maxWidth]} max-h-[90dvh] flex flex-col overflow-hidden rounded-theme border border-border bg-surface theme-border font-theme shadow-2xl`}
    >
      {close => (
        <>
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-surface px-5 py-4">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              {icon && (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-theme border border-border bg-surface-alt/70 text-primary">
                  {icon}
                </div>
              )}
              <div className="min-w-0 flex-1">
                {eyebrow && (
                  <p className="truncate text-xs font-medium text-accent">{eyebrow}</p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <h3 id={titleId} className="truncate text-lg font-bold font-theme-display text-text">
                    {title}
                  </h3>
                  {headerExtra}
                </div>
                {subtitle && (
                  <p className="mt-0.5 text-xs leading-5 text-text-muted">{subtitle}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={close}
              disabled={busy}
              aria-label={closeLabel}
              title={closeLabel}
              className="shrink-0 rounded-theme p-1.5 text-text-muted transition hover:bg-surface-alt hover:text-text outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {children}
          </div>

          <footer className="shrink-0 space-y-3 border-t border-border bg-surface-alt/30 px-5 py-3.5">
            {error && <Notice variant="error">{error}</Notice>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {footerLeft ? <div className="min-w-0 flex-1 text-xs text-text-dim">{footerLeft}</div> : <div />}
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {footerActions(close)}
              </div>
            </div>
          </footer>
        </>
      )}
    </OverlayShell>
  );
}
