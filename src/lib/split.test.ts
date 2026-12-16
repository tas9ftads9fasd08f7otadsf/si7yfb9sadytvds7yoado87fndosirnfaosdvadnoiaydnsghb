import { describe, expect, it } from "vitest";
import { borderAt, clipOf, EDGE } from "./split";

describe("the split view's border", () => {
  // 320 TestFlight AEzw: the border follows the pointer across the map
  it("sits where the pointer is, as a share of the map's width", () => {
    expect(borderAt(300, 100, 800)).toBe(0.25);
    expect(borderAt(500, 100, 800)).toBe(0.5);
  });

  // 320 TestFlight AEzw: dragged off an edge, each map keeps a strip to grab
  it("stays off both edges", () => {
    expect(borderAt(0, 100, 800)).toBe(EDGE);
    expect(borderAt(2000, 100, 800)).toBe(1 - EDGE);
  });

  // 320 TestFlight AEzw: a map not laid out yet splits in the middle
  it("splits in the middle of a map with no width", () => {
    expect(borderAt(10, 0, 0)).toBe(0.5);
    expect(borderAt(10, 0, Number.NaN)).toBe(0.5);
  });

  // 320 TestFlight AEzw: the right map is cut at the border
  it("cuts the right map at the border", () => {
    expect(clipOf(0.5)).toBe("inset(0 0 0 50.00%)");
    expect(clipOf(0.125)).toBe("inset(0 0 0 12.50%)");
  });
});
