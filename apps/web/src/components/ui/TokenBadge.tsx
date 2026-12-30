import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/format";

export const TOKENS = [
  {
    id: "rickshaw",
    bn: "রিকশা",
    en: "Rickshaw",
    letters: "রি",
    color: "#C62839",
    textColor: "#FFFFFF",
    shape: "circle",
    clip: "none",
    radius: "9999px",
  },
  {
    id: "boat",
    bn: "নৌকা",
    en: "Boat",
    letters: "নৌ",
    color: "#F2B233",
    textColor: "#10231B",
    shape: "diamond",
    clip: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)",
    radius: "6px",
  },
  {
    id: "tiger",
    bn: "বাঘ",
    en: "Tiger",
    letters: "বা",
    color: "#006A4E",
    textColor: "#FFFFFF",
    shape: "triangle",
    clip: "polygon(50% 4%, 96% 92%, 4% 92%)",
    radius: "6px",
  },
  {
    id: "hilsa",
    bn: "ইলিশ",
    en: "Hilsa",
    letters: "ইল",
    color: "#1F7A9C",
    textColor: "#FFFFFF",
    shape: "wave",
    clip: "none",
    radius: "40% 60% 55% 45% / 55% 45% 55% 45%",
  },
  {
    id: "shapla",
    bn: "শাপলা",
    en: "Shapla",
    letters: "শা",
    color: "#9B3F72",
    textColor: "#FFFFFF",
    shape: "hex",
    clip: "polygon(25% 4%, 75% 4%, 100% 50%, 75% 96%, 25% 96%, 0 50%)",
    radius: "6px",
  },
  {
    id: "jackfruit",
    bn: "কাঁঠাল",
    en: "Jackfruit",
    letters: "কাঁ",
    color: "#5E7A1E",
    textColor: "#FFFFFF",
    shape: "square",
    clip: "none",
    radius: "7px",
  },
] as const;

export type TokenId = (typeof TOKENS)[number]["id"];
export type TokenInfo = (typeof TOKENS)[number];

export function getToken(id: TokenId): TokenInfo {
  const found = TOKENS.find((token) => token.id === id);
  if (!found) throw new Error(`Unknown token: ${id}`);
  return found;
}

export interface TokenBadgeProps {
  tokenId: TokenId;
  locale?: Locale;
  size?: "xs" | "sm" | "md";
  showLabel?: boolean;
  active?: boolean;
  className?: string;
}

/** Colour is never the only identifier: each token has a unique shape, colour and two-letter label. */
export function TokenBadge({
  tokenId,
  locale = "bn",
  size = "md",
  showLabel = false,
  active = false,
  className,
}: TokenBadgeProps) {
  const token = getToken(tokenId);
  const name = locale === "bn" ? token.bn : token.en;
  const box =
    size === "xs"
      ? "h-4 w-4 text-[8px]"
      : size === "sm"
        ? "h-6 w-6 text-[10px]"
        : "h-8 w-8 text-xs";
  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        "inline-flex items-center gap-2 rounded-full",
        active && "ring-2 ring-green ring-offset-2 ring-offset-surface",
        className,
      )}
      data-token={token.id}
    >
      <span
        aria-hidden="true"
        data-shape={token.shape}
        className={cn(
          "inline-flex shrink-0 items-center justify-center font-bold leading-none",
          box,
        )}
        style={{
          backgroundColor: token.color,
          color: token.textColor,
          borderRadius: token.radius,
          clipPath: token.clip === "none" ? undefined : token.clip,
        }}
      >
        {token.letters}
      </span>
      {showLabel ? (
        <span aria-hidden="true" className="text-sm font-semibold text-ink">
          {name}
        </span>
      ) : null}
    </span>
  );
}
