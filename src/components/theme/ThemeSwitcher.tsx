"use client";

import { useState, useRef, useEffect, useLayoutEffect, type KeyboardEvent } from "react";
import { ChevronDown, Check } from "lucide-react";
import { useTheme } from "@/components/theme/ThemeProvider";
import { useLocale, useTranslations } from "next-intl";
import { useEscapeToClose } from "@/lib/ui/overlay-esc";
import { getThemeName, getThemeDesc } from "@/themes/types";

function menuItems(menu: HTMLElement) {
  return Array.from(menu.querySelectorAll<HTMLElement>(
    '[role="menuitem"]:not(:disabled), [role="menuitemradio"]:not(:disabled)',
  )).filter((item) => item.offsetParent !== null);
}

/** Shared by the theme and user menus in the lobby header. */
export function useHeaderMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusLast = useRef(false);

  function focusEntry() {
    if (!menuRef.current) return;
    const items = menuItems(menuRef.current);
    const checked = items.find((item) => item.getAttribute("aria-checked") === "true");
    (checked ?? (focusLast.current ? items.at(-1) : items[0]))?.focus();
  }

  useLayoutEffect(() => {
    if (open) focusEntry();
  }, [open]);

  function closeAndFocusTrigger() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEscapeToClose(closeAndFocusTrigger, open);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  function toggleMenu() {
    focusLast.current = false;
    setOpen((value) => !value);
  }

  function onTriggerKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    focusLast.current = e.key === "ArrowUp";
    if (open) focusEntry();
    else setOpen(true);
  }

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Tab") {
      // Let the browser move forward or backward from the trigger.
      closeAndFocusTrigger();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const items = menuItems(e.currentTarget);
    if (!items.length) return;
    const index = items.findIndex((item) => item === document.activeElement);
    switch (e.key) {
      case "Home": items[0].focus(); break;
      case "End": items.at(-1)?.focus(); break;
      case "ArrowDown": items[(index + 1) % items.length].focus(); break;
      case "ArrowUp": (index > 0 ? items[index - 1] : items.at(-1))?.focus(); break;
    }
  }

  return {
    open, setOpen, ref, triggerRef, menuRef, toggleMenu, closeAndFocusTrigger,
    onTriggerKeyDown, onMenuKeyDown,
  };
}

export function ThemeSwitcher() {
  const { theme, setTheme, themeList } = useTheme();
  const t = useTranslations("theme");
  const locale = useLocale();
  const {
    open, ref, triggerRef, menuRef, toggleMenu, closeAndFocusTrigger,
    onTriggerKeyDown, onMenuKeyDown,
  } = useHeaderMenu();

  const active = themeList.find((tm) => tm.id === theme) ?? themeList[0];

  return (
    <div className="relative" ref={ref}>
      {/* Trigger */}
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        onKeyDown={onTriggerKeyDown}
        aria-haspopup="menu"
        aria-expanded={open}
        title={t("switch")}
        className="flex items-center gap-2 min-h-[40px] sm:min-h-9 px-2.5 rounded-theme border border-border bg-surface-alt text-text-muted hover:text-text hover:bg-surface transition-[color,background-color,border-color,transform] active:scale-[0.97] cursor-pointer"
      >
        <span
          className="w-3.5 h-3.5 rounded-full border-2 shrink-0"
          style={{ backgroundColor: active.swatch.bg, borderColor: active.swatch.border }}
        />
        <span className="hidden sm:inline text-sm max-w-[7rem] truncate text-text">
          {getThemeName(active.id, locale)}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      {/* Dropdown */}
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={t("label")}
          onKeyDown={onMenuKeyDown}
          className="overlay-pop theme-border absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-2rem)] bg-surface border border-border rounded-theme z-50 overflow-hidden p-1.5"
          style={{ transformOrigin: "top right" }}
        >
          <div className="px-2.5 py-2 border-b border-border mb-1 text-[11px] font-semibold uppercase tracking-wide text-text-dim">
            {t("label")}
          </div>
          <div className="max-h-[60dvh] overflow-y-auto overscroll-contain">
            {themeList.map((tm) => {
              const isActive = tm.id === theme;
              return (
                <button
                  key={tm.id}
                  type="button"
                  role="menuitemradio"
                  tabIndex={-1}
                  aria-checked={isActive}
                  onClick={() => { setTheme(tm.id); closeAndFocusTrigger(); }}
                  className={`w-full flex items-center gap-3 px-2.5 py-2 min-h-[44px] rounded-theme text-left transition-colors cursor-pointer ${
                    isActive ? "bg-primary/10" : "hover:bg-surface-alt"
                  }`}
                >
                  {/* Theme preview dot — colors come from the theme registry */}
                  <span
                    className="w-6 h-6 rounded-full border-[3px] shrink-0"
                    style={{ backgroundColor: tm.swatch.bg, borderColor: tm.swatch.border }}
                  />
                  <span className="flex-1 min-w-0">
                    <span className={`block text-sm font-medium truncate ${isActive ? "text-primary" : "text-text"}`}>
                      {getThemeName(tm.id, locale)}
                    </span>
                    <span className="block text-xs text-text-dim truncate">{getThemeDesc(tm.id, locale)}</span>
                  </span>
                  {isActive && <Check className="w-4 h-4 text-primary shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
