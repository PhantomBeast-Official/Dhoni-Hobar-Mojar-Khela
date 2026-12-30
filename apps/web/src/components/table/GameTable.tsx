"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GROUPS, TILES } from "@dmk/content";
import type { GameEvent } from "@dmk/engine";
import { Chip } from "@/components/ui/Chip";
import { Emblem } from "@/components/ui/Emblem";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { useAnnounce } from "@/components/ui/Announcer";
import { buildLocalTableModel, type TableCommand, type TableModel } from "@/lib/table/model";
import { describeGameEvent } from "@/lib/table/eventMessages";
import { groupName, priceText, tileName } from "@/lib/table/tileLabel";
import { useI18n } from "@/lib/i18n";
import { formatMoney, toBanglaDigits } from "@/lib/format";
import { ActionDock } from "./ActionDock";
import { Board } from "./Board";
import { DiceTray } from "./DiceTray";
import { EventFeed } from "./EventFeed";
import { PlayerStrip } from "./PlayerStrip";

export interface GameTableProps {
  model: TableModel;
  onCommand: (command: TableCommand) => void;
  pending?: boolean;
  error?: string | null;
  events?: GameEvent[];
  eventBatchId?: number;
  onOpenAssets?: () => void;
  onOpenAuction?: () => void;
  onOpenTrade?: () => void;
  onRematch?: () => void;
  onLeave?: () => void;
  headerExtra?: ReactNode;
}

export function GameTable({
  model,
  onCommand,
  pending = false,
  error = null,
  events,
  eventBatchId,
  onOpenAssets,
  onOpenAuction,
  onOpenTrade,
  onRematch,
  onLeave,
  headerExtra,
}: GameTableProps) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const game = model.game;
  const [selectedTile, setSelectedTile] = useState<number | null>(null);
  const [feed, setFeed] = useState<string[]>([]);
  const [lastMovedTile, setLastMovedTile] = useState<number | null>(null);
  const lastBatch = useRef<number>(-1);

  const closeTile = useCallback(() => setSelectedTile(null), []);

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
          current: locale === "bn" ? toBanglaDigits(String(game.round)) : String(game.round),
          total:
            locale === "bn" ? toBanglaDigits(String(game.roundLimit)) : String(game.roundLimit),
        })
      : t("table.roundUnlimited", {
          current: locale === "bn" ? toBanglaDigits(String(game.round)) : String(game.round),
        });

  const tile = selectedTile !== null ? TILES[selectedTile] : null;
  const ownerSeat = selectedTile !== null ? game.owners[selectedTile] : null;
  const ownerName =
    ownerSeat !== null && ownerSeat !== undefined
      ? (model.players.find((p) => p.seat === ownerSeat)?.name ?? null)
      : null;
  const tileBuildings = selectedTile !== null ? (game.buildings[selectedTile] ?? 0) : 0;
  const tileMortgaged = selectedTile !== null ? Boolean(game.mortgaged[selectedTile]) : false;

  return (
    <main className="flex flex-col gap-4 pb-48 pt-4 sm:pt-6 lg:pb-0" data-testid="game-table">
      <header className="flex flex-wrap items-center justify-between gap-2">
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
        {onLeave ? (
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex min-h-11 items-center rounded-btn px-3 text-sm font-semibold text-muted hover:bg-soft hover:text-ink"
          >
            {t("table.leave")}
          </button>
        ) : null}
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-2xl bg-red-soft px-4 py-3 text-sm font-semibold text-red"
        >
          {error}
        </p>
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
              onOpenAssets={onOpenAssets}
              onOpenAuction={onOpenAuction}
              onOpenTrade={onOpenTrade}
              onRematch={onRematch}
            />
          </div>
        </div>

        <div className="table-feed-cell lg:col-start-2 lg:row-start-3">
          <EventFeed messages={feed} />
        </div>
      </div>

      <Sheet
        open={selectedTile !== null && tile !== null}
        onClose={closeTile}
        title={t("table.deedTitle")}
        closeLabel={t("common.close")}
        footer={
          <button
            type="button"
            onClick={closeTile}
            className="inline-flex min-h-12 items-center rounded-btn bg-surface px-5 font-semibold text-ink ring-1 ring-line hover:bg-soft"
          >
            {t("common.close")}
          </button>
        }
      >
        {tile && selectedTile !== null ? (
          <div className="flex flex-col gap-2">
            <p className="text-lg font-bold text-ink">{tileName(tile, locale)}</p>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {tile.group ? (
                <>
                  <dt className="text-muted">{locale === "bn" ? "দল" : "Group"}</dt>
                  <dd className="font-semibold">
                    {groupName(tile, locale)} ({GROUPS[tile.group].nameEn})
                  </dd>
                </>
              ) : null}
              {tile.price !== undefined ? (
                <>
                  <dt className="text-muted">{t("table.price")}</dt>
                  <dd className="money">{formatMoney(tile.price, locale)}</dd>
                </>
              ) : null}
              {tile.tax !== undefined ? (
                <>
                  <dt className="text-muted">{locale === "bn" ? "কর" : "Tax"}</dt>
                  <dd className="money">{formatMoney(tile.tax, locale)}</dd>
                </>
              ) : null}
              {tile.price !== undefined ? (
                <>
                  <dt className="text-muted">{t("table.owner")}</dt>
                  <dd className="font-semibold">{ownerName ?? t("table.noOwner")}</dd>
                </>
              ) : null}
              {tile.rent ? (
                <>
                  <dt className="text-muted">{t("table.rent")}</dt>
                  <dd className="font-semibold">
                    {tile.rent.map((rent) => formatMoney(rent, locale)).join(" · ")}
                  </dd>
                </>
              ) : null}
              {tileBuildings > 0 ? (
                <>
                  <dt className="text-muted">{t("table.houses")}</dt>
                  <dd className="font-semibold">
                    {tileBuildings >= 5
                      ? t("table.hotel")
                      : locale === "bn"
                        ? `${toBanglaDigits(String(tileBuildings))}টি বাড়ি`
                        : `${tileBuildings}`}
                  </dd>
                </>
              ) : null}
              {tileMortgaged ? (
                <>
                  <dt className="text-muted">{t("table.mortgage")}</dt>
                  <dd className="font-semibold text-red">{t("table.mortgage")}</dd>
                </>
              ) : null}
            </dl>
            {tile.price !== undefined ? (
              <p className="text-xs text-muted">{priceText(tile.price, locale)}</p>
            ) : null}
          </div>
        ) : null}
      </Sheet>
    </main>
  );
}

// Re-export for tests and pages that build a local model directly.
export { buildLocalTableModel };
