import type { Locale } from "@/lib/format";

const MESSAGES: Record<string, Record<Locale, string>> = {
  money: {
    bn: "নগদ টাকা কম আছে। বাড়ি বিক্রি করুন বা জমি বন্ধক দিন।",
    en: "You do not have enough cash. Sell a building or mortgage land.",
  },
  phase: {
    bn: "এখন এই কাজের সময় নয়। অন্য কাজ বেছে নিন।",
    en: "This is not the right time for that action. Choose another action.",
  },
  bidLow: {
    bn: "ডাক কম। অন্তত সর্বনিম্ন ডাক দিন।",
    en: "Bid is too low. Bid at least the minimum.",
  },
  bidHigh: {
    bn: "আপনার নগদের বেশি ডাক দেওয়া যাবে না।",
    en: "You cannot bid more than your cash.",
  },
  turn: {
    bn: "এখন আপনার পালা নয়।",
    en: "It is not your turn now.",
  },
  trade: {
    bn: "বিনিময়টি মেলেনি। জমি ও নগদ আবার দেখুন।",
    en: "The trade did not match. Check the land and cash.",
  },
  generic: {
    bn: "এই কাজটি এখন করা যাবে না। অন্য কাজ বেছে নিন।",
    en: "That action is not possible now. Choose another action.",
  },
};

/** Friendly Bangla/English text for an engine error code from a local practice command. */
export function localErrorText(code: string, locale: Locale): string {
  let key = "generic";
  if (code.includes("MONEY")) key = "money";
  else if (code.startsWith("BID_TOO_LOW")) key = "bidLow";
  else if (code.startsWith("BID_TOO_HIGH")) key = "bidHigh";
  else if (code.includes("TRADE") || code.includes("COUNTER")) key = "trade";
  else if (code.includes("NOT_YOUR_TURN") || code.includes("WRONG_SEAT")) key = "turn";
  else if (code.includes("PHASE") || code.includes("NOT_ALLOWED")) key = "phase";
  return MESSAGES[key]![locale];
}
