const BANGLA_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"] as const;

export type Locale = "bn" | "en";

export function toBanglaDigits(value: string): string {
  return value.replace(/[0-9]/g, (digit) => BANGLA_DIGITS[Number(digit)] ?? digit);
}

/** Group digits as 1,500 and 12,450. */
export function groupDigits(value: number): string {
  const whole = Math.trunc(Math.abs(value)).toString();
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Currency text: `৳১,৫০০` in Bangla and `৳1,500` in English. One digit system per call. */
export function formatMoney(amount: number, locale: Locale): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const grouped = groupDigits(safe);
  const digits = locale === "bn" ? toBanglaDigits(grouped) : grouped;
  return `${safe < 0 ? "-" : ""}৳${digits}`;
}

export function formatNumber(value: number, locale: Locale): string {
  const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
  const grouped = groupDigits(safe);
  const text = locale === "bn" ? toBanglaDigits(grouped) : grouped;
  return safe < 0 ? `-${text}` : text;
}

export function formatSeconds(seconds: number, locale: Locale): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const text = locale === "bn" ? toBanglaDigits(String(safe)) : String(safe);
  return locale === "bn" ? `${text} সে.` : `${text}s`;
}

/** Short date text `31/12/2026` with one digit system. */
export function formatDate(value: number | string, locale: Locale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear());
  const text = `${day}/${month}/${year}`;
  return locale === "bn" ? toBanglaDigits(text) : text;
}
