import type { ReactNode } from "react";

export type IconName =
  | "dice"
  | "coin"
  | "deed"
  | "gavel"
  | "house"
  | "hotel"
  | "handshake"
  | "rickshaw"
  | "boat"
  | "tiger"
  | "hilsa"
  | "shapla"
  | "jackfruit"
  | "bridge"
  | "train"
  | "key"
  | "close"
  | "check"
  | "clock"
  | "users"
  | "copy"
  | "pause"
  | "play"
  | "leaf"
  | "bolt";

const PATHS: Record<IconName, ReactNode> = {
  dice: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <circle cx="9" cy="9" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="15" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="9" r="1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="15" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9 8.5h4.2a2 2 0 0 1 0 4H10.8a2 2 0 0 0 0 4H15" />
      <path d="M12 6.5v11" />
    </>
  ),
  deed: (
    <>
      <path d="M6 3.5h9l3 3v14H6z" />
      <path d="M15 3.5v3h3" />
      <path d="M9 11h6M9 14.5h6M9 18h4" />
    </>
  ),
  gavel: (
    <>
      <path d="M4 20h10" />
      <path d="M9 15l5-5" />
      <rect x="12" y="4" width="7" height="4" rx="1" transform="rotate(45 15.5 6)" />
      <path d="M15 9l4 4" />
    </>
  ),
  house: (
    <>
      <path d="M4 11.5L12 4l8 7.5" />
      <path d="M6.5 10.5V20h11v-9.5" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  hotel: (
    <>
      <path d="M4 20V5h11v15" />
      <path d="M15 10h5v10" />
      <path d="M7 8h2M11 8h1M7 12h2M11 12h1M7 16h2M11 16h1M18 14h1M18 17h1" />
    </>
  ),
  handshake: (
    <>
      <path d="M3 12l4-4 4 3 3-2 3 3 4-3" />
      <path d="M7 8l5 6 2-1 4 4" />
      <path d="M11 14l2 2" />
    </>
  ),
  rickshaw: (
    <>
      <circle cx="6" cy="17" r="2.5" />
      <circle cx="18" cy="17" r="2.5" />
      <path d="M4 14l2-7h5l3 7h4l1 3" />
      <path d="M9 7v7M11 14h4" />
    </>
  ),
  boat: (
    <>
      <path d="M3 15h18l-2.5 4h-13z" />
      <path d="M12 3v12" />
      <path d="M12 5c3 1.5 4.5 4 5 7H12" />
      <path d="M5 21c2-1 4-1 6 0s4 1 6 0 2-1 3-1" />
    </>
  ),
  tiger: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 8l1.5 2.5M12 6v3M16 8l-1.5 2.5" />
      <circle cx="9.5" cy="12.5" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="12.5" r="0.8" fill="currentColor" stroke="none" />
      <path d="M10 16h4l-2 1.5z" />
    </>
  ),
  hilsa: (
    <>
      <path d="M3 12c3-5 9-5 13 0-4 5-10 5-13 0z" />
      <path d="M16 12l5-4v8z" />
      <circle cx="8" cy="11" r="0.8" fill="currentColor" stroke="none" />
      <path d="M9 7c2 1 3 2 3.5 3.5M9 17c2-1 3-2 3.5-3.5" />
    </>
  ),
  shapla: (
    <>
      <path d="M12 20c-4-2-6-5-6-8 2 0 4 1 6 3 2-2 4-3 6-3 0 3-2 6-6 8z" />
      <path d="M12 15V4M8 6c1.5 1 3 2.5 4 5 1-2.5 2.5-4 4-5" />
    </>
  ),
  jackfruit: (
    <>
      <path d="M8 9c0-2 1.5-4 4-4s4 2 4 4c2 1.5 2.5 7 0 10-2 2-6 2-8 0-2.5-3-2-8.5 0-10z" />
      <path d="M12 5V3M9 9l1 1M15 9l-1 1M9 13l1 1M15 13l-1 1M11 17l1 1" />
    </>
  ),
  bridge: (
    <>
      <path d="M3 18h18M5 18V9M19 18V9" />
      <path d="M3 12c4-5 14-5 18 0" />
      <path d="M8 18v-4M12 18v-5M16 18v-4" />
    </>
  ),
  train: (
    <>
      <rect x="5" y="4" width="14" height="13" rx="3" />
      <path d="M5 11h14M8 21l2-4M16 21l-2-4" />
      <circle cx="9" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="14" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="9" r="4" />
      <path d="M11 12l9 9M16 17l2-2M18 19l2-2" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7v5l3.5 2" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
      <circle cx="17" cy="9" r="2.2" />
      <path d="M16 15c2.5 0 4.5 1.8 4.5 4.5" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>
  ),
  pause: (
    <>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </>
  ),
  play: <path d="M7 4.5l12 7.5-12 7.5z" />,
  leaf: (
    <>
      <path d="M5 19c0-8 5-13 14-14-1 9-5 14-12 14" />
      <path d="M5 19c3-4 6-7 10-9" />
    </>
  ),
  bolt: <path d="M13 3L5 13h6l-1 8 8-10h-6z" />,
};

export interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  label?: string;
}

/** Original 24 px line icons. Decorative by default; pass a label to expose it. */
export function Icon({ name, size = 24, className, label }: IconProps) {
  const a11y = label
    ? { role: "img" as const, "aria-label": label }
    : { "aria-hidden": true as const };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      focusable="false"
      {...a11y}
    >
      {PATHS[name]}
    </svg>
  );
}
