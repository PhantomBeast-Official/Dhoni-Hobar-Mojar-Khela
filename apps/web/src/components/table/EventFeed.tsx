"use client";

import { useI18n } from "@/lib/i18n";

export interface EventFeedProps {
  messages: string[];
}

/** Visible playback list of table news, newest first. The Announcer reads new lines aloud. */
export function EventFeed({ messages }: EventFeedProps) {
  const { t } = useI18n();
  return (
    <section
      aria-labelledby="feed-title"
      className="rounded-card border border-line bg-surface p-4 shadow-soft"
      data-testid="event-feed"
    >
      <h2 id="feed-title" className="mb-2 text-base font-bold">
        {t("table.feed")}
      </h2>
      {messages.length === 0 ? (
        <p className="text-sm text-muted">{t("table.feedEmpty")}</p>
      ) : (
        <ol className="flex flex-col gap-1.5 text-sm leading-relaxed text-ink">
          {messages.slice(0, 8).map((message, index) => (
            <li
              key={`${index}-${message}`}
              className={
                index === 0
                  ? "rounded-xl bg-green-soft/60 px-2.5 py-1.5 font-semibold"
                  : "px-2.5 py-0.5 text-muted"
              }
            >
              {message}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
