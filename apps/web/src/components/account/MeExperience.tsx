"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { useAccountSession } from "@/lib/account/useAccountSession";
import {
  accountsEnabled,
  accountErrorCode,
  accountErrorText,
  defaultAccountClient,
  type AccountClient,
} from "@/lib/account";
import { formatDate } from "@/lib/format";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { AccountDisabled } from "./AccountDisabled";
import { GuestProfileCard } from "./GuestProfileCard";

export interface MeExperienceProps {
  enabled?: boolean;
  client?: AccountClient;
}

export function MeExperience({
  enabled = accountsEnabled(),
  client = defaultAccountClient,
}: MeExperienceProps) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { session, reload, clear } = useAccountSession(enabled, client);
  const [pendingAction, setPendingAction] = useState<"logout" | "logoutAll" | "delete" | null>(
    null,
  );
  const [actionError, setActionError] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  async function logOut(all: boolean) {
    if (pendingAction) return;
    setPendingAction(all ? "logoutAll" : "logout");
    setActionError(null);
    setNotice(null);
    try {
      if (all) await client.logoutAll();
      else await client.logout();
      clear();
      setNotice("me.loggedOut");
    } catch (error: unknown) {
      if (accountErrorCode(error) === "UNAUTHENTICATED") {
        clear();
      } else {
        setActionError(accountErrorText(error));
      }
    } finally {
      setPendingAction(null);
    }
  }

  async function deleteAccount() {
    if (session.status !== "authed" || pendingAction) return;
    if (confirmText.trim() !== session.account.userId) return;
    setPendingAction("delete");
    setActionError(null);
    try {
      await client.deleteAccount();
      setDeleteOpen(false);
      clear();
      router.push("/");
    } catch (error: unknown) {
      if (accountErrorCode(error) === "UNAUTHENTICATED") {
        setDeleteOpen(false);
        clear();
      } else {
        setActionError(accountErrorText(error));
      }
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <main className="flex flex-col gap-6 pt-6 sm:pt-8">
      <header className="flex flex-col items-start gap-3">
        <Chip tone="green">
          <Icon name="users" size={16} />
          {t("me.eyebrow")}
        </Chip>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{t("me.title")}</h1>
        <p className="max-w-2xl text-lg text-ink">{t("me.lead")}</p>
      </header>

      {!enabled || session.status === "disabled" ? (
        <AccountDisabled />
      ) : session.status === "loading" ? (
        <Card>
          <p role="status" className="font-semibold text-ink">
            {t("common.loading")}
          </p>
        </Card>
      ) : session.status === "error" ? (
        <Card>
          <p role="alert" className="font-semibold text-red">
            {t("me.loadError")} · {t(accountErrorText({ code: session.code }))}
          </p>
          <Button variant="secondary" className="mt-3" onClick={reload}>
            <Icon name="play" size={18} />
            {t("common.retry")}
          </Button>
        </Card>
      ) : session.status === "guest" ? (
        <div className="flex flex-col gap-4">
          {notice ? (
            <p
              role="status"
              className="rounded-xl border border-green/30 bg-green-soft px-4 py-3 text-sm font-semibold text-green"
            >
              {t(notice)}
            </p>
          ) : null}
          <Card tone="cream" className="border-amber/50" data-testid="guest-prompt">
            <h2 className="text-xl font-bold">{t("me.guestTitle")}</h2>
            <p className="mt-2 text-base text-ink">{t("me.guestBody")}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/login"
                className="btn-lip inline-flex min-h-12 items-center justify-center gap-2 rounded-btn bg-green px-5 font-semibold text-white hover:bg-green-2"
              >
                <Icon name="key" size={18} />
                {t("account.loginLink")}
              </Link>
              <Link
                href="/login?mode=signup"
                className="btn-lip inline-flex min-h-12 items-center justify-center gap-2 rounded-btn border border-line bg-surface px-5 font-semibold text-ink hover:bg-soft"
              >
                <Icon name="users" size={18} />
                {t("account.signupLink")}
              </Link>
            </div>
            <p className="mt-3 text-sm text-muted">{t("account.privacyNote")}</p>
          </Card>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card data-testid="account-profile">
            <h2 className="text-xl font-bold">{t("me.profileTitle")}</h2>
            <dl className="mt-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-soft px-4 py-3">
                <dt className="text-sm font-semibold text-muted">{t("me.displayNameLabel")}</dt>
                <dd className="text-lg font-extrabold text-ink" data-testid="profile-display-name">
                  {session.account.displayName}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-soft px-4 py-3">
                <dt className="text-sm font-semibold text-muted">{t("me.userIdLabel")}</dt>
                <dd className="font-latin font-bold text-ink" data-testid="profile-user-id">
                  @{session.account.userId}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-soft px-4 py-3">
                <dt className="text-sm font-semibold text-muted">{t("auth.eyebrow")}</dt>
                <dd className="text-sm font-semibold text-ink">
                  {t("me.memberSince", {
                    date: formatDate(session.account.createdAt, locale),
                  })}
                </dd>
              </div>
            </dl>
            <Link
              href="/me/matches"
              className="btn-lip mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-btn bg-green px-5 font-semibold text-white hover:bg-green-2"
            >
              <Icon name="deed" size={18} />
              {t("me.historyLink")}
            </Link>
          </Card>

          <div className="flex flex-col gap-5">
            {notice ? (
              <p
                role="status"
                className="rounded-xl border border-green/30 bg-green-soft px-4 py-3 text-sm font-semibold text-green"
              >
                {t(notice)}
              </p>
            ) : null}
            <Card>
              <h2 className="text-xl font-bold">{t("me.sessionTitle")}</h2>
              <p className="mt-1 text-sm text-muted">{t("me.sessionBody")}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  variant="secondary"
                  disabled={pendingAction !== null}
                  onClick={() => void logOut(false)}
                >
                  <Icon name="key" size={18} />
                  {pendingAction === "logout" ? t("auth.pending") : t("me.logout")}
                </Button>
                <Button
                  variant="secondary"
                  disabled={pendingAction !== null}
                  onClick={() => void logOut(true)}
                >
                  <Icon name="close" size={18} />
                  {pendingAction === "logoutAll" ? t("auth.pending") : t("me.logoutAll")}
                </Button>
              </div>
              {actionError && !deleteOpen ? (
                <p role="alert" className="mt-3 text-sm font-semibold text-red">
                  {t(actionError)}
                </p>
              ) : null}
            </Card>

            <Card tone="cream" className="border-red/40">
              <h2 className="text-xl font-bold text-red">{t("me.dangerTitle")}</h2>
              <p className="mt-2 text-sm text-ink">{t("me.dangerBody")}</p>
              <Button
                variant="danger"
                className="mt-4"
                onClick={() => {
                  setConfirmText("");
                  setActionError(null);
                  setDeleteOpen(true);
                }}
              >
                <Icon name="close" size={18} />
                {t("me.deleteButton")}
              </Button>
            </Card>
          </div>
        </div>
      )}

      {enabled ? <GuestProfileCard /> : null}

      <p className="text-sm text-muted">{t("account.privacyNote")}</p>

      {session.status === "authed" ? (
        <Sheet
          open={deleteOpen}
          destructive
          onClose={() => {
            if (pendingAction !== "delete") setDeleteOpen(false);
          }}
          title={t("me.deleteSheetTitle")}
          closeLabel={t("common.close")}
          footer={
            <>
              <Button
                variant="secondary"
                disabled={pendingAction === "delete"}
                onClick={() => setDeleteOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                variant="danger"
                disabled={
                  pendingAction === "delete" || confirmText.trim() !== session.account.userId
                }
                onClick={() => void deleteAccount()}
              >
                <Icon name="close" size={18} />
                {pendingAction === "delete" ? t("me.deleting") : t("me.deleteConfirmButton")}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <p className="text-sm text-ink">
              {t("me.deleteSheetBody", { userId: session.account.userId })}
            </p>
            <TextField
              label={t("me.deleteConfirmLabel")}
              value={confirmText}
              autoComplete="off"
              spellCheck={false}
              inputClassName="font-latin"
              onChange={(event) => setConfirmText(event.target.value)}
            />
            {actionError ? (
              <p role="alert" className="text-sm font-semibold text-red">
                {t(actionError)}
              </p>
            ) : null}
          </div>
        </Sheet>
      ) : null}
    </main>
  );
}
