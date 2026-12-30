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
  const groupMark = group
    ? locale === "bn"
      ? group.nameBn.slice(0, 2)
      : group.nameEn.slice(0, 2)
    : null;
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
        backgroundColor: group ? `${group.color}12` : undefined,
      }}
      className={cn(
        "relative flex min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden rounded-[5px] border bg-surface p-[2px] text-center leading-none transition-shadow",
        "focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1",
        selected ? "z-10 border-green ring-2 ring-green" : "border-line/80 hover:border-green/50",
        moved && "ring-2 ring-amber",
      )}
    >
      {group ? (
        <span
          aria-hidden="true"
          className={cn("absolute", EDGE_BAND[position.edge])}
          style={{ backgroundColor: group.color }}
        />
      ) : null}

      {group && groupMark ? (
        <span
          aria-hidden="true"
          className="absolute left-0.5 top-0.5 rounded-sm bg-white/90 px-0.5 text-[7px] font-bold text-ink"
        >
          {groupMark}
        </span>
      ) : null}

      {icon ? (
        <Icon
          name={icon}
          size={14}
          className={cn("mb-0.5 shrink-0", tile.type === "go" ? "text-green" : "text-ink/70")}
        />
      ) : null}

      <span className="line-clamp-2 max-w-full break-words px-0.5 text-[8px] font-semibold text-ink sm:text-[9px] lg:text-[10px]">
        {name}
      </span>

      {tile.price !== undefined ? (
        <span className="mt-0.5 text-[8px] font-bold text-muted sm:text-[9px]">
          {locale === "bn"
            ? `৳${priceText(tile.price, locale).replace(" টাকা", "")}`
            : `৳${tile.price}`}
        </span>
      ) : null}
      {tile.tax !== undefined ? (
        <span className="mt-0.5 text-[8px] font-bold text-muted sm:text-[9px]">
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
