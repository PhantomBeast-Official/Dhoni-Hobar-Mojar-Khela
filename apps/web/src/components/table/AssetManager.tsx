"use client";

import { GROUPS, TILES } from "@dmk/content";
import {
  groupBuildLevels,
  groupHasBuildings,
  groupStreetIds,
  mortgageValue,
  netWorthBreakdown,
  ownedTiles,
  ownsGroup,
  redeemCost,
  type GameState,
} from "@dmk/engine";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Sheet } from "@/components/ui/Sheet";
import { formatMoney, toBanglaDigits } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { TableCommand, TableModel } from "@/lib/table/model";
import { tileName } from "@/lib/table/tileLabel";

export interface AssetManagerProps {
  open: boolean;
  onClose: () => void;
  model: TableModel;
  onCommand: (command: TableCommand) => void;
  pending?: boolean;
}

type AssetAction = "BUILD" | "SELL_BUILDING" | "MORTGAGE" | "REDEEM";

export function AssetManager({
  open,
  onClose,
  model,
  onCommand,
  pending = false,
}: AssetManagerProps) {
  const { t, locale } = useI18n();
  const game = model.game;
  const state = game as unknown as GameState;
  const seat = model.youSeat;
  const player = seat !== null ? game.players[seat] : null;
  const isSpectator = seat === null || !player;
  const breakdown = !isSpectator && seat !== null ? netWorthBreakdown(state, seat) : null;
  const tiles = !isSpectator && seat !== null ? ownedTiles(state, seat) : [];
  const canBuildPhase = game.phase === "roll" || game.phase === "act";
  const canManage = canBuildPhase || game.phase === "debt";

  function send(type: AssetAction, tileId: number) {
    onCommand({ type, tile: tileId, expectedVersion: game.version } as TableCommand);
  }

  function buildAllowed(tileId: number): boolean {
    if (seat === null || !player || !canBuildPhase || player.bankrupt) return false;
    const tile = TILES[tileId];
    if (!tile || tile.type !== "street" || !tile.group) return false;
    if (!ownsGroup(state, seat, tile.group)) return false;
    const ids = groupStreetIds(tile.group);
    if (ids.some((id) => game.mortgaged[id])) return false;
    const level = game.buildings[tileId] ?? 0;
    if (level >= 5) return false;
    const others = ids.filter((id) => id !== tileId).map((id) => game.buildings[id] ?? 0);
    if (level > Math.min(...others)) return false;
    if (player.cash < GROUPS[tile.group].houseCost) return false;
    return level < 4 ? game.bank.houses >= 1 : game.bank.hotels >= 1;
  }

  function sellAllowed(tileId: number): boolean {
    if (seat === null || !canManage) return false;
    const tile = TILES[tileId];
    if (!tile || tile.type !== "street" || !tile.group) return false;
    const level = game.buildings[tileId] ?? 0;
    if (level <= 0) return false;
    return level === Math.max(...groupBuildLevels(state, tile.group));
  }

  function mortgageAllowed(tileId: number): boolean {
    if (seat === null || !canManage || game.mortgaged[tileId]) return false;
    const tile = TILES[tileId];
    if (!tile || tile.price === undefined) return false;
    if (tile.type === "street" && tile.group && groupHasBuildings(game, tile.group)) return false;
    return true;
  }

  function redeemAllowed(tileId: number): boolean {
    if (seat === null || !player || !canBuildPhase) return false;
    if (!game.mortgaged[tileId]) return false;
    return player.cash >= redeemCost(tileId);
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("assets.title")}
      closeLabel={t("common.close")}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t("common.close")}
        </Button>
      }
    >
      {isSpectator || !player || !breakdown || seat === null ? (
        <p className="text-muted">{t("assets.spectator")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">{t("assets.lead")}</p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-2xl bg-green-soft/60 px-3 py-2">
              <dt className="text-xs font-semibold text-muted">{t("assets.cash")}</dt>
              <dd className="money text-lg text-ink">{formatMoney(breakdown.cash, locale)}</dd>
            </div>
            <div className="rounded-2xl bg-amber-soft px-3 py-2">
              <dt className="text-xs font-semibold text-muted">{t("assets.netWorth")}</dt>
              <dd className="money text-lg text-ink">{formatMoney(breakdown.total, locale)}</dd>
            </div>
          </dl>

          {tiles.length === 0 ? (
            <p className="rounded-2xl bg-soft p-3 text-sm text-muted">{t("assets.empty")}</p>
          ) : (
            <ul className="flex flex-col gap-3" data-testid="asset-list">
              {tiles.map((tileId) => {
                const tile = TILES[tileId]!;
                const group = tile.group ? GROUPS[tile.group] : null;
                const level = game.buildings[tileId] ?? 0;
                const mortgaged = Boolean(game.mortgaged[tileId]);
                const canBuild = buildAllowed(tileId);
                const canSell = sellAllowed(tileId);
                const canMortgage = mortgageAllowed(tileId);
                const canRedeem = redeemAllowed(tileId);
                return (
                  <li
                    key={tileId}
                    data-testid={`asset-tile-${tileId}`}
                    className="rounded-2xl border border-line bg-soft/70 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        {group ? (
                          <span
                            aria-hidden="true"
                            className="inline-block h-3 w-3 rounded"
                            style={{ backgroundColor: group.color }}
                          />
                        ) : null}
                        <span className="font-bold text-ink">{tileName(tile, locale)}</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {level > 0 ? (
                          <Chip tone="green" className="px-2 py-0.5 text-[11px]">
                            {level >= 5
                              ? t("deed.hotel")
                              : t("assets.level", {
                                  level:
                                    locale === "bn" ? toBanglaDigits(String(level)) : String(level),
                                })}
                          </Chip>
                        ) : null}
                        {mortgaged ? (
                          <Chip tone="red" className="px-2 py-0.5 text-[11px]">
                            {t("assets.mortgaged")}
                          </Chip>
                        ) : null}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {tile.type === "street" ? (
                        <>
                          <Button
                            variant="primary"
                            disabled={pending || !canBuild}
                            onClick={() => send("BUILD", tileId)}
                            className="text-sm"
                          >
                            {t("assets.build", {
                              price: formatMoney(
                                tile.houseCost ?? GROUPS[tile.group!].houseCost,
                                locale,
                              ),
                            })}
                          </Button>
                          <Button
                            variant="secondary"
                            disabled={pending || !canSell}
                            onClick={() => send("SELL_BUILDING", tileId)}
                            className="text-sm"
                          >
                            {t("assets.sellBuilding")}
                          </Button>
                        </>
                      ) : null}
                      {!mortgaged ? (
                        <Button
                          variant="secondary"
                          disabled={pending || !canMortgage}
                          onClick={() => send("MORTGAGE", tileId)}
                          className="text-sm"
                        >
                          {t("assets.mortgage", {
                            price: formatMoney(mortgageValue(tileId), locale),
                          })}
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          disabled={pending || !canRedeem}
                          onClick={() => send("REDEEM", tileId)}
                          className="text-sm"
                        >
                          {t("assets.redeem", { price: formatMoney(redeemCost(tileId), locale) })}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {!canBuildPhase && canManage ? (
            <p className="text-xs font-semibold text-muted">{t("assets.notAllowed")}</p>
          ) : null}
        </div>
      )}
    </Sheet>
  );
}
