"use client";

import type { KeyboardEvent } from "react";
import { GROUPS, TILES } from "@dmk/content";
import type { TokenId } from "@/components/ui/TokenBadge";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/format";
import { describeTile, priceText, tileName } from "@/lib/table/tileLabel";
import { tileGridPosition } from "@/lib/table/geometry";

export interface BoardToken {
  seat: number;
  tokenId: TokenId;
  name: string;
  active: boolean;
}

export interface BoardTileProps {
  tileId: number;
  locale: Locale;
  owner?: { name: string; tokenId: TokenId } | null;
  buildings: number;
  mortgaged: boolean;
  tokens: BoardToken[];
  selected: boolean;
  moved: boolean;
  tabIndex: number;
  onSelect: (tileId: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>, tileId: number) => void;
  buttonRef: (element: HTMLButtonElement | null) => void;
}

const TILE_ICONS: Record<string, IconName> = {
  go: "play",
  station: "train",
  utility: "bolt",
  tax: "coin",
  chance: "dice",
  fortune: "deed",
  jail: "key",
  rest: "leaf",
  gotojail: "key",
};

/** Mix a #RRGGBB colour with white so the tile stays opaque over the dark frame. */
function tintHex(hex: string, amount: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#ffffff";
  const channels = [0, 2, 4].map((start) => {
    const value = Number.parseInt(clean.slice(start, start + 2), 16);
    if (Number.isNaN(value)) return 255;
    return Math.round(value * amount + 255 * (1 - amount));
  });
  return `rgb(${channels[0]} ${channels[1]} ${channels[2]})`;
}

const EDGE_BAND: Record<string, string> = {
  bottom: "bottom-0 inset-x-0 h-1.5",
  top: "top-0 inset-x-0 h-1.5",
  left: "left-0 inset-y-0 w-1.5",
  right: "right-0 inset-y-0 w-1.5",
  corner: "bottom-0 inset-x-0 h-1.5",
};

export function BoardTile({
  tileId,
  locale,
  owner,
  buildings,
  mortgaged,
  tokens,
  selected,
  moved,
  tabIndex,
  onSelect,
  onKeyDown,
  buttonRef,
}: BoardTileProps) {
  const tile = TILES[tileId]!;
  const position = tileGridPosition(tileId);
  const group = tile.group ? GROUPS[tile.group] : null;
  const label = describeTile({
    tileId,
    locale,
    ownerName: owner?.name,
    buildings,
    mortgaged,
  });
  const icon = TILE_ICONS[tile.type];
  const name = tileName(tile, locale);

  return (
    <button
      ref={buttonRef}
      type="button"
      role="gridcell"
      aria-label={label}
      aria-selected={selected}
      title={label}
      tabIndex={tabIndex}
      data-tile={tileId}
      data-edge={position.edge}
      onClick={() => onSelect(tileId)}
      onKeyDown={(event) => onKeyDown(event, tileId)}
      style={{
        gridRow: position.row,
        gridColumn: position.col,
        backgroundColor: group ? tintHex(group.color, 0.13) : undefined,
      }}
      className={cn(
        "relative flex min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden rounded-[6px] border bg-surface p-[2px] text-center leading-none shadow-[0_1px_2px_rgba(16,35,27,0.06)] transition-all",
        "focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1",
        selected
          ? "z-10 border-green ring-2 ring-green"
          : "border-line/80 hover:z-10 hover:border-green/60 hover:shadow-soft",
        moved && "ring-2 ring-amber",
        tile.type === "go" && "bg-green-soft/70",
        tile.type === "jail" && "bg-amber-soft/50",
        tile.type === "gotojail" && "bg-red-soft/60",
      )}
    >
      {group ? (
        <span
          aria-hidden="true"
          className={cn("absolute", EDGE_BAND[position.edge])}
          style={{ backgroundColor: group.color }}
        />
      ) : null}

      {icon ? (
        <span
          aria-hidden="true"
          className={cn(
            "mb-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] bg-white/80 text-ink/75 shadow-[0_1px_1px_rgba(16,35,27,0.06)] sm:h-[18px] sm:w-[18px]",
            tile.type === "go" && "bg-green-soft text-green",
            tile.type === "gotojail" && "bg-red-soft text-red",
            tile.type === "jail" && "bg-amber-soft text-ink",
          )}
        >
          <Icon name={icon} size={12} />
        </span>
      ) : null}

      <span className="line-clamp-2 max-w-full break-words px-0.5 text-[8px] font-bold leading-[1.2] text-ink sm:text-[9px] lg:text-[10px]">
        {name}
      </span>

      {tile.price !== undefined ? (
        <span className="mt-0.5 text-[8px] font-extrabold text-green/90 sm:text-[9px]">
          {locale === "bn"
            ? `৳${priceText(tile.price, locale).replace(" টাকা", "")}`
            : `৳${tile.price}`}
        </span>
      ) : null}
      {tile.tax !== undefined ? (
        <span className="mt-0.5 text-[8px] font-extrabold text-green/90 sm:text-[9px]">
          {locale === "bn"
            ? `৳${priceText(tile.tax, locale).replace(" টাকা", "")}`
            : `৳${tile.tax}`}
        </span>
      ) : null}

      {buildings > 0 ? (
        <span
          aria-hidden="true"
          className="absolute right-0.5 top-0.5 flex items-center gap-0.5 rounded-sm bg-white/90 px-0.5 py-px"
        >
          {buildings >= 5 ? (
            <span className="inline-block h-2 w-2 rotate-45 rounded-[1px] bg-amber ring-1 ring-danger" />
          ) : (
            Array.from({ length: buildings }, (_, index) => (
              <span key={index} className="inline-block h-1.5 w-1.5 rounded-[1px] bg-success" />
            ))
          )}
        </span>
      ) : null}

      {owner ? (
        <span className="absolute bottom-0.5 right-0.5" data-testid={`owner-marker-${tileId}`}>
          <TokenBadge tokenId={owner.tokenId} locale={locale} size="xs" />
        </span>
      ) : null}

      {tokens.length > 0 ? (
        <span className="absolute bottom-0.5 left-0.5 flex max-w-[70%] flex-wrap items-center gap-px">
          {tokens.map((token) => (
            <span
              key={token.seat}
              className={cn("inline-flex rounded-full", token.active && "ring-2 ring-green")}
            >
              <TokenBadge tokenId={token.tokenId} locale={locale} size="xs" />
            </span>
          ))}
        </span>
      ) : null}

      {mortgaged ? (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
          <span className="rotate-[-16deg] rounded-sm border border-red bg-surface/90 px-1 text-[7px] font-bold text-red">
            {locale === "bn" ? "বন্ধক" : "Mortgaged"}
          </span>
        </span>
      ) : null}
    </button>
  );
}
