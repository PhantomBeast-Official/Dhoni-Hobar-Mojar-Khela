"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { requestAck, roomErrorText } from "@/lib/room";
import { roomPath } from "@/lib/room/codes";
import { createRoomSocket, type RoomSocketLike } from "@/lib/room/socket";
import { saveRoomSession } from "@/lib/room/storage";
import { useGuestProfile } from "@/lib/profile";
import { useI18n, type MessageKey } from "@/lib/i18n";

export interface CreateRoomExperienceProps {
  createSocket?: () => RoomSocketLike;
}

/** `/r/new`: creates a private room with the guest profile name, saves the seat token and opens the room. */
export function CreateRoomExperience({
  createSocket = createRoomSocket,
}: CreateRoomExperienceProps) {
  const { t } = useI18n();
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const { profile, ready } = useGuestProfile();
  const [pending, setPending] = useState(true);
  const [error, setError] = useState<MessageKey | null>(null);
  const socketRef = useRef<RoomSocketLike | null>(null);
  const inFlightRef = useRef(false);
  const doneRef = useRef(false);
  const retryRef = useRef<() => void>(() => undefined);
  const nameRef = useRef("");
  nameRef.current = profile.name.trim() || t("profile.defaultGuest");

  useEffect(() => {
    if (!ready) return;
    let disposed = false;
    let socket: RoomSocketLike;
    try {
      socket = createSocket();
    } catch {
      setPending(false);
      setError("error.NETWORK");
      return;
    }
    socketRef.current = socket;

    const create = async () => {
      if (inFlightRef.current || doneRef.current || disposed) return;
      inFlightRef.current = true;
      setPending(true);
      setError(null);
      const ack = await requestAck(socket, "room:create", { displayName: nameRef.current });
      inFlightRef.current = false;
      if (disposed || doneRef.current) return;
      if (!ack.ok || !ack.room || !ack.seatToken) {
        setPending(false);
        setError(roomErrorText(!ack.ok ? ack.code : "UNKNOWN"));
        return;
      }
      doneRef.current = true;
      saveRoomSession(ack.room.code, {
        token: ack.seatToken,
        role: "player",
        seat: ack.you?.seat ?? 0,
      });
      routerRef.current.replace(roomPath(ack.room.code));
    };

    const onConnect = () => {
      void create();
    };
    const onConnectError = () => {
      if (doneRef.current || disposed) return;
      setPending(false);
      setError("error.NETWORK");
    };
    retryRef.current = () => {
      if (doneRef.current || disposed) return;
      setError(null);
      setPending(true);
      if (socket.connected) void create();
      else socket.connect();
    };
    socket.on("connect", onConnect);
    socket.on("connect_error", onConnectError);
    if (socket.connected) void create();

    return () => {
      disposed = true;
      socket.off("connect", onConnect);
      socket.off("connect_error", onConnectError);
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [createSocket, ready]);

  function retry() {
    retryRef.current();
  }

  return (
    <main className="flex flex-col gap-6 pt-6 sm:pt-8">
      <header className="flex flex-col items-start gap-3">
        <Chip tone="green">
          <Icon name="users" size={16} />
          {t("room.previewEyebrow")}
        </Chip>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{t("room.creating")}</h1>
        <p className="max-w-2xl text-lg text-ink">{t("profile.lead")}</p>
      </header>

      <Card>
        {error ? (
          <div className="flex flex-col gap-3">
            <p role="alert" className="font-semibold text-red">
              {t("room.createFailed")} {t(error)}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={retry}>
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
          </div>
        ) : pending ? (
          <p role="status" className="font-semibold text-ink">
            {t("room.creating")}
          </p>
        ) : null}
      </Card>
    </main>
  );
}
