"use client";

import { GROUPS, TILES } from "@dmk/content";
import { mortgageValue, redeemCost } from "@dmk/engine";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { formatMoney, toBanglaDigits } from "@/lib/format";
import { useI18n, type MessageKey } from "@/lib/i18n";
import type { TableModel } from "@/lib/table/model";
import { tileStory } from "@/lib/table/tileStory";
import { groupName, tileName } from "@/lib/table/tileLabel";

export interface DeedSheetProps {
  open: boolean;
  onClose: () => void;
  tileId: number | null;
  model: TableModel;
}

const TYPE_KEYS: Record<string, MessageKey> = {
  street: "deed.type.street",
  station: "deed.type.station",
  utility: "deed.type.utility",
  tax: "deed.type.tax",
  chance: "deed.type.chance",
  fortune: "deed.type.fortune",
  go: "deed.type.go",
  jail: "deed.type.jail",
  rest: "deed.type.rest",
  gotojail: "deed.type.gotojail",
};

const RENT_KEYS: MessageKey[] = [
  "deed.rentBase",
  "deed.rent1",
  "deed.rent2",
  "deed.rent3",
  "deed.rent4",
  "deed.rentHotel",
];

export function DeedSheet({ open, onClose, tileId, model }: DeedSheetProps) {
  const { t, locale } = useI18n();
  const tile = tileId !== null ? TILES[tileId] : null;
  const game = model.game;
  const group = tile?.group ? GROUPS[tile.group] : null;
  const ownerSeat = tileId !== null ? game.owners[tileId] : null;
  const owner =
    ownerSeat !== null && ownerSeat !== undefined
      ? (model.players.find((player) => player.seat === ownerSeat) ?? null)
      : null;
  const level = tileId !== null ? (game.buildings[tileId] ?? 0) : 0;
  const mortgaged = tileId !== null ? Boolean(game.mortgaged[tileId]) : false;
  const groupMark = group
    ? locale === "bn"
      ? group.nameBn.slice(0, 2)
      : group.nameEn.slice(0, 2)
    : null;

  return (
    <Sheet
      open={open && tile !== null && tileId !== null}
      onClose={onClose}
      title={t("table.deedTitle")}
      closeLabel={t("common.close")}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t("common.close")}
        </Button>
      }
    >
      {tile && tileId !== null ? (
        <article
          className="flex flex-col gap-4 rounded-card border-2 border-amber/50 bg-cream p-4 sm:p-5"
          data-testid="deed-card"
        >
          <header className="flex flex-col gap-2">
            {group ? (
              <div
                className="h-2.5 w-full rounded-full"
                style={{ backgroundColor: group.color }}
                aria-hidden="true"
              />
            ) : null}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {groupMark ? (
                    <span
                      className="inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-xs font-bold text-white"
                      style={{ backgroundColor: group?.color }}
                      aria-hidden="true"
                    >
                      {groupMark}
                    </span>
                  ) : null}
                  <Chip tone="neutral" className="px-2 py-0.5 text-xs">
                    {t(TYPE_KEYS[tile.type] ?? "deed.group")}
                  </Chip>
                  {group ? (
                    <span className="text-xs font-semibold text-muted">
                      {groupName(tile, locale)}
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-1 text-xl font-extrabold text-ink">{tileName(tile, locale)}</h3>
              </div>
              {tile.price !== undefined ? (
                <div className="text-right">
                  <p className="text-[11px] font-semibold text-muted">{t("deed.price")}</p>
                  <p className="money text-2xl text-green">{formatMoney(tile.price, locale)}</p>
                </div>
              ) : null}
            </div>
          </header>

          {tile.rent ? (
            <section aria-label={t("deed.rentLadder")}>
              <h4 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-ink">
                <Icon name="coin" size={16} className="text-green" />
                {t("deed.rentLadder")}
              </h4>
              <dl className="overflow-hidden rounded-xl border border-amber/40 bg-surface/70">
                {tile.rent.map((rent, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between gap-2 border-b border-amber/20 px-3 py-1.5 text-sm last:border-b-0"
                  >
                    <dt className="text-muted">{t(RENT_KEYS[index] ?? "deed.rentBase")}</dt>
                    <dd className="money text-ink">{formatMoney(rent, locale)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {tile.price !== undefined ? (
            <dl className="grid grid-cols-1 gap-1.5 text-sm sm:grid-cols-2">
              {tile.group && tile.houseCost !== undefined ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-surface/70 px-3 py-1.5">
                  <dt className="text-muted">{t("deed.houseCost")}</dt>
                  <dd className="money">{formatMoney(tile.houseCost, locale)}</dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-surface/70 px-3 py-1.5">
                <dt className="text-muted">{t("deed.mortgageValue")}</dt>
                <dd className="money">{formatMoney(mortgageValue(tileId), locale)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl bg-surface/70 px-3 py-1.5">
                <dt className="text-muted">{t("deed.redeemCost")}</dt>
                <dd className="money">{formatMoney(redeemCost(tileId), locale)}</dd>
              </div>
              {level > 0 ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-surface/70 px-3 py-1.5">
                  <dt className="text-muted">{t("deed.currentBuild")}</dt>
                  <dd className="font-semibold">
                    {level >= 5
                      ? t("deed.hotel")
                      : t("deed.houses", {
                          count: locale === "bn" ? toBanglaDigits(String(level)) : String(level),
                        })}
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          <section className="rounded-xl bg-paper/70 px-3 py-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wide text-muted">
              {t("deed.storyLabel")}
            </h4>
            <p className="mt-1 font-serif-bn text-base leading-relaxed text-ink">
              {tileStory(tile, locale)}
            </p>
          </section>

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-amber/30 pt-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-muted">{t("deed.ownerStamp")}</span>
              <div
                data-testid="deed-owner"
                className="inline-flex -rotate-3 items-center gap-1.5 rounded-lg border-2 border-red/80 px-2.5 py-1 text-sm font-extrabold text-red"
              >
                {owner ? (
                  <>
                    <TokenBadge tokenId={owner.tokenId} locale={locale} size="xs" />
                    {owner.name}
                  </>
                ) : (
                  t("deed.noOwner")
                )}
              </div>
            </div>
            {mortgaged ? (
              <Chip tone="red" data-testid="deed-mortgaged">
                {t("deed.mortgaged")}
              </Chip>
            ) : null}
          </footer>
        </article>
      ) : null}
    </Sheet>
  );
}
