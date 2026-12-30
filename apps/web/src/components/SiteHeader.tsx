"use client";

import Link from "next/link";
import { Emblem } from "@/components/ui/Emblem";
import { Icon, type IconName } from "@/components/ui/Icon";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useI18n, type MessageKey } from "@/lib/i18n";

const NAV: Array<{ href: string; label: MessageKey; icon: IconName }> = [
  { href: "/", label: "nav.home", icon: "home" },
  { href: "/play/local", label: "nav.local", icon: "dice" },
  { href: "/me/matches", label: "nav.me", icon: "trophy" },
  { href: "/login", label: "nav.login", icon: "user" },
];

export function SiteHeader() {
  const { t } = useI18n();
  return (
    <header className="glass-bar sticky top-0 z-30 border-b border-line/80 shadow-[0_1px_0_rgba(255,255,255,0.6)_inset]">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6">
        <Link
          href="/"
          aria-label={`${t("app.name")} — ${t("nav.home")}`}
          className="group inline-flex min-h-11 items-center gap-3 rounded-full pr-2"
        >
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-surface shadow-soft ring-1 ring-line/70">
            <Emblem size={36} label="" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-[17px] font-extrabold tracking-tight text-ink">
              ধনী হবার
            </span>
            <span className="mt-1 flex items-center gap-1.5 text-[17px] font-extrabold text-red">
              <span className="inline-block h-1.5 w-1.5 rotate-45 bg-green" aria-hidden="true" />
              মজার খেলা
            </span>
          </span>
        </Link>

        <nav aria-label={t("nav.home")} className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm font-bold text-ink/80 transition-colors hover:bg-green-soft hover:text-green"
            >
              <Icon name={item.icon} size={17} className="text-green" />
              {t(item.label)}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <LanguageToggle />
        </div>
      </div>
    </header>
  );
}
