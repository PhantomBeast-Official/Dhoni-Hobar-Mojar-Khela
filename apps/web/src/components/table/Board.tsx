"use client";

import { useCallback, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { TILES } from "@dmk/content";
import { useI18n } from "@/lib/i18n";
import { arrowNeighbor } from "@/lib/table/geometry";
import { playerAt, type TableModel } from "@/lib/table/model";
import { BoardTile, type BoardToken } from "./BoardTile";

export interface BoardProps {
  model: TableModel;
  selectedTile: number | null;
  onSelectTile: (tileId: number) => void;
  lastMovedTile?: number | null;
  center?: ReactNode;
}

export function Board({
  model,
  selectedTile,
  onSelectTile,
  lastMovedTile = null,
  center,
}: BoardProps) {
  const { t, locale } = useI18n();
  const [focusTile, setFocusTile] = useState(selectedTile ?? 0);
  const tileRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const game = model.game;

  const moveFocus = useCallback((next: number) => {
    setFocusTile(next);
    tileRefs.current[next]?.focus();
  }, []);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, tileId: number) => {
      let next: number | null = null;
      if (
        event.key === "ArrowUp" ||
        event.key === "ArrowDown" ||
        event.key === "ArrowLeft" ||
        event.key === "ArrowRight"
      ) {
        next = arrowNeighbor(tileId, event.key);
      } else if (event.key === "Home") {
        next = 0;
      } else if (event.key === "End") {
        next = 39;
      }
      if (next === null) return;
      event.preventDefault();
      moveFocus(next);
    },
    [moveFocus],
  );

  const activeFocus = TILES[focusTile] ? focusTile : 0;

  return (
    <div
      role="grid"
      aria-label={t("table.boardLabel")}
      className="board-grid board-frame grid aspect-square w-full grid-cols-11 grid-rows-11 gap-[2px] rounded-[26px] border-[5px] border-board-frame p-[4px] shadow-float sm:border-[6px]"
      data-testid="board"
    >
      {TILES.map((tile) => {
        const ownerEngineSeat = game.owners[tile.id];
        const ownerPlayer =
          ownerEngineSeat !== null && ownerEngineSeat !== undefined
            ? playerAt(model, ownerEngineSeat)
            : null;
        const tokens: BoardToken[] = model.players
          .filter((player) => {
            const state = game.players[player.seat];
            return state && !state.bankrupt && state.position === tile.id;
          })
          .map((player) => ({
            seat: player.seat,
            tokenId: player.tokenId,
            name: player.name,
            active: game.activeSeat === player.seat && game.phase !== "over",
          }));
        return (
          <BoardTile
            key={tile.id}
            tileId={tile.id}
            locale={locale}
            owner={ownerPlayer ? { name: ownerPlayer.name, tokenId: ownerPlayer.tokenId } : null}
            buildings={game.buildings[tile.id] ?? 0}
            mortgaged={Boolean(game.mortgaged[tile.id])}
            tokens={tokens}
            selected={selectedTile === tile.id}
            moved={lastMovedTile === tile.id}
            tabIndex={activeFocus === tile.id ? 0 : -1}
            onSelect={onSelectTile}
            onKeyDown={handleKeyDown}
            buttonRef={(element) => {
              tileRefs.current[tile.id] = element;
            }}
          />
        );
      })}
      <div
        style={{ gridRow: "2 / span 9", gridColumn: "2 / span 9" }}
        className="relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-amber/35 bg-cream p-2 shadow-[inset_0_2px_10px_rgba(106,70,0,0.08)] sm:p-4"
        data-testid="board-center"
      >
        {center}
      </div>
    </div>
  );
}
