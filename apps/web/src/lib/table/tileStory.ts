import type { BoardTile, GroupId } from "@dmk/content";
import type { Locale } from "@/lib/format";
import { tileName } from "./tileLabel";

const GROUP_STORY_BN: Record<GroupId, string> = {
  brown: "পুরোনো বাজারের সরু গলি। সন্ধ্যায় চায়ের ধোঁয়া আর মিষ্টির গন্ধে ভরে ওঠে।",
  sky: "নদীর ধারের বাতাস আর সকালের মাছের বাজার। ছোট দোকানিরা এখানে চেনা মুখ।",
  pink: "ফুলের দোকান আর রঙিন ছাতার সারি। উৎসবের দিনে গলিতে আলো জ্বলে।",
  orange: "চা-বাগানের পাহাড়ের নিচে ব্যস্ত বাজার। সকাল থেকেই ভিড় বাড়ে।",
  red: "পুরোনো শহরের প্রাণকেন্দ্র। স্কুলের ঘণ্টা আর রিকশার ঘণ্টা একসাথে বাজে।",
  yellow: "মাঠের পাশে খোলা হাওয়া আর লম্বা ছায়ার রাস্তা। সন্ধ্যায় হাঁটতে ভালো লাগে।",
  green: "সবুজ গাছের মাঝে ছোট কলোনি। বারান্দায় বসে চা খাওয়ার জায়গা।",
  navy: "শহরের সবচেয়ে উঁচু দালানগুলোর পাড়া। রাতে জানালায় আলো ঝলমল করে।",
};

const GROUP_STORY_EN: Record<GroupId, string> = {
  brown: "Narrow lanes of an old bazaar. Tea steam and sweet shops fill the evening air.",
  sky: "River breeze and a morning fish market. Small shopkeepers know every face here.",
  pink: "Flower stalls and rows of bright umbrellas. Lanterns light the lane on festival days.",
  orange: "A busy market below tea-garden hills. The crowd grows from early morning.",
  red: "The heart of the old town. School bells and rickshaw bells ring together.",
  yellow: "Open breeze beside a field and a long shaded road. A fine place for an evening walk.",
  green: "A small colony among green trees. Balconies are made for a cup of tea.",
  navy: "The district of the tallest buildings. Windows glow bright at night.",
};

/** Original short landmark story for a deed. */
export function tileStory(tile: BoardTile, locale: Locale): string {
  const name = tileName(tile, locale);
  const bn = locale === "bn";
  if (tile.group) {
    return bn
      ? `${name} — ${GROUP_STORY_BN[tile.group]}`
      : `${name} — ${GROUP_STORY_EN[tile.group]}`;
  }
  switch (tile.type) {
    case "station":
      return bn
        ? `${name} — ট্রেনের হুইসেল শুনলেই বোঝা যায়, শহরে নতুন কেউ এসেছে।`
        : `${name} — One train whistle and you know someone new has reached town.`;
    case "utility":
      return bn
        ? `${name} — শহরের আলো আর পানির ধারা এখান থেকেই ছড়ায়।`
        : `${name} — The city's lights and water lines begin right here.`;
    case "tax":
      return bn
        ? `${name} — প্রতিটি পথের পাশে একটি ছোট দায়। হিসাব রাখলে চinta কম।`
        : `${name} — Every road brings a small duty. Good books keep worry away.`;
    case "chance":
      return bn
        ? `${name} — মোড়ে মোড়ে নতুন খবর। কখনো লাভ, কখনো একটু ঝামেলা।`
        : `${name} — News waits at every corner. Sometimes a gain, sometimes a small tangle.`;
    case "fortune":
      return bn
        ? `${name} — ভাগ্যের খাম খুললে কখনো টাকা, কখনো নতুন ঠিকানা।`
        : `${name} — Open a fortune card for money or a new address.`;
    case "jail":
      return bn
        ? `${name} — এখানে সময় থামে। বাইরে দাঁড়িয়ে শুধু হাঁটা দেখার সুযোগ।`
        : `${name} — Time slows inside. Outside, you only watch the board go by.`;
    case "rest":
      return bn
        ? `${name} — এক কাপ চা আর দুটি জোড় মেলানোর বিরতি।`
        : `${name} — A cup of tea and a pause until the next double.`;
    case "gotojail":
      return bn
        ? `${name} — সোজা পথ নয়, একটু সাবধান হওয়ার ইশারা।`
        : `${name} — Not a short cut: a sign to slow down and be careful.`;
    case "go":
      return bn
        ? `${name} — প্রতিটি নতুন ঘোরের শুরু, আর নিয়ম করে পাওয়া বেতন।`
        : `${name} — Every new lap starts here, with a salary for the road.`;
    default:
      return bn ? `${name} — শহরের চেনা এক কোণ।` : `${name} — A familiar corner of the city.`;
  }
}
