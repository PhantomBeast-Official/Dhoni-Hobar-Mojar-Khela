"use client";

import { useEffect, useState } from "react";
import { LIMITS } from "@dmk/config";
import { TILES } from "@dmk/content";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { formatMoney, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { secondsLeft } from "@/lib/table/deadline";
import { playerName, type TableCommand, type TableModel } from "@/lib/table/model";
import { tileName } from "@/lib/table/tileLabel";

export interface AuctionSheetProps {
  open: boolean;
  onClose: () => void;
  model: TableModel;
  onCommand: (command: TableCommand) => void;
  pending?: boolean;
}

const QUICK_ADD = [10, 50, 100] as const;

export function AuctionSheet({
  open,
  onClose,
  model,
  onCommand,
  pending = false,
}: AuctionSheetProps) {
  const { t, locale } = useI18n();
  const game = model.game;
  const auction = game.auction;
  const myState = model.youSeat !== null ? game.players[model.youSeat] : null;

  const minBid = auction
    ? auction.leader === null
      ? auction.opening
      : auction.highBid + LIMITS.minBidIncrement
    : 0;

  const [bidInput, setBidInput] = useState(String(minBid));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (auction) {
      setBidInput(
        String(
          auction.leader === null ? auction.opening : auction.highBid + LIMITS.minBidIncrement,
        ),
      );
      setError(null);
    }
  }, [auction, open]);

  const eligible =
    auction !== null &&
    model.youSeat !== null &&
    myState !== null &&
    !myState.bankrupt &&
    auction.active.includes(model.youSeat) &&
    !auction.passed.includes(model.youSeat);
  const isLeader = auction !== null && model.youSeat !== null && auction.leader === model.youSeat;
  const canAct = eligible && !isLeader && !pending;

  function submitBid() {
    if (!auction || model.youSeat === null || !myState) return;
    const amount = Number(bidInput);
    if (bidInput.trim() === "" || !Number.isInteger(amount)) {
      setError(t("auction.errorWhole"));
      return;
    }
    if (amount < minBid) {
      setError(t("auction.errorLow", { price: formatMoney(minBid, locale) }));
      return;
    }
    if (amount > myState.cash) {
      setError(t("auction.errorHigh", { price: formatMoney(myState.cash, locale) }));
      return;
    }
    setError(null);
    onCommand({ type: "BID", amount, expectedVersion: game.version } as TableCommand);
  }

  const seconds = secondsLeft(model);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("auction.title")}
      closeLabel={t("common.close")}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t("common.close")}
        </Button>
      }
    >
      {!auction ? (
        <p className="text-muted">{t("auction.noAuction")}</p>
      ) : (
        <div className="flex flex-col gap-4" data-testid="auction-sheet">
          {(() => {
            const tile = TILES[auction.tile]!;
            return (
              <div className="flex items-start justify-between gap-3 rounded-2xl border border-amber/40 bg-cream p-3">
                <div>
                  <p className="text-xs font-semibold text-muted">{t("auction.tile")}</p>
                  <p className="text-lg font-bold text-ink">{tileName(tile, locale)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold text-muted">{t("auction.opening")}</p>
                  <p className="money text-lg text-green">{formatMoney(auction.opening, locale)}</p>
                </div>
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-muted">{t("auction.highBid")}</p>
              {auction.leader === null ? (
                <p className="font-semibold text-ink">{t("auction.noBid")}</p>
              ) : (
                <p className="font-bold text-ink">
                  {formatMoney(auction.highBid, locale)} · {playerName(model, auction.leader)}
                </p>
              )}
            </div>
            {seconds !== null ? (
              <Chip tone="amber">
                <Icon name="clock" size={14} />
                {t("auction.countdown", { seconds: formatNumber(seconds, locale) })}
              </Chip>
            ) : null}
          </div>

          <section aria-label={t("auction.bidders")}>
            <h3 className="text-sm font-bold text-ink">{t("auction.bidders")}</h3>
            <ul className="mt-2 flex flex-col gap-1.5">
              {auction.active.map((seat) => {
                const player = model.players.find((entry) => entry.seat === seat);
                const passed = auction.passed.includes(seat);
                const leader = auction.leader === seat;
                return (
                  <li
                    key={seat}
                    data-testid={`auction-bidder-${seat}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-soft px-3 py-1.5 text-sm"
                  >
                    <span className="flex items-center gap-2 font-semibold text-ink">
                      {player ? (
                        <TokenBadge tokenId={player.tokenId} locale={locale} size="sm" />
                      ) : null}
                      {playerName(model, seat)}
                    </span>
                    {leader ? (
                      <Chip tone="green" className="px-2 py-0 text-[11px]">
                        {t("auction.leader")}
                      </Chip>
                    ) : (
                      <Chip tone={passed ? "neutral" : "info"} className="px-2 py-0 text-[11px]">
                        {passed ? t("auction.passed") : t("auction.active")}
                      </Chip>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {model.youSeat === null ? (
            <p className="text-sm text-muted">{t("auction.watch")}</p>
          ) : isLeader ? (
            <p className="rounded-2xl bg-green-soft/60 p-3 text-sm font-semibold text-ink">
              {t("auction.youLead")}
            </p>
          ) : !eligible ? (
            <p className="text-sm text-muted">
              {auction.passed.includes(model.youSeat)
                ? t("auction.youPassed")
                : t("auction.notBidder")}
            </p>
          ) : (
            <form
              noValidate
              className="flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                submitBid();
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-muted">{t("auction.minBid")}</span>
                <span className="money text-ink">{formatMoney(minBid, locale)}</span>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">{t("auction.yourBid")}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={minBid}
                  step={1}
                  value={bidInput}
                  disabled={!canAct}
                  onChange={(event) => {
                    setBidInput(event.target.value);
                    if (error) setError(null);
                  }}
                  className="min-h-12 w-full rounded-btn border border-line bg-soft px-4 text-base font-bold text-ink focus:border-green"
                />
              </label>
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label={t("auction.quickAdd")}
              >
                {QUICK_ADD.map((step) => (
                  <button
                    key={step}
                    type="button"
                    disabled={!canAct}
                    onClick={() => {
                      const current = Number(bidInput);
                      const base = Number.isFinite(current) && current >= minBid ? current : minBid;
                      setBidInput(String(base + step));
                      if (error) setError(null);
                    }}
                    className="inline-flex min-h-11 items-center rounded-full border border-line bg-soft px-3 text-sm font-semibold text-ink hover:border-green/50 disabled:opacity-50"
                  >
                    +{formatNumber(step, locale)}
                  </button>
                ))}
              </div>
              {error ? (
                <p
                  role="alert"
                  className="rounded-2xl bg-red-soft px-3 py-2 text-sm font-semibold text-red"
                >
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" type="submit" disabled={!canAct}>
                  <Icon name="gavel" size={18} />
                  {t("auction.bidButton", {
                    price: formatMoney(
                      Number.isFinite(Number(bidInput)) ? Number(bidInput) : minBid,
                      locale,
                    ),
                  })}
                </Button>
                <Button
                  variant="secondary"
                  disabled={!canAct}
                  onClick={() => {
                    setError(null);
                    onCommand({ type: "PASS_BID", expectedVersion: game.version } as TableCommand);
                  }}
                >
                  {t("auction.passButton")}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </Sheet>
  );
}
