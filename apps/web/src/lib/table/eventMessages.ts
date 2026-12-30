import { CARDS, TILES } from "@dmk/content";
import type { GameEvent } from "@dmk/engine";
import { formatMoney, type Locale } from "@/lib/format";
import { tileName } from "./tileLabel";

export interface EventMessageContext {
  locale: Locale;
  nameOfSeat: (seat: number) => string;
}

/** Turn one engine event into one short, friendly sentence. */
export function describeGameEvent(event: GameEvent, ctx: EventMessageContext): string {
  const { locale, nameOfSeat } = ctx;
  const bn = locale === "bn";
  const name = (seat: number) => nameOfSeat(seat);
  const tile = (id: number) => tileName(TILES[id]!, locale);
  const money = (amount: number) => formatMoney(amount, locale);
  const pick = (bangla: string, english: string) => (bn ? bangla : english);

  switch (event.type) {
    case "dice_rolled":
      return pick(
        `${name(event.seat)} ছক্কা ঘুরিয়ে ${event.d1} ও ${event.d2} পেলেন, মোট ${event.total}।`,
        `${name(event.seat)} rolled ${event.d1} and ${event.d2}, total ${event.total}.`,
      );
    case "token_moved":
      return pick(
        `${name(event.seat)} ${tile(event.from)} থেকে ${tile(event.to)} ঘরে গেলেন।`,
        `${name(event.seat)} moved from ${tile(event.from)} to ${tile(event.to)}.`,
      );
    case "salary_paid":
      return pick(
        `${name(event.seat)} যাত্রা শুরু পার হয়ে ${money(event.amount)} পেলেন।`,
        `${name(event.seat)} passed Start and got ${money(event.amount)}.`,
      );
    case "turn_started":
      return pick(`${name(event.seat)}-এর পালা 시작।`, `Turn started for ${name(event.seat)}.`);
    case "turn_ended":
      return pick(`${name(event.seat)}-এর পালা শেষ।`, `Turn ended for ${name(event.seat)}.`);
    case "buy_offer":
      return pick(
        `${name(event.seat)} ${tile(event.tile)} কিনতে পারেন।`,
        `${name(event.seat)} can buy ${tile(event.tile)}.`,
      );
    case "property_bought":
      return pick(
        `${name(event.seat)} ${money(event.price)} দিয়ে ${tile(event.tile)} কিনলেন।`,
        `${name(event.seat)} bought ${tile(event.tile)} for ${money(event.price)}.`,
      );
    case "rent_paid":
      return pick(
        `${name(event.seat)} ${name(event.owner)}-কে ${money(event.amount)} ভাড়া দিলেন ${tile(event.tile)}-এর জন্য।`,
        `${name(event.seat)} paid ${money(event.amount)} rent to ${name(event.owner)} for ${tile(event.tile)}.`,
      );
    case "tax_paid":
      return pick(
        `${name(event.seat)} ${tile(event.tile)}-এ ${money(event.amount)} কর দিলেন।`,
        `${name(event.seat)} paid ${money(event.amount)} tax at ${tile(event.tile)}.`,
      );
    case "card_drawn": {
      const card = CARDS.find((entry) => entry.id === event.cardId);
      const deck = event.deck === "chance" ? pick("সুযোগ", "Chance") : pick("ভাগ্য", "Fortune");
      const title = card ? (bn ? card.titleBn : card.titleEn) : "";
      return pick(
        `${name(event.seat)} ${deck} কার্ড টানলেন: ${title}।`,
        `${name(event.seat)} drew a ${deck} card: ${title}.`,
      );
    }
    case "card_resolved": {
      const card = CARDS.find((entry) => entry.id === event.cardId);
      const text = card ? (bn ? card.textBn : card.textEn) : event.cardId;
      return pick(`${name(event.seat)}-এর কার্ড: ${text}`, `Card for ${name(event.seat)}: ${text}`);
    }
    case "sent_to_jail":
      return pick(`${name(event.seat)} জেলে গেলেন।`, `${name(event.seat)} went to jail.`);
    case "jail_entered":
      return pick(`${name(event.seat)} জেলে ঢুকলেন।`, `${name(event.seat)} entered jail.`);
    case "jail_left":
      return pick(`${name(event.seat)} জেল থেকে বেরোলেন।`, `${name(event.seat)} left jail.`);
    case "building_built":
      return pick(
        `${name(event.seat)} ${tile(event.tile)}-এ ${event.level} স্তর বানালেন।`,
        `${name(event.seat)} built level ${event.level} on ${tile(event.tile)}.`,
      );
    case "building_sold":
      return pick(
        `${name(event.seat)} ${tile(event.tile)}-এর একটি স্তর বিক্রি করলেন, ${money(event.refund)} ফেরত পেলেন।`,
        `${name(event.seat)} sold one level on ${tile(event.tile)} and got ${money(event.refund)} back.`,
      );
    case "mortgaged":
      return pick(
        `${name(event.seat)} ${tile(event.tile)} বন্ধক দিয়ে ${money(event.amount)} পেলেন।`,
        `${name(event.seat)} mortgaged ${tile(event.tile)} for ${money(event.amount)}.`,
      );
    case "redeemed":
      return pick(
        `${name(event.seat)} ${money(event.cost)} দিয়ে ${tile(event.tile)} ছাড়ালেন।`,
        `${name(event.seat)} redeemed ${tile(event.tile)} for ${money(event.cost)}.`,
      );
    case "auction_started":
      return pick(
        `${tile(event.tile)}-এর নিলাম শুরু, শুরুর ডাক ${money(event.opening)}।`,
        `Auction started for ${tile(event.tile)}, opening bid ${money(event.opening)}.`,
      );
    case "bid_placed":
      return pick(
        `${name(event.seat)} ${money(event.amount)} ডাক দিলেন।`,
        `${name(event.seat)} bid ${money(event.amount)}.`,
      );
    case "bid_passed":
      return pick(
        `${name(event.seat)} নিলামে ডাক দিলেন না।`,
        `${name(event.seat)} passed the auction.`,
      );
    case "auction_ended":
      if (event.winner === null) {
        return pick(
          `${tile(event.tile)}-এর নিলামে কেউ ডাক দিলেন না।`,
          `Nobody bid for ${tile(event.tile)}.`,
        );
      }
      return pick(
        `${name(event.winner)} ${money(event.amount)} দিয়ে ${tile(event.tile)} পেলেন।`,
        `${name(event.winner)} won ${tile(event.tile)} for ${money(event.amount)}.`,
      );
    case "trade_proposed":
      return pick(
        `${name(event.from)} ${name(event.to)}-কে বিনিময়ের প্রস্তাব দিলেন।`,
        `${name(event.from)} sent a trade offer to ${name(event.to)}.`,
      );
    case "trade_countered":
      return pick(
        `${name(event.from)} ${name(event.to)}-কে পাল্টা প্রস্তাব দিলেন।`,
        `${name(event.from)} sent a counter offer to ${name(event.to)}.`,
      );
    case "trade_accepted":
      return pick(
        `${name(event.proposer)} ও ${name(event.recipient)}-এর বিনিময় হয়ে গেল।`,
        `${name(event.proposer)} and ${name(event.recipient)} completed a trade.`,
      );
    case "trade_rejected":
      return pick(
        `${name(event.seat)} প্রস্তাব ফিরিয়ে দিলেন।`,
        `${name(event.seat)} rejected the offer.`,
      );
    case "trade_cancelled":
      return pick("বিনিময় বাতিল হলো।", "The trade was cancelled.");
    case "trade_invalid":
      return pick("বিনিময়টি মেলেনি। আবার দেখে নিন।", "The trade did not match. Check it again.");
    case "debt_entered":
      return pick(
        `${name(event.seat)}-কে টাকা শোধ করতে হবে।`,
        `${name(event.seat)} has a payment to clear.`,
      );
    case "debt_cleared":
      return pick(
        `${name(event.seat)} টাকা শোধ করলেন।`,
        `${name(event.seat)} cleared the payment.`,
      );
    case "liquidated":
      return pick(
        `${name(event.seat)} ${tile(event.tile)} থেকে ${money(event.amount)} পেলেন।`,
        `${name(event.seat)} raised ${money(event.amount)} from ${tile(event.tile)}.`,
      );
    case "bankrupt":
      return pick(`${name(event.seat)} দেউলিয়া হলেন।`, `${name(event.seat)} is bankrupt.`);
    case "bankruptcy_declared":
      return pick(
        `${name(event.seat)} দেউলিয়া ঘোষণা করলেন।`,
        `${name(event.seat)} declared bankruptcy.`,
      );
    case "game_over":
      if (event.winner === null) return pick("খেলা শেষ! কেউ জেতেননি।", "Game over! No winner.");
      return pick(
        `খেলা শেষ! ${name(event.winner)} জিতেছেন।`,
        `Game over! ${name(event.winner)} wins.`,
      );
    case "phase_expired":
      return pick("সময় শেষ হয়েছে। পরের ধাপে যাওয়া হলো।", "Time is up. Moving to the next step.");
    default:
      return pick("পালায় নতুন খবর আছে।", "There is a new update at the table.");
  }
}
