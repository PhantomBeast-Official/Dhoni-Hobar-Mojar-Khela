import { LIMITS } from "@dmk/config";

/** Uppercase, remove spaces and hyphens. Matches the server room-code rules. */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidRoomCode(input: string): boolean {
  const normalized = normalizeRoomCode(input);
  return (
    normalized.length === LIMITS.roomCodeLength &&
    [...normalized].every((char) => LIMITS.roomCodeAlphabet.includes(char))
  );
}

/** Display form: `ABC-DEF`. */
export function formatRoomCode(input: string): string {
  const normalized = normalizeRoomCode(input);
  return `${normalized.slice(0, 3)}-${normalized.slice(3)}`;
}

export function roomPath(input: string): string {
  return `/r/${formatRoomCode(input)}`;
}
