// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyCommand,
  createGame,
  toClientGameState,
  type GameCommand,
  type GameState,
} from "@dmk/engine";
import type { PublicRoomState, PublicSeat } from "@dmk/rooms";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import { PROFILE_STORAGE_KEY } from "@/lib/profile";
import { CreateRoomExperience } from "./CreateRoomExperience";
import { RoomExperience } from "./RoomExperience";
import {
  formatRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  roomErrorText,
  roomPath,
} from "@/lib/room";
import type { RoomAck, RoomSocketLike } from "@/lib/room/socket";
import {
  clearRoomSession,
  loadRoomSession,
  roomStorageKey,
  saveRoomSession,
} from "@/lib/room/storage";

const push = vi.fn();
const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
}));

class FakeSocket implements RoomSocketLike {
  connected: boolean;
  listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  emitted: Array<{ event: string; payload: unknown }> = [];
  responders = new Map<string, (payload: unknown) => RoomAck | Promise<RoomAck>>();

  constructor(connected = true) {
    this.connected = connected;
  }

  on(event: string, listener: (...args: unknown[]) => void) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener);
    return this;
  }

  off(event: string, listener: (...args: unknown[]) => void) {
    this.listeners.get(event)?.delete(listener);
    return this;
  }

  emit(event: string, payload: unknown, ack?: (response: unknown) => void) {
    this.emitted.push({ event, payload });
    const responder = this.responders.get(event);
    if (responder) {
      void Promise.resolve()
        .then(() => responder(payload))
        .then((response) => ack?.(response));
    }
    return this;
  }

  disconnect() {
    if (this.connected) {
      this.connected = false;
      this.fire("disconnect");
    }
    return this;
  }

  connect() {
    if (this.connected) return this;
    this.connected = true;
    this.fire("connect");
    return this;
  }

  fire(event: string, ...args: unknown[]) {
    for (const listener of [...(this.listeners.get(event) ?? [])]) listener(...args);
  }

  last(event: string) {
    return [...this.emitted].reverse().find((entry) => entry.event === event);
  }

  count(event: string) {
    return this.emitted.filter((entry) => entry.event === event).length;
  }
}

const TOKEN = "seat-token-abcdefghijklmnopqrstuvwxyz";
const SPECTATOR_TOKEN = "spectator-token-abcdefghijklmnopqrstuvwxyz";

function human(seat: number, name: string, extra: Partial<PublicSeat> = {}): PublicSeat {
  return {
    seat,
    kind: "human",
    displayName: name,
    isHost: seat === 0,
    ready: true,
    connected: true,
    botLevel: null,
    idle: false,
    clockExpiries: 0,
    ...extra,
  };
}

function bot(seat: number): PublicSeat {
  return {
    seat,
    kind: "bot",
    displayName: `Bot ${seat}`,
    isHost: false,
    ready: true,
    connected: true,
    botLevel: "easy",
    idle: false,
    clockExpiries: 0,
  };
}

function makeRoom(overrides: Partial<PublicRoomState> = {}): PublicRoomState {
  const seats = overrides.seats ?? [human(0, "রহিম")];
  const filled = new Set(seats.map((seat) => seat.seat));
  const emptySeats = [0, 1, 2, 3, 4, 5].filter((seat) => !filled.has(seat));
  return {
    code: "ABC-DEF",
    status: "lobby",
    hostSeat: 0,
    settings: { roundLimit: 10, clockPreset: "standard", allowSpectators: true },
    minPlayers: 2,
    maxPlayers: 6,
    maxSpectators: 4,
    seats,
    emptySeats,
    spectatorCount: 0,
    connectedSpectators: 0,
    game: null,
    version: 2,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_001_000,
    serverNow: 1_700_000_002_000,
    paused: false,
    deadlineAt: null,
    deadlineKind: null,
    diceCommitment: null,
    engineToRoom: null,
    ...overrides,
  };
}

function freshEngine(playerCount = 2): GameState {
  return createGame({ playerCount, roundLimit: 10, seed: "room-test" });
}

function playingRoom(
  engine: GameState,
  seats: PublicSeat[],
  overrides: Partial<PublicRoomState> = {},
): PublicRoomState {
  return makeRoom({
    status: engine.phase === "over" ? "over" : "playing",
    seats,
    game: toClientGameState(engine),
    engineToRoom: seats.map((seat) => seat.seat),
    version: 5,
    diceCommitment: "c".repeat(64),
    deadlineAt: 1_700_000_100_000,
    deadlineKind: "roll",
    ...overrides,
  });
}

function renderUi(ui: React.ReactElement) {
  return render(
    <I18nProvider>
      <Announcer>{ui}</Announcer>
    </I18nProvider>,
  );
}

beforeEach(() => {
  push.mockReset();
  replace.mockReset();
  window.localStorage.clear();
  window.localStorage.setItem(
    PROFILE_STORAGE_KEY,
    JSON.stringify({ name: "রহিম", token: "rickshaw" }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("room helpers", () => {
  it("normalizes, formats and validates room codes", () => {
    expect(normalizeRoomCode("abc-def")).toBe("ABCDEF");
    expect(formatRoomCode("abcdef")).toBe("ABC-DEF");
    expect(roomPath("abcdef")).toBe("/r/ABC-DEF");
    expect(isValidRoomCode("abc-def")).toBe(true);
    expect(isValidRoomCode("ABC-DEI")).toBe(false);
    expect(isValidRoomCode("short")).toBe(false);
  });

  it("saves, loads and clears the per-room session token", () => {
    saveRoomSession("ABC-DEF", { token: TOKEN, role: "player", seat: 2 });
    expect(roomStorageKey("abcdef")).toBe("dmk.room.ABCDEF");
    expect(loadRoomSession("abcdef")).toEqual({ token: TOKEN, role: "player", seat: 2 });
    window.localStorage.setItem("dmk.room.ABCDEF", "{broken");
    expect(loadRoomSession("ABC-DEF")).toBeNull();
    saveRoomSession("ABC-DEF", { token: TOKEN, role: "spectator", seat: null });
    expect(loadRoomSession("ABC-DEF")?.role).toBe("spectator");
    clearRoomSession("ABC-DEF");
    expect(loadRoomSession("ABC-DEF")).toBeNull();
    expect(roomErrorText("ROOM_NOT_FOUND")).toBe("error.ROOM_NOT_FOUND");
    expect(roomErrorText("WHAT")).toBe("error.UNKNOWN");
  });
});

describe("CreateRoomExperience", () => {
  it("creates a room, stores the seat token and routes to the room", async () => {
    const fake = new FakeSocket(true);
    fake.responders.set("room:create", () => ({
      ok: true,
      room: makeRoom(),
      you: { role: "player", seat: 0 },
      seatToken: TOKEN,
    }));
    renderUi(<CreateRoomExperience createSocket={() => fake} />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/r/ABC-DEF"));
    expect(fake.last("room:create")?.payload).toEqual({ displayName: "রহিম" });
    expect(loadRoomSession("ABC-DEF")).toEqual({ token: TOKEN, role: "player", seat: 0 });
  });

  it("shows a friendly error with retry when creation fails", async () => {
    const fake = new FakeSocket(true);
    fake.responders.set("room:create", () => ({ ok: false, code: "RATE_LIMITED" }));
    renderUi(<CreateRoomExperience createSocket={() => fake} />);
    expect(await screen.findByText(/রুম বানানো যায়নি/)).toHaveTextContent(
      "রুম বানানো যায়নি। খুব দ্রুত চেষ্টা করছেন। একটু পরে চেষ্টা করুন।",
    );
    fake.responders.set("room:create", () => ({
      ok: true,
      room: makeRoom(),
      you: { role: "player", seat: 0 },
      seatToken: TOKEN,
    }));
    fireEvent.click(screen.getByRole("button", { name: /আবার চেষ্টা করুন/ }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/r/ABC-DEF"));
  });
});

describe("RoomExperience preview, join and spectator", () => {
  it("previews the room and joins a lobby as a guest without host controls", async () => {
    const fake = new FakeSocket(true);
    fake.responders.set("room:preview", () => ({ ok: true, room: makeRoom() }));
    const joined = makeRoom({ seats: [human(0, "রহিম"), human(1, "নাদিয়া", { ready: false })] });
    fake.responders.set("room:join", () => ({
      ok: true,
      room: joined,
      you: { role: "player", seat: 1 },
      seatToken: TOKEN,
    }));

    renderUi(<RoomExperience code="abc-def" createSocket={() => fake} />);
    expect(await screen.findByTestId("room-join")).toHaveTextContent("ABC-DEF");
    expect(screen.getByText(/রুমে আপনার নাম দেখে যোগ দিন/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "দর্শক হিসেবে দেখুন" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /রুমে যোগ দিন/ }));
    expect(
      await screen.findByRole("heading", { name: "বন্ধুদের জন্য টেবিল সাজান" }),
    ).toBeInTheDocument();
    expect(loadRoomSession("ABC-DEF")).toEqual({ token: TOKEN, role: "player", seat: 1 });
    expect(fake.last("room:join")?.payload).toEqual({ code: "ABCDEF", displayName: "রহিম" });

    expect(screen.getByTestId("lobby-seat-1")).toHaveTextContent("আপনি");
    expect(screen.queryByRole("button", { name: "এই সিটে বট" })).not.toBeInTheDocument();
  });

  it("validates the join name and shows room errors", async () => {
    const fake = new FakeSocket(true);
    fake.responders.set("room:preview", () => ({ ok: true, room: makeRoom() }));
    fake.responders.set("room:join", () => ({ ok: false, code: "ROOM_FULL" }));
    renderUi(<RoomExperience code="ABC-DEF" createSocket={() => fake} />);
    await screen.findByTestId("room-join");
    const input = screen.getByLabelText("খেলার নাম");
    fireEvent.change(input, { target: { value: "র" } });
    fireEvent.click(screen.getByRole("button", { name: /রুমে যোগ দিন/ }));
    expect(screen.getByText("নামটি ২ থেকে ২৪ অক্ষরের মধ্যে লিখুন।")).toBeInTheDocument();
    expect(fake.count("room:join")).toBe(0);

    fireEvent.change(input, { target: { value: "নাদিয়া" } });
    fireEvent.click(screen.getByRole("button", { name: /রুমে যোগ দিন/ }));
    expect(await screen.findByText("রুম ভরে গেছে।")).toBeInTheDocument();
  });

  it("shows an error for bad codes and preview failures with retry", async () => {
    const fake = new FakeSocket(true);
    fake.responders.set("room:preview", () => ({ ok: false, code: "ROOM_NOT_FOUND" }));
    const first = renderUi(<RoomExperience code="ABC-DEI" createSocket={() => fake} />);
    expect(await screen.findByTestId("room-error")).toHaveTextContent("রুম কোডটি ঠিক নেই।");
    first.unmount();

    const second = renderUi(<RoomExperience code="ABC-DEF" createSocket={() => fake} />);
    expect(await screen.findByTestId("room-error")).toHaveTextContent("রুমটি পাওয়া যায়নি");
    fake.responders.set("room:preview", () => ({ ok: true, room: makeRoom() }));
    fireEvent.click(screen.getByRole("button", { name: /আবার চেষ্টা করুন/ }));
    expect(await screen.findByTestId("room-join")).toBeInTheDocument();
    second.unmount();
  });

  it("shows the spectator option for a running room and opens the table read-only", async () => {
    const fake = new FakeSocket(true);
    const engine = freshEngine(2);
    const running = playingRoom(engine, [human(0, "রহিম"), bot(1)]);
    fake.responders.set("room:preview", () => ({ ok: true, room: running }));
    fake.responders.set("room:spectate", () => ({
      ok: true,
      room: running,
      you: { role: "spectator", seat: null },
      spectatorToken: SPECTATOR_TOKEN,
    }));
    renderUi(<RoomExperience code="ABC-DEF" createSocket={() => fake} />);
    const joinCard = await screen.findByTestId("room-join");
    expect(joinCard).toHaveTextContent("এই রুমে খেলা শুরু হয়ে গেছে বা শেষ");
    expect(within(joinCard).queryByRole("button", { name: /রুমে যোগ দিন/ })).not.toBeInTheDocument();
    fireEvent.click(within(joinCard).getByRole("button", { name: /দর্শক হিসেবে দেখুন/ }));
    expect(await screen.findByTestId("game-table")).toBeInTheDocument();
    expect(screen.getByText("আপনি দর্শক হিসেবে দেখছেন।")).toBeInTheDocument();
    expect(loadRoomSession("ABC-DEF")).toEqual({
      token: SPECTATOR_TOKEN,
      role: "spectator",
      seat: null,
    });
    expect(screen.queryByTestId("host-pause")).not.toBeInTheDocument();
  });
});

describe("RoomExperience table, host controls, reconnect and saves", () => {
  function resumedHost(
    engine: GameState,
    seats: PublicSeat[],
    overrides: Partial<PublicRoomState> = {},
  ): {
    fake: FakeSocket;
    state: { room: PublicRoomState; engine: GameState };
  } {
    const fake = new FakeSocket(true);
    const state = { room: playingRoom(engine, seats, overrides), engine };
    saveRoomSession("ABC-DEF", { token: TOKEN, role: "player", seat: 0 });
    fake.responders.set("room:preview", () => ({ ok: true, room: state.room }));
    fake.responders.set("room:join", (payload) => {
      const data = payload as { seatToken?: string };
      if (data.seatToken !== TOKEN) return { ok: false, code: "INVALID_TOKEN" };
      return {
        ok: true,
        room: state.room,
        you: { role: "player", seat: 0 },
        events: [],
        proofs: [],
        version: state.engine.version,
      };
    });
    return { fake, state };
  }

  it("host starts the game, rolls dice with a nonce and sees the feed", async () => {
    const fake = new FakeSocket(true);
    const engine = freshEngine(2);
    const lobby = makeRoom({ seats: [human(0, "রহিম"), bot(1)] });
    const state = { room: lobby, engine };
    const tableSeats = [human(0, "রহিম"), bot(1)];
    saveRoomSession("ABC-DEF", { token: TOKEN, role: "player", seat: 0 });
    fake.responders.set("room:preview", () => ({ ok: true, room: state.room }));
    fake.responders.set("room:join", () => ({
      ok: true,
      room: state.room,
      you: { role: "player", seat: 0 },
      events: [],
      proofs: [],
      version: 0,
    }));
    fake.responders.set("room:addBot", () => {
      state.room = makeRoom({ seats: [...lobby.seats, bot(2)] });
      return { ok: true, room: state.room, seat: 2 };
    });
    fake.responders.set("room:start", () => {
      state.room = playingRoom(state.engine, tableSeats, { version: 3 });
      return {
        ok: true,
        room: state.room,
        events: [],
        proofs: [],
        version: state.engine.version,
      };
    });
    fake.responders.set("game:command", (payload) => {
      const data = payload as { seq: number; command: GameCommand; nonce?: string };
      const result = applyCommand(state.engine, { ...data.command, seat: 0 } as GameCommand, {
        dice: [2, 3],
        cardDice: [1, 1],
      });
      if (!result.ok) return { ok: false, code: result.code, seq: data.seq, snapshot: state.room };
      state.engine = result.state;
      state.room = playingRoom(state.engine, state.room.seats, { version: 6 });
      return {
        ok: true,
        seq: data.seq,
        version: state.engine.version,
        room: state.room,
        events: result.events,
        proofs: [],
      };
    });

    renderUi(<RoomExperience code="ABC-DEF" createSocket={() => fake} />);
    const startButton = await screen.findByRole("button", { name: /খেলা শুরু করুন/ });
    await waitFor(() => expect(startButton).toBeEnabled());

    fireEvent.click(screen.getAllByRole("button", { name: "এই সিটে বট" })[0]!);
    await waitFor(() => expect(fake.last("room:addBot")).toBeDefined());
    expect(fake.last("room:addBot")?.payload).toMatchObject({
      code: "ABCDEF",
      seatToken: TOKEN,
      botLevel: "easy",
      seat: 2,
    });
    expect(await screen.findByText("Bot 2")).toBeInTheDocument();

    fireEvent.click(startButton);
    expect(await screen.findByTestId("game-table")).toBeInTheDocument();
    expect(fake.last("room:start")?.payload).toEqual({ code: "ABCDEF", seatToken: TOKEN });

    fireEvent.click(screen.getByRole("button", { name: /ছক্কা ঘোরান/ }));
    await waitFor(() => expect(fake.last("game:command")).toBeDefined());
    const commandPayload = fake.last("game:command")?.payload as {
      seq: number;
      command: { type: string };
      nonce?: string;
    };
    expect(commandPayload.seq).toBe(1);
    expect(commandPayload.command.type).toBe("ROLL");
    expect(commandPayload.nonce).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    await waitFor(() => expect(screen.getByTestId("event-feed")).toHaveTextContent(/ছক্কা ঘুরিয়ে/));
  });

  it("pauses and resumes as host and offers replace-bot for an idle human", async () => {
    const engine = freshEngine(2);
    const seats = [human(0, "রহিম"), human(1, "করিম", { idle: true, connected: false })];
    const { fake, state } = resumedHost(engine, seats);
    fake.responders.set("room:pause", () => {
      state.room = { ...state.room, paused: true, deadlineAt: null };
      return { ok: true, room: state.room };
    });
    fake.responders.set("room:resume", () => {
      state.room = { ...state.room, paused: false, deadlineAt: 1_700_000_200_000 };
      return { ok: true, room: state.room };
    });
    fake.responders.set("room:replaceBot", () => ({
      ok: true,
      room: state.room,
      version: state.engine.version,
      events: [],
      proofs: [],
    }));

    renderUi(<RoomExperience code="ABC-DEF" createSocket={() => fake} />);
    expect(await screen.findByTestId("game-table")).toBeInTheDocument();
    expect(screen.getByTestId("host-controls")).toHaveTextContent("করিম-কে বট দিয়ে চালান");

    fireEvent.click(screen.getByTestId("host-pause"));
    expect(await screen.findByTestId("host-resume")).toBeInTheDocument();
    expect(screen.getByTestId("action-dock")).toHaveTextContent("খেলা থামানো আছে");
    expect(fake.last("room:pause")?.payload).toEqual({ code: "ABCDEF", seatToken: TOKEN });

    fireEvent.click(screen.getByTestId("host-resume"));
    await waitFor(() => expect(fake.count("room:resume")).toBe(1));
    await waitFor(() => expect(screen.queryByTestId("host-resume")).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /করিম-কে বট দিয়ে চালান/ }));
    await waitFor(() => expect(fake.last("room:replaceBot")).toBeDefined());
    expect(fake.last("room:replaceBot")?.payload).toEqual({
      code: "ABCDEF",
      seatToken: TOKEN,
      seat: 1,
    });
  });

  it("hides host controls from a non-host player", async () => {
    const engine = freshEngine(2);
    const seats = [human(0, "রহিম"), human(1, "নাদিয়া", { idle: true })];
    const fake = new FakeSocket(true);
    const room = playingRoom(engine, seats);
    saveRoomSession("ABC-DEF", { token: TOKEN, role: "player", seat: 1 });
    fake.responders.set("room:preview", () => ({ ok: true, room }));
    fake.responders.set("room:join", () => ({
      ok: true,
      room,
      you: { role: "player", seat: 1 },
      events: [],
      proofs: [],
      version: engine.version,
    }));
    renderUi(<RoomExperience code="ABC-DEF" createSocket={() => fake} />);
    expect(await screen.findByTestId("game-table")).toBeInTheDocument();
    expect(screen.queryByTestId("host-pause")).not.toBeInTheDocument();
    expect(screen.queryByTestId("host-controls")).not.toBeInTheDocument();
  });

  it("resumes from the stored token, shows reconnect state and rejoins on reconnect", async () => {
    const engine = freshEngine(2);
    const seats = [human(0, "রহিম"), bot(1)];
    const { fake, state } = resumedHost(engine, seats);
    fake.responders.set("room:join", (payload) => {
      const data = payload as { seatToken?: string };
      if (data.seatToken !== TOKEN) return { ok: false, code: "INVALID_TOKEN" };
      return {
        ok: true,
        room: state.room,
        you: { role: "player", seat: 0 },
        events: [],
        proofs: [],
        version: state.engine.version,
      };
    });
    renderUi(<RoomExperience code="ABC-DEF" createSocket={() => fake} />);
    expect(await screen.findByTestId("game-table")).toBeInTheDocument();
    expect(fake.last("room:join")?.payload).toEqual({ code: "ABCDEF", seatToken: TOKEN });
    expect(screen.queryByTestId("reconnect-banner")).not.toBeInTheDocument();

    fake.connected = false;
    fake.fire("disconnect");
    expect(await screen.findByTestId("reconnect-banner")).toBeInTheDocument();
    const joinsBefore = fake.count("room:join");
    fake.connect();
    await waitFor(() => expect(fake.count("room:join")).toBe(joinsBefore + 1));
    expect(fake.last("room:join")?.payload).toEqual({ code: "ABCDEF", seatToken: TOKEN });
    await waitFor(() => expect(screen.queryByTestId("reconnect-banner")).not.toBeInTheDocument());
    expect(screen.getByTestId("game-table")).toBeInTheDocument();
  });

  it("handles replaced and closed room events", async () => {
    const engine = freshEngine(2);
    const seats = [human(0, "রহিম"), bot(1)];
    const { fake } = resumedHost(engine, seats);
    const view = renderUi(<RoomExperience code="ABC-DEF" createSocket={() => fake} />);
    expect(await screen.findByTestId("game-table")).toBeInTheDocument();

    fake.fire("room:replaced", { code: "ABC-DEF" });
    expect(await screen.findByTestId("room-replaced")).toHaveTextContent(
      "অন্য উইন্ডোতে খেলা খোলা হয়েছে",
    );
    expect(loadRoomSession("ABC-DEF")?.token).toBe(TOKEN);
    fireEvent.click(screen.getByRole("button", { name: /এখানে আবার ঢুকুন/ }));
    expect(await screen.findByTestId("game-table")).toBeInTheDocument();

    fake.fire("room:closed", { code: "ABC-DEF", reason: "idle" });
    expect(await screen.findByTestId("room-closed")).toHaveTextContent("রুম বন্ধ হয়ে গেছে");
    expect(screen.getByTestId("room-closed")).toHaveTextContent("দীর্ঘ সময় কেউ না থাকায়");
    expect(loadRoomSession("ABC-DEF")).toBeNull();
    expect(view.container).toBeInTheDocument();
  });

  it("shows the rematch button to the host after game over and starts a new game", async () => {
    const engine = freshEngine(2);
    const overEngine: GameState = {
      ...engine,
      phase: "over",
      winner: 0,
      endReason: "net-worth",
    };
    const seats = [human(0, "রহিম"), bot(1)];
    const { fake, state } = resumedHost(overEngine, seats, {
      status: "over",
      deadlineKind: null,
      deadlineAt: null,
    });
    const nextEngine = freshEngine(2);
    fake.responders.set("room:rematch", () => {
      state.engine = nextEngine;
      state.room = playingRoom(nextEngine, seats, { version: 8 });
      return {
        ok: true,
        room: state.room,
        version: nextEngine.version,
        events: [],
        proofs: [],
      };
    });
    renderUi(<RoomExperience code="ABC-DEF" createSocket={() => fake} />);
    expect(await screen.findByTestId("game-table")).toBeInTheDocument();
    const rematch = screen.getByRole("button", { name: /আবার খেলুন/ });
    fireEvent.click(rematch);
    await waitFor(() => expect(fake.last("room:rematch")).toBeDefined());
    expect(await screen.findByRole("button", { name: /ছক্কা ঘোরান/ })).toBeInTheDocument();
  });

  it("shows the saved-result toast for a logged-in player when accounts are on", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_ACCOUNTS", "true");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              account: { id: "a1", userId: "rahim_07", displayName: "রহিম", createdAt: 1 },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
      ),
    );
    const engine = freshEngine(2);
    const overEngine: GameState = { ...engine, phase: "over", winner: 0, endReason: "net-worth" };
    const seats = [human(0, "রহিম"), bot(1)];
    const { fake } = resumedHost(overEngine, seats, {
      status: "over",
      deadlineKind: null,
      deadlineAt: null,
    });
    renderUi(<RoomExperience code="ABC-DEF" createSocket={() => fake} />);
    expect(await screen.findByTestId("game-table")).toBeInTheDocument();
    const toast = await screen.findByTestId("saved-toast");
    expect(toast).toHaveTextContent("ফলাফল সেভ হয়েছে!");
    expect(within(toast).getByRole("link", { name: "আমার খেলা" })).toHaveAttribute(
      "href",
      "/me/matches",
    );
    fireEvent.click(within(toast).getByRole("button", { name: "বন্ধ করুন" }));
    expect(screen.queryByTestId("saved-toast")).not.toBeInTheDocument();
  });
});
