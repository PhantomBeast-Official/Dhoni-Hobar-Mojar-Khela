import { normalizeRoomCode } from "./codes";

export interface StoredRoomSession {
  token: string;
  role: "player" | "spectator";
  seat: number | null;
}

export function roomStorageKey(code: string): string {
  return `dmk.room.${normalizeRoomCode(code)}`;
}

export function loadRoomSession(code: string): StoredRoomSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(roomStorageKey(code));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRoomSession>;
    if (typeof parsed.token !== "string" || parsed.token.length < 20) return null;
    const role = parsed.role === "spectator" ? "spectator" : "player";
    const seat = typeof parsed.seat === "number" ? parsed.seat : null;
    return { token: parsed.token, role, seat };
  } catch {
    return null;
  }
}

export function saveRoomSession(code: string, session: StoredRoomSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(roomStorageKey(code), JSON.stringify(session));
  } catch {
    // Storage may be blocked; the live socket still works for this tab.
  }
}

export function clearRoomSession(code: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(roomStorageKey(code));
  } catch {
    // Ignore storage errors.
  }
}
