"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";

const LINKS = [
  { href: "/", label: "nav.home" },
  { href: "/play/local", label: "nav.local" },
  { href: "/#rules", label: "nav.rules" },
  { href: "/me/matches", label: "nav.me" },
  { href: "/me", label: "nav.settings" },
  { href: "/login", label: "nav.login" },
] as const;

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="mt-12 border-t border-line pt-5 pb-2">
      <nav aria-label={t("nav.home")} className="flex flex-wrap gap-x-5 gap-y-1">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-muted underline decoration-line underline-offset-4 hover:text-green hover:decoration-green"
          >
            {t(link.label)}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
