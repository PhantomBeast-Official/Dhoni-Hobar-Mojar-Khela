"use client";

import { useState } from "react";
import type { BotLevel, RoomSettingsPatch } from "@dmk/protocol";
import type { PublicRoomState } from "@dmk/rooms";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { useAnnounce } from "@/components/ui/Announcer";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { tokenForSeat } from "@/lib/table/seatTokens";

export interface LobbyYou {
  role: "player" | "spectator";
  seat: number | null;
}

export interface LobbyActions {
  onReady: (ready: boolean) => void;
  onAddBot: (level: BotLevel, seat?: number) => void;
  onRemoveBot: (seat: number) => void;
  onUpdateSettings: (patch: RoomSettingsPatch) => void;
  onStart: () => void;
  onLeave: () => void;
}

export interface LobbyViewProps {
  room: PublicRoomState;
  you: LobbyYou;
  inviteUrl: string;
  actions: LobbyActions;
  pending?: boolean;
  error?: string | null;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the textarea fallback.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function LobbyView({
  room,
  you,
  inviteUrl,
  actions,
  pending = false,
  error,
}: LobbyViewProps) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const [copied, setCopied] = useState<"code" | "invite" | null>(null);
  const [botLevel, setBotLevel] = useState<BotLevel>("easy");

  const formattedCode =
    room.code.length === 6 ? `${room.code.slice(0, 3)}-${room.code.slice(3)}` : room.code;
  const isHost = you.role === "player" && you.seat !== null && you.seat === room.hostSeat;
  const mySeat =
    you.role === "player" && you.seat !== null
      ? (room.seats.find((seat) => seat.seat === you.seat) ?? null)
      : null;

  const filled = room.seats.length;
  const otherHumansReady = room.seats.every(
    (seat) => seat.kind !== "human" || seat.seat === room.hostSeat || seat.ready,
  );
  const enoughPlayers = filled >= room.minPlayers;
  const canStart = isHost && enoughPlayers && otherHumansReady;

  const inviteText = t("lobby.inviteTemplate", { code: formattedCode, url: inviteUrl });

  async function copy(kind: "code" | "invite") {
    const ok = await copyText(kind === "code" ? formattedCode : inviteText);
    if (ok) {
      setCopied(kind);
      announce(t(kind === "code" ? "lobby.codeCopied" : "lobby.inviteCopied"));
    }
  }

  const clockLabels: Record<string, MessageKey> = {
    standard: "lobby.clockStandard",
    relaxed: "lobby.clockRelaxed",
    off: "lobby.clockOff",
  };
  const roundChoices: Array<{ value: number | null; label: MessageKey }> = [
    { value: 5, label: "lobby.rounds5" },
    { value: 10, label: "lobby.rounds10" },
    { value: 15, label: "lobby.rounds15" },
    { value: null, label: "lobby.roundsUnlimited" },
  ];

  return (
    <main className="flex flex-col gap-6 pt-6 sm:pt-8">
      <Card tone="glass" className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-green">
              {t("lobby.eyebrow")}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">{t("lobby.title")}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-line bg-cream px-4 py-2 text-center">
              <p className="text-xs font-semibold text-muted">{t("lobby.codeLabel")}</p>
              <p className="room-code text-xl text-ink" data-testid="lobby-code">
                {formattedCode}
              </p>
            </div>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => void copy("code")}
              aria-label={t("lobby.copyCode")}
            >
              <Icon name="copy" size={18} />
              {copied === "code" ? t("common.copied") : t("lobby.copyCode")}
            </Button>
            <Button variant="primary" disabled={pending} onClick={() => void copy("invite")}>
              <Icon name="handshake" size={18} />
              {copied === "invite" ? t("common.copied") : t("lobby.copyLink")}
            </Button>
          </div>
        </div>
        <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-ink" data-testid="invite-text">
          {inviteText}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="green">
            <Icon name="users" size={15} />
            {t("profile.saved")}
          </Chip>
          <Chip>
            <Icon name="check" size={15} />
            {t("lobby.spectators", {
              count:
                locale === "bn"
                  ? String(room.spectatorCount).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]!)
                  : String(room.spectatorCount),
            })}
          </Chip>
          {you.role === "spectator" ? <Chip tone="info">{t("lobby.youAreSpectator")}</Chip> : null}
        </div>
        {error ? (
          <p
            role="alert"
            className="rounded-2xl bg-red-soft px-4 py-3 text-sm font-semibold text-red"
          >
            {error}
          </p>
        ) : null}
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="seats-title" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="seats-title" className="text-xl font-bold">
              {t("home.metaPlayers")}
            </h2>
            {isHost ? (
              <div className="flex items-center gap-2">
                <label htmlFor="bot-level" className="text-sm font-semibold text-muted">
                  {t("lobby.botLevelLabel")}
                </label>
                <select
                  id="bot-level"
                  value={botLevel}
                  onChange={(event) => setBotLevel(event.target.value as BotLevel)}
                  className="min-h-11 rounded-btn border border-line bg-surface px-3 text-sm text-ink"
                >
                  <option value="easy">{t("lobby.botEasy")}</option>
                  <option value="balanced">{t("lobby.botBalanced")}</option>
                </select>
              </div>
            ) : null}
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="lobby-seats">
            {Array.from({ length: room.maxPlayers }, (_, seatIndex) => {
              const seat = room.seats.find((entry) => entry.seat === seatIndex) ?? null;
              const isYou = you.role === "player" && you.seat === seatIndex;
              const tokenId = tokenForSeat(seatIndex);
              if (!seat) {
                return (
                  <li
                    key={seatIndex}
                    className="flex min-h-36 flex-col justify-between gap-3 rounded-card border border-dashed border-line bg-soft/70 p-4"
                    data-testid={`lobby-seat-${seatIndex}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-muted">
                        {t("lobby.seatLabel", { n: seatIndex + 1 })}
                      </span>
                      <TokenBadge tokenId={tokenId} locale={locale} size="sm" />
                    </div>
                    <p className="text-base font-semibold text-muted">{t("lobby.emptySeat")}</p>
                    {isHost ? (
                      <Button
                        variant="secondary"
                        disabled={pending}
                        onClick={() => actions.onAddBot(botLevel, seatIndex)}
                      >
                        {t("lobby.addBotAtSeat")}
                      </Button>
                    ) : null}
                  </li>
                );
              }
              const isBot = seat.kind === "bot";
              const canRemoveBot = isHost && isBot;
              return (
                <li
                  key={seatIndex}
                  className={cn(
                    "flex min-h-36 flex-col justify-between gap-3 rounded-card border bg-surface p-4",
                    isYou ? "border-green ring-2 ring-green/30" : "border-line",
                  )}
                  data-testid={`lobby-seat-${seatIndex}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TokenBadge tokenId={tokenId} locale={locale} />
                      <div>
                        <p className="font-bold leading-tight text-ink">{seat.displayName}</p>
                        <p className="text-xs text-muted">
                          {t("lobby.seatLabel", { n: seatIndex + 1 })}
                        </p>
                      </div>
                    </div>
                    {seat.isHost ? <Chip tone="amber">{t("lobby.host")}</Chip> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isBot ? (
                      <Chip tone="info">
                        <Icon name="bolt" size={14} />
                        {seat.botLevel === "balanced" ? t("lobby.botBalanced") : t("lobby.botEasy")}
                      </Chip>
                    ) : (
                      <>
                        <Chip tone={seat.ready ? "green" : "neutral"}>
                          <Icon name={seat.ready ? "check" : "clock"} size={14} />
                          {seat.ready ? t("lobby.ready") : t("lobby.notReady")}
                        </Chip>
                        <Chip tone={seat.connected ? "green" : "red"}>
                          {seat.connected ? t("lobby.connected") : t("lobby.disconnected")}
                        </Chip>
                      </>
                    )}
                    {isYou ? <Chip tone="green">{t("lobby.you")}</Chip> : null}
                    {seat.idle ? <Chip tone="amber">{t("lobby.pending")}</Chip> : null}
                  </div>
                  {canRemoveBot ? (
                    <Button
                      variant="ghost"
                      disabled={pending}
                      onClick={() => actions.onRemoveBot(seatIndex)}
                    >
                      {t("lobby.removeBot")}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>

        <div className="flex flex-col gap-5">
          <Card>
            <h2 className="text-xl font-bold">{t("lobby.settingsTitle")}</h2>
            {!isHost ? (
              <p className="mt-1 text-sm text-muted">{t("lobby.settingsHostOnly")}</p>
            ) : null}
            <div className="mt-4 flex flex-col gap-4">
              <fieldset disabled={!isHost || pending}>
                <legend className="text-sm font-semibold text-ink">{t("lobby.clockLabel")}</legend>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(["standard", "relaxed", "off"] as const).map((preset) => {
                    const selected = room.settings.clockPreset === preset;
                    return (
                      <label
                        key={preset}
                        className={cn(
                          "flex min-h-11 cursor-pointer items-center justify-center rounded-btn border px-2 text-center text-sm font-semibold",
                          selected
                            ? "border-green bg-green-soft text-green"
                            : "border-line bg-soft text-ink",
                          (!isHost || pending) && "cursor-not-allowed opacity-70",
                        )}
                      >
                        <input
                          type="radio"
                          name="clock-preset"
                          value={preset}
                          className="sr-only"
                          checked={selected}
                          onChange={() => actions.onUpdateSettings({ clockPreset: preset })}
                        />
                        {t(clockLabels[preset]!)}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <fieldset disabled={!isHost || pending}>
                <legend className="text-sm font-semibold text-ink">{t("lobby.roundsLabel")}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {roundChoices.map((choice) => {
                    const selected = room.settings.roundLimit === choice.value;
                    return (
                      <label
                        key={String(choice.value)}
                        className={cn(
                          "inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3 text-sm font-semibold",
                          selected
                            ? "border-green bg-green-soft text-green"
                            : "border-line bg-soft text-ink",
                          (!isHost || pending) && "cursor-not-allowed opacity-70",
                        )}
                      >
                        <input
                          type="radio"
                          name="round-limit"
                          value={String(choice.value)}
                          className="sr-only"
                          checked={selected}
                          onChange={() => actions.onUpdateSettings({ roundLimit: choice.value })}
                        />
                        {t(choice.label)}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <label className="flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-soft px-3">
                <span className="text-sm font-semibold text-ink">{t("lobby.allowSpectators")}</span>
                <input
                  type="checkbox"
                  checked={room.settings.allowSpectators}
                  disabled={!isHost || pending}
                  onChange={(event) =>
                    actions.onUpdateSettings({ allowSpectators: event.target.checked })
                  }
                  className="h-5 w-5 accent-[#006a4e]"
                />
              </label>
            </div>
          </Card>

          <Card tone="soft" className="flex flex-col gap-3">
            {mySeat && mySeat.kind === "human" ? (
              <Button
                variant={mySeat.ready ? "secondary" : "primary"}
                disabled={pending}
                onClick={() => actions.onReady(!mySeat.ready)}
              >
                <Icon name={mySeat.ready ? "close" : "check"} size={18} />
                {mySeat.ready ? t("lobby.readyCancel") : t("lobby.readyToggle")}
              </Button>
            ) : null}
            {isHost ? (
              <>
                <Button variant="primary" disabled={!canStart || pending} onClick={actions.onStart}>
                  <Icon name="play" size={18} />
                  {t("lobby.start")}
                </Button>
                <p className="text-sm text-muted">
                  {!enoughPlayers
                    ? t("lobby.needPlayers")
                    : !otherHumansReady
                      ? t("lobby.waitingReady")
                      : t("lobby.startHint")}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted">{t("lobby.startHint")}</p>
            )}
            <Button variant="ghost" disabled={pending} onClick={actions.onLeave}>
              {t("lobby.leave")}
            </Button>
          </Card>
        </div>
      </div>
    </main>
  );
}
