"use client";

import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";

export type SaveStatus = "idle" | "saving" | "success" | "error";

interface SaveButtonProps {
  status: SaveStatus;
  onClick: () => void;
  /** Label shown in the idle state. */
  idleLabel: string;
  /** Extra width/layout classes (e.g. "flex-1" or "w-full"). */
  className?: string;
}

/* Shared save button with built-in saving / success / error feedback states,
   used by the attributes, resources, and background save actions. */
export function SaveButton({ status, onClick, idleLabel, className = "" }: SaveButtonProps) {
  const t = useTranslations("character");
  return (
    <button onClick={onClick}
      disabled={status === "saving"}
      className={`py-2 rounded-theme font-bold text-sm cursor-pointer transition flex items-center justify-center gap-1 ${className} ${
        status === "success" ? "bg-success text-success-foreground" :
        status === "error" ? "bg-danger text-danger-foreground" :
        "bg-primary text-primary-foreground hover:bg-primary-hover"
      }`}>
      {status === "saving" ? (
        <>
          <span className="animate-spin inline-block w-4 h-4 border-2 border-current/30 border-t-current rounded-full mr-1" />
          {t("saving")}
        </>
      ) : status === "success" ? (
        <><Check className="w-4 h-4" /> {t("saveSuccess")}</>
      ) : status === "error" ? (
        <><X className="w-4 h-4" /> {t("saveFailed")}</>
      ) : (
        idleLabel
      )}
    </button>
  );
}
