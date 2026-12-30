import { GROUPS, TILES, type BoardTile } from "@dmk/content";
import { toBanglaDigits, type Locale } from "@/lib/format";

export function tileName(tile: BoardTile, locale: Locale): string {
  return locale === "bn" ? tile.nameBn : tile.nameEn;
}

export function groupName(tile: BoardTile, locale: Locale): string | null {
  if (!tile.group) return null;
  const group = GROUPS[tile.group];
  return locale === "bn" ? group.nameBn : group.nameEn;
}

export function priceText(amount: number, locale: Locale): string {
  return locale === "bn" ? `${toBanglaDigits(String(amount))} টাকা` : `${amount} taka`;
}

export function buildingText(count: number, locale: Locale): string {
  if (count >= 5) return locale === "bn" ? "হোটেল" : "hotel";
  if (count <= 0) return "";
  return locale === "bn"
    ? `${toBanglaDigits(String(count))}টি বাড়ি`
    : `${count} house${count === 1 ? "" : "s"}`;
}

export interface TileLabelInput {
  tileId: number;
  locale: Locale;
  ownerName?: string | null;
  buildings?: number;
  mortgaged?: boolean;
}

/** ARIA label for a board cell. Example: “লামা বাজার, বাদামী দল, দাম ৬০ টাকা, মালিক রহিম, ১টি বাড়ি”. */
export function describeTile({
  tileId,
  locale,
  ownerName,
  buildings = 0,
  mortgaged = false,
}: TileLabelInput): string {
  const tile = TILES[tileId]!;
  const parts: string[] = [tileName(tile, locale)];
  const group = groupName(tile, locale);
  if (group) parts.push(locale === "bn" ? `${group} দল` : `${group} group`);
  if (tile.price !== undefined) {
    parts.push(
      locale === "bn"
        ? `দাম ${priceText(tile.price, locale)}`
        : `price ${priceText(tile.price, locale)}`,
    );
  }
  if (tile.tax !== undefined) {
    parts.push(
      locale === "bn" ? `কর ${priceText(tile.tax, locale)}` : `tax ${priceText(tile.tax, locale)}`,
    );
  }
  if (ownerName) parts.push(locale === "bn" ? `মালিক ${ownerName}` : `owner ${ownerName}`);
  if (mortgaged) parts.push(locale === "bn" ? "বন্ধক" : "mortgaged");
  if (buildings > 0) parts.push(buildingText(buildings, locale));
  return parts.join(", ");
}
