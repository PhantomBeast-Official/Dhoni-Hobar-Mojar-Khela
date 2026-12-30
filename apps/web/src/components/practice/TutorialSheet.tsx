"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { formatNumber } from "@/lib/format";
import { useI18n, type MessageKey } from "@/lib/i18n";

export interface TutorialSheetProps {
  open: boolean;
  onClose: () => void;
  onFinish: () => void;
}

const STEPS: Array<{ title: MessageKey; body: MessageKey; icon: IconName }> = [
  { title: "tutorial.step1Title", body: "tutorial.step1Body", icon: "deed" },
  { title: "tutorial.step2Title", body: "tutorial.step2Body", icon: "dice" },
  { title: "tutorial.step3Title", body: "tutorial.step3Body", icon: "gavel" },
  { title: "tutorial.step4Title", body: "tutorial.step4Body", icon: "house" },
];

export function TutorialSheet({ open, onClose, onFinish }: TutorialSheetProps) {
  const { t, locale } = useI18n();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  const current = STEPS[step] ?? STEPS[0]!;
  const isLast = step === STEPS.length - 1;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("tutorial.title")}
      closeLabel={t("common.close")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("tutorial.skip")}
          </Button>
          {step > 0 ? (
            <Button variant="secondary" onClick={() => setStep((value) => Math.max(0, value - 1))}>
              {t("tutorial.back")}
            </Button>
          ) : null}
          <Button
            variant="primary"
            onClick={() => (isLast ? onFinish() : setStep((value) => value + 1))}
          >
            <Icon name={isLast ? "check" : "play"} size={18} />
            {isLast ? t("tutorial.finish") : t("tutorial.next")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3" data-testid="tutorial-body">
        <p className="text-xs font-semibold uppercase tracking-wide text-green">
          {t("tutorial.step", {
            current: formatNumber(step + 1, locale),
            total: formatNumber(STEPS.length, locale),
          })}
        </p>
        <div className="flex items-start gap-3 rounded-2xl bg-soft p-4">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-green-soft text-green">
            <Icon name={current.icon} size={24} />
          </span>
          <div>
            <h3 className="text-lg font-bold text-ink">{t(current.title)}</h3>
            <p className="mt-1 text-base leading-relaxed text-ink">{t(current.body)}</p>
          </div>
        </div>
        <ol className="flex items-center justify-center gap-2" aria-hidden="true">
          {STEPS.map((item, index) => (
            <li
              key={item.title}
              className={
                index === step
                  ? "h-2.5 w-6 rounded-full bg-green"
                  : "h-2.5 w-2.5 rounded-full bg-line"
              }
            />
          ))}
        </ol>
      </div>
    </Sheet>
  );
}
