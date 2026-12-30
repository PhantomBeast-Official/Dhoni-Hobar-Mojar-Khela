// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicRoomState } from "@dmk/rooms";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import { LobbyView, type LobbyActions, type LobbyYou } from "./LobbyView";

function makeRoom(overrides: Partial<PublicRoomState> = {}): PublicRoomState {
  const seats: PublicRoomState["seats"] = [
    {
      seat: 0,
      kind: "human",
      displayName: "রহিম",
      isHost: true,
      ready: false,
      connected: true,
      botLevel: null,
      idle: false,
      clockExpiries: 0,
    },
    {
      seat: 1,
      kind: "human",
      displayName: "নাদিয়া",
      isHost: false,
      ready: false,
      connected: true,
      botLevel: null,
      idle: false,
      clockExpiries: 0,
    },
    {
      seat: 2,
      kind: "bot",
      displayName: "বট করিম",
      isHost: false,
      ready: true,
      connected: true,
      botLevel: "easy",
      idle: false,
      clockExpiries: 0,
    },
  ];
  return {
    code: "ABC-EDF",
    status: "lobby",
    hostSeat: 0,
    settings: { roundLimit: 10, clockPreset: "standard", allowSpectators: true },
    minPlayers: 2,
    maxPlayers: 6,
    maxSpectators: 4,
    seats,
    emptySeats: [3, 4, 5],
    spectatorCount: 1,
    connectedSpectators: 1,
    game: null,
    version: 0,
    createdAt: 0,
    updatedAt: 0,
    serverNow: 0,
    paused: false,
    deadlineAt: null,
    deadlineKind: null,
    diceCommitment: null,
    engineToRoom: null,
    ...overrides,
  };
}

function makeActions() {
  return {
    onReady: vi.fn(),
    onAddBot: vi.fn(),
    onRemoveBot: vi.fn(),
    onUpdateSettings: vi.fn(),
    onStart: vi.fn(),
    onLeave: vi.fn(),
  } satisfies LobbyActions;
}

const HOST: LobbyYou = { role: "player", seat: 0 };
const GUEST: LobbyYou = { role: "player", seat: 1 };

function renderLobby(
  room: PublicRoomState,
  you: LobbyYou,
  actions: LobbyActions,
  extra: { pending?: boolean; error?: string } = {},
) {
  return render(
    <I18nProvider>
      <Announcer>
        <LobbyView
          room={room}
          you={you}
          inviteUrl="https://example.test/r/ABCEDF"
          actions={actions}
          pending={extra.pending}
          error={extra.error}
        />
      </Announcer>
    </I18nProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(cleanup);

describe("LobbyView", () => {
  it("shows the room code, invite text, six seats, host and bot chips", () => {
    const actions = makeActions();
    renderLobby(makeRoom(), HOST, actions);
    expect(screen.getByTestId("lobby-code")).toHaveTextContent("ABC-EDF");
    expect(screen.getByTestId("invite-text")).toHaveTextContent(
      "আমার রুমে যোগ দাও — ধনী হবার মজার খেলা! রুম কোড: ABC-EDF · https://example.test/r/ABCEDF",
    );
    const seats = screen.getByTestId("lobby-seats");
    expect(within(seats).getAllByRole("listitem")).toHaveLength(6);
    expect(within(seats).getByText("হোস্ট")).toBeInTheDocument();
    expect(within(seats).getByText("সহজ বট")).toBeInTheDocument();
    expect(within(seats).getAllByText("খালি সিট")).toHaveLength(3);
    expect(within(seats).getByText("আপনি")).toBeInTheDocument();
    expect(within(seats).getAllByText("এখনো প্রস্তুত নন")).toHaveLength(2);
  });

  it("disables start until another seat is filled and ready, then calls onStart", () => {
    const actions = makeActions();
    renderLobby(makeRoom(), HOST, actions);
    const start = screen.getByRole("button", { name: /খেলা শুরু করুন/ });
    expect(start).toBeDisabled();
    expect(screen.getByText("বাকি খেলোয়াড়দের প্রস্তুতির জন্য অপেক্ষা করুন।")).toBeInTheDocument();
    cleanup();

    const readyRoom = makeRoom();
    readyRoom.seats[1] = { ...readyRoom.seats[1]!, ready: true };
    renderLobby(readyRoom, HOST, actions);
    const enabled = screen.getByRole("button", { name: /খেলা শুরু করুন/ });
    expect(enabled).toBeEnabled();
    fireEvent.click(enabled);
    expect(actions.onStart).toHaveBeenCalledTimes(1);
  });

  it("needs at least two filled seats to start", () => {
    const room = makeRoom();
    room.seats = [room.seats[0]!];
    room.emptySeats = [1, 2, 3, 4, 5];
    renderLobby(room, HOST, makeActions());
    expect(screen.getByRole("button", { name: /খেলা শুরু করুন/ })).toBeDisabled();
    expect(screen.getByText("খেলা শুরু করতে অন্তত ২ জন খেলোয়াড় দরকার।")).toBeInTheDocument();
  });

  it("lets a guest toggle ready and hides host-only controls", () => {
    const actions = makeActions();
    renderLobby(makeRoom(), GUEST, actions);
    const ready = screen.getByRole("button", { name: /আমি প্রস্তুত/ });
    fireEvent.click(ready);
    expect(actions.onReady).toHaveBeenCalledWith(true);
    expect(screen.queryByRole("button", { name: /খেলা শুরু করুন/ })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "আরামদায়ক" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "দর্শক দেখতে পারবে" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "এই সিটে বট" })).not.toBeInTheDocument();
  });

  it("lets the host add a bot on an empty seat and remove an existing bot", () => {
    const actions = makeActions();
    renderLobby(makeRoom(), HOST, actions);
    fireEvent.change(screen.getByLabelText("বটের ধরন"), { target: { value: "balanced" } });
    const emptySeat = screen.getByTestId("lobby-seat-3");
    fireEvent.click(within(emptySeat).getByRole("button", { name: "এই সিটে বট" }));
    expect(actions.onAddBot).toHaveBeenCalledWith("balanced", 3);

    const botSeat = screen.getByTestId("lobby-seat-2");
    fireEvent.click(within(botSeat).getByRole("button", { name: "বট সরান" }));
    expect(actions.onRemoveBot).toHaveBeenCalledWith(2);
  });

  it("lets the host change clock, round limit and spectator setting", () => {
    const actions = makeActions();
    renderLobby(makeRoom(), HOST, actions);
    const clock = screen.getByRole("radio", { name: "আরামদায়ক" });
    fireEvent.click(clock);
    expect(actions.onUpdateSettings).toHaveBeenCalledWith({ clockPreset: "relaxed" });
    fireEvent.click(screen.getByRole("radio", { name: "৫ রাউন্ড" }));
    expect(actions.onUpdateSettings).toHaveBeenCalledWith({ roundLimit: 5 });
    fireEvent.click(screen.getByRole("checkbox", { name: "দর্শক দেখতে পারবে" }));
    expect(actions.onUpdateSettings).toHaveBeenCalledWith({ allowSpectators: false });
  });

  it("copies the room code and invite text", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    renderLobby(makeRoom(), HOST, makeActions());
    fireEvent.click(screen.getByRole("button", { name: "কোড কপি করুন" }));
    expect(await screen.findByRole("button", { name: "কোড কপি করুন" })).toHaveTextContent(
      "কপি হয়েছে",
    );
    expect(writeText).toHaveBeenCalledWith("ABC-EDF");

    fireEvent.click(screen.getByRole("button", { name: "লিংক কপি করুন" }));
    expect(await screen.findByText("নিমন্ত্রণ কপি হয়েছে। বন্ধুকে পাঠান।")).toBeInTheDocument();
    expect(writeText).toHaveBeenLastCalledWith(
      "আমার রুমে যোগ দাও — ধনী হবার মজার খেলা! রুম কোড: ABC-EDF · https://example.test/r/ABCEDF",
    );
  });

  it("shows an error, spectator note and disables actions while pending", () => {
    renderLobby(makeRoom(), { role: "spectator", seat: null }, makeActions(), {
      pending: true,
      error: "রুম পাওয়া যায়নি।",
    });
    expect(screen.getByText("রুম পাওয়া যায়নি।")).toBeInTheDocument();
    expect(screen.getByText("আপনি দর্শক। খেলা শুরু হলে টেবিল দেখতে পাবেন।")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /রুম ছাড়ুন/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /আমি প্রস্তুত/ })).not.toBeInTheDocument();
  });
});
