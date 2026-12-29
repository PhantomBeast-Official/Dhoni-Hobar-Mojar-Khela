import { z } from "zod";
import { displayNameSchema } from "./auth";

export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 6;

/** Uppercase, remove spaces and hyphens. Used for lookups and storage. */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidRoomCode(input: string): boolean {
  const normalized = normalizeRoomCode(input);
  return (
    normalized.length === ROOM_CODE_LENGTH &&
    [...normalized].every((char) => ROOM_CODE_ALPHABET.includes(char))
  );
}

/** Display form: `ABC-DEF`. */
export function formatRoomCode(input: string): string {
  const normalized = normalizeRoomCode(input);
  return `${normalized.slice(0, 3)}-${normalized.slice(3)}`;
}

/** Accepts `abc-def`, `ABCDEF` or mixed case. Rejects unknown characters. */
export const roomCodeSchema = z
  .string()
  .trim()
  .min(6, "room_code_format")
  .max(8, "room_code_format")
  .regex(/^[A-Za-z0-9\-\s]+$/, "room_code_format")
  .refine(isValidRoomCode, "room_code_format")
  .transform(normalizeRoomCode);

export const botLevelSchema = z.enum(["easy", "balanced"]);
export const clockPresetSchema = z.enum(["standard", "relaxed", "off"]);

export const roundLimitSchema = z.number().int().min(1).max(50).nullable();

const seatIndexSchema = z.number().int().min(0).max(5);
const tokenSchema = z.string().min(20).max(200);

export const roomSettingsPatchSchema = z
  .strictObject({
    roundLimit: roundLimitSchema.optional(),
    clockPreset: clockPresetSchema.optional(),
    allowSpectators: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "settings_empty");

export const createRoomEventSchema = z.strictObject({
  displayName: displayNameSchema,
  settings: roomSettingsPatchSchema.optional(),
});

export const previewRoomEventSchema = z.strictObject({
  code: roomCodeSchema,
});

export const joinRoomEventSchema = z
  .strictObject({
    code: roomCodeSchema,
    displayName: displayNameSchema.optional(),
    seatToken: tokenSchema.optional(),
    seat: seatIndexSchema.optional(),
  })
  .refine((value) => value.seatToken !== undefined || value.displayName !== undefined, {
    message: "display_name_required",
    path: ["displayName"],
  });

export const spectateRoomEventSchema = z.strictObject({
  code: roomCodeSchema,
  displayName: displayNameSchema.optional(),
  spectatorToken: tokenSchema.optional(),
});

export const readyEventSchema = z.strictObject({
  code: roomCodeSchema,
  seatToken: tokenSchema,
  ready: z.boolean(),
});

export const updateSettingsEventSchema = z.strictObject({
  code: roomCodeSchema,
  seatToken: tokenSchema,
  settings: roomSettingsPatchSchema,
});

export const addBotEventSchema = z.strictObject({
  code: roomCodeSchema,
  seatToken: tokenSchema,
  botLevel: botLevelSchema,
  seat: seatIndexSchema.optional(),
});

export const removeBotEventSchema = z.strictObject({
  code: roomCodeSchema,
  seatToken: tokenSchema,
  seat: seatIndexSchema,
});

export const changeSeatEventSchema = z
  .strictObject({
    code: roomCodeSchema,
    seatToken: tokenSchema,
    fromSeat: seatIndexSchema,
    toSeat: seatIndexSchema,
  })
  .refine((value) => value.fromSeat !== value.toSeat, {
    message: "same_seat",
    path: ["toSeat"],
  });

export const startRoomEventSchema = z.strictObject({
  code: roomCodeSchema,
  seatToken: tokenSchema,
});

export const leaveRoomEventSchema = z.strictObject({
  code: roomCodeSchema,
  token: tokenSchema,
});

export type CreateRoomEvent = z.infer<typeof createRoomEventSchema>;
export type PreviewRoomEvent = z.infer<typeof previewRoomEventSchema>;
export type JoinRoomEvent = z.infer<typeof joinRoomEventSchema>;
export type SpectateRoomEvent = z.infer<typeof spectateRoomEventSchema>;
export type ReadyEvent = z.infer<typeof readyEventSchema>;
export type UpdateSettingsEvent = z.infer<typeof updateSettingsEventSchema>;
export type AddBotEvent = z.infer<typeof addBotEventSchema>;
export type RemoveBotEvent = z.infer<typeof removeBotEventSchema>;
export type ChangeSeatEvent = z.infer<typeof changeSeatEventSchema>;
export type StartRoomEvent = z.infer<typeof startRoomEventSchema>;
export type LeaveRoomEvent = z.infer<typeof leaveRoomEventSchema>;
export type RoomSettingsPatch = z.infer<typeof roomSettingsPatchSchema>;
export type BotLevel = z.infer<typeof botLevelSchema>;
export type ClockPresetName = z.infer<typeof clockPresetSchema>;
