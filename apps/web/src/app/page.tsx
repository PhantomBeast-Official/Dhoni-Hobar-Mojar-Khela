"use client";

import { Emblem } from "@/components/ui/Emblem";
import { Icon } from "@/components/ui/Icon";
import { StyleguideDemo } from "@/components/StyleguideDemo";
import { useI18n } from "@/lib/i18n";

export default function HomePage() {
  const { t } = useI18n();
  return (
    <main className="pt-8 sm:pt-12">
      <section className="mb-10 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
        <Emblem size={88} />
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-green">
            {t("home.eyebrow")}
          </p>
          <h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">{t("home.title")}</h1>
          <p className="mt-2 max-w-2xl text-muted">{t("styleguide.lead")}</p>
          <p className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-ink">
            <Icon name="leaf" size={18} className="text-green" />
            {t("app.tagline")}
          </p>
        </div>
      </section>
      <StyleguideDemo />
    </main>
  );
}
