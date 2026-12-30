"use client";

import { LIMITS } from "@dmk/config";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { formatMoney, toBanglaDigits } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { isPlayersTurn, type TableCommand, type TableModel } from "@/lib/table/model";

export interface JailSheetProps {
  open: boolean;
  onClose: () => void;
  model: TableModel;
  onCommand: (command: TableCommand) => void;
  pending?: boolean;
}

export function JailSheet({ open, onClose, model, onCommand, pending = false }: JailSheetProps) {
  const { t, locale } = useI18n();
  const game = model.game;
  const jailed = model.players.filter((player) => {
    const state = game.players[player.seat];
    return state && state.inJail && !state.bankrupt;
  });
  const youAreIn = model.youSeat !== null && jailed.some((player) => player.seat === model.youSeat);
  const myState = model.youSeat !== null ? game.players[model.youSeat] : null;
  const canAct = isPlayersTurn(model) && game.phase === "roll";
  const version = game.version;

  function send(type: "PAY_BAIL" | "USE_JAIL_CARD") {
    onCommand({ type, expectedVersion: version } as TableCommand);
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("jail.title")}
      closeLabel={t("common.close")}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t("common.close")}
        </Button>
      }
    >
      {jailed.length === 0 ? (
        <p className="text-muted">{t("jail.nobody")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {youAreIn && myState ? (
            <div className="rounded-2xl border border-red/30 bg-red-soft p-3">
              <p className="font-semibold text-ink">{t("jail.youIn")}</p>
              <p className="mt-1 text-sm text-muted">{t("jail.rollHint")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  disabled={pending || !canAct}
                  onClick={() => send("PAY_BAIL")}
                >
                  <Icon name="coin" size={18} />
                  {t("table.payBail", { price: formatMoney(LIMITS.jailBail, locale) })}
                </Button>
                {myState.jailCards > 0 ? (
                  <Button
                    variant="secondary"
                    disabled={pending || !canAct}
                    onClick={() => send("USE_JAIL_CARD")}
                  >
                    <Icon name="key" size={18} />
                    {t("table.useJailCard")}
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
          <ul className="flex flex-col gap-2">
            {jailed.map((player) => {
              const state = game.players[player.seat]!;
              return (
                <li
                  key={player.seat}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-soft px-3 py-2"
                >
                  <span className="flex items-center gap-2 font-semibold text-ink">
                    <TokenBadge tokenId={player.tokenId} locale={locale} size="sm" />
                    {t("jail.other", { name: player.name })}
                  </span>
                  <span className="text-xs font-semibold text-muted">
                    {t("jail.turns", {
                      turns:
                        locale === "bn"
                          ? toBanglaDigits(String(state.jailTurns))
                          : String(state.jailTurns),
                    })}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
