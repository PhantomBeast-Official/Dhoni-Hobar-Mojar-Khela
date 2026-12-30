import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import { SiteHeader } from "@/components/SiteHeader";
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
      <head>
        <link
          rel="preload"
          href="/fonts/anek-bangla-bengali-var.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/dm-sans-latin-var.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="font-bangla antialiased">
        <I18nProvider>
          <Announcer>
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-btn focus:bg-surface focus:px-4 focus:py-3 focus:text-green focus:shadow-soft"
            >
              মূল অংশে যান
            </a>
            <SiteHeader />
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
