import { z } from "zod";
import { roomCodeSchema } from "./room";

const seatTokenSchema = z.string().min(20).max(200);
const versionSchema = z.number().int().min(0);
const tileSchema = z.number().int().min(0).max(39);
const cashSchema = z.number().int().min(0).max(1_000_000_000);
const titlesSchema = z.array(tileSchema).max(28);
const seatIndexSchema = z.number().int().min(0).max(5);

/** Client nonce for verifiable dice. Letters, digits, `_` and `-` only. */
export const nonceSchema = z
  .string()
  .min(1, "nonce_format")
  .max(64, "nonce_format")
  .regex(/^[A-Za-z0-9_-]+$/, "nonce_format");

const tradeSideFields = {
  giveTitles: titlesSchema,
  giveCash: cashSchema,
  takeTitles: titlesSchema,
  takeCash: cashSchema,
};

export const gameCommandInputSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("ROLL"), expectedVersion: versionSchema }),
  z.strictObject({ type: z.literal("PAY_BAIL"), expectedVersion: versionSchema }),
  z.strictObject({ type: z.literal("USE_JAIL_CARD"), expectedVersion: versionSchema }),
  z.strictObject({ type: z.literal("BUY"), expectedVersion: versionSchema }),
  z.strictObject({ type: z.literal("DECLINE_BUY"), expectedVersion: versionSchema }),
  z.strictObject({
    type: z.literal("BID"),
    expectedVersion: versionSchema,
    amount: z.number().int().min(0).max(1_000_000_000),
  }),
  z.strictObject({ type: z.literal("PASS_BID"), expectedVersion: versionSchema }),
  z.strictObject({
    type: z.literal("BUILD"),
    expectedVersion: versionSchema,
    tile: tileSchema,
  }),
  z.strictObject({
    type: z.literal("SELL_BUILDING"),
    expectedVersion: versionSchema,
    tile: tileSchema,
  }),
  z.strictObject({
    type: z.literal("MORTGAGE"),
    expectedVersion: versionSchema,
    tile: tileSchema,
  }),
  z.strictObject({
    type: z.literal("REDEEM"),
    expectedVersion: versionSchema,
    tile: tileSchema,
  }),
  z.strictObject({
    type: z.literal("PROPOSE_TRADE"),
    expectedVersion: versionSchema,
    to: seatIndexSchema,
    ...tradeSideFields,
  }),
  z.strictObject({ type: z.literal("ACCEPT_TRADE"), expectedVersion: versionSchema }),
  z.strictObject({ type: z.literal("REJECT_TRADE"), expectedVersion: versionSchema }),
  z.strictObject({
    type: z.literal("COUNTER_TRADE"),
    expectedVersion: versionSchema,
    ...tradeSideFields,
  }),
  z.strictObject({ type: z.literal("CANCEL_TRADE"), expectedVersion: versionSchema }),
  z.strictObject({ type: z.literal("END_TURN"), expectedVersion: versionSchema }),
  z.strictObject({ type: z.literal("DECLARE_BANKRUPTCY"), expectedVersion: versionSchema }),
]);

export const gameCommandEventSchema = z.strictObject({
  code: roomCodeSchema,
  seatToken: seatTokenSchema,
  seq: z.number().int().min(1).max(1_000_000_000),
  nonce: nonceSchema.optional(),
  command: gameCommandInputSchema,
});

export const pauseRoomEventSchema = z.strictObject({
  code: roomCodeSchema,
  seatToken: seatTokenSchema,
});

export const resumeRoomEventSchema = z.strictObject({
  code: roomCodeSchema,
  seatToken: seatTokenSchema,
});

export const replaceBotEventSchema = z.strictObject({
  code: roomCodeSchema,
  seatToken: seatTokenSchema,
  seat: seatIndexSchema,
});

export const rematchRoomEventSchema = z.strictObject({
  code: roomCodeSchema,
  seatToken: seatTokenSchema,
});

export type GameCommandInput = z.infer<typeof gameCommandInputSchema>;
export type GameCommandEvent = z.infer<typeof gameCommandEventSchema>;
