import { describe, expect, it } from "vitest";
import { isLargeEnough, simplified, type Spot } from "./trace";

const ring = (count: number, radius: number): Spot[] =>
  Array.from({ length: count }, (_, step) => {
    const angle = (2 * Math.PI * step) / count;
    return { x: 300 + radius * Math.cos(angle), y: 300 + radius * Math.sin(angle) };
  });

describe("a traced area", () => {
  // 374 a tap, a line and a slip are no area
  it("needs a fingertip across and down", () => {
    expect(isLargeEnough([])).toBe(false);
    expect(
      isLargeEnough([
        { x: 0, y: 0 },
        { x: 90, y: 90 },
      ]),
    ).toBe(false);
    expect(
      isLargeEnough([
        { x: 0, y: 0 },
        { x: 90, y: 10 },
        { x: 40, y: 43 },
      ]),
    ).toBe(false);
    expect(
      isLargeEnough([
        { x: 0, y: 0 },
        { x: 44, y: 10 },
        { x: 40, y: 44 },
      ]),
    ).toBe(true);
  });

  // 374 a short path is sent as drawn, a long one within the address
  it("keeps a short path and thins a long one along its shape", () => {
    const short = ring(200, 120);
    expect(simplified(short)).toBe(short);
    const thin = simplified(ring(6000, 280));
    expect(thin.length).toBeGreaterThan(20);
    expect(thin.length).toBeLessThanOrEqual(200);
    for (const spot of thin) expect(Math.hypot(spot.x - 300, spot.y - 300)).toBeCloseTo(280, 5);
  });

  // 374 a scribble that no slack of a pixel thins still ends within the address
  it("thins a scribble too", () => {
    const scribble = Array.from({ length: 3000 }, (_, at) => ({ x: at % 2 ? 0 : 60, y: at / 10 }));
    expect(simplified(scribble).length).toBeLessThanOrEqual(200);
  });
});
