import { OtherKind } from "./other-kind";
import type { Pixels } from "./pixels";

/** The order in which a lossless WebP writes the lengths of its code lengths. */
const LENGTH_ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

/** Near pixels by distance code: rows up in the high half, 8 less the columns left in the low. */
const NEAR = [
  0x18, 0x07, 0x17, 0x19, 0x28, 0x06, 0x27, 0x29, 0x16, 0x1a, 0x26, 0x2a, 0x38, 0x05, 0x37, 0x39, 0x15, 0x1b, 0x36,
  0x3a, 0x25, 0x2b, 0x48, 0x04, 0x47, 0x49, 0x14, 0x1c, 0x35, 0x3b, 0x46, 0x4a, 0x24, 0x2c, 0x58, 0x45, 0x4b, 0x34,
  0x3c, 0x03, 0x57, 0x59, 0x13, 0x1d, 0x56, 0x5a, 0x23, 0x2d, 0x44, 0x4c, 0x55, 0x5b, 0x33, 0x3d, 0x68, 0x02, 0x67,
  0x69, 0x12, 0x1e, 0x66, 0x6a, 0x22, 0x2e, 0x54, 0x5c, 0x43, 0x4d, 0x65, 0x6b, 0x32, 0x3e, 0x78, 0x01, 0x77, 0x79,
  0x53, 0x5d, 0x11, 0x1f, 0x64, 0x6c, 0x42, 0x4e, 0x76, 0x7a, 0x21, 0x2f, 0x75, 0x7b, 0x31, 0x3f, 0x63, 0x6d, 0x52,
  0x5e, 0x00, 0x74, 0x7c, 0x41, 0x4f, 0x10, 0x20, 0x62, 0x6e, 0x30, 0x73, 0x7d, 0x51, 0x5f, 0x40, 0x72, 0x7e, 0x61,
  0x6f, 0x50, 0x71, 0x7f, 0x60, 0x70,
];

const LONGEST = 15;
const QUICK = 8;
const GREENS = 256 + 24;

class Bits {
  private value = 0;
  private held = 0;
  private at: number;

  constructor(
    private readonly bytes: Uint8Array,
    start: number,
    private readonly end: number,
  ) {
    this.at = start;
  }

  /** At least 16 bits ahead, zeros past the end. */
  peek(): number {
    while (this.held <= 16) {
      this.value |= (this.at < this.end ? this.bytes[this.at]! : 0) << this.held;
      this.at += 1;
      this.held += 8;
    }
    return this.value;
  }

  drop(count: number): void {
    this.value >>>= count;
    this.held -= count;
    if (this.at - (this.held >> 3) > this.end) throw new Error("a WebP that ends early");
  }

  read(count: number): number {
    if (count > 16) return this.read(16) | (this.read(count - 16) << 16);
    const found = this.peek() & ((1 << count) - 1);
    this.drop(count);
    return found;
  }
}

/** One prefix code: short codes by a table, longer ones by counting down their lengths. */
class Code {
  private readonly quick = new Uint16Array(1 << QUICK);
  private readonly counts = new Uint16Array(LONGEST + 1);
  private readonly symbols: Uint16Array;
  private readonly only: number | null;

  constructor(lengths: Uint8Array) {
    const used: number[] = [];
    for (let symbol = 0; symbol < lengths.length; symbol += 1) if (lengths[symbol]) used.push(symbol);
    if (used.length === 0) throw new Error("a WebP with an empty code");
    this.only = used.length === 1 ? used[0]! : null;
    for (const symbol of used) this.counts[lengths[symbol]!]! += 1;
    const next = new Uint16Array(LONGEST + 2);
    for (let length = 1; length <= LONGEST; length += 1) next[length + 1] = next[length]! + this.counts[length]!;
    this.symbols = new Uint16Array(used.length);
    for (const symbol of used) this.symbols[next[lengths[symbol]!]!++] = symbol;
    if (this.only === null) this.fillQuick();
  }

  private fillQuick(): void {
    let code = 0;
    let index = 0;
    for (let length = 1; length <= QUICK; length += 1) {
      for (let left = this.counts[length]!; left > 0; left -= 1) {
        let turned = 0;
        for (let bit = 0; bit < length; bit += 1) turned |= ((code >> bit) & 1) << (length - 1 - bit);
        const entry = (this.symbols[index]! << 4) | length;
        for (let slot = turned; slot < 1 << QUICK; slot += 1 << length) this.quick[slot] = entry;
        code += 1;
        index += 1;
      }
      code <<= 1;
    }
  }

  read(bits: Bits): number {
    if (this.only !== null) return this.only;
    const ahead = bits.peek();
    const entry = this.quick[ahead & ((1 << QUICK) - 1)]!;
    if (entry) {
      bits.drop(entry & 15);
      return entry >> 4;
    }
    let code = 0;
    let first = 0;
    let index = 0;
    for (let length = 1; length <= LONGEST; length += 1) {
      code |= (ahead >> (length - 1)) & 1;
      const count = this.counts[length]!;
      if (code - first < count) {
        bits.drop(length);
        return this.symbols[index + code - first]!;
      }
      index += count;
      first = (first + count) << 1;
      code <<= 1;
    }
    throw new Error("a WebP with a broken code");
  }
}

function readCode(bits: Bits, alphabet: number): Code {
  const lengths = new Uint8Array(alphabet);
  if (bits.read(1)) {
    const isPair = bits.read(1) === 1;
    lengths[bits.read(bits.read(1) ? 8 : 1)] = 1;
    if (isPair) lengths[bits.read(8)] = 1;
    return new Code(lengths);
  }
  const ofLengths = new Uint8Array(LENGTH_ORDER.length);
  const written = 4 + bits.read(4);
  for (let index = 0; index < written; index += 1) ofLengths[LENGTH_ORDER[index]!] = bits.read(3);
  let left = bits.read(1) ? 2 + bits.read(2 + 2 * bits.read(3)) : alphabet;
  const code = new Code(ofLengths);
  let last = 8;
  for (let symbol = 0; symbol < alphabet && left > 0; left -= 1) {
    const length = code.read(bits);
    if (length < 16) {
      lengths[symbol] = length;
      symbol += 1;
      if (length) last = length;
      continue;
    }
    const times = length === 16 ? 3 + bits.read(2) : length === 17 ? 3 + bits.read(3) : 11 + bits.read(7);
    if (symbol + times > alphabet) throw new Error("a WebP with too many code lengths");
    if (length === 16) lengths.fill(last, symbol, symbol + times);
    symbol += times;
  }
  return new Code(lengths);
}

function longNumber(bits: Bits, symbol: number): number {
  if (symbol < 4) return symbol + 1;
  const extra = (symbol - 2) >> 1;
  return ((2 + (symbol & 1)) << extra) + bits.read(extra) + 1;
}

const blocks = (size: number, shift: number) => (size + (1 << shift) - 1) >> shift;

function readPicture(bits: Bits, width: number, height: number, isMain: boolean): Uint32Array {
  const cacheBits = bits.read(1) ? bits.read(4) : 0;
  const cache = new Uint32Array(cacheBits ? 1 << cacheBits : 0);
  let shift = 0;
  let groupOf: Uint32Array | null = null;
  let groupCount = 1;
  if (isMain && bits.read(1)) {
    shift = bits.read(3) + 2;
    groupOf = readPicture(bits, blocks(width, shift), blocks(height, shift), false);
    for (let index = 0; index < groupOf.length; index += 1) {
      groupOf[index] = (groupOf[index]! >>> 8) & 0xffff;
      groupCount = Math.max(groupCount, groupOf[index]! + 1);
    }
  }
  const across = blocks(width, shift);
  const groups: Code[][] = [];
  for (let index = 0; index < groupCount; index += 1) {
    groups.push([GREENS + cache.length, 256, 256, 256, 40].map((alphabet) => readCode(bits, alphabet)));
  }

  const out = new Uint32Array(width * height);
  let cached = 0;
  const remember = (until: number) => {
    for (; cached < until; cached += 1) {
      cache[Math.imul(0x1e35a7bd, out[cached]!) >>> (32 - cacheBits)] = out[cached]!;
    }
  };
  let at = 0;
  while (at < out.length) {
    const group = groups[groupOf ? groupOf[(((at / width) | 0) >> shift) * across + ((at % width) >> shift)]! : 0]!;
    const green = group[0]!.read(bits);
    if (green < 256) {
      const red = group[1]!.read(bits);
      const blue = group[2]!.read(bits);
      out[at] = (group[3]!.read(bits) << 24) | (red << 16) | (green << 8) | blue;
      at += 1;
    } else if (green < GREENS) {
      const length = longNumber(bits, green - 256);
      const code = longNumber(bits, group[4]!.read(bits));
      const near = NEAR[code - 1];
      const back = near === undefined ? code - NEAR.length : Math.max(1, (near >> 4) * width + 8 - (near & 15));
      if (back > at || at + length > out.length) throw new Error("a WebP that copies from outside itself");
      for (const end = at + length; at < end; at += 1) out[at] = out[at - back]!;
    } else {
      remember(at);
      out[at] = cache[green - GREENS]!;
      at += 1;
    }
  }
  return out;
}

type Transform = { kind: number; shift: number; width: number; data: Uint32Array };

/** Each byte of two colours added, none carrying into the next. */
const add = (one: number, two: number) =>
  ((((one & 0xff00ff00) >>> 0) + ((two & 0xff00ff00) >>> 0)) & 0xff00ff00) |
  (((one & 0xff00ff) + (two & 0xff00ff)) & 0xff00ff);

const middle = (one: number, two: number) => ((((one ^ two) & 0xfefefefe) >>> 1) + (one & two)) >>> 0;

const clamped = (value: number) => (value < 0 ? 0 : value > 255 ? 255 : value);

function select(left: number, top: number, corner: number): number {
  let lean = 0;
  for (let shift = 0; shift < 32; shift += 8) {
    const c = (corner >>> shift) & 255;
    lean += Math.abs(((top >>> shift) & 255) - c) - Math.abs(((left >>> shift) & 255) - c);
  }
  return lean < 0 ? left : top;
}

function perByte(of: (shift: number) => number): number {
  return (of(0) | (of(8) << 8) | (of(16) << 16) | (of(24) << 24)) >>> 0;
}

function predicted(mode: number, left: number, corner: number, top: number, right: number): number {
  switch (mode) {
    case 1:
      return left;
    case 2:
      return top;
    case 3:
      return right;
    case 4:
      return corner;
    case 5:
      return middle(middle(left, right), top);
    case 6:
      return middle(left, corner);
    case 7:
      return middle(left, top);
    case 8:
      return middle(corner, top);
    case 9:
      return middle(top, right);
    case 10:
      return middle(middle(left, corner), middle(top, right));
    case 11:
      return select(left, top, corner);
    case 12:
      return perByte((shift) =>
        clamped(((left >>> shift) & 255) + ((top >>> shift) & 255) - ((corner >>> shift) & 255)),
      );
    case 13: {
      const both = middle(left, top);
      return perByte((shift) => {
        const mean = (both >>> shift) & 255;
        return clamped(mean + (((mean - ((corner >>> shift) & 255)) / 2) | 0));
      });
    }
    default:
      return 0xff000000;
  }
}

function undoPrediction(pixels: Uint32Array, { width, shift, data }: Transform): void {
  const across = blocks(width, shift);
  for (let at = 0; at < pixels.length; at += 1) {
    const x = at % width;
    const y = (at / width) | 0;
    let guess = 0xff000000;
    if (y === 0) {
      if (x > 0) guess = pixels[at - 1]!;
    } else if (x === 0) {
      guess = pixels[at - width]!;
    } else {
      const mode = (data[(y >> shift) * across + (x >> shift)]! >>> 8) & 15;
      guess = predicted(mode, pixels[at - 1]!, pixels[at - width - 1]!, pixels[at - width]!, pixels[at - width + 1]!);
    }
    pixels[at] = add(pixels[at]!, guess);
  }
}

function undoColour(pixels: Uint32Array, { width, shift, data }: Transform): void {
  const across = blocks(width, shift);
  const signed = (value: number) => (value << 24) >> 24;
  for (let at = 0; at < pixels.length; at += 1) {
    const by = data[(((at / width) | 0) >> shift) * across + ((at % width) >> shift)]!;
    const pixel = pixels[at]!;
    const green = signed(pixel >>> 8);
    const red = ((pixel >>> 16) + ((signed(by) * green) >> 5)) & 255;
    const blue = (pixel + ((signed(by >>> 8) * green) >> 5) + ((signed(by >>> 16) * signed(red)) >> 5)) & 255;
    pixels[at] = (pixel & 0xff00ff00) | (red << 16) | blue;
  }
}

function undoGreen(pixels: Uint32Array): void {
  for (let at = 0; at < pixels.length; at += 1) {
    const green = (pixels[at]! >>> 8) & 255;
    pixels[at] = add(pixels[at]!, (green << 16) | green);
  }
}

function undoPalette(packed: Uint32Array, { width, shift, data }: Transform, height: number): Uint32Array {
  const out = new Uint32Array(width * height);
  const across = blocks(width, shift);
  const size = 8 >> shift;
  for (let at = 0; at < out.length; at += 1) {
    const x = at % width;
    const green = (packed[((at / width) | 0) * across + (x >> shift)]! >>> 8) & 255;
    out[at] = data[(green >> ((x & ((1 << shift) - 1)) * size)) & ((1 << size) - 1)] ?? 0;
  }
  return out;
}

function lossless(bytes: Uint8Array, start: number, end: number): Pixels {
  const bits = new Bits(bytes, start, end);
  if (bits.read(8) !== 0x2f) throw new Error("not a lossless WebP");
  const width = bits.read(14) + 1;
  const height = bits.read(14) + 1;
  const hasAlpha = bits.read(1) === 1;
  if (bits.read(3) !== 0) throw new Error("a WebP of an unknown version");

  const transforms: Transform[] = [];
  let stored = width;
  while (bits.read(1)) {
    const kind = bits.read(2);
    if (transforms.some((each) => each.kind === kind)) throw new Error("a WebP that repeats a transform");
    if (kind === 2) {
      transforms.push({ kind, shift: 0, width: stored, data: new Uint32Array() });
    } else if (kind === 3) {
      const colours = bits.read(8) + 1;
      const data = readPicture(bits, colours, 1, false);
      for (let index = 1; index < colours; index += 1) data[index] = add(data[index]!, data[index - 1]!);
      const shift = colours <= 2 ? 3 : colours <= 4 ? 2 : colours <= 16 ? 1 : 0;
      transforms.push({ kind, shift, width: stored, data });
      stored = blocks(stored, shift);
    } else {
      const shift = bits.read(3) + 2;
      const data = readPicture(bits, blocks(stored, shift), blocks(height, shift), false);
      transforms.push({ kind, shift, width: stored, data });
    }
  }

  let pixels = readPicture(bits, stored, height, true);
  for (const transform of transforms.reverse()) {
    if (transform.kind === 0) undoPrediction(pixels, transform);
    else if (transform.kind === 1) undoColour(pixels, transform);
    else if (transform.kind === 2) undoGreen(pixels);
    else pixels = undoPalette(pixels, transform, height);
  }

  const data = new Uint8ClampedArray(pixels.length * 4);
  for (let at = 0, to = 0; at < pixels.length; at += 1, to += 4) {
    const pixel = pixels[at]!;
    data[to] = (pixel >>> 16) & 255;
    data[to + 1] = (pixel >>> 8) & 255;
    data[to + 2] = pixel & 255;
    data[to + 3] = hasAlpha ? pixel >>> 24 : 255;
  }
  return { width, height, data };
}

export const isWebP = (bytes: Uint8Array): boolean =>
  bytes.length > 20 && String.fromCharCode(...bytes.subarray(0, 4), ...bytes.subarray(8, 12)) === "RIFFWEBP";

/** The exact pixels of a lossless WebP; a lossy one is of another kind. */
export function webpPixels(bytes: Uint8Array): Pixels {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 12; at + 8 <= bytes.length;) {
    const name = String.fromCharCode(...bytes.subarray(at, at + 4));
    const size = view.getUint32(at + 4, true);
    if (name === "VP8L") return lossless(bytes, at + 8, Math.min(bytes.length, at + 8 + size));
    at += 8 + size + (size & 1);
  }
  throw new OtherKind("not a lossless WebP");
}
