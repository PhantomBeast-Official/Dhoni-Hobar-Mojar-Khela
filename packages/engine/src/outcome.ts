import type { EngineErrorCode } from "./types";

export type Outcome =
  { ok: true } | { ok: false; code: EngineErrorCode; details?: Record<string, unknown> };

export const OK: Outcome = { ok: true };

export function fail(code: EngineErrorCode, details?: Record<string, unknown>): Outcome {
  return details ? { ok: false, code, details } : { ok: false, code };
}
