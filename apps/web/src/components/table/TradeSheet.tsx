"use client";

import { useState } from "react";
import { TILES } from "@dmk/content";
import { groupHasBuildings, ownedTiles, type GameState, type TradeSide } from "@dmk/engine";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { formatMoney, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { secondsLeft } from "@/lib/table/deadline";
import { isPlayersTurn, playerName, type TableCommand, type TableModel } from "@/lib/table/model";
import { tileName } from "@/lib/table/tileLabel";

export interface TradeSheetProps {
  open: boolean;
  onClose: () => void;
  model: TableModel;
  onCommand: (command: TableCommand) => void;
  pending?: boolean;
}

function tradableTiles(game: TableModel["game"], seat: number): number[] {
  const state = game as unknown as GameState;
  return ownedTiles(state, seat).filter((tileId) => {
    const tile = TILES[tileId];
    if (!tile || tile.price === undefined) return false;
    if (tile.type === "street" && tile.group && groupHasBuildings(state, tile.group)) return false;
    return true;
  });
}

function parseCash(raw: string): number | null {
  if (raw.trim() === "") return 0;
  const value = Number(raw);
  return Number.isInteger(value) ? value : null;
}

function toggle(list: number[], id: number): number[] {
  return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
}

interface SideFieldsProps {
  heading: string;
  game: TableModel["game"];
  locale: "bn" | "en";
  seat: number;
  selectedTitles: number[];
  setSelectedTitles: (next: number[]) => void;
  cash: string;
  setCash: (next: string) => void;
  cashLabel: string;
  cashMax: number;
  disabled: boolean;
}

function SideFields({
  heading,
  game,
  locale,
  seat,
  selectedTitles,
  setSelectedTitles,
  cash,
  setCash,
  cashLabel,
  cashMax,
  disabled,
}: SideFieldsProps) {
  const { t } = useI18n();
  const tiles = tradableTiles(game, seat);
  return (
    <fieldset className="rounded-2xl border border-line bg-soft/70 p-3" disabled={disabled}>
      <legend className="px-1 text-sm font-bold text-ink">{heading}</legend>
      {tiles.length === 0 ? (
        <p className="text-sm text-muted">{t("trade.titles")}: —</p>
      ) : (
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {tiles.map((tileId) => (
            <li key={tileId}>
              <label
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border bg-surface px-2.5 py-1.5 text-sm font-semibold text-ink",
                  selectedTitles.includes(tileId) ? "border-green bg-green-soft/60" : "border-line",
                )}
              >
                <input
                  type="checkbox"
                  checked={selectedTitles.includes(tileId)}
                  onChange={() => setSelectedTitles(toggle(selectedTitles, tileId))}
                  className="h-4 w-4 accent-[#006a4e]"
                />
                {tileName(TILES[tileId]!, locale)}
              </label>
            </li>
          ))}
        </ul>
      )}
      <label className="mt-3 flex flex-col gap-1">
        <span className="text-xs font-semibold text-muted">{cashLabel}</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={cashMax}
          step={1}
          value={cash}
          onChange={(event) => setCash(event.target.value)}
          className="min-h-12 w-full rounded-btn border border-line bg-surface px-3 text-base font-bold text-ink focus:border-green"
        />
      </label>
    </fieldset>
  );
}

function SideSummary({
  label,
  side,
  locale,
}: {
  label: string;
  side: TradeSide;
  locale: "bn" | "en";
}) {
  const parts: string[] = [];
  for (const tileId of side.titles) {
    const tile = TILES[tileId];
    if (tile) parts.push(tileName(tile, locale));
  }
  if (side.cash > 0) parts.push(formatMoney(side.cash, locale));
  return (
    <div className="rounded-2xl bg-surface/80 p-3">
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink">
        {parts.length > 0 ? parts.join(", ") : "—"}
      </p>
    </div>
  );
}

export function TradeSheet({ open, onClose, model, onCommand, pending = false }: TradeSheetProps) {
  const { t, locale } = useI18n();
  const game = model.game;
  const trade = game.trade;
  const myState = model.youSeat !== null ? game.players[model.youSeat] : null;
  const others = model.players.filter(
    (player) =>
      player.seat !== model.youSeat &&
      game.players[player.seat] &&
      !game.players[player.seat]!.bankrupt,
  );

  const [recipient, setRecipient] = useState<number | null>(null);
  const [giveTitles, setGiveTitles] = useState<number[]>([]);
  const [takeTitles, setTakeTitles] = useState<number[]>([]);
  const [giveCash, setGiveCash] = useState("0");
  const [takeCash, setTakeCash] = useState("0");
  const [error, setError] = useState<string | null>(null);

  const [counterMode, setCounterMode] = useState(false);
  const [counterGiveTitles, setCounterGiveTitles] = useState<number[]>([]);
  const [counterGiveCash, setCounterGiveCash] = useState("0");
  const [counterTakeTitles, setCounterTakeTitles] = useState<number[]>([]);
  const [counterTakeCash, setCounterTakeCash] = useState("0");
  const [counterError, setCounterError] = useState<string | null>(null);

  const effectiveRecipient =
    recipient !== null && others.some((player) => player.seat === recipient)
      ? recipient
      : (others[0]?.seat ?? null);

  function chooseRecipient(next: number) {
    setRecipient(next);
    setGiveTitles([]);
    setTakeTitles([]);
    setGiveCash("0");
    setTakeCash("0");
    setError(null);
  }

  function submitProposal() {
    if (model.youSeat === null || !myState || effectiveRecipient === null) return;
    const give = parseCash(giveCash);
    const take = parseCash(takeCash);
    const recipientState = game.players[effectiveRecipient]!;
    if (
      giveTitles.length === 0 &&
      takeTitles.length === 0 &&
      (give ?? 0) === 0 &&
      (take ?? 0) === 0
    ) {
      setError(t("trade.nothing"));
      return;
    }
    if (give === null || give < 0 || give > myState.cash) {
      setError(t("trade.badCash", { max: formatMoney(myState.cash, locale) }));
      return;
    }
    if (take === null || take < 0 || take > recipientState.cash) {
      setError(t("trade.badCash", { max: formatMoney(recipientState.cash, locale) }));
      return;
    }
    setError(null);
    onCommand({
      type: "PROPOSE_TRADE",
      to: effectiveRecipient,
      giveTitles: [...giveTitles],
      giveCash: give,
      takeTitles: [...takeTitles],
      takeCash: take,
      expectedVersion: game.version,
    } as TableCommand);
  }

  function startCounter() {
    if (!trade) return;
    setCounterGiveTitles([...trade.take.titles]);
    setCounterGiveCash(String(trade.take.cash));
    setCounterTakeTitles([...trade.give.titles]);
    setCounterTakeCash(String(trade.give.cash));
    setCounterError(null);
    setCounterMode(true);
  }

  function submitCounter() {
    if (!trade || model.youSeat === null || !myState) return;
    const otherSeat = trade.proposer;
    const otherState = game.players[otherSeat]!;
    const give = parseCash(counterGiveCash);
    const take = parseCash(counterTakeCash);
    if (
      counterGiveTitles.length === 0 &&
      counterTakeTitles.length === 0 &&
      (give ?? 0) === 0 &&
      (take ?? 0) === 0
    ) {
      setCounterError(t("trade.nothing"));
      return;
    }
    if (give === null || give < 0 || give > myState.cash) {
      setCounterError(t("trade.badCash", { max: formatMoney(myState.cash, locale) }));
      return;
    }
    if (take === null || take < 0 || take > otherState.cash) {
      setCounterError(t("trade.badCash", { max: formatMoney(otherState.cash, locale) }));
      return;
    }
    setCounterError(null);
    onCommand({
      type: "COUNTER_TRADE",
      giveTitles: [...counterGiveTitles],
      giveCash: give,
      takeTitles: [...counterTakeTitles],
      takeCash: take,
      expectedVersion: game.version,
    } as TableCommand);
  }

  const seconds = secondsLeft(model);
  const phaseAllowsProposal =
    isPlayersTurn(model) &&
    (game.phase === "roll" || game.phase === "act" || game.phase === "debt");

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("trade.title")}
      closeLabel={t("common.close")}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t("common.close")}
        </Button>
      }
    >
      {trade ? (
        <div className="flex flex-col gap-4" data-testid="trade-view">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-ink">
              {playerName(model, trade.proposer)} → {playerName(model, trade.recipient)}
            </h3>
            {seconds !== null ? (
              <Chip tone="amber">
                <Icon name="clock" size={14} />
                {t("auction.countdown", { seconds: formatNumber(seconds, locale) })}
              </Chip>
            ) : null}
          </div>
          <p className="text-sm text-muted">{t("trade.lead")}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <SideSummary
              label={`${playerName(model, trade.proposer)} · ${t("trade.proposerGives")}`}
              side={trade.give}
              locale={locale}
            />
            <SideSummary
              label={`${playerName(model, trade.recipient)} · ${t("trade.proposerGives")}`}
              side={trade.take}
              locale={locale}
            />
          </div>

          {trade.waitingSeat === model.youSeat && model.youSeat !== null ? (
            <div className="flex flex-col gap-3">
              <p className="rounded-2xl bg-green-soft/60 p-3 text-sm font-semibold text-ink">
                {t("trade.awaiting")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    onCommand({
                      type: "ACCEPT_TRADE",
                      expectedVersion: game.version,
                    } as TableCommand)
                  }
                >
                  <Icon name="check" size={18} />
                  {t("trade.accept")}
                </Button>
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() =>
                    onCommand({
                      type: "REJECT_TRADE",
                      expectedVersion: game.version,
                    } as TableCommand)
                  }
                >
                  <Icon name="close" size={18} />
                  {t("trade.reject")}
                </Button>
                <Button
                  variant="secondary"
                  disabled={pending || trade.countered}
                  onClick={startCounter}
                >
                  <Icon name="handshake" size={18} />
                  {t("trade.counter")}
                </Button>
              </div>
              {trade.countered ? (
                <p className="text-xs font-semibold text-muted">{t("trade.counterOnce")}</p>
              ) : null}
              {counterMode && !trade.countered ? (
                <form
                  noValidate
                  className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitCounter();
                  }}
                >
                  <h4 className="text-base font-bold text-ink">{t("trade.counterTitle")}</h4>
                  <SideFields
                    heading={`${t("trade.youGive")} — ${t("trade.titles")}`}
                    game={game}
                    locale={locale}
                    seat={model.youSeat}
                    selectedTitles={counterGiveTitles}
                    setSelectedTitles={setCounterGiveTitles}
                    cash={counterGiveCash}
                    setCash={setCounterGiveCash}
                    cashLabel={`${t("trade.youGive")} · ${t("trade.cash")}`}
                    cashMax={myState?.cash ?? 0}
                    disabled={pending}
                  />
                  <SideFields
                    heading={`${t("trade.youTake")} — ${t("trade.titles")}`}
                    game={game}
                    locale={locale}
                    seat={trade.proposer}
                    selectedTitles={counterTakeTitles}
                    setSelectedTitles={setCounterTakeTitles}
                    cash={counterTakeCash}
                    setCash={setCounterTakeCash}
                    cashLabel={`${t("trade.youTake")} · ${t("trade.cash")}`}
                    cashMax={game.players[trade.proposer]?.cash ?? 0}
                    disabled={pending}
                  />
                  {counterError ? (
                    <p
                      role="alert"
                      className="rounded-2xl bg-red-soft px-3 py-2 text-sm font-semibold text-red"
                    >
                      {counterError}
                    </p>
                  ) : null}
                  <div>
                    <Button variant="primary" type="submit" disabled={pending}>
                      {t("trade.counterSend")}
                    </Button>
                  </div>
                </form>
              ) : null}
            </div>
          ) : trade.proposer === model.youSeat ? (
            <div className="flex flex-col gap-2">
              <p className="rounded-2xl bg-soft p-3 text-sm font-semibold text-ink">
                {t("trade.waitingOther")}
              </p>
              <div>
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() =>
                    onCommand({
                      type: "CANCEL_TRADE",
                      expectedVersion: game.version,
                    } as TableCommand)
                  }
                >
                  {t("trade.cancel")}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">{t("trade.notYours")}</p>
          )}
        </div>
      ) : model.youSeat === null || !myState ? (
        <p className="text-muted">{t("trade.notYours")}</p>
      ) : !phaseAllowsProposal ? (
        <div className="flex flex-col gap-2">
          <p className="text-muted">{t("trade.noOpen")}</p>
          <p className="text-sm text-muted">{t("trade.composeNotTurn")}</p>
        </div>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-4"
          data-testid="trade-compose"
          onSubmit={(event) => {
            event.preventDefault();
            submitProposal();
          }}
        >
          <p className="text-sm text-muted">{t("trade.lead")}</p>
          {others.length === 0 || effectiveRecipient === null ? (
            <p className="text-muted">{t("trade.composeNotTurn")}</p>
          ) : (
            <>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">{t("trade.with")}</span>
                <select
                  value={effectiveRecipient}
                  disabled={pending}
                  onChange={(event) => chooseRecipient(Number(event.target.value))}
                  className="min-h-12 rounded-btn border border-line bg-soft px-3 text-base font-semibold text-ink"
                >
                  {others.map((player) => (
                    <option key={player.seat} value={player.seat}>
                      {player.name}
                    </option>
                  ))}
                </select>
              </label>
              <SideFields
                heading={`${t("trade.youGive")} — ${t("trade.titles")}`}
                game={game}
                locale={locale}
                seat={model.youSeat}
                selectedTitles={giveTitles}
                setSelectedTitles={setGiveTitles}
                cash={giveCash}
                setCash={setGiveCash}
                cashLabel={`${t("trade.youGive")} · ${t("trade.cash")}`}
                cashMax={myState.cash}
                disabled={pending}
              />
              <SideFields
                heading={`${t("trade.youTake")} — ${t("trade.titles")}`}
                game={game}
                locale={locale}
                seat={effectiveRecipient}
                selectedTitles={takeTitles}
                setSelectedTitles={setTakeTitles}
                cash={takeCash}
                setCash={setTakeCash}
                cashLabel={`${t("trade.youTake")} · ${t("trade.cash")}`}
                cashMax={game.players[effectiveRecipient]?.cash ?? 0}
                disabled={pending}
              />
              {error ? (
                <p
                  role="alert"
                  className="rounded-2xl bg-red-soft px-3 py-2 text-sm font-semibold text-red"
                >
                  {error}
                </p>
              ) : null}
              <div>
                <Button variant="primary" type="submit" disabled={pending}>
                  <Icon name="handshake" size={18} />
                  {t("trade.send")}
                </Button>
              </div>
            </>
          )}
        </form>
      )}
    </Sheet>
  );
}
