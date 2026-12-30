"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { useAccountSession } from "@/lib/account/useAccountSession";
import {
  accountsEnabled,
  accountErrorCode,
  accountErrorText,
  defaultAccountClient,
  type AccountClient,
  type MatchDetail,
  type MatchListEntry,
  type MatchPage,
  type MatchSummary,
} from "@/lib/account";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { AccountDisabled } from "./AccountDisabled";

export interface HistoryExperienceProps {
  enabled?: boolean;
  client?: AccountClient;
}

const PAGE_SIZE = 20;

function endReasonText(reason: MatchListEntry["endReason"] | MatchDetail["endReason"]): MessageKey {
  return reason === "last-standing" ? "history.endLastStanding" : "history.endNetWorth";
}

export function HistoryExperience({
  enabled = accountsEnabled(),
  client = defaultAccountClient,
}: HistoryExperienceProps) {
  const { t, locale } = useI18n();
  const { session, reload, clear } = useAccountSession(enabled, client);
  const [items, setItems] = useState<MatchListEntry[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [summary, setSummary] = useState<MatchSummary | null>(null);
  const [listState, setListState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [listError, setListError] = useState<MessageKey | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<MessageKey | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [detailState, setDetailState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [detailAttempt, setDetailAttempt] = useState(0);

  const sessionStatus = session.status;

  useEffect(() => {
    if (!enabled || sessionStatus !== "authed") return;
    let cancelled = false;
    setListState("loading");
    setListError(null);
    client
      .listMatches({ limit: PAGE_SIZE })
      .then((page: MatchPage) => {
        if (cancelled) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setSummary(page.summary);
        setListState("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (accountErrorCode(error) === "UNAUTHENTICATED") {
          clear();
          return;
        }
        setListError(accountErrorText(error));
        setListState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, clear, client, enabled, sessionStatus]);

  useEffect(() => {
    if (!detailId) return;
    let cancelled = false;
    setDetailState("loading");
    setDetail(null);
    client
      .getMatch(detailId)
      .then((match) => {
        if (cancelled) return;
        setDetail(match);
        setDetailState("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setDetailState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [client, detailAttempt, detailId]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await client.listMatches({ limit: PAGE_SIZE, cursor: nextCursor });
      setItems((previous) => [...previous, ...page.items]);
      setNextCursor(page.nextCursor);
      setSummary(page.summary);
    } catch (error: unknown) {
      if (accountErrorCode(error) === "UNAUTHENTICATED") clear();
      else setMoreError(accountErrorText(error));
    } finally {
      setLoadingMore(false);
    }
  }, [clear, client, loadingMore, nextCursor]);

  function closeDetail() {
    setDetailId(null);
    setDetail(null);
    setDetailState("idle");
  }

  return (
    <main className="flex flex-col gap-6 pt-6 sm:pt-8">
      <header className="flex flex-col items-start gap-3">
        <Chip tone="green">
          <Icon name="deed" size={16} />
          {t("history.eyebrow")}
        </Chip>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{t("history.title")}</h1>
        <p className="max-w-2xl text-lg text-ink">{t("history.lead")}</p>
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
            {t("me.loadError")}
          </p>
          <Button variant="secondary" className="mt-3" onClick={reload}>
            <Icon name="play" size={18} />
            {t("common.retry")}
          </Button>
        </Card>
      ) : session.status === "guest" ? (
        <Card tone="cream" className="border-amber/50" data-testid="guest-prompt">
          <h2 className="text-xl font-bold">{t("account.guestPromptTitle")}</h2>
          <p className="mt-2 text-base text-ink">{t("account.guestPromptBody")}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="btn-lip inline-flex min-h-12 items-center justify-center gap-2 rounded-btn bg-green px-5 font-semibold text-white hover:bg-green-2"
            >
              <Icon name="key" size={18} />
              {t("account.loginLink")}
            </Link>
            <Link
              href="/me"
              className="btn-lip inline-flex min-h-12 items-center justify-center gap-2 rounded-btn border border-line bg-surface px-5 font-semibold text-ink hover:bg-soft"
            >
              {t("account.goToAccount")}
            </Link>
          </div>
        </Card>
      ) : (
        <>
          {summary ? (
            <section aria-label={t("history.summaryLabel")} data-testid="history-summary">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Card tone="surface" className="p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t("history.summaryPlayed")}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-ink" data-testid="summary-played">
                    {formatNumber(summary.played, locale)}
                  </p>
                </Card>
                <Card tone="surface" className="p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t("history.summaryWins")}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-green" data-testid="summary-wins">
                    {formatNumber(summary.wins, locale)}
                  </p>
                </Card>
                <Card tone="surface" className="p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t("history.summaryTotalNetWorth")}
                  </p>
                  <p className="money mt-1 text-xl text-ink" data-testid="summary-total-net-worth">
                    {formatMoney(summary.totalNetWorth, locale)}
                  </p>
                </Card>
                <Card tone="surface" className="p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t("history.summaryBestNetWorth")}
                  </p>
                  <p className="money mt-1 text-xl text-ink" data-testid="summary-best-net-worth">
                    {formatMoney(summary.bestNetWorth, locale)}
                  </p>
                </Card>
              </div>
            </section>
          ) : null}

          <section aria-labelledby="history-list-title">
            <h2 id="history-list-title" className="text-2xl font-bold">
              {t("history.listTitle")}
            </h2>

            {listState === "loading" || listState === "idle" ? (
              <Card className="mt-3">
                <p role="status" className="font-semibold text-ink">
                  {t("common.loading")}
                </p>
              </Card>
            ) : listState === "error" ? (
              <Card className="mt-3">
                <p role="alert" className="font-semibold text-red">
                  {t("history.loadError")}
                  {listError ? ` · ${t(listError)}` : ""}
                </p>
                <Button
                  variant="secondary"
                  className="mt-3"
                  onClick={() => setAttempt((value) => value + 1)}
                >
                  <Icon name="play" size={18} />
                  {t("common.retry")}
                </Button>
              </Card>
            ) : items.length === 0 ? (
              <Card tone="soft" className="mt-3" data-testid="history-empty">
                <h3 className="text-lg font-bold">{t("history.empty")}</h3>
                <p className="mt-1 text-sm text-ink">{t("history.emptyHint")}</p>
                <Link
                  href="/play/local"
                  className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-green underline decoration-green/40 underline-offset-4 hover:decoration-green"
                >
                  <Icon name="dice" size={18} />
                  {t("account.practiceLink")}
                </Link>
              </Card>
            ) : (
              <>
                <ul className="mt-3 flex flex-col gap-3" data-testid="history-list">
                  {items.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setDetailId(entry.id);
                          setDetailAttempt(0);
                        }}
                        aria-label={`${t("history.openDetail")}: ${entry.roomCode}`}
                        className="flex w-full flex-col gap-2 rounded-card border border-line bg-surface p-4 text-left shadow-soft transition-colors hover:border-green/50"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-latin text-base font-bold text-ink">
                              {t("history.roomLabel", { code: entry.roomCode })}
                            </span>
                            <span className="text-sm text-muted">
                              {formatDate(entry.endedAt, locale)}
                            </span>
                          </span>
                          <Chip
                            tone={entry.isWinner ? "green" : entry.bankrupt ? "red" : "neutral"}
                          >
                            {entry.isWinner
                              ? t("history.winner")
                              : entry.bankrupt
                                ? t("history.bankrupt")
                                : t("history.lost")}
                          </Chip>
                        </div>
                        <p className="text-sm text-muted">
                          {t("history.playersCount", {
                            count: formatNumber(entry.playerCount, locale),
                          })}{" "}
                          ·{" "}
                          {t("history.roundsCount", {
                            count: formatNumber(entry.rounds, locale),
                          })}{" "}
                          · {t(endReasonText(entry.endReason))}
                        </p>
                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                          <span className="text-muted">
                            {t("history.netWorth")}:{" "}
                            <strong className="money text-ink">
                              {formatMoney(entry.finalNetWorth, locale)}
                            </strong>
                          </span>
                          <span className="text-muted">
                            {t("history.cash")}:{" "}
                            <strong className="money text-ink">
                              {formatMoney(entry.finalCash, locale)}
                            </strong>
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
                {moreError ? (
                  <p role="alert" className="mt-3 text-sm font-semibold text-red">
                    {t(moreError)}
                  </p>
                ) : null}
                {nextCursor ? (
                  <div className="mt-4">
                    <Button
                      variant="secondary"
                      disabled={loadingMore}
                      onClick={() => void loadMore()}
                    >
                      <Icon name="play" size={18} />
                      {loadingMore ? t("history.loadingMore") : t("history.loadMore")}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </section>

          <p className="text-sm text-muted">{t("account.privacyNote")}</p>
        </>
      )}

      <Sheet
        open={detailId !== null}
        onClose={closeDetail}
        title={t("history.detailTitle")}
        closeLabel={t("history.closeDetail")}
        footer={
          <Button variant="secondary" onClick={closeDetail}>
            {t("common.close")}
          </Button>
        }
      >
        {detailState === "loading" || detailState === "idle" ? (
          <p role="status" className="font-semibold text-ink">
            {t("history.detailLoading")}
          </p>
        ) : detailState === "error" ? (
          <div>
            <p role="alert" className="font-semibold text-red">
              {t("history.detailError")}
            </p>
            <Button
              variant="secondary"
              className="mt-3"
              onClick={() => setDetailAttempt((value) => value + 1)}
            >
              {t("common.retry")}
            </Button>
          </div>
        ) : detail ? (
          <div className="flex flex-col gap-4" data-testid="detail-body">
            <div className="rounded-2xl bg-soft px-4 py-3">
              <p className="font-latin text-base font-bold text-ink" data-testid="detail-room">
                {t("history.roomLabel", { code: detail.roomCode })}
              </p>
              <p className="mt-1 text-sm text-muted">
                {formatDate(detail.endedAt, locale)} ·{" "}
                {t("history.roundsCount", {
                  count: formatNumber(detail.round, locale),
                })}{" "}
                · {t(endReasonText(detail.endReason))}
              </p>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-bold text-ink">{t("history.detailSeats")}</h3>
              <ul className="flex flex-col gap-2" data-testid="detail-seats">
                {detail.seats.map((seat) => (
                  <li
                    key={seat.seat}
                    className={cn(
                      "flex flex-col gap-1.5 rounded-2xl border px-3 py-2",
                      seat.isYou ? "border-green bg-green-soft/50" : "border-line bg-soft/60",
                      seat.bankrupt && "opacity-75",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-ink">
                        {seat.displayName}
                        {seat.isYou ? <Chip tone="green">{t("history.detailYou")}</Chip> : null}
                        {seat.isWinner ? <Chip tone="green">{t("history.winner")}</Chip> : null}
                        {seat.bankrupt ? <Chip tone="red">{t("history.bankrupt")}</Chip> : null}
                      </span>
                      <span className="money text-sm text-ink">
                        {formatMoney(seat.finalNetWorth, locale)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                      <span>
                        {t("history.cash")} {formatMoney(seat.finalCash, locale)}
                      </span>
                      <span>
                        {t("history.detailTitles", {
                          count: formatNumber(seat.titles, locale),
                        })}
                      </span>
                      <span>
                        {t("history.detailBuildings", {
                          count: formatNumber(seat.buildings, locale),
                        })}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </Sheet>
    </main>
  );
}
