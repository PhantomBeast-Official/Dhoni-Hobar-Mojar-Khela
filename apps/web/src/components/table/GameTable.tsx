"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { GameEvent } from "@dmk/engine";
import { Chip } from "@/components/ui/Chip";
import { Emblem } from "@/components/ui/Emblem";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useAnnounce } from "@/components/ui/Announcer";
import { buildLocalTableModel, type TableCommand, type TableModel } from "@/lib/table/model";
import { describeGameEvent } from "@/lib/table/eventMessages";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { formatNumber } from "@/lib/format";
import { ActionDock } from "./ActionDock";
import { AssetManager } from "./AssetManager";
import { AuctionSheet } from "./AuctionSheet";
import { Board } from "./Board";
import { DeedSheet } from "./DeedSheet";
import { DiceTray } from "./DiceTray";
import { EventFeed } from "./EventFeed";
import { JailSheet } from "./JailSheet";
import { LedgerSheet } from "./LedgerSheet";
import { PlayerStrip } from "./PlayerStrip";
import { RulesSheet } from "./RulesSheet";
import { TradeSheet } from "./TradeSheet";

export interface GameTableProps {
  model: TableModel;
  onCommand: (command: TableCommand) => void;
  pending?: boolean;
  error?: string | null;
  events?: GameEvent[];
  eventBatchId?: number;
  onRematch?: () => void;
  onLeave?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onReplaceBot?: (roomSeat: number) => void;
  headerExtra?: ReactNode;
}

export function GameTable({
  model,
  onCommand,
  pending = false,
  error = null,
  events,
  eventBatchId,
  onRematch,
  onLeave,
  onPause,
  onResume,
  onReplaceBot,
  headerExtra,
}: GameTableProps) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const game = model.game;
  const [selectedTile, setSelectedTile] = useState<number | null>(null);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [jailOpen, setJailOpen] = useState(false);
  const [auctionOpen, setAuctionOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [feed, setFeed] = useState<string[]>([]);
  const [lastMovedTile, setLastMovedTile] = useState<number | null>(null);
  const lastBatch = useRef<number>(-1);

  const closeDeed = useCallback(() => setSelectedTile(null), []);
  const closeAssets = useCallback(() => setAssetsOpen(false), []);
  const closeLedger = useCallback(() => setLedgerOpen(false), []);
  const closeRules = useCallback(() => setRulesOpen(false), []);
  const closeJail = useCallback(() => setJailOpen(false), []);
  const closeAuction = useCallback(() => setAuctionOpen(false), []);
  const closeTrade = useCallback(() => setTradeOpen(false), []);
  const openAssets = useCallback(() => setAssetsOpen(true), []);
  const openAuction = useCallback(() => setAuctionOpen(true), []);
  const openTrade = useCallback(() => setTradeOpen(true), []);

  const names = useMemo(() => {
    const map = new Map(model.players.map((player) => [player.seat, player.name]));
    return (seat: number) => map.get(seat) ?? `প্লেয়ার ${seat + 1}`;
  }, [model.players]);

  useEffect(() => {
    if (eventBatchId === undefined || eventBatchId === lastBatch.current) return;
    lastBatch.current = eventBatchId;
    if (!events || events.length === 0) return;
    const messages = events.map((event) => describeGameEvent(event, { locale, nameOfSeat: names }));
    setFeed((previous) => [...messages.slice().reverse(), ...previous].slice(0, 30));
    const newest = messages[messages.length - 1];
    if (newest) announce(newest);
    const moved = [...events].reverse().find((event) => event.type === "token_moved");
    if (moved && moved.type === "token_moved") setLastMovedTile(moved.to);
  }, [eventBatchId, events, locale, names, announce]);

  const activeName = model.players.find((player) => player.seat === game.activeSeat)?.name ?? "";
  const roundText =
    game.roundLimit !== null
      ? t("table.round", {
          current: formatNumber(game.round, locale),
          total: formatNumber(game.roundLimit, locale),
        })
      : t("table.roundUnlimited", { current: formatNumber(game.round, locale) });

  const idleHumans =
    model.isHost && model.youRole === "player" && game.phase !== "over" && onReplaceBot
      ? model.players.filter((player) => !player.isBot && player.idle === true)
      : [];

  const headerButton = (key: MessageKey, icon: IconName, onClick: () => void) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3.5 text-sm font-bold text-ink shadow-[0_1px_2px_rgba(16,35,27,0.05)] backdrop-blur transition-colors hover:border-green/40 hover:bg-green-soft/60 hover:text-green"
    >
      <Icon name={icon} size={16} className="text-green" />
      {t(key)}
    </button>
  );

  return (
    <main className="flex flex-col gap-4 pb-48 pt-4 sm:pt-6 lg:pb-0" data-testid="game-table">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line/70 bg-surface/70 px-3 py-2.5 shadow-[0_1px_2px_rgba(16,35,27,0.04)] backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          {model.roomCode ? (
            <Chip tone="green" className="room-code text-base">
              {model.roomCode}
            </Chip>
          ) : null}
          <Chip>
            <Icon name="clock" size={15} />
            {roundText}
          </Chip>
          <Chip tone="amber">
            <Icon name="dice" size={15} />
            {game.phase === "over"
              ? t("table.phase.over")
              : t("table.turnOf", { name: activeName })}
          </Chip>
          {model.paused ? (
            <Chip tone="red">
              <Icon name="pause" size={15} />
              {t("table.paused")}
            </Chip>
          ) : null}
          {headerExtra}
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="table-tools">
          {headerButton("assets.button", "house", openAssets)}
          {headerButton("ledger.button", "deed", () => setLedgerOpen(true))}
          {headerButton("rules.button", "leaf", () => setRulesOpen(true))}
          {headerButton("jail.button", "key", () => setJailOpen(true))}
          {model.youRole === "player" &&
          model.isHost &&
          game.phase !== "over" &&
          onPause &&
          onResume ? (
            model.paused ? (
              <button
                type="button"
                data-testid="host-resume"
                onClick={onResume}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-btn border border-green bg-green-soft px-3 text-sm font-semibold text-green shadow-soft hover:bg-green-soft/70"
              >
                <Icon name="play" size={16} />
                {t("room.resume")}
              </button>
            ) : (
              <button
                type="button"
                data-testid="host-pause"
                onClick={onPause}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-btn border border-line bg-surface px-3 text-sm font-semibold text-ink shadow-soft hover:bg-soft"
              >
                <Icon name="pause" size={16} className="text-green" />
                {t("room.pause")}
              </button>
            )
          ) : null}
          {onLeave ? (
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex min-h-11 items-center rounded-btn px-3 text-sm font-semibold text-muted hover:bg-soft hover:text-ink"
            >
              {t("table.leave")}
            </button>
          ) : null}
        </div>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-2xl bg-red-soft px-4 py-3 text-sm font-semibold text-red"
        >
          {error}
        </p>
      ) : null}

      {idleHumans.length > 0 ? (
        <div
          data-testid="host-controls"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber/50 bg-cream px-4 py-3"
        >
          <Chip tone="amber">
            <Icon name="users" size={15} />
            {t("room.hostControls")}
          </Chip>
          {idleHumans.map((player) => (
            <button
              key={player.seat}
              type="button"
              disabled={pending}
              onClick={() => onReplaceBot?.(player.roomSeat ?? player.seat)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-btn border border-line bg-surface px-3 text-sm font-semibold text-ink shadow-soft hover:bg-soft disabled:opacity-55"
            >
              {t("room.replaceBotLabel", { name: player.name })}
            </button>
          ))}
        </div>
      ) : null}

      <div className="table-shell grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section
          aria-label={t("table.boardLabel")}
          className="table-board-cell mx-auto w-full max-w-[760px] lg:col-start-1 lg:row-span-3 lg:row-start-1"
        >
          <Board
            model={model}
            selectedTile={selectedTile}
            onSelectTile={setSelectedTile}
            lastMovedTile={lastMovedTile}
            center={
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-center sm:gap-2">
                <Emblem size={52} label="" className="hidden sm:block" />
                <h1 className="hidden text-base font-extrabold text-ink sm:block sm:text-lg">
                  {t("table.centerTitle")}
                </h1>
                <p className="text-[11px] font-semibold text-green sm:text-xs">{roundText}</p>
                <p className="text-sm font-bold text-ink">
                  {game.phase === "over"
                    ? t("table.phase.over")
                    : t("table.turnOf", { name: activeName })}
                </p>
                <div className="scale-90 sm:scale-100">
                  <DiceTray dice={game.dice} commitment={model.diceCommitment} />
                </div>
              </div>
            }
          />
        </section>

        <div className="table-players-cell lg:col-start-2 lg:row-start-1">
          <PlayerStrip model={model} />
        </div>

        <div
          className="table-dock pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-3 sm:px-4 lg:static lg:col-start-2 lg:row-start-2 lg:px-0 lg:pb-0"
          data-testid="mobile-dock"
        >
          <div className="pointer-events-auto mx-auto max-h-[62vh] max-w-3xl overflow-y-auto rounded-card lg:max-h-none lg:max-w-none">
            <ActionDock
              model={model}
              onCommand={onCommand}
              pending={pending}
              onOpenAssets={openAssets}
              onOpenAuction={openAuction}
              onOpenTrade={openTrade}
              onRematch={onRematch}
            />
          </div>
        </div>

        <div className="table-feed-cell lg:col-start-2 lg:row-start-3">
          <EventFeed messages={feed} />
        </div>
      </div>

      <DeedSheet
        open={selectedTile !== null}
        onClose={closeDeed}
        tileId={selectedTile}
        model={model}
      />
      <AssetManager
        open={assetsOpen}
        onClose={closeAssets}
        model={model}
        onCommand={onCommand}
        pending={pending}
      />
      <LedgerSheet open={ledgerOpen} onClose={closeLedger} model={model} />
      <RulesSheet open={rulesOpen} onClose={closeRules} />
      <JailSheet
        open={jailOpen}
        onClose={closeJail}
        model={model}
        onCommand={onCommand}
        pending={pending}
      />
      <AuctionSheet
        open={auctionOpen}
        onClose={closeAuction}
        model={model}
        onCommand={onCommand}
        pending={pending}
      />
      <TradeSheet
        open={tradeOpen}
        onClose={closeTrade}
        model={model}
        onCommand={onCommand}
        pending={pending}
      />
    </main>
  );
}

// Re-export for tests and pages that build a local model directly.
export { buildLocalTableModel };
