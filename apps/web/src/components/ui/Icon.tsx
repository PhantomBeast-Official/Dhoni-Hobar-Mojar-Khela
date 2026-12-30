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
  | "bolt"
  | "home"
  | "arrowRight"
  | "arrowLeft"
  | "lock"
  | "user"
  | "bot"
  | "settings"
  | "trophy"
  | "crown"
  | "star"
  | "search"
  | "plus"
  | "minus"
  | "refresh"
  | "info"
  | "alert"
  | "login"
  | "logout"
  | "mail"
  | "sparkles"
  | "shield"
  | "calendar"
  | "list"
  | "wallet"
  | "chart"
  | "target"
  | "gift"
  | "share"
  | "help";

const PATHS: Record<IconName, ReactNode> = {
  dice: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <circle cx="9" cy="9" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="15" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="9" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="15" r="1.1" fill="currentColor" stroke="none" />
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
  home: (
    <>
      <path d="M3.5 10.5L12 3.5l8.5 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M9.5 20v-6h5v6" />
    </>
  ),
  arrowRight: (
    <>
      <path d="M4.5 12h15" />
      <path d="M13 5.5l6.5 6.5-6.5 6.5" />
    </>
  ),
  arrowLeft: (
    <>
      <path d="M19.5 12h-15" />
      <path d="M11 5.5L4.5 12l6.5 6.5" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20.5c0-3.8 3.2-6.5 7.5-6.5s7.5 2.7 7.5 6.5" />
    </>
  ),
  bot: (
    <>
      <rect x="4" y="8" width="16" height="12" rx="3.5" />
      <path d="M12 4.5V8" />
      <circle cx="12" cy="3.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="9" cy="13.5" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="13.5" r="1.1" fill="currentColor" stroke="none" />
      <path d="M9 17h6" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7" />
    </>
  ),
  trophy: (
    <>
      <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
      <path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5A3.5 3.5 0 0 1 16.5 11" />
      <path d="M12 14v4M8.5 20.5h7" />
    </>
  ),
  crown: (
    <>
      <path d="M4 17.5L3 7l5.5 4L12 4.5 15.5 11 21 7l-1 10.5z" />
      <path d="M4.5 20.5h15" />
    </>
  ),
  star: (
    <path d="M12 3.5l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z" />
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  refresh: (
    <>
      <path d="M20 11.5a8 8 0 0 0-14.2-4.7L4 8.5" />
      <path d="M4 4v4.5h4.5" />
      <path d="M4 12.5a8 8 0 0 0 14.2 4.7L20 15.5" />
      <path d="M20 20v-4.5h-4.5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5" />
      <circle cx="12" cy="7.8" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3.5L21 19.5H3z" />
      <path d="M12 9.5v4.5" />
      <circle cx="12" cy="16.8" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  login: (
    <>
      <path d="M10 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-8" />
      <path d="M14 12H4M7.5 8.5L4 12l3.5 3.5" />
    </>
  ),
  logout: (
    <>
      <path d="M14 4h-8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8" />
      <path d="M10 12h10M16.5 8.5L20 12l-3.5 3.5" />
    </>
  ),
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="M4.5 7.5L12 13l7.5-5.5" />
    </>
  ),
  sparkles: (
    <>
      <path d="M11 4.5l1.6 4.4 4.4 1.6-4.4 1.6L11 16.5l-1.6-4.4L5 10.5l4.4-1.6z" />
      <path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7.5 3v5.5c0 4.5-3 8-7.5 9.5-4.5-1.5-7.5-5-7.5-9.5V6z" />
      <path d="M8.8 11.8l2.3 2.3 4.2-4.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3.5v4M16 3.5v4" />
    </>
  ),
  list: (
    <>
      <path d="M8 6.5h12M8 12h12M8 17.5h12" />
      <circle cx="4.2" cy="6.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.2" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.2" cy="17.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
      <path d="M4 8.5h16" />
      <circle cx="16.5" cy="13.5" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M6.5 16.5v-4M11 16.5v-7M15.5 16.5v-5M20 16.5v-9" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  gift: (
    <>
      <rect x="3.5" y="9" width="17" height="11" rx="2" />
      <path d="M12 9v11M3.5 13h17" />
      <path d="M12 9c-2.5 0-4.5-1-4.5-2.8S10 4.5 12 9zm0 0c2.5 0 4.5-1 4.5-2.8S14 4.5 12 9z" />
    </>
  ),
  share: (
    <>
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="17.5" cy="5.5" r="2.5" />
      <circle cx="17.5" cy="18.5" r="2.5" />
      <path d="M8.2 10.8l7-4.2M8.2 13.2l7 4.2" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.5 9.2a2.6 2.6 0 0 1 5 .8c0 1.7-2.5 2-2.5 3.8" />
      <circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" />
    </>
  ),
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
