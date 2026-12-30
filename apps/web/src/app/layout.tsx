import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import { Emblem } from "@/components/ui/Emblem";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: {
    default: "ধনী হবার মজার খেলা — মজার খেলা, সিরিয়াস লেনদেন।",
    template: "%s · ধনী হবার মজার খেলা",
  },
  description:
    "জমি কিনুন। শহর গড়ুন। বন্ধুদের সাথে ব্রাউজারেই খেলুন। ২–৬ জন, ১০ রাউন্ড, ডাউনলোড নেই। গেস্ট হিসেবে খেলুন, অথবা আইডি-পাসওয়ার্ড দিয়ে ফলাফল সেভ করুন।",
  openGraph: {
    title: "ধনী হবার মজার খেলা — মজার খেলা, সিরিয়াস লেনদেন।",
    description:
      "জমি কিনুন। শহর গড়ুন। বন্ধুদের সাথে ব্রাউজারেই খেলুন। ২–৬ জন, ১০ রাউন্ড, ডাউনলোড নেই। গেস্ট হিসেবে খেলুন, অথবা আইডি-পাসওয়ার্ড দিয়ে ফলাফল সেভ করুন।",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#006A4E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn">
      <body className="font-bangla antialiased">
        <I18nProvider>
          <Announcer>
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-btn focus:bg-surface focus:px-4 focus:py-3 focus:text-green focus:shadow-soft"
            >
              মূল অংশে যান
            </a>
            <header className="glass-bar sticky top-0 z-30 border-b border-line">
              <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
                <Link
                  href="/"
                  aria-label="ধনী হবার মজার খেলা — হোম"
                  className="inline-flex min-h-11 items-center gap-3 rounded-full pr-2"
                >
                  <Emblem size={40} label="" />
                  <span className="flex flex-col leading-none">
                    <span className="text-base font-extrabold text-ink">ধনী হবার</span>
                    <span className="mt-0.5 flex items-center gap-1 text-base font-extrabold text-red">
                      <span
                        className="inline-block h-1.5 w-1.5 rotate-45 bg-green"
                        aria-hidden="true"
                      />
                      মজার খেলা
                    </span>
                  </span>
                </Link>
                <LanguageToggle />
              </div>
            </header>
            <div id="main" tabIndex={-1} className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6">
              {children}
              <SiteFooter />
            </div>
          </Announcer>
        </I18nProvider>
      </body>
    </html>
  );
}
