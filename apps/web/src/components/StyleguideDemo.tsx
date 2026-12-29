"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { Icon } from "@/components/ui/Icon";
import { TokenBadge, TOKENS } from "@/components/ui/TokenBadge";
import { useAnnounce } from "@/components/ui/Announcer";
import { useI18n } from "@/lib/i18n";
import { COLORS } from "@/lib/brand/tokens";

export function StyleguideDemo() {
  const { t } = useI18n();
  const announce = useAnnounce();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dangerOpen, setDangerOpen] = useState(false);
  const [name, setName] = useState("র");
  const [lastAnnounced, setLastAnnounced] = useState("");

  const closeSheet = useCallback(() => setSheetOpen(false), []);
  const closeDanger = useCallback(() => setDangerOpen(false), []);
  const error = name.trim().length < 2 ? t("styleguide.fieldError") : undefined;

  const swatches: Array<{ name: string; value: string }> = [
    { name: "bg", value: COLORS.bg },
    { name: "surface", value: COLORS.surface },
    { name: "green", value: COLORS.green },
    { name: "red", value: COLORS.red },
    { name: "amber", value: COLORS.amber },
    { name: "cream", value: COLORS.cream },
    { name: "ink", value: COLORS.ink },
    { name: "lagoon", value: COLORS.lagoon },
  ];

  return (
    <div className="flex flex-col gap-8">
      <Card className="p-6 sm:p-8">
        <h2 className="text-2xl font-bold">{t("styleguide.colors")}</h2>
        <p className="mt-1 text-muted">{t("styleguide.lead")}</p>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {swatches.map((swatch) => (
            <li key={swatch.name} className="flex items-center gap-3 rounded-2xl bg-soft p-2">
              <span
                className="h-10 w-10 shrink-0 rounded-xl border border-line"
                style={{ backgroundColor: swatch.value }}
                aria-hidden="true"
              />
              <span className="flex flex-col text-sm leading-tight">
                <span className="font-semibold">{swatch.name}</span>
                <span className="font-mono text-xs text-muted">{swatch.value}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <h2 className="text-xl font-bold">{t("styleguide.buttons")}</h2>
          <div className="flex flex-wrap gap-3">
            <Button>{t("home.playFriends")}</Button>
            <Button variant="brand">{t("home.playLocal")}</Button>
            <Button variant="secondary">{t("home.rules")}</Button>
            <Button variant="ghost">{t("common.retry")}</Button>
            <Button variant="danger" disabled>
              {t("common.cancel")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip tone="green">
              <Icon name="check" size={16} /> {t("styleguide.tokens")}
            </Chip>
            <Chip tone="red">{t("styleguide.fieldError")}</Chip>
            <Chip tone="amber">{t("styleguide.sheetTitle")}</Chip>
            <Chip tone="info">{t("language.en")}</Chip>
          </div>
          <TextField
            label={t("styleguide.fieldLabel")}
            hint={t("styleguide.fieldHint")}
            error={error}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="রহিম"
          />
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setSheetOpen(true)}>
              {t("styleguide.sheet")}
            </Button>
            <Button variant="secondary" onClick={() => setDangerOpen(true)}>
              {t("styleguide.sheetDestructiveTitle")}
            </Button>
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="text-xl font-bold">{t("styleguide.tokens")}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {TOKENS.map((token) => (
              <li key={token.id} className="flex items-center rounded-2xl bg-soft px-3 py-2">
                <TokenBadge tokenId={token.id} showLabel />
              </li>
            ))}
          </ul>
          <h2 className="mt-2 text-xl font-bold">{t("styleguide.announce")}</h2>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                announce(t("styleguide.announced"));
                setLastAnnounced(t("styleguide.announced"));
              }}
            >
              <Icon name="dice" size={18} /> {t("styleguide.announce")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                announce(t("styleguide.announcedUrgent"), true);
                setLastAnnounced(t("styleguide.announcedUrgent"));
              }}
            >
              <Icon name="clock" size={18} /> {t("common.retry")}
            </Button>
          </div>
          <p className="min-h-6 text-sm text-muted" aria-live="off">
            {lastAnnounced}
          </p>
        </Card>
      </div>

      <Sheet
        open={sheetOpen}
        onClose={closeSheet}
        title={t("styleguide.sheetTitle")}
        closeLabel={t("common.close")}
        footer={
          <>
            <Button variant="secondary" onClick={closeSheet}>
              {t("common.cancel")}
            </Button>
            <Button onClick={closeSheet}>{t("common.confirm")}</Button>
          </>
        }
      >
        <p>{t("styleguide.sheetBody")}</p>
      </Sheet>

      <Sheet
        open={dangerOpen}
        onClose={closeDanger}
        title={t("styleguide.sheetDestructiveTitle")}
        closeLabel={t("common.close")}
        destructive
        footer={
          <>
            <Button variant="secondary" onClick={closeDanger}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" onClick={closeDanger}>
              {t("common.confirm")}
            </Button>
          </>
        }
      >
        <p>{t("styleguide.sheetDestructiveBody")}</p>
      </Sheet>
    </div>
  );
}
