"use client";

import { passwordPolicyError } from "@/lib/auth/password-policy";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Ticket, UserPlus, ArrowLeft } from "lucide-react";
import { Notice } from "@/components/shared/Notice";
import { AuthShell, AuthSubmitButton, type AuthSiteProps } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { ThemeLoginHero } from "@/components/theme/ThemeDecor";
import { registerAction } from "@/app/actions/invite";

interface RegisterFormProps extends AuthSiteProps {
  /** Global admin toggle — when off, the form is replaced by a notice. */
  registrationEnabled: boolean;
}

const inputCls =
  "w-full min-h-[46px] py-3 border border-input-border rounded-theme outline-none focus:ring-[3px] focus:ring-primary/[0.18] focus:border-primary transition-[border-color,box-shadow] text-base sm:text-sm bg-input-bg text-text placeholder:text-text-dim";

/**
 * Re-group free-form code input as XXXX-XXXX-XXXX while typing. The character
 * filter mirrors INVITE_CODE_ALPHABET in src/lib/auth/invites.ts (no 0/O 1/I/L U).
 */
function formatCodeInput(value: string): string {
  const raw = value.toUpperCase().replace(/[^23456789ABCDEFGHJKMNPQRSTVWXYZ]/g, "").slice(0, 12);
  return raw.replace(/(.{4})(?=.)/g, "$1-");
}

export function RegisterForm({ registrationEnabled, ...site }: RegisterFormProps) {
  const t = useTranslations("register");
  const router = useRouter();
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const formData = new FormData(e.currentTarget);
    const username = (formData.get("username") as string)?.trim();
    const password = formData.get("password") as string;
    const confirm = formData.get("confirm") as string;

    if (!code || !username || !password) {
      setError(t("errorEmpty"));
      return;
    }
    if (password !== confirm) {
      setError(t("errorPasswordMismatch"));
      return;
    }
    const policy = passwordPolicyError(password);
    if (policy) {
      setError(t(policy === "tooShort" ? "errorPasswordTooShort" : "errorPasswordTooLong"));
      return;
    }
    if (!/^[a-zA-Z0-9_-]{3,20}$/.test(username)) {
      setError(t("errorUsernameFormat"));
      return;
    }

    startTransition(async () => {
      try {
        const result = await registerAction(formData);
        if (result.success) {
          router.push("/login?reason=registered");
        } else {
          setError(result.error || t("errorUnknown"));
        }
      } catch {
        setError(t("errorUnknown"));
      }
    });
  }

  return (
    <AuthShell
      {...site}
      hero={<ThemeLoginHero />}
      icon={<UserPlus className="w-8 h-8" strokeWidth={1.75} />}
      subtitle={t("subtitle")}
    >
      {!registrationEnabled ? (
        <>
          <Notice variant="info">{t("noticeDisabled")}</Notice>
          <Link
            href="/login"
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 text-sm text-primary hover:underline font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            {t("backToLogin")}
          </Link>
        </>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {error && <Notice variant="error">{error}</Notice>}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="code" className="text-xs text-text-muted font-medium">
              {t("inviteCode")}
            </label>
            <div className="relative">
              <Ticket className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-dim" />
              <input
                id="code"
                name="code"
                type="text"
                value={code}
                onChange={(e) => setCode(formatCodeInput(e.target.value))}
                placeholder="XXXX-XXXX-XXXX"
                required
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                aria-describedby="code-hint"
                className={`${inputCls} pl-11 pr-3.5 font-theme-mono tracking-wider`}
              />
            </div>
            <p id="code-hint" className="text-[11px] text-text-dim">{t("inviteCodeHint")}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="username" className="text-xs text-text-muted font-medium">
                {t("username")}
              </label>
              <input
                id="username"
                name="username"
                type="text"
                required
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                aria-describedby="username-hint"
                className={`${inputCls} px-3.5`}
              />
              <p id="username-hint" className="text-[11px] text-text-dim">{t("usernamePlaceholder")}</p>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="displayName" className="text-xs text-text-muted font-medium">
                {t("displayName")}
              </label>
              <input
                id="displayName"
                name="displayName"
                type="text"
                maxLength={30}
                autoComplete="nickname"
                enterKeyHint="next"
                aria-describedby="display-name-hint"
                className={`${inputCls} px-3.5`}
              />
              <p id="display-name-hint" className="text-[11px] text-text-dim">{t("displayNamePlaceholder")}</p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-xs text-text-muted font-medium">
              {t("password")}
            </label>
            <PasswordInput
              id="password"
              name="password"
              placeholder={t("passwordPlaceholder")}
              required
              autoComplete="new-password"
              enterKeyHint="next"
              showLabel={t("showPassword")}
              hideLabel={t("hidePassword")}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm" className="text-xs text-text-muted font-medium">
              {t("confirmPassword")}
            </label>
            <PasswordInput
              id="confirm"
              name="confirm"
              placeholder={t("confirmPasswordPlaceholder")}
              required
              autoComplete="new-password"
              enterKeyHint="go"
              showLabel={t("showPassword")}
              hideLabel={t("hidePassword")}
            />
          </div>

          <AuthSubmitButton pending={isPending}>
            {isPending ? t("submitting") : t("submit")}
          </AuthSubmitButton>

          <p className="text-xs text-text-muted text-center border-t border-border pt-2">
            {t("haveAccountPrompt")}{" "}
            <Link href="/login" className="min-h-[40px] inline-flex items-center text-primary hover:underline font-semibold">
              {t("goToLogin")}
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
