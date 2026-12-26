import { unzlibSync } from "fflate";
import { OtherKind } from "./other-kind";
import type { Pixels } from "./pixels";

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const SAMPLES: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

export const isPNG = (bytes: Uint8Array): boolean => SIGNATURE.every((byte, index) => bytes[index] === byte);

function paeth(left: number, up: number, corner: number): number {
  const guess = left + up - corner;
  const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
  return a <= b && a <= c ? left : b <= c ? up : corner;
}

/** The rows with their filters undone, in place, each still led by its filter's byte. */
function unfilter(rows: Uint8Array, stride: number, step: number, height: number): void {
  for (let row = 0; row < height; row += 1) {
    const start = row * (stride + 1) + 1;
    const filter = rows[start - 1]!;
    if (filter > 4) throw new Error("a PNG with an unknown filter");
    if (filter === 0) continue;
    for (let index = 0; index < stride; index += 1) {
      const at = start + index;
      const left = index >= step ? rows[at - step]! : 0;
      const up = row > 0 ? rows[at - stride - 1]! : 0;
      const corner = index >= step && row > 0 ? rows[at - stride - 1 - step]! : 0;
      const guess = filter === 1 ? left : filter === 2 ? up : filter === 3 ? (left + up) >> 1 : paeth(left, up, corner);
      rows[at] = rows[at]! + guess;
    }
  }
}

/** The exact pixels of a PNG with 8 bits a sample, as height tiles are. */
export function pngPixels(bytes: Uint8Array): Pixels {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  let kind = -1;
  let palette = new Uint8Array();
  let clear = new Uint8Array();
  const parts: Uint8Array[] = [];
  for (let at = 8; at + 12 <= bytes.length;) {
    const size = view.getUint32(at);
    const name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const body = bytes.slice(at + 8, at + 8 + size);
    if (name === "IHDR") {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      kind = body[9]!;
      if (body[8] !== 8 || body[12] !== 0) throw new OtherKind("a PNG that is interlaced or not of 8 bits");
    } else if (name === "PLTE") palette = body;
    else if (name === "tRNS") clear = body;
    else if (name === "IDAT") parts.push(body);
    else if (name === "IEND") break;
    at += 12 + size;
  }
  const step = SAMPLES[kind];
  if (!step || !width || !height) throw new Error("a PNG without a header");

  const packed = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let filled = 0;
  for (const part of parts) {
    packed.set(part, filled);
    filled += part.length;
  }
  const stride = width * step;
  const rows = unzlibSync(packed);
  if (rows.length < (stride + 1) * height) throw new Error("a PNG that ends early");
  unfilter(rows, stride, step, height);

  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0, to = 0; row < height; row += 1) {
    for (let at = row * (stride + 1) + 1, end = at + stride; at < end; at += step, to += 4) {
      const first = rows[at]!;
      const isGrey = kind === 0 || kind === 4;
      const colour = kind === 3 ? palette.subarray(first * 3, first * 3 + 3) : rows.subarray(at, at + 3);
      data[to] = isGrey ? first : colour[0]!;
      data[to + 1] = isGrey ? first : colour[1]!;
      data[to + 2] = isGrey ? first : colour[2]!;
      data[to + 3] = kind === 6 || kind === 4 ? rows[at + step - 1]! : kind === 3 ? (clear[first] ?? 255) : 255;
    }
  }
  return { width, height, data };
}
