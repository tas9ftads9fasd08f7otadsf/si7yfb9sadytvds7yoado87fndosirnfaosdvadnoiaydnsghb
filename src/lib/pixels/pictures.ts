import type { Pixels } from "./pixels";

const drawn = (width: number, height: number, at: (x: number, y: number) => number[]): Pixels => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set(at(x, y), (y * width + x) * 4);
  return { width, height, data };
};

const height = (metres: number): number[] => {
  const value = metres + 32768;
  return [Math.floor(value / 256), Math.floor(value) % 256, Math.floor((value % 1) * 256), 255];
};

/** What `fixtures/<name>.webp` holds, as `cwebp -lossless -exact` packed it. */
export const PICTURES: Record<string, Pixels> = {
  hills: drawn(96, 96, (x, y) =>
    height(380 + 250 * Math.sin(x / 13) * Math.cos(y / 17) + 3 * Math.sin(x * 1.7 + y * 2.3)),
  ),
  plain: drawn(70, 50, (x, y) => height(131 + ((x * 7 + y * 3) % 32) / 32)),
  border: drawn(64, 64, (x, y) => (x + y < 50 ? [0, 0, 0, 0] : height(200 + x + y / 8))),
  two: drawn(37, 21, (x, y) => ((x * y) % 3 ? height(130) : height(131))),
  four: drawn(37, 21, (x, y) => height(130 + ((x * y) % 4))),
  sixteen: drawn(37, 21, (x, y) => height(130 + ((x * y) % 16))),
  many: drawn(64, 64, (x, y) => height(130 + ((x * y) % 100))),
  noise: drawn(48, 48, (x, y) => {
    const value = Math.imul(x * 48 + y + 1, 0x9e3779b1) >>> 0;
    return [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, 255];
  }),
  one: drawn(1, 1, () => height(133.5)),
};
