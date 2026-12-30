"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, Globe, LogOut, Shield, SlidersHorizontal } from "lucide-react";
import { setUserLocale } from "@/app/actions/locale";
import { logoutAction } from "@/app/actions/user";
import { useHeaderMenu } from "@/components/theme/ThemeSwitcher";
import { UserSettingsPanel } from "@/components/user/UserSettingsPanel";
import { useAsyncAction } from "@/lib/ui/useAsyncAction";

interface UserDropdownProps {
  userName: string;
  userRole: string;
  isAdmin?: boolean;
}

export function UserDropdown({ userName, userRole, isAdmin = false }: UserDropdownProps) {
  const router = useRouter();
  const isZh = useLocale() === "zh";
  const t = useTranslations("lobby");
  const tn = useTranslations("nav");
  const ts = useTranslations("userSettings");
  const {
    open, setOpen, ref, triggerRef, menuRef, toggleMenu, closeAndFocusTrigger,
    onTriggerKeyDown, onMenuKeyDown,
  } = useHeaderMenu();
  const [showSettings, setShowSettings] = useState(false);
  const { pending: langPending, run: switchLanguage } = useAsyncAction(async () => {
    await setUserLocale(isZh ? "en" : "zh");
    setOpen(false);
    router.refresh();
  });

  const roleLabel =
    userRole === "admin"
      ? ts("roleAdmin")
      : userRole === "host"
        ? ts("roleHost")
        : ts("rolePlayer");

  const roleColor =
    userRole === "admin"
      ? "bg-danger/20 text-danger border-danger/30"
      : userRole === "host"
        ? "bg-success/20 text-success border-success/30"
        : "bg-primary/20 text-primary border-primary/30";

  return (
    <>
      <div className="relative" ref={ref}>
        {/* Trigger */}
        <button
          type="button"
          ref={triggerRef}
          onClick={toggleMenu}
          onKeyDown={onTriggerKeyDown}
          aria-label={t("openUserMenu")}
          aria-haspopup="menu"
          aria-expanded={open}
          title={userName}
          className="flex items-center gap-2 min-h-[40px] sm:min-h-9 px-2.5 rounded-theme border border-border bg-surface-alt text-text-muted hover:text-text hover:bg-surface transition-[color,background-color,border-color,transform] active:scale-[0.97] cursor-pointer"
        >
          <span className={`grid place-items-center w-6 h-6 rounded-full text-[11px] font-bold uppercase border shrink-0 ${roleColor}`}>
            {userName.charAt(0)}
          </span>
          <span className="hidden sm:inline text-sm max-w-[8rem] truncate text-text">{userName}</span>
          <ChevronDown className={`w-4 h-4 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>

        {/* Dropdown */}
        {open && (
          <div
            ref={menuRef}
            role="menu"
            aria-label={userName}
            onKeyDown={onMenuKeyDown}
            className="overlay-pop theme-border absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-2rem)] bg-surface border border-border rounded-theme z-50 overflow-hidden p-1.5 overscroll-contain"
            style={{ transformOrigin: "top right" }}
          >
            {/* Profile info */}
            <div className="flex items-center gap-3 px-2.5 py-3 border-b border-border mb-1">
              <span className={`grid place-items-center w-10 h-10 rounded-full text-sm font-bold uppercase border shrink-0 ${roleColor}`}>
                {userName.charAt(0)}
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-semibold text-text truncate">{userName}</span>
                <span className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${roleColor}`}>
                  {roleLabel}
                </span>
              </div>
            </div>

            <div className="sm:hidden border-b border-border pb-1 mb-1">
              {isAdmin && (
                <Link
                  href="/admin"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => setOpen(false)}
                  className="w-full flex items-center gap-3 px-2.5 min-h-[44px] rounded-theme text-sm text-text hover:bg-surface-alt transition-colors"
                >
                  <Shield className="w-4 h-4 text-primary" />
                  {tn("admin")}
                </Link>
              )}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={langPending}
                onClick={() => switchLanguage()}
                className="w-full flex items-center gap-3 px-2.5 min-h-[44px] rounded-theme text-sm text-text hover:bg-surface-alt transition-colors cursor-pointer disabled:opacity-50"
              >
                <Globe className="w-4 h-4 text-text-muted" />
                {t("switchLanguage")}
                <span className="ml-auto rounded-full border border-border bg-surface-alt px-2 py-0.5 text-xs text-text-muted">
                  {isZh ? "中文" : "EN"}
                </span>
              </button>
            </div>

            {/* Personal Settings */}
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => { closeAndFocusTrigger(); setShowSettings(true); }}
              className="w-full flex items-center gap-3 px-2.5 min-h-[44px] sm:min-h-[40px] rounded-theme text-sm text-text hover:bg-surface-alt transition-colors text-left cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-text-muted" />
              {ts("title")}
            </button>

            {/* Logout */}
            <form action={logoutAction}>
              <button
                type="submit"
                role="menuitem"
                tabIndex={-1}
                className="w-full flex items-center gap-3 px-2.5 min-h-[44px] sm:min-h-[40px] rounded-theme text-sm text-text hover:text-danger hover:bg-danger/10 transition-colors text-left cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-danger" />
                {t("logout")}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <UserSettingsPanel
          userName={userName}
          userRole={userRole}
          onClose={() => setShowSettings(false)}
        />
      )}
    </>
  );
}
