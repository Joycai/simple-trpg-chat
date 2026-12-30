"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";

interface PasswordInputProps {
  id: string;
  name: string;
  placeholder: string;
  required?: boolean;
  autoComplete: "current-password" | "new-password";
  enterKeyHint: ComponentProps<"input">["enterKeyHint"];
  value?: string;
  onChange?: ComponentProps<"input">["onChange"];
  showLabel: string;
  hideLabel: string;
  className?: string;
}

export function PasswordInput({ showLabel, hideLabel, className = "", ...input }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const label = visible ? hideLabel : showLabel;
  const ToggleIcon = visible ? EyeOff : Eye;

  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-dim" />
      <input
        {...input}
        type={visible ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={`w-full pl-11 pr-12 py-3 min-h-[46px] border border-input-border rounded-theme outline-none focus:ring-[3px] focus:ring-primary/[0.18] focus:border-primary transition-[border-color,box-shadow] text-base sm:text-sm bg-input-bg text-text placeholder:text-text-dim ${className}`}
      />
      <button
        type="button"
        aria-label={label}
        aria-pressed={visible}
        aria-controls={input.id}
        title={label}
        onClick={() => setVisible((current) => !current)}
        className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-theme text-text-dim hover:text-text hover:bg-surface-alt/70 transition-[color,background-color,transform] active:scale-95 cursor-pointer"
      >
        <ToggleIcon className="w-4 h-4" />
      </button>
    </div>
  );
}
