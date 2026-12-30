import type { Locale } from "@/lib/format";
import { cn } from "@/lib/cn";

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

/** Original vector marks for the six tokens. Bold silhouettes stay clear at 16 px. */
function TokenGlyph({ tokenId, bg }: { tokenId: TokenId; bg: string }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "h-[72%] w-[72%]",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (tokenId) {
    case "rickshaw":
      return (
        <svg {...common}>
          <path d="M4 13c1.2-4 4-6.2 8-6.2s6.8 2.2 8 6.2" />
          <path d="M6.2 13l1.6-4.5h4.6l2.6 4.5h4.5v4.5" />
          <path d="M9.5 8.5V13" />
          <circle cx="7.2" cy="17.8" r="2.2" />
          <circle cx="16.8" cy="17.8" r="2.2" />
          <path d="M9.4 17.8h5.2" />
        </svg>
      );
    case "boat":
      return (
        <svg {...common}>
          <path d="M3 14.5h18l-2.6 4.2H5.6z" fill="currentColor" stroke="none" />
          <path d="M12 3.5v11" />
          <path d="M12 5.2c3.4 1.4 5.2 4 5.8 7.3H12z" fill="currentColor" stroke="none" />
          <path d="M5 21c2-1 4-1 6 0s4 1 6 0 2-1 3-1" />
        </svg>
      );
    case "tiger":
      return (
        <svg {...common}>
          <circle cx="12" cy="12.5" r="7.6" fill="currentColor" stroke="none" />
          <path d="M6.5 7.2l1.4 3M17.5 7.2l-1.4 3" />
          <circle cx="9" cy="12" r="1.35" fill={bg} stroke="none" />
          <circle cx="15" cy="12" r="1.35" fill={bg} stroke="none" />
          <path d="M9.2 15.2c.9 1 1.8 1.4 2.8 1.4s1.9-.4 2.8-1.4" stroke={bg} />
          <path d="M12 13v1.6" stroke={bg} />
        </svg>
      );
    case "hilsa":
      return (
        <svg {...common}>
          <path
            d="M2.8 12c3.2-4.8 8.8-4.8 12.2 0-3.4 4.8-9 4.8-12.2 0z"
            fill="currentColor"
            stroke="none"
          />
          <path d="M14.5 12l6-4.2v8.4z" fill="currentColor" stroke="none" />
          <circle cx="7" cy="10.9" r="1.15" fill={bg} stroke="none" />
          <path d="M9.5 8.6c1.2 1.4 1.2 5.4 0 6.8" stroke={bg} />
          <path d="M6.5 19.2c2.4.8 5.2.8 7.6 0" />
        </svg>
      );
    case "shapla":
      return (
        <svg {...common}>
          <path
            d="M12 20.5c-1.8-2.6-1.8-6 0-9 1.8 3 1.8 6.4 0 9z"
            fill="currentColor"
            stroke="none"
          />
          <path
            d="M11.6 18.8C7.2 18 4.2 15 3.6 10.4c4 .4 6.8 3.4 8 8.4z"
            fill="currentColor"
            stroke="none"
            opacity="0.92"
          />
          <path
            d="M12.4 18.8c4.4-.8 7.4-3.8 8-8.4-4 .4-6.8 3.4-8 8.4z"
            fill="currentColor"
            stroke="none"
            opacity="0.92"
          />
          <circle cx="12" cy="13.4" r="1.6" fill={bg} stroke="none" />
        </svg>
      );
    case "jackfruit":
      return (
        <svg {...common}>
          <path d="M12 3.5c1.2 0 2 .8 2.2 2" />
          <path
            d="M7.6 8.2c0-2 1.7-3.7 4.4-3.7s4.4 1.7 4.4 3.7c2.4 1.9 2.8 7.6.3 10.6-1.8 2.2-7.6 2.2-9.4 0-2.5-3-2.1-8.7.3-10.6z"
            fill="currentColor"
            stroke="none"
          />
          <path
            d="M9.2 8.6l1.1 1.1M14.8 8.6l-1.1 1.1M8.4 12.4l1.2.7M15.6 12.4l-1.2.7M9.6 16.2l1.1-.6M14.4 16.2l-1.1-.6"
            stroke={bg}
          />
        </svg>
      );
  }
}

export interface TokenBadgeProps {
  tokenId: TokenId;
  locale?: Locale;
  size?: "xs" | "sm" | "md";
  showLabel?: boolean;
  active?: boolean;
  className?: string;
}

/** Colour is never the only identifier: each token has a unique shape, colour, icon and two-letter label. */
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
    size === "xs" ? "h-5 w-5" : size === "sm" ? "h-7 w-7" : "h-9 w-9";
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
        data-glyph={token.id}
        data-letters={token.letters}
        className={cn("inline-flex shrink-0 items-center justify-center leading-none", box)}
        style={{
          backgroundColor: token.color,
          color: token.textColor,
          borderRadius: token.radius,
          clipPath: token.clip === "none" ? undefined : token.clip,
        }}
      >
        <TokenGlyph tokenId={token.id} bg={token.color} />
      </span>
      {showLabel ? (
        <span aria-hidden="true" className="text-sm font-semibold text-ink">
          {name}
        </span>
      ) : null}
    </span>
  );
}
