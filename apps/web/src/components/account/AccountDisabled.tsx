"use client";

import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { useI18n } from "@/lib/i18n";

/** Shown on every account page while the default-off account flags are closed. */
export function AccountDisabled() {
  const { t } = useI18n();
  return (
    <Card tone="cream" className="hero-card mt-6 border-amber/50 p-6 sm:p-8" data-testid="account-disabled">
      <Chip tone="amber">
        <Icon name="clock" size={16} />
        {t("account.eyebrow")}
      </Chip>
      <h2 className="mt-4 text-2xl font-extrabold text-ink sm:text-3xl">{t("account.disabledTitle")}</h2>
      <p className="mt-2 max-w-2xl text-base text-ink">{t("account.disabledBody")}</p>
      <p className="mt-2 max-w-2xl text-sm text-muted">{t("account.disabledHint")}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link
          href="/"
          className="inline-flex min-h-12 items-center gap-2 rounded-btn border border-line bg-surface px-4 font-semibold text-ink hover:bg-soft"
        >
          <Icon name="house" size={18} />
          {t("account.backHome")}
        </Link>
        <Link
          href="/play/local"
          className="inline-flex min-h-12 items-center gap-2 rounded-btn px-4 font-semibold text-green underline decoration-green/40 underline-offset-4 hover:decoration-green"
        >
          <Icon name="dice" size={18} />
          {t("account.practiceLink")}
        </Link>
      </div>
    </Card>
  );
}
