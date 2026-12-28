import { describe, expect, it } from "vitest";
import {
  battleFormats,
  DEFAULT_BATTLE_FORMAT,
  isBattleFormat,
  resolveBattleFormat,
} from "./battleFormat";

describe("battle format", () => {
  it("accepts the supported battle formats", () => {
    expect(isBattleFormat("singles")).toBe(true);
    expect(isBattleFormat("doubles")).toBe(true);
    expect(isBattleFormat("triples")).toBe(false);
  });

  it("accepts and preserves every supported format", () => {
    for (const format of battleFormats) {
      expect(isBattleFormat(format)).toBe(true);
      expect(resolveBattleFormat(format)).toBe(format);
    }
  });

  it("rejects invalid formats without normalizing them", () => {
    const invalid = [null, "", "unknown", "Doubles", " doubles", "doubles "];
    for (const value of invalid) {
      expect(isBattleFormat(value)).toBe(false);
      expect(resolveBattleFormat(value)).toBe(DEFAULT_BATTLE_FORMAT);
    }
    expect(resolveBattleFormat(undefined)).toBe(DEFAULT_BATTLE_FORMAT);
  });

  it("falls back to singles for missing or unsupported values", () => {
    expect(resolveBattleFormat(null)).toBe(DEFAULT_BATTLE_FORMAT);
    expect(resolveBattleFormat("unknown")).toBe(DEFAULT_BATTLE_FORMAT);
    expect(DEFAULT_BATTLE_FORMAT).toBe("singles");
  });
});
