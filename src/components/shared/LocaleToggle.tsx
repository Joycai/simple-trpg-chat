"use client";

import { Globe } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { setUserLocale } from "@/app/actions/locale";
import { useAsyncAction } from "@/lib/ui/useAsyncAction";

interface LocaleToggleProps {
  compact?: boolean;
  className?: string;
}

export function LocaleToggle({ compact = false, className = "" }: LocaleToggleProps) {
  const isZh = useLocale() === "zh";
  const t = useTranslations("login");
  const router = useRouter();
  const { pending, run } = useAsyncAction(async () => {
    await setUserLocale(isZh ? "en" : "zh");
    router.refresh();
  });

  return (
    <button
      type="button"
      aria-label={t("switchLanguage")}
      title={t("switchLanguage")}
      disabled={pending}
      onClick={() => run()}
      className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2.5 rounded-theme border border-border bg-surface/80 text-text-muted hover:text-text hover:bg-surface-alt text-xs font-medium transition-[color,background-color,border-color,transform] active:scale-[0.97] cursor-pointer disabled:opacity-50 ${className}`}
    >
      <Globe className="w-4 h-4" aria-hidden="true" />
      {isZh ? (compact ? "中" : "中文") : "EN"}
    </button>
  );
}
