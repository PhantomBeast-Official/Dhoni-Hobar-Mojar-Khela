"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { TextField } from "@/components/ui/TextField";
import { LobbyView } from "@/components/lobby/LobbyView";
import { GameTable } from "@/components/table/GameTable";
import { buildOnlineTableModel } from "@/lib/table/model";
import { useRoomConnection } from "@/lib/room/useRoomConnection";
import { createRoomSocket, type RoomSocketLike } from "@/lib/room/socket";
import { useGuestProfile } from "@/lib/profile";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/cn";

export interface RoomExperienceProps {
  code: string;
  createSocket?: () => RoomSocketLike;
}

export function RoomExperience({ code, createSocket = createRoomSocket }: RoomExperienceProps) {
  const { t } = useI18n();
  const router = useRouter();
  const { profile } = useGuestProfile();
  const { state, actions } = useRoomConnection(code, createSocket);
  const [nameTouched, setNameTouched] = useState(false);
  const [nameValue, setNameValue] = useState("");
  const [nameError, setNameError] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");

  const profileName = profile.name.trim();
  const defaultName = profileName.length >= 2 ? profileName : t("profile.defaultGuest");
  const joinName = nameTouched ? nameValue : defaultName;

  useEffect(() => {
    if (state.room?.code && typeof window !== "undefined") {
      setInviteUrl(`${window.location.origin}/r/${state.room.code}`);
    }
  }, [state.room?.code]);

  async function submitJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = joinName.trim();
    if (trimmed.length < 2 || trimmed.length > 24) {
      setNameError(true);
      return;
    }
    setNameError(false);
    await actions.join(trimmed);
  }

  async function leaveAndHome() {
    await actions.leave();
    router.push("/");
  }

  const savedToast = state.savedToast ? (
    <div
      role="status"
      data-testid="saved-toast"
      className="fixed left-1/2 top-20 z-40 flex max-w-[92vw] -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-green bg-green px-4 py-3 text-sm font-semibold text-white shadow-soft"
    >
      <Icon name="check" size={18} />
      <span>{t("room.savedToast")}</span>
      <Link
        href="/me/matches"
        className="min-h-11 inline-flex items-center underline underline-offset-4"
      >
        {t("room.savedToastLink")}
      </Link>
      <button
        type="button"
        onClick={actions.dismissSavedToast}
        aria-label={t("room.savedToastClose")}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  ) : null;

  if (state.phase === "closed") {
    return (
      <main className="flex flex-col gap-6 pt-6 sm:pt-8">
        <Card tone="cream" className="border-amber/50" data-testid="room-closed">
          <Chip tone="amber">
            <Icon name="clock" size={16} />
            {t("room.previewEyebrow")}
          </Chip>
          <h1 className="mt-3 text-2xl font-extrabold">{t("room.closedTitle")}</h1>
          <p className="mt-2 text-base text-ink">
            {state.closedReason === "idle" ? t("room.closedIdle") : t("room.closedEmpty")}
          </p>
          <Link
            href="/"
            className="btn-lip mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-btn bg-green px-5 font-semibold text-white hover:bg-green-2"
          >
            <Icon name="house" size={18} />
            {t("room.closedHome")}
          </Link>
        </Card>
      </main>
    );
  }

  if (state.phase === "replaced") {
    return (
      <main className="flex flex-col gap-6 pt-6 sm:pt-8">
        <Card tone="cream" className="border-amber/50" data-testid="room-replaced">
          <Chip tone="amber">
            <Icon name="users" size={16} />
            {t("room.previewEyebrow")}
          </Chip>
          <h1 className="mt-3 text-2xl font-extrabold">{t("room.replacedTitle")}</h1>
          <p className="mt-2 text-base text-ink">{t("room.replacedBody")}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="primary" onClick={actions.reconnectHere}>
              <Icon name="play" size={18} />
              {t("room.replacedButton")}
            </Button>
            <Link
              href="/"
              className="inline-flex min-h-12 items-center gap-2 rounded-btn border border-line bg-surface px-4 font-semibold text-ink hover:bg-soft"
            >
              {t("room.closedHome")}
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  if (state.phase === "error") {
    return (
      <main className="flex flex-col gap-6 pt-6 sm:pt-8">
        <Card data-testid="room-error">
          <Chip tone="red">
            <Icon name="close" size={16} />
            {t("room.previewEyebrow")}
          </Chip>
          <h1 className="mt-3 text-2xl font-extrabold">{t("room.errorTitle")}</h1>
          <p role="alert" className="mt-2 text-base font-semibold text-red">
            {t(state.error ?? "error.UNKNOWN")}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={actions.retry}>
              <Icon name="play" size={18} />
              {t("common.retry")}
            </Button>
            <Link
              href="/"
              className="inline-flex min-h-12 items-center gap-2 rounded-btn px-4 font-semibold text-green underline decoration-green/40 underline-offset-4 hover:decoration-green"
            >
              {t("room.closedHome")}
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  if (state.phase === "connecting") {
    return (
      <main className="flex flex-col gap-6 pt-6 sm:pt-8">
        <Card>
          <p role="status" className="font-semibold text-ink">
            {t("room.preparing")}
          </p>
        </Card>
      </main>
    );
  }

  if (state.phase === "preview") {
    const preview = state.previewRoom;
    if (!preview) {
      return (
        <main className="flex flex-col gap-6 pt-6 sm:pt-8">
          <Card>
            <p role="status" className="font-semibold text-ink">
              {t("room.preparing")}
            </p>
          </Card>
        </main>
      );
    }
    const hostSeat = preview.seats.find((seat) => seat.isHost);
    const openLobby = preview.status === "lobby";
    const spectatorsOn = preview.settings.allowSpectators;
    return (
      <main className="flex flex-col gap-6 pt-6 sm:pt-8" data-testid="room-join">
        <header className="flex flex-col items-start gap-3">
          <Chip tone="green">
            <Icon name="users" size={16} />
            {t("room.previewEyebrow")}
          </Chip>
          <h1 className="text-3xl font-extrabold sm:text-4xl">{t("room.joinTitle")}</h1>
          <p className="max-w-2xl text-lg text-ink">{t("room.joinLead", { code: preview.code })}</p>
        </header>

        <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-soft px-4 py-3">
              <span className="font-latin text-lg font-bold text-ink">{preview.code}</span>
              <span className="text-sm text-muted">
                {hostSeat ? `${t("lobby.host")}: ${hostSeat.displayName}` : t("lobby.pending")}
              </span>
            </div>

            {!openLobby ? (
              <p className="mt-3 rounded-xl border border-amber/50 bg-cream px-3 py-2 text-sm font-semibold text-ink">
                {t("room.joinClosed")}
              </p>
            ) : null}

            {openLobby ? (
              <form className="mt-4 flex flex-col gap-3" onSubmit={submitJoin} noValidate>
                <TextField
                  label={t("profile.nameLabel")}
                  hint={t("profile.nameHint")}
                  error={nameError ? t("profile.nameError") : undefined}
                  value={joinName}
                  maxLength={40}
                  autoComplete="nickname"
                  onChange={(event) => {
                    setNameTouched(true);
                    setNameValue(event.target.value);
                    if (nameError) setNameError(false);
                  }}
                />
                <div className="flex flex-wrap gap-3">
                  <Button type="submit" variant="primary" size="lg" disabled={state.pending}>
                    <Icon name="users" size={20} />
                    {state.pending ? t("auth.pending") : t("room.joinButton")}
                  </Button>
                </div>
              </form>
            ) : null}

            {state.error ? (
              <p role="alert" className="mt-3 text-sm font-semibold text-red">
                {t(state.error)}
              </p>
            ) : null}

            {spectatorsOn ? (
              <div className="mt-4 border-t border-line pt-4">
                <Button
                  variant="secondary"
                  disabled={state.pending}
                  onClick={() => void actions.spectate()}
                >
                  <Icon name="users" size={18} />
                  {t("room.spectateButton")}
                </Button>
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted">{t("room.noSpectators")}</p>
            )}
          </Card>

          <Card tone="soft" className="h-fit">
            <h2 className="text-lg font-bold">{t("lobby.settingsTitle")}</h2>
            <ul className="mt-2 flex flex-col gap-1 text-sm text-ink">
              <li>
                {t("lobby.roundsLabel")}:{" "}
                {preview.settings.roundLimit === null
                  ? t("lobby.roundsUnlimited")
                  : t("history.roundsCount", { count: preview.settings.roundLimit })}
              </li>
              <li>
                {t("lobby.clockLabel")}:{" "}
                {preview.settings.clockPreset === "standard"
                  ? t("lobby.clockStandard")
                  : preview.settings.clockPreset === "relaxed"
                    ? t("lobby.clockRelaxed")
                    : t("lobby.clockOff")}
              </li>
              <li>
                {t("lobby.seatLabel", { n: preview.seats.length })} ·{" "}
                {t("lobby.spectators", { count: preview.spectatorCount })}
              </li>
            </ul>
            <Link
              href="/"
              className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-green underline decoration-green/40 underline-offset-4 hover:decoration-green"
            >
              <Icon name="house" size={18} />
              {t("room.closedHome")}
            </Link>
          </Card>
        </div>
      </main>
    );
  }

  const { room, you } = state;
  if (!room) {
    return (
      <main className="flex flex-col gap-6 pt-6 sm:pt-8">
        <Card>
          <p role="status" className="font-semibold text-ink">
            {t("room.preparing")}
          </p>
        </Card>
      </main>
    );
  }

  const reconnectBanner =
    state.reconnecting || !state.connected ? (
      <div
        role="status"
        data-testid="reconnect-banner"
        className="flex items-center gap-2 rounded-2xl border border-amber/50 bg-cream px-4 py-2 text-sm font-semibold text-ink"
      >
        <Icon
          name="clock"
          size={16}
          className={cn("text-amber-2", !state.connected && "animate-pulse")}
        />
        {t("room.reconnecting")}
      </div>
    ) : null;

  if (room.status === "lobby") {
    return (
      <>
        {savedToast}
        <div className="pt-4">{reconnectBanner}</div>
        <LobbyView
          room={room}
          you={you ?? { role: "spectator", seat: null }}
          inviteUrl={inviteUrl || `/r/${room.code}`}
          actions={{
            onReady: actions.ready,
            onAddBot: actions.addBot,
            onRemoveBot: actions.removeBot,
            onUpdateSettings: actions.updateSettings,
            onStart: actions.start,
            onLeave: () => {
              void leaveAndHome();
            },
          }}
          pending={state.pending}
          error={state.error ? t(state.error) : null}
        />
      </>
    );
  }

  const youInfo = you ?? { role: "spectator" as const, seat: null };
  const model = buildOnlineTableModel(room, youInfo);
  if (!model) {
    return (
      <main className="flex flex-col gap-6 pt-6 sm:pt-8">
        <Card>
          <p role="status" className="font-semibold text-ink">
            {t("room.preparing")}
          </p>
        </Card>
      </main>
    );
  }
  const isHost = youInfo.role === "player" && youInfo.seat === room.hostSeat;

  return (
    <>
      {savedToast}
      <div className="pt-4">{reconnectBanner}</div>
      {youInfo.role === "spectator" ? (
        <p className="mt-3 rounded-2xl border border-line bg-soft px-4 py-2 text-sm font-semibold text-muted">
          {t("room.youAreSpectator")}
        </p>
      ) : null}
      <GameTable
        model={model}
        onCommand={actions.command}
        pending={state.pending}
        error={state.error ? t(state.error) : null}
        events={state.events}
        eventBatchId={state.eventBatchId}
        onRematch={isHost ? actions.rematch : undefined}
        onLeave={() => {
          void leaveAndHome();
        }}
        onPause={isHost ? actions.pause : undefined}
        onResume={isHost ? actions.resume : undefined}
        onReplaceBot={isHost ? actions.replaceBot : undefined}
      />
    </>
  );
}
