import { describe, expect, it } from "vitest";
import {
  CLOCK_PRESETS,
  DEFAULT_FEATURE_FLAGS,
  GUEST_MATCHES_PER_IP,
  resolveFeatureFlags,
} from "./index";

describe("feature flags", () => {
  it("keeps accounts, history and guest limit off by default", () => {
    expect(resolveFeatureFlags({})).toEqual(DEFAULT_FEATURE_FLAGS);
    expect(DEFAULT_FEATURE_FLAGS).toEqual({
      accounts: false,
      matchHistory: false,
      guestIpLimit: false,
    });
    expect(GUEST_MATCHES_PER_IP).toBe(2);
  });

  it("needs accounts before match history can turn on", () => {
    expect(resolveFeatureFlags({ ENABLE_MATCH_HISTORY: "true" }).matchHistory).toBe(false);
    expect(
      resolveFeatureFlags({ ENABLE_ACCOUNTS: "true", ENABLE_MATCH_HISTORY: "true" }).matchHistory,
    ).toBe(true);
  });

  it("has standard and relaxed clocks, and off has none", () => {
    expect(CLOCK_PRESETS.standard?.auction).toBe(15000);
    expect(CLOCK_PRESETS.relaxed?.auction).toBe(30000);
    expect(CLOCK_PRESETS.off).toBeNull();
  });
});
