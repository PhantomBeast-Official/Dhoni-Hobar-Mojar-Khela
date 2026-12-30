"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { TextField } from "@/components/ui/TextField";
import {
  AccountApiError,
  accountsEnabled,
  accountErrorCode,
  accountErrorText,
  defaultAccountClient,
  fieldIssueText,
  type AccountClient,
  type AccountInfo,
} from "@/lib/account";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { AccountDisabled } from "./AccountDisabled";

export type AuthMode = "login" | "signup" | "recover";

export interface AuthExperienceProps {
  enabled?: boolean;
  client?: AccountClient;
  initialMode?: AuthMode;
  onAuthenticated?: (account: AccountInfo) => void;
}

const USER_ID_RE = /^[a-z][a-z0-9_]{3,19}$/;
const TABS: Array<{ mode: AuthMode; label: MessageKey }> = [
  { mode: "login", label: "auth.tabLogin" },
  { mode: "signup", label: "auth.tabSignup" },
  { mode: "recover", label: "auth.tabRecover" },
];

const INTRO_KEYS: Record<AuthMode, MessageKey> = {
  login: "auth.loginIntro",
  signup: "auth.signupIntro",
  recover: "auth.recoverIntro",
};

function isValidDisplayName(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 2 && trimmed.length <= 24;
}

function isValidPassword(value: string): boolean {
  return value.length >= 8 && value.length <= 128;
}

export function AuthExperience({
  enabled = accountsEnabled(),
  client = defaultAccountClient,
  initialMode = "login",
  onAuthenticated,
}: AuthExperienceProps) {
  const { t } = useI18n();
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [userId, setUserId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [errors, setErrors] = useState<Partial<Record<string, MessageKey>>>({});
  const [formError, setFormError] = useState<MessageKey | null>(null);
  const [pending, setPending] = useState(false);
  const [issued, setIssued] = useState<{ code: string; kind: "signup" | "recover" } | null>(null);
  const [copied, setCopied] = useState(false);

  if (!enabled) return <AccountDisabled />;

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrors({});
    setFormError(null);
    setIssued(null);
    setCopied(false);
  }

  async function copyCode(code: string) {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        setCopied(true);
      }
    } catch {
      setCopied(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const nextErrors: Partial<Record<string, MessageKey>> = {};
    const cleanUserId = userId.trim();
    if (mode === "login") {
      if (!cleanUserId) nextErrors.userId = "auth.validation.loginUserId";
      if (!password) nextErrors.password = "auth.validation.loginPassword";
    } else if (mode === "signup") {
      if (!USER_ID_RE.test(cleanUserId)) nextErrors.userId = "auth.validation.userId";
      if (!isValidDisplayName(displayName)) nextErrors.displayName = "auth.validation.displayName";
      if (!isValidPassword(password)) nextErrors.password = "auth.validation.password";
    } else {
      if (!USER_ID_RE.test(cleanUserId)) nextErrors.userId = "auth.validation.userId";
      if (recoveryCode.trim().length < 8 || recoveryCode.trim().length > 32) {
        nextErrors.recoveryCode = "auth.validation.recoveryCode";
      }
      if (!isValidPassword(newPassword)) nextErrors.newPassword = "auth.validation.password";
    }
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      if (mode === "login") {
        const result = await client.login({ userId: cleanUserId, password });
        onAuthenticated?.(result.account);
        router.push("/me");
        return;
      }
      if (mode === "signup") {
        const result = await client.signup({
          userId: cleanUserId,
          displayName: displayName.trim(),
          password,
        });
        setPassword("");
        setCopied(false);
        setIssued({ code: result.recoveryCode, kind: "signup" });
        return;
      }
      const result = await client.recover({
        userId: cleanUserId,
        recoveryCode: recoveryCode.trim(),
        newPassword,
      });
      setRecoveryCode("");
      setNewPassword("");
      setCopied(false);
      setIssued({ code: result.recoveryCode, kind: "recover" });
    } catch (error: unknown) {
      if (error instanceof AccountApiError && error.code === "VALIDATION" && error.fields) {
        const mapped: Partial<Record<string, MessageKey>> = {};
        for (const [field, issue] of Object.entries(error.fields)) {
          mapped[field === "newPassword" ? "newPassword" : field] = fieldIssueText(issue);
        }
        if (Object.keys(mapped).length > 0) {
          setErrors(mapped);
        } else {
          setFormError(accountErrorText(error));
        }
      } else {
        if (accountErrorCode(error) === "UNAUTHENTICATED") {
          setFormError("error.account.unauthenticated");
        } else {
          setFormError(accountErrorText(error));
        }
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex flex-col gap-6 pt-6 sm:pt-8">
      <header className="flex flex-col items-start gap-3">
        <Chip tone="green">
          <Icon name="users" size={16} />
          {t("auth.eyebrow")}
        </Chip>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{t("auth.title")}</h1>
        <p className="max-w-2xl text-lg text-ink">{t("auth.lead")}</p>
      </header>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <Card>
          {issued ? (
            <div className="flex flex-col gap-4" data-testid="recovery-panel">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-green-soft text-green">
                  <Icon name="key" size={22} />
                </span>
                <div>
                  <h2 className="text-xl font-bold">{t("auth.recoveryTitle")}</h2>
                  <p className="mt-1 text-sm text-ink">
                    {issued.kind === "signup"
                      ? t("auth.recoveryBody")
                      : t("auth.recoveryAfterRecoverBody")}
                  </p>
                </div>
              </div>
              <p
                className="rounded-2xl border border-amber/50 bg-cream px-4 py-3 text-center font-latin text-2xl font-extrabold tracking-[0.18em] text-ink"
                data-testid="recovery-code"
              >
                {issued.code}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => void copyCode(issued.code)}>
                  <Icon name={copied ? "check" : "copy"} size={18} />
                  {copied ? t("auth.codeCopied") : t("auth.copyCode")}
                </Button>
                {issued.kind === "signup" ? (
                  <Button variant="brand" onClick={() => router.push("/me")}>
                    <Icon name="play" size={18} />
                    {t("account.goToAccount")}
                  </Button>
                ) : (
                  <Button variant="brand" onClick={() => switchMode("login")}>
                    <Icon name="key" size={18} />
                    {t("auth.goToLogin")}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div role="tablist" aria-label={t("auth.eyebrow")} className="flex flex-wrap gap-2">
                {TABS.map((tab) => (
                  <button
                    key={tab.mode}
                    type="button"
                    role="tab"
                    aria-selected={mode === tab.mode}
                    onClick={() => switchMode(tab.mode)}
                    className={
                      mode === tab.mode
                        ? "min-h-12 rounded-full border border-green bg-green-soft px-4 text-sm font-bold text-green"
                        : "min-h-12 rounded-full border border-line bg-soft px-4 text-sm font-semibold text-ink hover:border-green/50"
                    }
                  >
                    {t(tab.label)}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-sm text-muted">{t(INTRO_KEYS[mode])}</p>

              <form className="mt-4 flex flex-col gap-4" onSubmit={onSubmit} noValidate>
                <TextField
                  label={t("auth.userIdLabel")}
                  placeholder={t("auth.userIdPlaceholder")}
                  hint={mode === "login" ? undefined : t("auth.userIdHint")}
                  error={errors.userId ? t(errors.userId) : undefined}
                  value={userId}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  onChange={(event) => {
                    setUserId(event.target.value);
                    if (errors.userId) setErrors((prev) => ({ ...prev, userId: undefined }));
                  }}
                />

                {mode === "signup" ? (
                  <>
                    <TextField
                      label={t("auth.displayNameLabel")}
                      placeholder={t("auth.displayNamePlaceholder")}
                      hint={t("auth.displayNameHint")}
                      error={errors.displayName ? t(errors.displayName) : undefined}
                      value={displayName}
                      autoComplete="nickname"
                      maxLength={40}
                      onChange={(event) => {
                        setDisplayName(event.target.value);
                        if (errors.displayName) {
                          setErrors((prev) => ({ ...prev, displayName: undefined }));
                        }
                      }}
                    />
                    <TextField
                      label={t("auth.passwordLabel")}
                      placeholder={t("auth.passwordPlaceholder")}
                      hint={t("auth.passwordHint")}
                      type="password"
                      error={errors.password ? t(errors.password) : undefined}
                      value={password}
                      autoComplete="new-password"
                      onChange={(event) => {
                        setPassword(event.target.value);
                        if (errors.password) {
                          setErrors((prev) => ({ ...prev, password: undefined }));
                        }
                      }}
                    />
                  </>
                ) : null}

                {mode === "login" ? (
                  <TextField
                    label={t("auth.passwordLabel")}
                    placeholder={t("auth.passwordPlaceholder")}
                    type="password"
                    error={errors.password ? t(errors.password) : undefined}
                    value={password}
                    autoComplete="current-password"
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (errors.password) {
                        setErrors((prev) => ({ ...prev, password: undefined }));
                      }
                    }}
                  />
                ) : null}

                {mode === "recover" ? (
                  <>
                    <TextField
                      label={t("auth.recoveryCodeLabel")}
                      hint={t("auth.recoveryCodeHint")}
                      error={errors.recoveryCode ? t(errors.recoveryCode) : undefined}
                      value={recoveryCode}
                      autoComplete="off"
                      spellCheck={false}
                      inputClassName="font-latin tracking-[0.12em]"
                      onChange={(event) => {
                        setRecoveryCode(event.target.value);
                        if (errors.recoveryCode) {
                          setErrors((prev) => ({ ...prev, recoveryCode: undefined }));
                        }
                      }}
                    />
                    <TextField
                      label={t("auth.newPasswordLabel")}
                      placeholder={t("auth.passwordPlaceholder")}
                      hint={t("auth.passwordHint")}
                      type="password"
                      error={errors.newPassword ? t(errors.newPassword) : undefined}
                      value={newPassword}
                      autoComplete="new-password"
                      onChange={(event) => {
                        setNewPassword(event.target.value);
                        if (errors.newPassword) {
                          setErrors((prev) => ({ ...prev, newPassword: undefined }));
                        }
                      }}
                    />
                  </>
                ) : null}

                {formError ? (
                  <p
                    role="alert"
                    data-testid="auth-error"
                    className="rounded-xl border border-red/30 bg-red/5 px-3 py-2 text-sm font-semibold text-red"
                  >
                    {t(formError)}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" variant="brand" size="lg" disabled={pending}>
                    <Icon name={pending ? "clock" : "key"} size={20} />
                    {pending
                      ? t("auth.pending")
                      : mode === "login"
                        ? t("auth.loginButton")
                        : mode === "signup"
                          ? t("auth.signupButton")
                          : t("auth.recoverButton")}
                  </Button>
                  <Link
                    href="/"
                    className="inline-flex min-h-11 items-center px-2 font-semibold text-green underline decoration-green/40 underline-offset-4 hover:decoration-green"
                  >
                    {t("account.backHome")}
                  </Link>
                </div>
              </form>
            </>
          )}
        </Card>

        <Card tone="soft" className="h-fit">
          <h2 className="text-lg font-bold">{t("account.guestPromptTitle")}</h2>
          <p className="mt-2 text-sm text-ink">{t("account.guestPromptBody")}</p>
          <p className="mt-4 rounded-2xl border border-line bg-surface px-3 py-2 text-sm text-ink">
            <Icon name="key" size={16} className="mr-1.5 inline text-green" />
            {t("account.privacyNote")}
          </p>
          <Link
            href="/play/local"
            className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-green underline decoration-green/40 underline-offset-4 hover:decoration-green"
          >
            <Icon name="dice" size={18} />
            {t("account.practiceLink")}
          </Link>
        </Card>
      </div>
    </main>
  );
}
