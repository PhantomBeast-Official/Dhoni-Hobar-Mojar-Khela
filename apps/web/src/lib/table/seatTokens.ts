import { TOKENS, type TokenId } from "@/components/ui/TokenBadge";

/** Stable token per room/player seat. Seat 0 is rickshaw, seat 1 boat, and so on. */
export function tokenForSeat(seat: number): TokenId {
  const index = ((seat % TOKENS.length) + TOKENS.length) % TOKENS.length;
  return TOKENS[index]!.id;
}
