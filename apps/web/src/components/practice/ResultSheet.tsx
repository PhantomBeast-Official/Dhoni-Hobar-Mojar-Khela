"use client";

import { netWorthBreakdown, type GameState } from "@dmk/engine";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { formatMoney, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import type { TableModel } from "@/lib/table/model";

export interface ResultSheetProps {
  open: boolean;
  onClose: () => void;
  model: TableModel;
  onPlayAgain: () => void;
  onNewSetup: () => void;
}

export function ResultSheet({ open, onClose, model, onPlayAgain, onNewSetup }: ResultSheetProps) {
  const { t, locale } = useI18n();
  const game = model.game;
  const state = game as unknown as GameState;
  const winner =
    game.winner !== null ? model.players.find((player) => player.seat === game.winner) : null;
  const standings = model.players
    .map((player) => {
      const playerState = game.players[player.seat]!;
      const breakdown = netWorthBreakdown(state, player.seat);
      const turns = game.stats[player.seat]?.turnsTaken ?? 0;
      return { player, playerState, breakdown, turns };
    })
    .sort((a, b) => b.breakdown.total - a.breakdown.total);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("result.title")}
      closeLabel={t("result.close")}
      footer={
        <>
          <Button variant="secondary" onClick={onNewSetup}>
            {t("result.newSetup")}
          </Button>
          <Button variant="primary" onClick={onPlayAgain}>
            <Icon name="play" size={18} />
            {t("result.playAgain")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4" data-testid="result-sheet">
        <div className="rounded-2xl border border-amber/50 bg-cream p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t("result.roundsPlayed", { count: formatNumber(game.round, locale) })}
          </p>
          <p className="mt-1 text-xl font-extrabold text-ink" data-testid="result-winner">
            {winner ? t("result.winner", { name: winner.name }) : t("result.noWinner")}
          </p>
        </div>
        <section aria-label={t("result.standings")}>
          <h3 className="mb-2 text-sm font-bold text-ink">{t("result.standings")}</h3>
          <ol className="flex flex-col gap-2" data-testid="result-standings">
            {standings.map(({ player, playerState, breakdown, turns }, index) => (
              <li
                key={player.seat}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-2xl border px-3 py-2",
                  index === 0 ? "border-green bg-green-soft/50" : "border-line bg-soft/60",
                  playerState.bankrupt && "opacity-70",
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="w-4 text-sm font-bold text-muted">
                    {formatNumber(index + 1, locale)}
                  </span>
                  <TokenBadge tokenId={player.tokenId} locale={locale} size="sm" />
                  <div>
                    <p className="text-sm font-bold text-ink">{player.name}</p>
                    <p className="text-[11px] font-semibold text-muted">
                      {t("result.turns", {
                        count: formatNumber(turns, locale),
                      })}
                      {playerState.bankrupt ? ` · ${t("table.bankrupt")}` : ""}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-semibold text-muted">{t("result.netWorth")}</p>
                  <p className="money text-sm text-ink">{formatMoney(breakdown.total, locale)}</p>
                  <p className="text-[10px] text-muted">
                    {t("result.cash")} {formatMoney(playerState.cash, locale)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Sheet>
  );
}
