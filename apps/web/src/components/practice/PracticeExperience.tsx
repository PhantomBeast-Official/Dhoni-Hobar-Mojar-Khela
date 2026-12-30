"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { GameTable } from "@/components/table/GameTable";
import { useLocalGame } from "@/lib/local/useLocalGame";
import type { LocalBotLevel, LocalConfig } from "@/lib/local/localGame";
import { buildLocalTableModel } from "@/lib/table/model";
import { useGuestProfile } from "@/lib/profile";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { TutorialSheet } from "./TutorialSheet";
import { ResultSheet } from "./ResultSheet";

const TUTORIAL_KEY = "dmk.tutorialDone";

const PLAYER_CHOICES = [
  { value: 2, label: "practice.players2" },
  { value: 3, label: "practice.players3" },
  { value: 4, label: "practice.players4" },
] as const;

const ROUND_CHOICES = [
  { value: 10, label: "lobby.rounds10" },
  { value: 15, label: "lobby.rounds15" },
  { value: null, label: "lobby.roundsUnlimited" },
] as const;

export function PracticeExperience() {
  const { t, locale } = useI18n();
  const { profile } = useGuestProfile();
  const { state, start, sendCommand, reset } = useLocalGame();
  const [players, setPlayers] = useState<number>(2);
  const [botLevel, setBotLevel] = useState<LocalBotLevel>("easy");
  const [rounds, setRounds] = useState<number | null>(10);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [resultDismissed, setResultDismissed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(TUTORIAL_KEY) !== "1") setTutorialOpen(true);
    } catch {
      setTutorialOpen(true);
    }
  }, []);

  const humanName = profile.name.trim() || t("profile.defaultGuest");

  const begin = useCallback(
    (config: LocalConfig) => {
      setResultOpen(false);
      setResultDismissed(false);
      start(config);
    },
    [start],
  );

  const onStart = useCallback(() => {
    begin({
      playerCount: players,
      botLevel,
      roundLimit: rounds,
      humanName,
      tokenId: profile.token,
    });
  }, [begin, botLevel, humanName, players, profile.token, rounds]);

  const onRematch = useCallback(() => {
    if (!state.config) return;
    begin(state.config);
  }, [begin, state.config]);

  const onNewSetup = useCallback(() => {
    setResultOpen(false);
    setResultDismissed(false);
    reset();
  }, [reset]);

  const finishTutorial = useCallback(() => {
    try {
      window.localStorage.setItem(TUTORIAL_KEY, "1");
    } catch {
      // Ignore storage errors.
    }
    setTutorialOpen(false);
  }, []);

  const model = useMemo(() => {
    if (!state.game || state.seats.length === 0) return null;
    return buildLocalTableModel(state.game, state.seats, { youSeat: 0 });
  }, [state.game, state.seats]);

  useEffect(() => {
    if (state.game?.phase === "over" && !resultDismissed) setResultOpen(true);
  }, [state.game?.phase, resultDismissed]);

  return (
    <>
      {state.gamemode === "setup" ? (
        <main className="flex flex-col gap-6 pt-6 sm:pt-8">
          <section className="flex flex-col items-start gap-3">
            <Chip tone="green">
              <Icon name="dice" size={16} />
              {t("practice.eyebrow")}
            </Chip>
            <h1 className="text-3xl font-extrabold sm:text-4xl">{t("practice.title")}</h1>
            <p className="max-w-2xl text-lg text-ink">{t("practice.lead")}</p>
            <p className="inline-flex items-center gap-1.5 text-sm text-muted">
              <Icon name="leaf" size={16} className="text-green" />
              {t("practice.localNote")}
            </p>
          </section>

          <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
            <Card className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-soft px-3 py-2">
                <span className="text-sm font-semibold text-muted">{t("profile.nameLabel")}</span>
                <span className="flex items-center gap-2 font-bold text-ink">
                  <TokenBadge tokenId={profile.token} locale={locale} size="sm" />
                  {humanName}
                </span>
              </div>

              <fieldset>
                <legend className="text-sm font-bold text-ink">{t("practice.playersLabel")}</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {PLAYER_CHOICES.map((choice) => {
                    const selected = players === choice.value;
                    return (
                      <label
                        key={choice.value}
                        className={cn(
                          "flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold",
                          selected
                            ? "border-green bg-green-soft text-green"
                            : "border-line bg-soft text-ink",
                        )}
                      >
                        <input
                          type="radio"
                          name="practice-players"
                          value={choice.value}
                          checked={selected}
                          onChange={() => setPlayers(choice.value)}
                          className="sr-only"
                        />
                        {selected ? <Icon name="check" size={16} /> : null}
                        {t(choice.label)}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-sm font-bold text-ink">{t("practice.levelLabel")}</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {(["easy", "balanced"] as const).map((level) => {
                    const selected = botLevel === level;
                    return (
                      <label
                        key={level}
                        className={cn(
                          "flex min-h-12 cursor-pointer items-start gap-2 rounded-2xl border p-3",
                          selected ? "border-green bg-green-soft/60" : "border-line bg-soft",
                        )}
                      >
                        <input
                          type="radio"
                          name="practice-level"
                          value={level}
                          checked={selected}
                          onChange={() => setBotLevel(level)}
                          className="mt-1 h-4 w-4 accent-[#006a4e]"
                        />
                        <span>
                          <span className="block font-bold text-ink">
                            {level === "easy"
                              ? t("practice.levelEasy")
                              : t("practice.levelBalanced")}
                          </span>
                          <span className="block text-sm text-muted">
                            {level === "easy"
                              ? t("practice.levelEasyHint")
                              : t("practice.levelBalancedHint")}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-sm font-bold text-ink">{t("practice.roundsLabel")}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ROUND_CHOICES.map((choice) => {
                    const selected = rounds === choice.value;
                    return (
                      <label
                        key={String(choice.value)}
                        className={cn(
                          "inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-semibold",
                          selected
                            ? "border-green bg-green-soft text-green"
                            : "border-line bg-soft text-ink",
                        )}
                      >
                        <input
                          type="radio"
                          name="practice-rounds"
                          value={String(choice.value)}
                          checked={selected}
                          onChange={() => setRounds(choice.value)}
                          className="sr-only"
                        />
                        {selected ? <Icon name="check" size={15} /> : null}
                        {t(choice.label)}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="flex flex-col gap-2">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={onStart}
                  fullWidth
                  className="sm:w-auto sm:self-start"
                >
                  <Icon name="play" size={20} />
                  {t("practice.start")}
                </Button>
                <p className="text-sm text-muted">{t("practice.startHint")}</p>
              </div>
            </Card>

            <div className="flex flex-col gap-5">
              <Card tone="cream" className="flex flex-col gap-3 border-amber/40">
                <h2 className="text-xl font-bold">{t("tutorial.title")}</h2>
                <p className="text-sm text-ink">{t("tutorial.step2Body")}</p>
                <Button variant="secondary" onClick={() => setTutorialOpen(true)}>
                  <Icon name="leaf" size={18} />
                  {t("practice.tutorialButton")}
                </Button>
              </Card>
              <Card tone="soft" className="flex flex-col gap-2">
                <p className="text-sm font-semibold text-ink">{t("practice.localNote")}</p>
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center gap-2 font-semibold text-green underline decoration-green/40 underline-offset-4 hover:decoration-green"
                >
                  <Icon name="users" size={18} />
                  {t("home.ctaFriends")}
                </Link>
              </Card>
            </div>
          </div>
        </main>
      ) : (
        <>
          {model ? (
            <GameTable
              model={model}
              onCommand={sendCommand}
              pending={state.pending}
              error={state.error}
              events={state.events}
              eventBatchId={state.eventBatchId}
              onRematch={onRematch}
              onLeave={onNewSetup}
              headerExtra={
                <button
                  type="button"
                  onClick={() => setTutorialOpen(true)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-btn border border-line bg-surface px-3 text-sm font-semibold text-ink shadow-soft hover:bg-soft"
                >
                  <Icon name="leaf" size={16} className="text-green" />
                  {t("practice.tutorialButton")}
                </button>
              }
            />
          ) : (
            <Card className="mt-8 flex items-center gap-3">
              <Icon name="dice" size={24} className="text-green" />
              <p className="font-semibold text-ink">{t("common.loading")}</p>
            </Card>
          )}
        </>
      )}

      <TutorialSheet
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onFinish={finishTutorial}
      />

      {state.gamemode === "playing" && model && state.game?.phase === "over" ? (
        <ResultSheet
          open={resultOpen}
          onClose={() => {
            setResultOpen(false);
            setResultDismissed(true);
          }}
          model={model}
          onPlayAgain={onRematch}
          onNewSetup={onNewSetup}
        />
      ) : null}
    </>
  );
}
