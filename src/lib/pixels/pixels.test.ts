import { readFileSync } from "node:fs";
import { zlibSync } from "fflate";
import { describe, expect, it } from "vitest";
import { PICTURES } from "./pictures";
import { pixelsOf } from "./pixels";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`./fixtures/${name}.webp`, `file://${import.meta.filename}`)));

const same = (one: ArrayLike<number>, two: ArrayLike<number>) =>
  Buffer.from(one as number[]).equals(Buffer.from(two as number[]));

function chunk(name: string, body: number[] | Uint8Array): number[] {
  const size = body.length;
  return [
    size >>> 24,
    (size >>> 16) & 255,
    (size >>> 8) & 255,
    size & 255,
    ...[...name].map((letter) => letter.charCodeAt(0)),
    ...body,
    0,
    0,
    0,
    0,
  ];
}

function png(width: number, kind: number, rows: number[][], extra: number[] = [], depth = 8, laced = 0) {
  const packed = zlibSync(new Uint8Array(rows.flat()));
  const half = packed.length >> 1;
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...chunk("IHDR", [0, 0, 0, width, 0, 0, 0, rows.length, depth, kind, 0, 0, laced]),
    ...extra,
    ...chunk("IDAT", packed.subarray(0, half)),
    ...chunk("IDAT", packed.subarray(half)),
    ...chunk("IEND", []),
  ]);
}

describe("the exact pixels of a lossless WebP", () => {
  // 397 every way cwebp packs: predicted, by palettes of each depth, copied, clear, one pixel.
  it.each(Object.keys(PICTURES))("are read from %s", (name) => {
    const { width, height, data } = pixelsOf(fixture(name));
    expect([width, height]).toEqual([PICTURES[name]!.width, PICTURES[name]!.height]);
    expect(same(data, PICTURES[name]!.data)).toBe(true);
  });

  // 397 heights a lossy file lost are not made up.
  it("are refused from a lossy, a cut and a foreign file", () => {
    expect(() => pixelsOf(fixture("lossy"))).toThrow("not a lossless WebP");
    expect(() => pixelsOf(fixture("hills").subarray(0, 900))).toThrow("ends early");
    expect(() => pixelsOf(new Uint8Array([0xff, 0xd8, 0xff]))).toThrow("lossless WebP and PNG only");
    expect(() => pixelsOf(new Uint8Array())).toThrow("lossless WebP and PNG only");
  });
});

describe("the exact pixels of a PNG", () => {
  // 397 one row for each filter, the first with no row above it.
  it("are read through every filter", () => {
    const rows = [
      [4, 128, 130, 7, 255, 0, 1, 2, 0],
      [0, 128, 131, 200, 255, 128, 132, 100, 255],
      [1, 128, 131, 200, 255, 0, 1, 156, 0],
      [2, 0, 1, 1, 0, 0, 255, 0, 0],
      [3, 64, 66, 0, 128, 0, 0, 0, 0],
      [4, 0, 1, 0, 0, 0, 0, 5, 0],
    ];
    expect([...pixelsOf(png(2, 6, rows)).data]).toEqual([
      128, 130, 7, 255, 128, 131, 9, 255, 128, 131, 200, 255, 128, 132, 100, 255, 128, 131, 200, 255, 128, 132, 100,
      255, 128, 132, 201, 255, 128, 131, 100, 255, 128, 132, 100, 255, 128, 131, 100, 255, 128, 133, 100, 255, 128, 132,
      105, 255,
    ]);
  });

  // 397 the kinds a height tile comes in: without alpha, by palette, grey.
  it("are read from every kind of 8 bits", () => {
    expect([...pixelsOf(png(1, 2, [[0, 128, 131, 9]])).data]).toEqual([128, 131, 9, 255]);
    expect([...pixelsOf(png(1, 0, [[0, 77]])).data]).toEqual([77, 77, 77, 255]);
    expect([...pixelsOf(png(1, 4, [[0, 77, 5]])).data]).toEqual([77, 77, 77, 5]);
    const palette = [...chunk("PLTE", [1, 2, 3, 128, 131, 9]), ...chunk("tRNS", [0])];
    expect([...pixelsOf(png(2, 3, [[0, 1, 0]], palette)).data]).toEqual([128, 131, 9, 255, 1, 2, 3, 0]);
  });

  it("are refused from one laced, of 16 bits or with too few rows", () => {
    expect(() => pixelsOf(png(1, 2, [[0, 1, 2, 3]], [], 8, 1))).toThrow("interlaced");
    expect(() => pixelsOf(png(1, 2, [[0, 1, 2, 3]], [], 16))).toThrow("not of 8 bits");
    expect(() => pixelsOf(png(2, 2, [[0, 1, 2, 3]]))).toThrow("ends early");
    expect(() => pixelsOf(png(1, 2, [[9, 1, 2, 3]]))).toThrow("unknown filter");
  });
});
