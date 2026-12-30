"use client";

import type { DiceRoll } from "@dmk/engine";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { toBanglaDigits, type Locale } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/cn";

const PIP_CELLS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export interface DieFaceProps {
  value: number;
  locale: Locale;
  rolling?: boolean;
  emptyLabel?: string;
}

/** Cream die with red pips plus a numeral. Never colour-only: pips and numeral both show the value. */
export function DieFace({ value, locale, rolling = false, emptyLabel }: DieFaceProps) {
  const { t } = useI18n();
  const pips = PIP_CELLS[value] ?? [];
  const numeral =
    value >= 1 && value <= 6
      ? locale === "bn"
        ? toBanglaDigits(String(value))
        : String(value)
      : "–";
  const label =
    value >= 1 && value <= 6
      ? t("table.dieLabel", {
          value: locale === "bn" ? toBanglaDigits(String(value)) : String(value),
        })
      : (emptyLabel ?? t("table.dieEmpty"));
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "relative inline-flex h-14 w-14 shrink-0 rounded-2xl border-2 border-amber bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#fff8ec_72%)] shadow-[0_3px_0_rgba(177,130,28,0.35),0_10px_18px_-10px_rgba(16,35,27,0.35)]",
        rolling && "dice-rolling",
      )}
    >
      <span className="grid h-full w-full grid-cols-3 grid-rows-3 p-2" aria-hidden="true">
        {Array.from({ length: 9 }, (_, index) => (
          <span key={index} className="flex items-center justify-center">
            {pips.includes(index) ? (
              <span className="h-2 w-2 rounded-full bg-brand-red shadow-[inset_0_-1px_1px_rgba(0,0,0,0.18)]" />
            ) : null}
          </span>
        ))}
      </span>
      <span
        aria-hidden="true"
        className="absolute bottom-0.5 right-1 text-[10px] font-bold leading-none text-ink"
      >
        {numeral}
      </span>
    </span>
  );
}

export interface DiceTrayProps {
  dice: DiceRoll | null;
  rolling?: boolean;
  commitment?: string | null;
}

export function DiceTray({ dice, rolling = false, commitment = null }: DiceTrayProps) {
  const { t, locale } = useI18n();
  const total = dice
    ? locale === "bn"
      ? toBanglaDigits(String(dice.total))
      : String(dice.total)
    : null;
  const shortHash = commitment ? commitment.slice(0, 8) : null;
  return (
    <div
      className="flex flex-col items-center gap-1.5 rounded-2xl bg-green-soft/60 px-3 py-2 ring-1 ring-green/10"
      data-testid="dice-tray"
    >
      <div className="flex items-center gap-2.5">
        <DieFace value={dice?.d1 ?? 0} locale={locale} rolling={rolling} />
        <DieFace value={dice?.d2 ?? 0} locale={locale} rolling={rolling} />
      </div>
      <div className="flex min-h-5 flex-wrap items-center justify-center gap-1.5 text-[11px] font-semibold text-ink">
        {rolling ? (
          <span>{t("table.statusRolling")}</span>
        ) : dice ? (
          <>
            <span aria-live="off">{t("table.total", { total: total ?? "" })}</span>
            {dice.doubles ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-ink">
                <Icon name="bolt" size={11} />
                {t("table.doubles")}
              </span>
            ) : null}
          </>
        ) : (
          <span className="text-muted">{t("table.dieEmpty")}</span>
        )}
      </div>
      <Chip
        tone="info"
        data-testid="dice-commitment"
        title={
          commitment
            ? t("table.commitmentTitle", { hash: commitment.slice(0, 16) })
            : t("table.commitment")
        }
        className="px-2 py-0.5 text-[10px] sm:text-[11px]"
      >
        <Icon name="check" size={12} />
        {t("table.commitment")}
        <span className="font-mono">{shortHash ?? "—"}</span>
      </Chip>
    </div>
  );
}
