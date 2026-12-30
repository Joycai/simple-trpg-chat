"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowLeft, BarChart3, Cpu, Home, Images, LayoutDashboard, LogOut,
  MoreHorizontal, Settings, Shield, Users, X, type LucideIcon,
} from "lucide-react";
import { LocaleToggle } from "@/components/shared/LocaleToggle";
import { OverlayShell } from "@/components/shared/OverlayShell";
import { ThemeModeSwitcher } from "@/components/theme/ThemeModeSwitcher";

interface AdminSidebarProps {
  onLogout: () => Promise<void>;
  siteName: string;
  version: string;
  userName?: string;
}

const groups = [
  { title: "sectionOverview", items: [
    { href: "/admin", icon: LayoutDashboard, label: "dashboard", short: "navDashboardShort" },
  ] },
  { title: "sectionOperations", items: [
    { href: "/admin/users", icon: Users, label: "userManagement", short: "navUsersShort" },
    { href: "/admin/rooms", icon: Home, label: "roomManagement", short: "navRoomsShort" },
  ] },
  { title: "sectionAiAndMedia", items: [
    { href: "/admin/ai", icon: Cpu, label: "aiFeatures", short: "navAiShort" },
    { href: "/admin/usage", icon: BarChart3, label: "tokenUsage" },
    { href: "/admin/images", icon: Images, label: "imageCache" },
  ] },
  { title: "sectionSystem", items: [
    { href: "/admin/config", icon: Settings, label: "systemConfig" },
  ] },
] as const;

type NavItem = (typeof groups)[number]["items"][number];
const routes = groups.flatMap<NavItem>((group) => group.items);
const tabs = routes.filter((item) => "short" in item);
const moreRoutes = routes.filter((item) => !("short" in item));

function SidebarLink({ item, active, close }: { item: NavItem; active: boolean; close?: () => void }) {
  const t = useTranslations("admin");
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onNavigate={close}
      aria-current={active ? "page" : undefined}
      className={`relative flex items-center gap-2.5 min-h-[44px] px-3 py-2 rounded-theme border text-sm transition-[color,background-color,border-color,transform] active:scale-[0.98] ${
        active
          ? "bg-primary/10 text-primary border-primary/35 font-semibold"
          : "text-text-muted border-transparent hover:text-text hover:bg-surface-alt"
      }`}
    >
      {active && <span className="absolute left-0 w-1 h-5 rounded-full bg-primary" />}
      <Icon className="size-4 shrink-0" aria-hidden />
      {t(item.label)}
    </Link>
  );
}

function tabClass(active: boolean) {
  return `relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-theme text-[11px] transition-[color,transform] active:scale-95 ${
    active ? "text-primary font-semibold" : "text-text-muted hover:text-text"
  }`;
}

function TabContent({ icon: Icon, active, label }: { icon: LucideIcon; active: boolean; label: string }) {
  return (
    <>
      {active && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-primary" />}
      <Icon className="size-5" aria-hidden />
      {label}
    </>
  );
}

function Utilities({ onLogout, version, userName, close }: Omit<AdminSidebarProps, "siteName"> & { close?: () => void }) {
  const t = useTranslations("admin");
  return (
    <div className="border-t border-border p-3 space-y-2.5">
      {userName && <p className="truncate text-xs text-text-muted" title={userName}>{userName}</p>}
      <Link
        href="/"
        onNavigate={close}
        className="flex w-full items-center justify-center gap-2 min-h-[44px] md:min-h-10 rounded-theme border border-border bg-surface-alt/70 text-sm font-medium text-text-muted hover:bg-surface-alt hover:text-text transition-colors"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("backToLobby")}
      </Link>
      <div className="flex items-center gap-2">
        <ThemeModeSwitcher />
        <LocaleToggle compact />
        <form action={onLogout} className="flex-1">
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 w-full min-h-[44px] md:min-h-9 rounded-theme text-xs font-medium text-text-muted hover:text-danger hover:bg-danger/10 transition-colors cursor-pointer"
          >
            <LogOut className="size-4 text-danger" aria-hidden />
            {t("logout")}
          </button>
        </form>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-text-dim">
        <span className="inline-flex items-center gap-2">
          <span className="size-2 rounded-full bg-success motion-safe:animate-pulse" />
          {t("systemRunning")}
        </span>
        <span className="font-theme-mono tabular-nums">v{version}</span>
      </div>
    </div>
  );
}

export function AdminSidebar({ siteName, ...utilities }: AdminSidebarProps) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const current = routes.find((item) => item.href === pathname) ?? routes[0];
  const CurrentIcon = current.icon;
  const moreCurrent = moreRoutes.some((item) => item.href === pathname);
  const moreActive = moreOpen || moreCurrent;

  // A portaled drawer would otherwise keep trapping focus after a desktop resize.
  useEffect(() => {
    if (!moreOpen) return;
    const desktop = window.matchMedia("(min-width: 48rem)");
    const dismiss = () => setMoreOpen(false);
    desktop.addEventListener("change", dismiss);
    window.addEventListener("popstate", dismiss);
    return () => {
      desktop.removeEventListener("change", dismiss);
      window.removeEventListener("popstate", dismiss);
    };
  }, [moreOpen]);

  return (
    <>
      <aside className="hidden md:flex md:w-60 lg:w-64 bg-surface border-r border-border shrink-0 flex-col">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-border">
          <span className="flex items-center justify-center shrink-0 w-9 h-9 rounded-theme border border-primary/40 bg-primary/10 text-primary">
            <Shield className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-text font-theme-display">{t("sidebarTitle")}</h2>
            <p className="text-xs text-text-dim truncate" title={siteName}>{siteName}</p>
          </div>
        </div>
        <nav aria-label={t("sidebarTitle")} className="flex-1 overflow-y-auto overscroll-contain py-4 px-3 space-y-5">
          {groups.map(({ title, items }) => (
            <div key={title} className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-text-dim">{t(title)}</p>
              {items.map((item) => (
                <SidebarLink key={item.href} item={item} active={pathname === item.href} />
              ))}
            </div>
          ))}
        </nav>
        <Utilities {...utilities} />
      </aside>

      <header className="md:hidden sticky top-0 z-20 bg-header-bg/95 backdrop-blur-sm border-b border-header-border pt-[env(safe-area-inset-top)] shrink-0">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 text-sm font-semibold text-text">
            <CurrentIcon className="size-5 shrink-0 text-primary" aria-hidden />
            <span className="truncate">{t(current.label)}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link href="/" className="min-h-[36px] px-2.5 rounded-theme border border-border bg-surface-alt/70 text-xs font-medium text-text-muted hover:text-text inline-flex items-center gap-1.5">
              <ArrowLeft className="size-3.5" aria-hidden />
              {t("backToLobby")}
            </Link>
            <span role="img" title={t("systemRunning")} aria-label={t("systemRunning")} className="size-2 rounded-full bg-success motion-safe:animate-pulse" />
          </div>
        </div>
      </header>

      <div className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-header-bg/95 backdrop-blur-md border-t border-header-border pb-[env(safe-area-inset-bottom)]">
        <nav aria-label={t("sidebarTitle")} className="grid grid-cols-5 h-14 px-1">
          {tabs.map((item) => {
            const active = pathname === item.href;
            return (
              <Link key={item.href} href={item.href} className={tabClass(active)} aria-current={active ? "page" : undefined}>
                <TabContent icon={item.icon} label={t(item.short)} active={active} />
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            aria-current={moreCurrent ? "page" : undefined}
            className={tabClass(moreActive)}
          >
            <TabContent icon={MoreHorizontal} label={t("navMoreShort")} active={moreActive} />
          </button>
        </nav>
      </div>

      {moreOpen && (
        <OverlayShell
          portal
          variant="drawer"
          layerClassName="z-50"
          ariaLabel={t("moreMenuTitle")}
          onClose={() => setMoreOpen(false)}
          panelClassName="w-[min(20rem,86vw)] h-full bg-surface border-l border-border shadow-2xl flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
        >
          {(close) => (
            <>
              <div className="flex items-start justify-between gap-3 p-4 border-b border-border">
                <div>
                  <h2 className="text-lg font-bold text-text font-theme-display">{t("moreMenuTitle")}</h2>
                  <p className="mt-1 text-xs text-text-muted">{t("moreMenuDesc")}</p>
                </div>
                <button
                  type="button"
                  aria-label={t("closeNavMenu")}
                  onClick={close}
                  className="min-w-[40px] min-h-[40px] grid place-items-center rounded-theme text-text-muted hover:bg-surface-alt hover:text-text"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>
              <div className="flex flex-col flex-1 overflow-y-auto overscroll-contain">
                <nav aria-label={t("navMore")} className="flex-1 p-3 space-y-1">
                  {moreRoutes.map((item) => (
                    <SidebarLink key={item.href} item={item} active={pathname === item.href} close={close} />
                  ))}
                </nav>
                <Utilities {...utilities} close={close} />
              </div>
            </>
          )}
        </OverlayShell>
      )}
    </>
  );
}
