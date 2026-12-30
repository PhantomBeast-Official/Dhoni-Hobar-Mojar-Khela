"use client";

import { LIMITS } from "@dmk/config";
import { TILES } from "@dmk/content";
import type { Phase } from "@dmk/engine";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { formatMoney } from "@/lib/format";
import { useI18n, type MessageKey } from "@/lib/i18n";
import {
  activePlayer,
  isPlayersTurn,
  playerName,
  type TableCommand,
  type TableModel,
} from "@/lib/table/model";

export interface ActionDockProps {
  model: TableModel;
  onCommand: (command: TableCommand) => void;
  pending?: boolean;
  onOpenAssets?: () => void;
  onOpenAuction?: () => void;
  onOpenTrade?: () => void;
  onRematch?: () => void;
}

const PHASE_KEYS: Record<Phase, MessageKey> = {
  roll: "table.phase.roll",
  buy: "table.phase.buy",
  act: "table.phase.act",
  auction: "table.phase.auction",
  debt: "table.phase.debt",
  trade_wait: "table.phase.tradeWait",
  over: "table.phase.over",
};

export function ActionDock({
  model,
  onCommand,
  pending = false,
  onOpenAssets,
  onOpenAuction,
  onOpenTrade,
  onRematch,
}: ActionDockProps) {
  const { t, locale } = useI18n();
  const game = model.game;
  const active = activePlayer(model);
  const activeName = active?.name ?? "";
  const myState = model.youSeat !== null ? game.players[model.youSeat] : null;
  const yourTurn = isPlayersTurn(model);
  const disabled = pending;

  function send(body: { type: TableCommand["type"] } & Record<string, unknown>) {
    onCommand({ ...body, expectedVersion: game.version } as unknown as TableCommand);
  }

  const status = yourTurn ? t("table.yourTurn") : t("table.turnOf", { name: activeName });

  let body: React.ReactNode = null;

  if (model.paused) {
    body = <p className="text-sm font-semibold text-ink">{t("table.paused")}</p>;
  } else if (game.phase === "over") {
    const winner = game.winner !== null ? playerName(model, game.winner) : null;
    body = (
      <div className="flex flex-col gap-3">
        <p className="text-base font-bold text-ink" data-testid="winner-text">
          {winner ? t("table.winner", { name: winner }) : t("table.noWinner")}
        </p>
        <p className="text-sm text-muted">{t("table.overNote")}</p>
        {onRematch ? (
          <Button variant="primary" disabled={disabled} onClick={onRematch}>
            <Icon name="play" size={18} />
            {t("table.rematch")}
          </Button>
        ) : null}
      </div>
    );
  } else if (model.youRole === "spectator") {
    body = <p className="text-sm text-muted">{t("table.spectator")}</p>;
  } else if (game.phase === "auction") {
    body =
      onOpenAuction && myState && !myState.bankrupt ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-ink">{t("table.phase.auction")}</p>
          <Button variant="primary" disabled={disabled} onClick={onOpenAuction}>
            <Icon name="gavel" size={18} />
            {t("table.openAuction")}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted">{t("table.noActions")}</p>
      );
  } else if (game.phase === "trade_wait") {
    const waitingSeat = game.trade?.waitingSeat ?? null;
    const isParticipant =
      model.youSeat !== null &&
      (model.youSeat === waitingSeat || model.youSeat === game.trade?.proposer);
    if (onOpenTrade && isParticipant) {
      body = (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-ink">
            {waitingSeat === model.youSeat
              ? t("table.phase.tradeWait")
              : t("table.waitingOthers", {
                  name: waitingSeat !== null ? playerName(model, waitingSeat) : "",
                })}
          </p>
          <Button variant="primary" disabled={disabled} onClick={onOpenTrade}>
            <Icon name="handshake" size={18} />
            {t("table.openTrade")}
          </Button>
        </div>
      );
    } else {
      body = (
        <p className="text-sm text-muted">
          {waitingSeat !== null
            ? t("table.waitingOthers", { name: playerName(model, waitingSeat) })
            : t("table.noActions")}
        </p>
      );
    }
  } else if (!yourTurn || !myState) {
    body = (
      <p className="text-sm text-muted" data-testid="waiting-text">
        {t("table.waitingOthers", { name: activeName })}
      </p>
    );
  } else {
    switch (game.phase) {
      case "roll":
        body = (
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={disabled} onClick={() => send({ type: "ROLL" })}>
              <Icon name="dice" size={18} />
              {t("table.roll")}
            </Button>
            {myState.inJail ? (
              <>
                <Button
                  variant="secondary"
                  disabled={disabled}
                  onClick={() => send({ type: "PAY_BAIL" })}
                >
                  <Icon name="coin" size={18} />
                  {t("table.payBail", {
                    price: formatMoney(LIMITS.jailBail, locale),
                  })}
                </Button>
                {myState.jailCards > 0 ? (
                  <Button
                    variant="secondary"
                    disabled={disabled}
                    onClick={() => send({ type: "USE_JAIL_CARD" })}
                  >
                    <Icon name="key" size={18} />
                    {t("table.useJailCard")}
                  </Button>
                ) : null}
              </>
            ) : null}
            {onOpenTrade && !myState.bankrupt ? (
              <Button variant="secondary" disabled={disabled} onClick={onOpenTrade}>
                <Icon name="handshake" size={18} />
                {t("trade.tradeButton")}
              </Button>
            ) : null}
          </div>
        );
        break;
      case "buy": {
        const tileId = game.pendingBuy;
        const tile = tileId !== null ? TILES[tileId] : null;
        const price = tile?.price ?? 0;
        body = (
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={disabled} onClick={() => send({ type: "BUY" })}>
              <Icon name="deed" size={18} />
              {t("table.buy", { price: formatMoney(price, locale) })}
            </Button>
            <Button
              variant="secondary"
              disabled={disabled}
              onClick={() => send({ type: "DECLINE_BUY" })}
            >
              <Icon name="gavel" size={18} />
              {t("table.declineBuy")}
            </Button>
          </div>
        );
        break;
      }
      case "act":
        body = (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={disabled}
              onClick={() => send({ type: "END_TURN" })}
            >
              <Icon name="check" size={18} />
              {t("table.endTurn")}
            </Button>
            {onOpenAssets ? (
              <Button variant="secondary" disabled={disabled} onClick={onOpenAssets}>
                <Icon name="house" size={18} />
                {t("table.openAssets")}
              </Button>
            ) : null}
            {onOpenTrade && !myState.bankrupt ? (
              <Button variant="secondary" disabled={disabled} onClick={onOpenTrade}>
                <Icon name="handshake" size={18} />
                {t("trade.tradeButton")}
              </Button>
            ) : null}
          </div>
        );
        break;
      case "debt":
        body = (
          <div className="flex flex-wrap gap-2">
            {onOpenAssets ? (
              <Button variant="secondary" disabled={disabled} onClick={onOpenAssets}>
                <Icon name="house" size={18} />
                {t("table.openAssets")}
              </Button>
            ) : null}
            {onOpenTrade && !myState.bankrupt ? (
              <Button variant="secondary" disabled={disabled} onClick={onOpenTrade}>
                <Icon name="handshake" size={18} />
                {t("trade.tradeButton")}
              </Button>
            ) : null}
            <Button
              variant="danger"
              disabled={disabled}
              onClick={() => send({ type: "DECLARE_BANKRUPTCY" })}
            >
              {t("table.declareBankrupt")}
            </Button>
          </div>
        );
        break;
      default:
        body = <p className="text-sm text-muted">{t("table.noActions")}</p>;
    }
  }

  return (
    <section
      aria-labelledby="dock-title"
      aria-busy={pending || undefined}
      className="rounded-card border border-line bg-surface p-4 shadow-float ring-1 ring-white/50"
      data-testid="action-dock"
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 id="dock-title" className="flex items-center gap-2 text-base font-extrabold">
          <span className="icon-medallion h-7 w-7 bg-green-soft text-green">
            <Icon name="target" size={16} />
          </span>
          {t("table.yourMove")}
        </h2>
        {pending ? (
          <span className="text-xs font-semibold text-muted">{t("lobby.pending")}</span>
        ) : null}
      </div>
      <p
        className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-muted"
        data-testid="turn-status"
      >
        <span className="font-semibold text-ink">{status}</span>
        <span aria-hidden="true">·</span>
        <span>{t(PHASE_KEYS[game.phase])}</span>
      </p>
      {body}
    </section>
  );
}
