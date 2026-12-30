import { TILES } from "@dmk/content";
import type { LedgerEntry } from "@dmk/engine";
import { formatMoney, type Locale } from "@/lib/format";
import { tileName } from "./tileLabel";

export interface LedgerContext {
  locale: Locale;
  nameOfSeat: (seat: number) => string;
}

/** One friendly sentence for a ledger row. */
export function describeLedgerEntry(entry: LedgerEntry, ctx: LedgerContext): string {
  const { locale, nameOfSeat } = ctx;
  const bn = locale === "bn";
  const name = nameOfSeat;
  const tile = (id: number | undefined) => (id === undefined ? "" : tileName(TILES[id]!, locale));
  const money = (amount: number | undefined) => formatMoney(Math.abs(amount ?? 0), locale);
  const pick = (bangla: string, english: string) => (bn ? bangla : english);
  const who = entry.seat !== null ? name(entry.seat) : pick("ব্যাংক", "Bank");

  switch (entry.kind) {
    case "salary":
      return pick(
        `${who} যাত্রা শুরু পার হয়ে ${money(entry.amount)} পেলেন।`,
        `${who} passed Start and got ${money(entry.amount)}.`,
      );
    case "buy":
      return pick(
        `${who} ${money(entry.amount)} দিয়ে ${tile(entry.tile)} কিনলেন।`,
        `${who} bought ${tile(entry.tile)} for ${money(entry.amount)}.`,
      );
    case "rent":
      return pick(
        `${who} ${entry.to != null ? name(entry.to) : ""}-কে ${money(entry.amount)} ভাড়া দিলেন ${tile(entry.tile)}-এর জন্য।`,
        `${who} paid ${money(entry.amount)} rent to ${entry.to != null ? name(entry.to) : "the owner"} for ${tile(entry.tile)}.`,
      );
    case "tax":
      return pick(
        `${who} ${tile(entry.tile)}-এ ${money(entry.amount)} কর দিলেন।`,
        `${who} paid ${money(entry.amount)} tax at ${tile(entry.tile)}.`,
      );
    case "card":
      return (entry.amount ?? 0) >= 0
        ? pick(
            `${who} কার্ড থেকে ${money(entry.amount)} পেলেন।`,
            `${who} got ${money(entry.amount)} from a card.`,
          )
        : pick(
            `${who} কার্ডের জন্য ${money(entry.amount)} দিলেন।`,
            `${who} paid ${money(entry.amount)} for a card.`,
          );
    case "repair":
      return pick(
        `${who} মেরামত বাবদ ${money(entry.amount)} দিলেন।`,
        `${who} paid ${money(entry.amount)} for repairs.`,
      );
    case "build":
      return pick(
        `${who} ${tile(entry.tile)}-এ বাড়ি বানাতে ${money(entry.amount)} দিলেন।`,
        `${who} paid ${money(entry.amount)} to build on ${tile(entry.tile)}.`,
      );
    case "sell_building":
      return pick(
        `${who} ${tile(entry.tile)} থেকে বাড়ি বিক্রি করে ${money(entry.amount)} পেলেন।`,
        `${who} sold a building on ${tile(entry.tile)} and got ${money(entry.amount)}.`,
      );
    case "mortgage":
      return pick(
        `${who} ${tile(entry.tile)} বন্ধক দিয়ে ${money(entry.amount)} পেলেন।`,
        `${who} mortgaged ${tile(entry.tile)} for ${money(entry.amount)}.`,
      );
    case "redeem":
      return pick(
        `${who} ${tile(entry.tile)} ছাড়াতে ${money(entry.amount)} দিলেন।`,
        `${who} paid ${money(entry.amount)} to redeem ${tile(entry.tile)}.`,
      );
    case "auction":
      return pick(
        `${who} নিলামে ${tile(entry.tile)} কিনলেন ${money(entry.amount)} দিয়ে।`,
        `${who} won ${tile(entry.tile)} at auction for ${money(entry.amount)}.`,
      );
    case "trade":
      return pick(
        `${who} বিনিময় থেকে ${money(entry.amount)} ${(entry.amount ?? 0) >= 0 ? "পেলেন" : "দিলেন"}।`,
        `${who} ${(entry.amount ?? 0) >= 0 ? "received" : "paid"} ${money(entry.amount)} in a trade.`,
      );
    case "bail":
      return pick(
        `${who} জামিন দিয়ে ${money(entry.amount)} দিলেন।`,
        `${who} paid ${money(entry.amount)} bail.`,
      );
    case "bankruptcy":
      return pick(
        `${who} দেউলিয়া হয়ে ${money(entry.amount)} হারালেন।`,
        `${who} went bankrupt and lost ${money(entry.amount)}.`,
      );
    case "reversal":
      return pick(
        `${who}-এর একটি লেনদেন ফেরত হলো (${money(entry.amount)})।`,
        `A payment for ${who} was reversed (${money(entry.amount)}).`,
      );
    default:
      return pick(`${who}-এর লেনদেন।`, `A payment for ${who}.`);
  }
}
