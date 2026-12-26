import { OtherKind } from "./other-kind";
import { isPNG, pngPixels } from "./png";
import { isWebP, webpPixels } from "./webp";

export type Pixels = { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> };

/** A picture's exact pixels, read without a canvas, whose pixels browsers may alter. */
export function pixelsOf(bytes: Uint8Array): Pixels {
  if (isWebP(bytes)) return webpPixels(bytes);
  if (isPNG(bytes)) return pngPixels(bytes);
  throw new OtherKind("heights are read from lossless WebP and PNG only");
}
