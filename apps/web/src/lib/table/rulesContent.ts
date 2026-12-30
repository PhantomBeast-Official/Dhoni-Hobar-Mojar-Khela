import type { Locale } from "@/lib/format";

export interface RuleSection {
  id: string;
  title: Record<Locale, string>;
  body: Record<Locale, string>;
}

/** Short, original rules summary shown in the table rules sheet. */
export const RULES_SECTIONS: RuleSection[] = [
  {
    id: "setup",
    title: { bn: "১. শুরু", en: "1. Setup" },
    body: {
      bn: "২ থেকে ৬ জন খেলোয়াড় টেবিলে বসেন। প্রত্যেকে ৳১,৫০০ নগদ নিয়ে যাত্রা শুরু ঘর থেকে খেলা শুরু করেন।",
      en: "2 to 6 players sit at the table. Everyone starts on the Start tile with ৳1,500 cash.",
    },
  },
  {
    id: "turn",
    title: { bn: "২. পালা ও ছক্কা", en: "2. Turns and dice" },
    body: {
      bn: "নিজ পালায় দুটি ছক্কা ঘোরান। জোড় পড়লে আবার ঘোরানো যায়, তবে টানা তিনবার জোড়ে জেলে যেতে হয়। যাত্রা শুরু পার হলে বেতন পাওয়া যায়।",
      en: "Roll two dice on your turn. Doubles give another roll, but three doubles in a row send you to jail. Passing Start pays a salary.",
    },
  },
  {
    id: "buy",
    title: { bn: "৩. জমি কেনা ও নিলাম", en: "3. Buying and auctions" },
    body: {
      bn: "খালি জমিতে থামলে দাম দিয়ে কিনতে পারেন, বা নিলামে দিতে পারেন। নিলামে সব খেলোয়াড় ডাক দিতে পারেন। কেউ না কিনলে জমি খালি থাকে।",
      en: "Stop on open land to buy it for the price or send it to auction. Everyone may bid. If nobody bids, the land stays open.",
    },
  },
  {
    id: "rent",
    title: { bn: "৪. ভাড়া ও দল", en: "4. Rent and groups" },
    body: {
      bn: "অন্য কেউ আপনার জমিতে থামলে ভাড়া দেয়। একই রঙের সব জমি একজনের হলে খালি জমির ভাড়া দ্বিগুণ হয়। বন্ধক দেওয়া জমিতে ভাড়া নেই।",
      en: "Another player who stops on your land pays rent. Owning a full colour group doubles the rent on empty land. Mortgaged land charges no rent.",
    },
  },
  {
    id: "build",
    title: { bn: "৫. বাড়ি ও হোটেল", en: "5. Houses and hotels" },
    body: {
      bn: "পুরো দল থাকলে সমানভাবে বাড়ি বানানো যায়, সর্বোচ্চ চারটি। চারটি বাড়ি বদলে হোটেল হয়। বাড়ি বা হোটেল থাকলে ভাড়ার সিঁড়ি ওঠে।",
      en: "With a full group you can build evenly up to four houses. Four houses become a hotel. Houses and hotels raise rent along the ladder.",
    },
  },
  {
    id: "mortgage",
    title: { bn: "৬. বন্ধক", en: "6. Mortgaging" },
    body: {
      bn: "টাকার দরকারে দলিল বন্ধক রেখে দামের অর্ধেক নগদ নিতে পারেন। ছাড়াতে বন্ধক মূল্যের সাথে ১০% সুদ দিতে হয়। বাড়ি থাকলে আগে বাড়ি বিক্রি করতে হবে।",
      en: "When you need cash, mortgage a deed for half its price. Redeeming costs the mortgage value plus 10% interest. Sell buildings on the group first.",
    },
  },
  {
    id: "jail",
    title: { bn: "৭. জেল", en: "7. Jail" },
    body: {
      bn: "জেলে পড়লে জামিন দিয়ে, জেল কার্ড ব্যবহার করে, বা ছক্কায় জোড় পড়িয়ে বেরোনো যায়। তিন পালা না বেরোলে জামিন দিতে হয়।",
      en: "In jail you can pay bail, use a jail card or roll doubles to get out. After three turns you must pay bail.",
    },
  },
  {
    id: "cards",
    title: { bn: "৮. সুযোগ ও ভাগ্য", en: "8. Chance and Fortune" },
    body: {
      bn: "সুযোগ ও ভাগ্য ঘরে কার্ড টানুন। কার্ডে টাকা, নতুন ঘর, মেরামত, জেল বা জেল কার্ড থাকতে পারে। কার্ডের কথা সঙ্গে সঙ্গে বোর্ডে কাজ করে।",
      en: "Draw a card on Chance and Fortune tiles. Cards can bring money, a new tile, repairs, jail or a jail card. Each card takes effect at once.",
    },
  },
  {
    id: "trade",
    title: { bn: "৯. বিনিময়", en: "9. Trades" },
    body: {
      bn: "নিজ পালায় অন্য খেলোয়াড়কে জমি ও নগদের বিনিময়ের প্রস্তাব দিতে পারেন। প্রস্তাব গ্রহণ, প্রত্যাখ্যান বা পাল্টা দেওয়া যায়। বাড়ি থাকা জমি সরাসরি বিনিময় করা যায় না।",
      en: "On your turn you can offer land and cash to another player. They can accept, reject or counter. Land with buildings cannot be traded directly.",
    },
  },
  {
    id: "debt",
    title: { bn: "১০. দেনা ও দেউলিয়া", en: "10. Debt and bankruptcy" },
    body: {
      bn: "নগদ কম পড়লে বাড়ি বিক্রি করুন বা জমি বন্ধক দিন। তবু শোধ না হলে দেউলিয়া ঘোষণা করে খেলা ছাড়তে হয়। শেষ পর্যন্ত সবচেয়ে বেশি সম্পদ যার, সে জেতে।",
      en: "Short of cash? Sell buildings or mortgage land. If the payment still cannot be met, declare bankruptcy and leave the game. Most wealth at the end wins.",
    },
  },
];
