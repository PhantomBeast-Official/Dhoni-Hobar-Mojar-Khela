/** User ID, password, display name and recovery-code rules. */

export const USER_ID_PATTERN = /^[a-z][a-z0-9_]{3,19}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 24;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const RECOVERY_CODE_LENGTH = 12;

export const RESERVED_USER_IDS = new Set([
  "admin",
  "administrator",
  "support",
  "system",
  "root",
  "guest",
  "dmk",
  "official",
  "moderator",
]);

export const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "password1234",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "qwertyuiop",
  "iloveyou",
  "admin123",
  "letmein1",
  "welcome1",
  "bangladesh",
  "bangladesh1",
  "dhaka1234",
  "abc12345",
  "11111111",
  "00000000",
  "monopoly",
  "asdfghjk",
  "zxcvbnm1",
]);

export interface PolicyResult {
  ok: boolean;
  errors: string[];
}

export function validateUserId(value: string): PolicyResult {
  if (typeof value !== "string" || !USER_ID_PATTERN.test(value)) {
    return { ok: false, errors: ["user_id_format"] };
  }
  if (RESERVED_USER_IDS.has(value)) return { ok: false, errors: ["user_id_reserved"] };
  return { ok: true, errors: [] };
}

export function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function validateDisplayName(value: string): PolicyResult {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (trimmed.length < DISPLAY_NAME_MIN || trimmed.length > DISPLAY_NAME_MAX) {
    return { ok: false, errors: ["display_name_length"] };
  }
  if (hasControlChars(trimmed)) {
    return { ok: false, errors: ["display_name_chars"] };
  }
  return { ok: true, errors: [] };
}

export function validatePassword(
  password: string,
  userId?: string,
  displayName?: string,
): PolicyResult {
  const errors: string[] = [];
  if (
    typeof password !== "string" ||
    password.length < PASSWORD_MIN ||
    password.length > PASSWORD_MAX
  ) {
    errors.push("password_length");
    return { ok: false, errors };
  }
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) errors.push("password_common");
  if (/^(.)\1+$/.test(password)) errors.push("password_repeated");
  if (userId && lower === userId.toLowerCase()) errors.push("password_personal");
  if (displayName && lower === displayName.trim().toLowerCase()) errors.push("password_personal");
  if (!/\p{L}|\p{N}/u.test(password)) errors.push("password_chars");
  return { ok: errors.length === 0, errors };
}

export const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRecoveryCode(randomBytes: (size: number) => Uint8Array): string {
  const bytes = randomBytes(RECOVERY_CODE_LENGTH);
  let raw = "";
  for (let i = 0; i < RECOVERY_CODE_LENGTH; i += 1) {
    raw += RECOVERY_ALPHABET[(bytes[i] ?? 0) % RECOVERY_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function validateRecoveryCode(code: string): boolean {
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length !== RECOVERY_CODE_LENGTH) return false;
  return [...normalized].every((char) => RECOVERY_ALPHABET.includes(char));
}
