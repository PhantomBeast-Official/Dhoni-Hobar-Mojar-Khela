"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { TextField } from "@/components/ui/TextField";
import { TokenBadge, TOKENS } from "@/components/ui/TokenBadge";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { isValidGuestName, normalizeGuestName, useGuestProfile } from "@/lib/profile";

/** Guest name and token settings stored only in this browser. */
export function GuestProfileCard() {
  const { t, locale } = useI18n();
  const { profile, updateProfile } = useGuestProfile();
  const [nameError, setNameError] = useState(false);

  return (
    <Card data-testid="guest-profile-card">
      <div className="flex items-center gap-3">
        <span className="icon-medallion h-11 w-11 bg-green-soft text-green ring-1 ring-green/10">
          <Icon name="user" size={22} />
        </span>
        <h2 className="text-xl font-bold">{t("account.guestSettingsTitle")}</h2>
      </div>
      <p className="mt-1 text-sm text-muted">{t("account.guestSettingsBody")}</p>
      <div className="mt-4">
        <TextField
          label={t("profile.nameLabel")}
          placeholder={t("profile.namePlaceholder")}
          hint={t("profile.nameHint")}
          error={nameError ? t("profile.nameError") : undefined}
          value={profile.name}
          maxLength={40}
          autoComplete="nickname"
          onChange={(event) => {
            updateProfile({ name: event.target.value });
            if (nameError && isValidGuestName(event.target.value)) setNameError(false);
          }}
          onBlur={() => {
            if (profile.name.trim().length > 0 && !isValidGuestName(profile.name)) {
              setNameError(true);
              return;
            }
            updateProfile({ name: normalizeGuestName(profile.name) });
          }}
        />
      </div>
      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-ink">{t("profile.tokenLabel")}</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TOKENS.map((token) => {
            const selected = profile.token === token.id;
            return (
              <label
                key={token.id}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2 transition-colors",
                  selected
                    ? "border-green bg-green-soft"
                    : "border-line bg-soft hover:border-green/50",
                )}
              >
                <input
                  type="radio"
                  name="settings-guest-token"
                  value={token.id}
                  aria-label={locale === "bn" ? token.bn : token.en}
                  checked={selected}
                  onChange={() => updateProfile({ token: token.id })}
                  className="sr-only"
                />
                <TokenBadge tokenId={token.id} locale={locale} size="sm" />
                <span className="text-sm font-semibold text-ink">
                  {locale === "bn" ? token.bn : token.en}
                </span>
                {selected ? <Icon name="check" size={18} className="ml-auto text-green" /> : null}
              </label>
            );
          })}
        </div>
      </fieldset>
      <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted">
        <Icon name="check" size={16} className="text-success" />
        {t("profile.saved")}
      </p>
    </Card>
  );
}
