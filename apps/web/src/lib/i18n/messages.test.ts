import { describe, expect, it } from "vitest";
import { bn } from "./messages/bn";
import { en } from "./messages/en";

describe("message dictionaries", () => {
  it("has the same keys in Bangla and English", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(bn).sort());
  });

  it("has no empty strings and no banned brand wording", () => {
    for (const dictionary of [bn, en]) {
      for (const value of Object.values(dictionary)) {
        expect(value.trim().length).toBeGreaterThan(0);
        expect(value.toLowerCase()).not.toContain("monopoly");
      }
    }
  });

  it("keeps the game name and tagline", () => {
    expect(bn["app.name"]).toBe("ধনী হবার মজার খেলা");
    expect(bn["app.tagline"]).toBe("মজার খেলা, সিরিয়াস লেনদেন।");
  });
});
