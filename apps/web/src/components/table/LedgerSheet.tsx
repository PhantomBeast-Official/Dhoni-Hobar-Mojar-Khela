"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Sheet } from "@/components/ui/Sheet";
import { toBanglaDigits } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { describeLedgerEntry } from "@/lib/table/ledgerMessages";
import type { TableModel } from "@/lib/table/model";
import { cn } from "@/lib/cn";

export interface LedgerSheetProps {
  open: boolean;
  onClose: () => void;
  model: TableModel;
}

export function LedgerSheet({ open, onClose, model }: LedgerSheetProps) {
  const { t, locale } = useI18n();
  const [filter, setFilter] = useState<"all" | "mine">("all");
  const game = model.game;

  const entries = useMemo(() => {
    const reversed = [...game.ledger].reverse();
    if (filter === "mine") {
      if (model.youSeat === null) return [];
      return reversed.filter((entry) => entry.seat === model.youSeat);
    }
    return reversed;
  }, [game.ledger, filter, model.youSeat]);

  const nameOfSeat = useMemo(() => {
    const map = new Map(model.players.map((player) => [player.seat, player.name]));
    return (seat: number) => map.get(seat) ?? `প্লেয়ার ${seat + 1}`;
  }, [model.players]);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("ledger.title")}
      closeLabel={t("common.close")}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t("common.close")}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">{t("ledger.lead")}</p>
        <div role="group" aria-label={t("ledger.filter")} className="flex items-center gap-2">
          {(["all", "mine"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-semibold",
                filter === option
                  ? "border-green bg-green-soft text-green"
                  : "border-line bg-soft text-ink hover:border-green/50",
              )}
            >
              {t(option === "all" ? "ledger.all" : "ledger.mine")}
            </button>
          ))}
        </div>
        {entries.length === 0 ? (
          <p className="rounded-2xl bg-soft p-3 text-sm text-muted">{t("ledger.empty")}</p>
        ) : (
          <ol className="flex flex-col gap-2" data-testid="ledger-list">
            {entries.map((entry) => (
              <li key={entry.id} className="rounded-2xl border border-line bg-soft/60 px-3 py-2">
                <div className="mb-1 flex items-center gap-2">
                  <Chip tone="neutral" className="px-2 py-0 text-[11px]">
                    {t("ledger.round", {
                      round:
                        locale === "bn" ? toBanglaDigits(String(entry.round)) : String(entry.round),
                    })}
                  </Chip>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {entry.kind}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-ink">
                  {describeLedgerEntry(entry, { locale, nameOfSeat })}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Sheet>
  );
}
