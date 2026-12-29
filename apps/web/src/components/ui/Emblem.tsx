export interface EmblemProps {
  size?: number;
  className?: string;
  label?: string;
}

/** “ছক্কা ও টাকা” seal: green round badge, red inner ring, cream centre, die, coin, wave and deed stamp. */
export function Emblem({ size = 48, className, label = "ধনী হবার মজার খেলার প্রতীক" }: EmblemProps) {
  const a11y = label
    ? { role: "img" as const, "aria-label": label }
    : { "aria-hidden": true as const };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      focusable="false"
      {...a11y}
    >
      <circle cx="32" cy="32" r="31" fill="#006a4e" />
      <circle cx="32" cy="32" r="27" fill="none" stroke="#c62839" strokeWidth="1.6" />
      <circle cx="32" cy="31" r="21" fill="#fff8ec" />
      {/* Die */}
      <rect
        x="17"
        y="20"
        width="17"
        height="17"
        rx="4"
        fill="#ffffff"
        stroke="#0b4a3a"
        strokeWidth="1.4"
      />
      <circle cx="22" cy="25" r="1.7" fill="#e03a4f" />
      <circle cx="29" cy="25" r="1.7" fill="#e03a4f" />
      <circle cx="22" cy="32" r="1.7" fill="#e03a4f" />
      <circle cx="29" cy="32" r="1.7" fill="#e03a4f" />
      <circle cx="25.5" cy="28.5" r="1.7" fill="#e03a4f" />
      {/* Coin */}
      <circle cx="41" cy="29" r="8.5" fill="#f2b233" stroke="#0b4a3a" strokeWidth="1.4" />
      <path
        d="M38.2 25.8h4.4a1.8 1.8 0 0 1 0 3.6h-2.4a1.8 1.8 0 0 0 0 3.6h4.2M40.4 24.4v9.2"
        fill="none"
        stroke="#0b4a3a"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Wave band */}
      <path
        d="M15 42c3-2.4 6-2.4 9 0s6 2.4 9 0 6-2.4 9 0 5 2 7 .6"
        fill="none"
        stroke="#006a4e"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      {/* Deed stamp */}
      <rect
        x="38"
        y="43"
        width="10"
        height="7"
        rx="1.6"
        fill="#fff8ec"
        stroke="#c62839"
        strokeWidth="1.3"
      />
      <path d="M40.5 46.5h5" stroke="#c62839" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
