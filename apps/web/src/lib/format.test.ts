import { describe, expect, it } from "vitest";
import { formatMoney, formatNumber, formatSeconds, toBanglaDigits } from "./format";

describe("format helpers", () => {
  it("formats money with one digit system per call", () => {
    expect(formatMoney(1500, "bn")).toBe("৳১,৫০০");
    expect(formatMoney(1500, "en")).toBe("৳1,500");
    expect(formatMoney(12450, "bn")).toBe("৳১২,৪৫০");
    expect(formatMoney(0, "bn")).toBe("৳০");
    expect(formatMoney(40, "en")).toBe("৳40");
  });

  it("handles negative and non-finite amounts safely", () => {
    expect(formatMoney(-250, "bn")).toBe("-৳২৫০");
    expect(formatMoney(Number.NaN, "en")).toBe("৳0");
  });

  it("formats numbers and seconds", () => {
    expect(formatNumber(12450, "bn")).toBe("১২,৪৫০");
    expect(formatSeconds(7.2, "bn")).toBe("৮ সে.");
    expect(formatSeconds(7.2, "en")).toBe("8s");
    expect(toBanglaDigits("ABC-123")).toBe("ABC-১২৩");
  });
});
