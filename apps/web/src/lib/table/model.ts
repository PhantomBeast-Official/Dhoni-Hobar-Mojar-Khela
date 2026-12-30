import {
  toClientGameState,
  type ClientGameState,
  type GameCommand,
  type GameState,
  type Phase,
} from "@dmk/engine";
import type { PublicRoomState, YouInfo } from "@dmk/rooms";
import type { TokenId } from "@/components/ui/TokenBadge";
import { tokenForSeat } from "./seatTokens";

/** Client command: the engine command without the engine seat field. */
export type TableCommand = GameCommand extends infer C
  ? C extends { seat: number }
    ? Omit<C, "seat">
    : never
  : never;

export interface TablePlayer {
  seat: number;
  name: string;
  tokenId: TokenId;
  isBot: boolean;
  botLevel: string | null;
  isHost: boolean;
  connected: boolean;
  roomSeat: number | null;
  idle?: boolean;
  clockExpiries?: number;
}

export interface TableModel {
  game: ClientGameState;
  players: TablePlayer[];
  youSeat: number | null;
  isHost: boolean;
  youRole: "player" | "spectator";
  roomCode: string | null;
  paused: boolean;
  deadlineAt: number | null;
  deadlineKind: Phase | null;
  serverNow: number | null;
  diceCommitment: string | null;
}

export interface LocalPlayerInput {
  seat: number;
  name: string;
  tokenId?: TokenId;
  isBot?: boolean;
  botLevel?: string | null;
  isHost?: boolean;
}

function toClient(game: GameState | ClientGameState): ClientGameState {
  return "chanceDeck" in game ? toClientGameState(game) : game;
}

export function buildLocalTableModel(
  game: GameState | ClientGameState,
  inputs: LocalPlayerInput[],
  options: { youSeat: number | null; isHost?: boolean },
): TableModel {
  const client = toClient(game);
  const bySeat = new Map(inputs.map((input) => [input.seat, input]));
  const players: TablePlayer[] = client.players.map((player) => {
    const input = bySeat.get(player.seat);
    return {
      seat: player.seat,
      name: input?.name ?? `প্লেয়ার ${player.seat + 1}`,
      tokenId: input?.tokenId ?? tokenForSeat(player.seat),
      isBot: input?.isBot ?? false,
      botLevel: input?.botLevel ?? null,
      isHost: input?.isHost ?? player.seat === 0,
      connected: true,
      roomSeat: null,
    };
  });
  return {
    game: client,
    players,
    youSeat: options.youSeat,
    isHost: options.isHost ?? options.youSeat === 0,
    youRole: options.youSeat === null ? "spectator" : "player",
    roomCode: null,
    paused: false,
    deadlineAt: null,
    deadlineKind: null,
    serverNow: null,
    diceCommitment: null,
  };
}

/** Map server public room state (engine seats -> room seats) to one table model. */
export function buildOnlineTableModel(
  room: PublicRoomState,
  you: Pick<YouInfo, "role" | "seat">,
): TableModel | null {
  if (!room.game) return null;
  const map = room.engineToRoom ?? room.game.players.map((player) => player.seat);
  const yourRoomSeat = you.role === "player" ? you.seat : null;
  const youSeat = yourRoomSeat !== null ? (map.indexOf(yourRoomSeat) ?? -1) : -1;
  const players: TablePlayer[] = room.game.players.map((player) => {
    const roomSeat = map[player.seat] ?? player.seat;
    const seat = room.seats.find((entry) => entry.seat === roomSeat);
    return {
      seat: player.seat,
      name: seat?.displayName ?? `প্লেয়ার ${player.seat + 1}`,
      tokenId: tokenForSeat(roomSeat),
      isBot: seat?.kind === "bot",
      botLevel: seat?.botLevel ?? null,
      isHost: seat?.isHost ?? false,
      connected: seat?.connected ?? false,
      roomSeat,
      idle: seat?.idle ?? false,
      clockExpiries: seat?.clockExpiries ?? 0,
    };
  });
  return {
    game: room.game,
    players,
    youSeat: youSeat >= 0 ? youSeat : null,
    isHost: yourRoomSeat !== null && yourRoomSeat === room.hostSeat,
    youRole: you.role,
    roomCode: room.code,
    paused: room.paused,
    deadlineAt: room.deadlineAt,
    deadlineKind: room.deadlineKind,
    serverNow: room.serverNow,
    diceCommitment: room.diceCommitment,
  };
}

export function playerAt(model: TableModel, seat: number): TablePlayer | null {
  return model.players.find((player) => player.seat === seat) ?? null;
}

export function playerName(model: TableModel, seat: number): string {
  return playerAt(model, seat)?.name ?? `প্লেয়ার ${seat + 1}`;
}

export function activePlayer(model: TableModel): TablePlayer | null {
  return playerAt(model, model.game.activeSeat);
}

export function isPlayersTurn(model: TableModel): boolean {
  return (
    model.youRole === "player" &&
    model.youSeat !== null &&
    model.youSeat === model.game.activeSeat &&
    model.game.phase !== "over"
  );
}
