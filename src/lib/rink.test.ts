import { describe, expect, it } from "vitest";
import { attackSign, orient } from "./rink";

describe("attackSign", () => {
  it("follows the team's direction in the neutral zone", () => {
    expect(attackSign(10, true)).toBe(-1);
    expect(attackSign(-10, false)).toBe(1);
  });
  it("trusts the location deep in a zone, whatever the team", () => {
    expect(attackSign(-80, false)).toBe(-1);
    expect(attackSign(80, true)).toBe(1);
    expect(attackSign(60, false)).toBe(1);
  });
  it("falls back to the location when the side is unknown", () => {
    expect(attackSign(10, null)).toBe(1);
    expect(attackSign(-10, undefined)).toBe(-1);
  });
});

describe("orient", () => {
  it("rotates so the chosen team attacks right and the other left", () => {
    expect(orient({ x: -70, y: 10, shooterIsHome: true }, true)).toEqual({ x: 70, y: -10 });
    expect(orient({ x: 70, y: 10, shooterIsHome: false }, true)).toEqual({ x: 70, y: 10 });
    expect(orient({ x: 70, y: 10, shooterIsHome: false }, false)).toEqual({ x: -70, y: -10 });
    // A neutral-zone shot by the home team, which attacks -x, stays in the attacking half.
    expect(orient({ x: 15, y: 0, shooterIsHome: true }, true)).toEqual({ x: -15, y: -0 });
  });
});
