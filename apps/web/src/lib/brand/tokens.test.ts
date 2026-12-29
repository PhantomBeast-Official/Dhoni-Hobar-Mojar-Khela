import { describe, expect, it } from "vitest";
import {
  BRAND_RED_MIN,
  COLORS,
  PROPERTY_GROUP_COLORS,
  REQUIRED_TEXT_PAIRS,
  contrastRatio,
} from "./tokens";

describe("Deshi Rong tokens", () => {
  it("keeps every normal-text pair at 4.5:1 or higher", () => {
    for (const pair of REQUIRED_TEXT_PAIRS) {
      const ratio = contrastRatio(COLORS[pair.foreground], COLORS[pair.background]);
      expect(ratio, `${pair.label} (${ratio.toFixed(2)}:1)`).toBeGreaterThanOrEqual(pair.min);
    }
  });

  it("keeps brand red for large shapes only on mint", () => {
    const ratio = contrastRatio(COLORS.brandRed, COLORS.bg);
    expect(ratio).toBeGreaterThanOrEqual(BRAND_RED_MIN);
    expect(ratio).toBeLessThan(4.5);
  });

  it("has eight distinct property groups", () => {
    expect(Object.keys(PROPERTY_GROUP_COLORS)).toHaveLength(8);
    expect(new Set(Object.values(PROPERTY_GROUP_COLORS)).size).toBe(8);
  });

  it("parses short and long hex and keeps black/white extremes", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#fff", "#fff")).toBeCloseTo(1, 5);
    expect(contrastRatio(COLORS.ink, COLORS.ink)).toBeCloseTo(1, 5);
  });
});
