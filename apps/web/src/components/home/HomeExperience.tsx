"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isValidRoomCode, normalizeRoomCode } from "@dmk/protocol";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Emblem } from "@/components/ui/Emblem";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { TOKENS, TokenBadge } from "@/components/ui/TokenBadge";
import { useAnnounce } from "@/components/ui/Announcer";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { isValidGuestName, normalizeGuestName, useGuestProfile } from "@/lib/profile";

/** Format typed room code letters as ABC-DEF while the user types. */
export function formatCodeInput(raw: string): string {
  const compact = normalizeRoomCode(raw).slice(0, 6);
  return compact.length > 3 ? `${compact.slice(0, 3)}-${compact.slice(3)}` : compact;
}

export function HomeExperience() {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const router = useRouter();
  const { profile, updateProfile } = useGuestProfile();
  const [nameError, setNameError] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const closeRules = useCallback(() => setRulesOpen(false), []);

  function ensureName(): boolean {
    if (isValidGuestName(profile.name)) {
      setNameError(false);
      return true;
    }
    setNameError(true);
    nameRef.current?.focus();
    return false;
  }

  function goLocal() {
    if (!ensureName()) return;
    router.push("/play/local");
  }

  function goCreate() {
    if (!ensureName()) return;
    router.push("/r/new");
  }

  function goJoin() {
    const compact = normalizeRoomCode(codeInput);
    if (!isValidRoomCode(compact)) {
      setCodeError(true);
      announce(t("home.joinError"), true);
      codeRef.current?.focus();
      return;
    }
    if (!ensureName()) return;
    setCodeError(false);
    router.push(`/r/${compact}`);
  }

  const rules = [
    { title: t("home.rule1Title"), body: t("home.rule1Body"), icon: "dice" as const },
    { title: t("home.rule2Title"), body: t("home.rule2Body"), icon: "deed" as const },
    { title: t("home.rule3Title"), body: t("home.rule3Body"), icon: "house" as const },
    { title: t("home.rule4Title"), body: t("home.rule4Body"), icon: "key" as const },
  ];

  return (
    <main className="flex flex-col gap-10 pt-6 sm:gap-14 sm:pt-10">
      {/* Hero */}
      <section className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="flex flex-col items-start gap-5">
          <Chip tone="green">
            <Icon name="leaf" size={16} />
            {t("home.eyebrow")}
          </Chip>
          <div>
            <h1 className="text-4xl font-extrabold leading-tight sm:text-5xl">{t("home.title")}</h1>
            <p className="mt-3 text-xl font-bold text-green sm:text-2xl">{t("app.tagline")}</p>
            <p className="mt-3 max-w-xl text-lg text-ink">{t("home.lead")}</p>
            <p className="mt-2 max-w-xl text-muted">{t("home.guestLine")}</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Button variant="brand" size="lg" onClick={goCreate} fullWidth>
              <Icon name="users" size={20} />
              {t("home.ctaFriends")}
            </Button>
            <Button variant="primary" size="lg" onClick={goLocal} fullWidth>
              <Icon name="dice" size={20} />
              {t("home.ctaLocal")}
            </Button>
          </div>
          <ul className="flex flex-wrap gap-2">
            <li>
              <Chip>
                <Icon name="users" size={15} /> {t("home.metaPlayers")}
              </Chip>
            </li>
            <li>
              <Chip>
                <Icon name="clock" size={15} /> {t("home.metaRounds")}
              </Chip>
            </li>
            <li>
              <Chip>
                <Icon name="check" size={15} /> {t("home.metaDownload")}
              </Chip>
            </li>
            <li>
              <Chip>
                <Icon name="leaf" size={15} /> {t("home.metaGuest")}
              </Chip>
            </li>
          </ul>
        </div>

        <Card tone="cream" className="relative overflow-hidden border-amber/40 p-6 sm:p-8">
          <div
            className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber/20"
            aria-hidden="true"
          />
          <div
            className="absolute -bottom-12 -left-8 h-44 w-44 rounded-full bg-green-soft"
            aria-hidden="true"
          />
          <div className="relative flex flex-col items-center gap-5 text-center">
            <Emblem size={128} />
            <div className="grid w-full grid-cols-3 gap-2">
              {TOKENS.map((token) => (
                <div
                  key={token.id}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-line/70 bg-surface/80 px-2 py-2.5"
                >
                  <TokenBadge tokenId={token.id} locale={locale} size="sm" showLabel />
                </div>
              ))}
            </div>
            <p className="font-serif-bn text-base text-ink">{t("app.supporting")}</p>
          </div>
        </Card>
      </section>

      {/* Entry: guest profile, create and join */}
      <section id="entry" aria-labelledby="entry-title" className="scroll-mt-24">
        <p className="text-sm font-semibold uppercase tracking-wide text-green">
          {t("home.entryEyebrow")}
        </p>
        <h2 id="entry-title" className="mt-1 text-2xl font-bold sm:text-3xl">
          {t("home.entryTitle")}
        </h2>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <Card>
            <div className="flex items-start gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-green-soft text-green">
                <Icon name="users" size={22} />
              </span>
              <div>
                <h3 className="text-xl font-bold">{t("profile.title")}</h3>
                <p className="text-sm text-muted">{t("profile.lead")}</p>
              </div>
            </div>

            <div className="mt-4">
              <TextField
                ref={nameRef}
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
                        name="guest-token"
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
                      {selected ? (
                        <Icon name="check" size={18} className="ml-auto text-green" />
                      ) : null}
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

          <div className="flex flex-col gap-5">
            <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-soft text-ink">
                  <Icon name="deed" size={22} />
                </span>
                <div>
                  <h3 className="text-xl font-bold">{t("home.createRoom")}</h3>
                  <p className="text-sm text-muted">{t("home.createRoomHint")}</p>
                </div>
              </div>
              <Button onClick={goCreate} className="shrink-0">
                <Icon name="users" size={18} />
                {t("home.createRoom")}
              </Button>
            </Card>

            <Card>
              <div className="flex items-start gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-green-soft text-green">
                  <Icon name="key" size={22} />
                </span>
                <div>
                  <h3 className="text-xl font-bold">{t("home.joinTitle")}</h3>
                  <p className="text-sm text-muted">{t("home.joinHint")}</p>
                </div>
              </div>
              <form
                className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start"
                onSubmit={(event) => {
                  event.preventDefault();
                  goJoin();
                }}
              >
                <TextField
                  ref={codeRef}
                  className="w-full sm:max-w-56"
                  inputClassName="font-latin uppercase tracking-[0.12em]"
                  label={t("home.joinLabel")}
                  placeholder={t("home.joinPlaceholder")}
                  value={codeInput}
                  error={codeError ? t("home.joinError") : undefined}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  inputMode="text"
                  onChange={(event) => {
                    setCodeInput(formatCodeInput(event.target.value));
                    if (codeError) setCodeError(false);
                  }}
                />
                <Button type="submit" variant="secondary" className="w-full sm:mt-7 sm:w-auto">
                  {t("home.joinButton")}
                </Button>
              </form>
            </Card>

            <Card tone="soft" className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink">{t("app.tagline")}</p>
              <Link
                href="#rules"
                className="inline-flex min-h-11 items-center gap-2 rounded-btn px-2 font-semibold text-green underline decoration-green/40 underline-offset-4 hover:decoration-green"
              >
                {t("home.rules")}
                <Icon name="deed" size={18} />
              </Link>
            </Card>
          </div>
        </div>
      </section>

      {/* Quick rules */}
      <section id="rules" aria-labelledby="rules-title" className="scroll-mt-24">
        <p className="text-sm font-semibold uppercase tracking-wide text-green">
          {t("home.rulesEyebrow")}
        </p>
        <div className="mt-1 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 id="rules-title" className="text-2xl font-bold sm:text-3xl">
              {t("home.rulesTitle")}
            </h2>
            <p className="mt-1 max-w-2xl text-muted">{t("home.rulesLead")}</p>
          </div>
          <Button variant="ghost" onClick={() => setRulesOpen(true)}>
            {t("home.rulesOpen")}
          </Button>
        </div>
        <ol className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {rules.map((rule) => (
            <li key={rule.title}>
              <Card className="h-full">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-green-soft text-green">
                  <Icon name={rule.icon} size={20} />
                </span>
                <h3 className="mt-3 text-lg font-bold">{rule.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink">{rule.body}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <footer className="flex flex-col gap-2 border-t border-line pt-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>{t("home.footer")}</p>
        <p>{t("home.guestLine")}</p>
      </footer>

      <Sheet
        open={rulesOpen}
        onClose={closeRules}
        title={t("home.rulesSheetTitle")}
        closeLabel={t("common.close")}
        footer={
          <Button onClick={closeRules}>
            <Icon name="check" size={18} />
            {t("home.rulesClose")}
          </Button>
        }
      >
        <p className="font-semibold">{t("home.rulesSheetIntro")}</p>
        <ol className="mt-4 flex flex-col gap-3">
          {rules.map((rule) => (
            <li key={rule.title} className="rounded-2xl bg-soft p-3">
              <h3 className="font-bold text-ink">{rule.title}</h3>
              <p className="text-sm text-ink">{rule.body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-muted">{t("home.rulesSheetExtra")}</p>
      </Sheet>
    </main>
  );
}
