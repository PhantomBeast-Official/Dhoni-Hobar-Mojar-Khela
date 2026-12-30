"use client";

import Link from "next/link";
import { Emblem } from "@/components/ui/Emblem";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useI18n, type MessageKey } from "@/lib/i18n";

const PLAY_LINKS: Array<{ href: string; label: MessageKey; icon: IconName }> = [
  { href: "/", label: "nav.home", icon: "home" },
  { href: "/play/local", label: "nav.local", icon: "dice" },
  { href: "/#rules", label: "nav.rules", icon: "deed" },
];

const ACCOUNT_LINKS: Array<{ href: string; label: MessageKey; icon: IconName }> = [
  { href: "/me/matches", label: "nav.me", icon: "trophy" },
  { href: "/me", label: "nav.settings", icon: "settings" },
  { href: "/login", label: "nav.login", icon: "user" },
];

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="mt-14 border-t border-line pt-8 pb-4">
      <div className="grid gap-8 sm:grid-cols-[1.3fr_0.8fr_0.8fr]">
        <div className="max-w-sm">
          <div className="flex items-center gap-3">
            <Emblem size={38} label="" />
            <p className="text-base font-extrabold leading-tight text-ink">
              {t("app.name")}
            </p>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">{t("app.tagline")}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t("home.guestLine")}</p>
        </div>

        <nav aria-label={t("nav.home")} className="flex flex-col gap-1">
          <p className="mb-2 text-xs font-bold tracking-wide text-green">{t("home.eyebrow")}</p>
          {PLAY_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-ink/80 transition-colors hover:text-green"
            >
              <Icon name={link.icon} size={16} className="text-green" />
              {t(link.label)}
            </Link>
          ))}
        </nav>

        <nav aria-label={t("nav.settings")} className="flex flex-col gap-1">
          <p className="mb-2 text-xs font-bold tracking-wide text-green">{t("profile.title")}</p>
          {ACCOUNT_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-ink/80 transition-colors hover:text-green"
            >
              <Icon name={link.icon} size={16} className="text-green" />
              {t(link.label)}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-7 flex flex-col gap-1 border-t border-line/70 pt-4 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>{t("home.footer")}</p>
        <p className="inline-flex items-center gap-1.5">
          <Icon name="shield" size={14} className="text-green" />
          {t("home.metaGuest")}
        </p>
      </div>
    </footer>
  );
}
