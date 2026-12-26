import maplibregl, { type GetResourceResponse, type RequestParameters } from "maplibre-gl";
import { OtherKind } from "@/lib/pixels/other-kind";
import { type Pixels, pixelsOf } from "@/lib/pixels/pixels";
import { requestHeaders } from "@/lib/request-headers";

export const HEIGHTS = "riki-heights";
const LEAD = `${HEIGHTS}://`;

type Loader = (params: RequestParameters, abort: AbortController) => Promise<GetResourceResponse<unknown>>;

/** The pixels behind each stand-in picture MapLibre is handed for a height tile. */
const pixelsBehind = new WeakMap<object, Pixels>();

/** The request for an address, with the header keys its own host is sent. */
export function mapRequest(url: string): { url: string; headers?: Record<string, string> } {
  const headers = requestHeaders(url.startsWith(LEAD) ? url.slice(LEAD.length) : url);
  return headers ? { url, headers } : { url };
}

async function fetched({ url, headers }: RequestParameters, abort: AbortController) {
  const answer = await fetch(url, { headers, signal: abort.signal });
  if (!answer.ok) throw Object.assign(new Error(`${answer.status} for a height tile`), { status: answer.status });
  return {
    data: await answer.arrayBuffer(),
    cacheControl: answer.headers.get("Cache-Control"),
    expires: answer.headers.get("Expires"),
  };
}

/** A height tile read by the page itself, whatever scheme its address has. */
export function heightLoader(loaders: Record<string, Loader>): Loader {
  return async (params, abort) => {
    const url = params.url.slice(LEAD.length);
    const load = loaders[url.slice(0, Math.max(0, url.indexOf("://")))] ?? fetched;
    const answer = await load({ ...params, url, type: "arrayBuffer" }, abort);
    const bytes = answer.data ? new Uint8Array(answer.data as ArrayBuffer) : null;
    // shading ends where the archive does: as an error, the coarse tile above would be drawn
    if (!bytes?.length) return { ...answer, data: null };
    try {
      const picture = new Image();
      pixelsBehind.set(picture, pixelsOf(bytes));
      return { ...answer, data: picture };
    } catch (error) {
      // a server's own lossy or 16-bit heights are left to MapLibre: inexact, but drawn
      if (error instanceof OtherKind) return answer;
      throw error;
    }
  };
}

/** The pixels with the empty border, one wide, that MapLibre fills from the tiles beside. */
export function bordered({ width, height, data }: Pixels): ImageData {
  const across = width + 2;
  const out = new ImageData(across, height + 2);
  for (let row = 0; row < height; row += 1) {
    out.data.set(data.subarray(row * width * 4, (row + 1) * width * 4), ((row + 1) * across + 1) * 4);
  }
  return out;
}

/**
 * 397 Browsers guarding against fingerprinting alter what a canvas gives back: hills from flat land.
 */
export function readHeightsExactly(loaders: Record<string, Loader>): void {
  maplibregl.addProtocol(HEIGHTS, heightLoader(loaders));
  const source = maplibregl.RasterDEMTileSource.prototype;
  if (Object.hasOwn(source, "readsExactly")) return;
  Object.defineProperty(source, "readsExactly", { value: true });
  const { loadTile, readImageNow } = source;
  source.loadTile = function loadExactly(tile) {
    const tiles = this.tiles;
    // it reads the addresses before it first waits, so the style never shows these
    this.tiles = tiles.map((address) => LEAD + address);
    try {
      return loadTile.call(this, tile);
    } finally {
      this.tiles = tiles;
    }
  };
  source.readImageNow = async function readExactly(picture) {
    const pixels = pixelsBehind.get(picture);
    return pixels ? bordered(pixels) : readImageNow.call(this, picture);
  };
}
