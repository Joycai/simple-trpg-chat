"use client";

import type { ReactNode } from "react";
import { FilingFooter } from "@/components/shared/FilingFooter";
import { LocaleToggle } from "@/components/shared/LocaleToggle";

export interface AuthSiteProps {
  siteTitle: string;
  version: string;
  icp?: string;
  icpUrl?: string;
  policeIcon?: string;
  policeHtml?: string;
}

interface AuthShellProps extends AuthSiteProps {
  hero: ReactNode;
  icon: ReactNode;
  subtitle: string;
  children: ReactNode;
}

export function AuthShell({
  siteTitle,
  version,
  icp,
  icpUrl,
  policeIcon,
  policeHtml,
  hero,
  icon,
  subtitle,
  children,
}: AuthShellProps) {
  const displayTitle = siteTitle.trim();

  return (
    <main className="login-page-bg relative overflow-x-clip flex flex-col items-center justify-center min-h-[100dvh] bg-bg px-5 sm:px-6 pt-[max(3.5rem,calc(env(safe-area-inset-top)+2.75rem))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-20">
        <LocaleToggle className="backdrop-blur-xs shadow-sm" />
      </div>

      <div className="login-card relative z-[2] w-full max-w-[440px] p-6 sm:p-9 bg-surface rounded-theme theme-border border border-border shadow-lg flex flex-col gap-5">
        {hero}
        <header className="flex flex-col items-center text-center gap-3">
          <div className="default-login-icon flex items-center justify-center w-16 h-16 rounded-theme border border-primary/40 bg-primary/10 text-primary shadow-[var(--theme-glow)]">
            {icon}
          </div>
          <div className="space-y-1 max-w-full wrap-anywhere">
            <h1 className="text-2xl sm:text-3xl font-bold text-text font-theme-display">{displayTitle}</h1>
            <p className="text-sm text-text-muted">{subtitle}</p>
          </div>
        </header>
        {children}
      </div>

      <footer className="mt-6 text-center text-xs text-text-dim space-y-1.5 relative z-[2] max-w-full wrap-anywhere">
        <p>
          &copy; {new Date().getFullYear()}{" "}
          <a
            href="https://github.com/Joycai/simple-trpg-chat"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline"
          >
            {displayTitle}
          </a>
        </p>
        <FilingFooter icp={icp} icpUrl={icpUrl} policeIcon={policeIcon} policeHtml={policeHtml} />
        <p className="text-[10px] text-text-dim/60 font-theme-mono">v{version}</p>
      </footer>
    </main>
  );
}

export function AuthSubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn-primary min-h-[46px] bg-primary hover:bg-primary-hover disabled:bg-text-dim text-primary-foreground py-3 rounded-theme font-bold transition-[background-color,filter,transform] active:scale-[0.98] text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-wait shadow-[var(--theme-glow)]"
    >
      {pending && (
        <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
      )}
      {children}
    </button>
  );
}
