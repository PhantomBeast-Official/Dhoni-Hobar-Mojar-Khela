import type { MessageKey } from "@/lib/i18n";
import { AccountApiError } from "./client";

const GENERAL_CODES: Record<string, MessageKey> = {
  INVALID_CREDENTIALS: "error.account.invalidCredentials",
  USER_ID_TAKEN: "error.account.userIdTaken",
  INVALID_RECOVERY: "error.account.invalidRecovery",
  RATE_LIMITED: "error.account.rateLimited",
  UNAUTHENTICATED: "error.account.unauthenticated",
  FEATURE_DISABLED: "error.account.featureDisabled",
  NOT_FOUND: "error.account.notFound",
  NETWORK: "error.account.network",
};

const FIELD_CODES: Record<string, MessageKey> = {
  user_id_format: "error.account.userIdFormat",
  user_id_reserved: "error.account.userIdReserved",
  password_length: "error.account.passwordLength",
  password_common: "error.account.passwordCommon",
  password_repeated: "error.account.passwordRepeated",
  password_personal: "error.account.passwordPersonal",
  password_chars: "error.account.passwordChars",
  display_name_length: "error.account.displayNameLength",
  display_name_chars: "error.account.displayNameChars",
  recovery_code_length: "error.account.recoveryCodeLength",
};

/** Friendly text for a server field-constraint code such as `password_length`. */
export function fieldIssueText(code: string | undefined): MessageKey {
  if (!code) return "error.account.generic";
  return FIELD_CODES[code] ?? "error.account.generic";
}

/** Friendly text for a thrown account API error. */
export function accountErrorText(error: unknown): MessageKey {
  if (error instanceof AccountApiError) {
    if (error.code === "VALIDATION" && error.fields) {
      const first = Object.values(error.fields)[0];
      if (first && FIELD_CODES[first]) return FIELD_CODES[first]!;
      if (first) return "error.account.generic";
    }
    return GENERAL_CODES[error.code] ?? "error.account.generic";
  }
  return "error.account.generic";
}

export function accountErrorCode(error: unknown): string {
  return error instanceof AccountApiError ? error.code : "UNKNOWN";
}
