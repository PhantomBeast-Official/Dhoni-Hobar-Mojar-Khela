"use client";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/cn";

export function LanguageToggle() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t("language.label")}
      className="inline-flex items-center rounded-full border border-line bg-surface p-1"
    >
      {(["bn", "en"] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLocale(code)}
          aria-pressed={locale === code}
          className={cn(
            "min-h-10 min-w-11 rounded-full px-3 text-sm font-semibold transition-colors",
            locale === code ? "bg-green text-white" : "text-ink hover:bg-soft",
          )}
        >
          {code === "bn" ? t("language.bn") : t("language.en")}
        </button>
      ))}
    </div>
  );
}
