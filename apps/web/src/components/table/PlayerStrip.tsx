"use client";

import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { formatMoney, toBanglaDigits } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import type { TableModel } from "@/lib/table/model";

export function PlayerStrip({ model }: { model: TableModel }) {
  const { t, locale } = useI18n();
  const game = model.game;
  return (
    <section
      aria-labelledby="players-title"
      className="rounded-card border border-line bg-surface p-4 shadow-soft"
    >
      <h2 id="players-title" className="mb-3 text-base font-bold">
        {t("table.players")}
      </h2>
      <ul className="grid grid-cols-1 gap-2 min-[440px]:grid-cols-2 lg:grid-cols-1">
        {model.players.map((player) => {
          const state = game.players[player.seat];
          if (!state) return null;
          const active = game.activeSeat === player.seat && game.phase !== "over";
          const isYou = model.youSeat === player.seat;
          return (
            <li
              key={player.seat}
              data-testid={`player-seat-${player.seat}`}
              aria-current={active ? "true" : undefined}
              className={cn(
                "flex items-center justify-between gap-2 rounded-2xl border px-3 py-2",
                active ? "border-green bg-green-soft/50" : "border-line bg-soft/60",
                state.bankrupt && "opacity-60",
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <TokenBadge tokenId={player.tokenId} locale={locale} size="sm" />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1 text-sm font-bold leading-tight text-ink">
                    <span className="truncate">{player.name}</span>
                    {isYou ? (
                      <Chip tone="green" className="px-2 py-0 text-[10px]">
                        {t("table.you")}
                      </Chip>
                    ) : null}
                    {player.isHost ? (
                      <Chip tone="amber" className="px-2 py-0 text-[10px]">
                        {t("table.host")}
                      </Chip>
                    ) : null}
                    {player.isBot ? (
                      <Chip tone="info" className="px-2 py-0 text-[10px]">
                        <Icon name="bolt" size={10} />
                        {t("table.bot")}
                      </Chip>
                    ) : null}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] font-semibold text-muted">
                    {state.bankrupt ? (
                      <span className="text-red">{t("table.bankrupt")}</span>
                    ) : state.inJail ? (
                      <span className="inline-flex items-center gap-0.5 text-red">
                        <Icon name="key" size={11} />
                        {t("table.inJail")}
                      </span>
                    ) : null}
                    {state.jailCards > 0 ? (
                      <span>
                        {t("table.jailCards", {
                          count:
                            locale === "bn"
                              ? toBanglaDigits(String(state.jailCards))
                              : String(state.jailCards),
                        })}
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-semibold text-muted">{t("table.cash")}</p>
                <p className="money text-sm text-ink">{formatMoney(state.cash, locale)}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
