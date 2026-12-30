"use client";

import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useI18n } from "@/lib/i18n";
import { RULES_SECTIONS } from "@/lib/table/rulesContent";

export interface RulesSheetProps {
  open: boolean;
  onClose: () => void;
}

export function RulesSheet({ open, onClose }: RulesSheetProps) {
  const { t, locale } = useI18n();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("rules.title")}
      closeLabel={t("common.close")}
      footer={
        <Button onClick={onClose}>
          <span>{t("home.rulesClose")}</span>
        </Button>
      }
    >
      <ol className="flex flex-col gap-3" data-testid="rules-list">
        {RULES_SECTIONS.map((section) => (
          <li key={section.id} className="rounded-2xl bg-soft p-3">
            <h3 className="text-base font-bold text-ink">{section.title[locale]}</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink">{section.body[locale]}</p>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
