import { readFileSync } from "node:fs";
import type { RequestParameters } from "maplibre-gl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PICTURES } from "@/lib/pixels/pictures";
import { setRequestHeaders } from "@/lib/request-headers";

type Source = {
  tiles: string[];
  loadTile: (this: Source, tile: unknown) => Promise<void>;
  readImageNow: (picture: unknown) => Promise<ImageData>;
};

const asked: string[][] = [];
const protocols: Record<string, unknown> = {};

vi.mock("maplibre-gl", () => {
  class RasterDEMTileSource {
    tiles: string[] = [];
    async loadTile() {
      asked.push(this.tiles);
    }
    async readImageNow() {
      throw new Error("read through a canvas");
    }
  }
  return {
    default: {
      RasterDEMTileSource,
      addProtocol: (name: string, load: unknown) => {
        protocols[name] = load;
      },
    },
  };
});

const { default: maplibregl } = await import("maplibre-gl");
const { bordered, heightLoader, HEIGHTS, mapRequest, readHeightsExactly } = await import("./heights");

const hills = new Uint8Array(
  readFileSync(new URL("../lib/pixels/fixtures/hills.webp", `file://${import.meta.filename}`)),
);
const request = (url: string): RequestParameters => ({ url: `${HEIGHTS}://${url}`, headers: { key: "one" } });

beforeEach(() => {
  vi.stubGlobal(
    "ImageData",
    class {
      data: Uint8ClampedArray;
      constructor(
        readonly width: number,
        readonly height: number,
      ) {
        this.data = new Uint8ClampedArray(width * height * 4);
      }
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  setRequestHeaders({});
});

describe("heights read by the page", () => {
  // 397 TestFlight AKfz: MapLibre read them through a canvas, which Safari alters.
  it("reach MapLibre with the tile's exact pixels", async () => {
    readHeightsExactly({ pmtiles: async () => ({ data: hills.slice().buffer }) });
    const source = new maplibregl.RasterDEMTileSource("", {} as never, {} as never, {} as never) as unknown as Source;
    const load = protocols[HEIGHTS] as ReturnType<typeof heightLoader>;
    const { data } = await load(request("pmtiles://a/1/2/3"), new AbortController());
    expect(data).toBeInstanceOf(HTMLImageElement);
    const read = await source.readImageNow(data);
    expect([read.width, read.height]).toEqual([98, 98]);
    expect([...read.data.subarray(0, 98 * 4)].every((byte) => byte === 0)).toBe(true);
    const at = (50 * 98 + 41) * 4;
    const from = (49 * 96 + 40) * 4;
    expect([...read.data.subarray(at, at + 4)]).toEqual([...PICTURES.hills!.data.subarray(from, from + 4)]);
    await expect(source.readImageNow(new Image())).rejects.toThrow("read through a canvas");
  });

  it("are asked for by their own scheme, once however many maps there are, and the style keeps its addresses", async () => {
    readHeightsExactly({});
    readHeightsExactly({});
    const source = new maplibregl.RasterDEMTileSource("", {} as never, {} as never, {} as never) as unknown as Source;
    source.tiles = ["https://a.example/{z}/{x}/{y}.png"];
    asked.length = 0;
    await source.loadTile({});
    expect(asked).toEqual([["riki-heights://https://a.example/{z}/{x}/{y}.png"]]);
    expect(source.tiles).toEqual(["https://a.example/{z}/{x}/{y}.png"]);
  });

  it("go to the loader of the address's scheme, else over the network with their headers", async () => {
    const pmtiles = vi.fn(async () => ({ data: hills.slice().buffer, cacheControl: "max-age=9" }));
    const fetch = vi.fn(async () => new Response(hills.slice(), { headers: { "Cache-Control": "max-age=5" } }));
    vi.stubGlobal("fetch", fetch);
    const load = heightLoader({ pmtiles });
    const abort = new AbortController();
    expect((await load(request("pmtiles://https://b.example/a.pmtiles/1/2/3"), abort)).cacheControl).toBe("max-age=9");
    expect(pmtiles).toHaveBeenCalledWith(
      { url: "pmtiles://https://b.example/a.pmtiles/1/2/3", headers: { key: "one" }, type: "arrayBuffer" },
      abort,
    );
    expect(fetch).not.toHaveBeenCalled();
    expect((await load(request("/riki/v1/atlas/t/terrain/1/2/3"), abort)).cacheControl).toBe("max-age=5");
    expect(fetch).toHaveBeenCalledWith("/riki/v1/atlas/t/terrain/1/2/3", {
      headers: { key: "one" },
      signal: abort.signal,
    });
  });

  // 397 as an error, a coarse tile with a hard edge would be drawn past a region's border.
  it("are nothing where there is no tile, and say what a server refused with", async () => {
    const abort = new AbortController();
    const none = heightLoader({ pmtiles: async () => ({ data: null }) });
    expect((await none(request("pmtiles://a/1/2/3"), abort)).data).toBeNull();
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    await expect(none(request("https://a.example/1"), abort)).rejects.toMatchObject({ status: 503 });
    vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
    expect((await none(request("https://a.example/1"), abort)).data).toBeNull();
  });

  // 397 a repository's own lossy or 16-bit heights drew something before, and still do.
  it("of another kind are left to MapLibre as they came, damaged ones are not", async () => {
    const abort = new AbortController();
    const deep = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    deep.push(0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 16, 2, 0, 0, 0, 0, 0, 0, 0);
    const lossy = readFileSync(new URL("../lib/pixels/fixtures/lossy.webp", `file://${import.meta.filename}`));
    for (const bytes of [new Uint8Array(lossy), new Uint8Array(deep), new Uint8Array([0xff, 0xd8])]) {
      const data = bytes.buffer;
      const load = heightLoader({ pmtiles: async () => ({ data }) });
      expect((await load(request("pmtiles://a/1/2/3"), abort)).data).toBe(data);
    }
    const cut = heightLoader({ pmtiles: async () => ({ data: hills.slice(0, 900).buffer }) });
    await expect(cut(request("pmtiles://a/1/2/3"), abort)).rejects.toThrow("ends early");
  });

  it("keep the header keys of their own host", () => {
    setRequestHeaders({ "a.example": { key: "one" } });
    expect(mapRequest("riki-heights://https://a.example/1")).toEqual({
      url: "riki-heights://https://a.example/1",
      headers: { key: "one" },
    });
    expect(mapRequest("https://a.example/1")).toEqual({ url: "https://a.example/1", headers: { key: "one" } });
    expect(mapRequest("riki-heights://https://b.example/1")).toEqual({ url: "riki-heights://https://b.example/1" });
    expect(mapRequest("riki-heights:///riki/1")).toEqual({ url: "riki-heights:///riki/1" });
  });

  it("have an empty border, one pixel wide", () => {
    const { data } = bordered({ width: 1, height: 1, data: new Uint8ClampedArray([1, 2, 3, 4]) });
    expect([...data].flatMap((byte, index) => (byte ? [[index, byte]] : []))).toEqual([
      [16, 1],
      [17, 2],
      [18, 3],
      [19, 4],
    ]);
  });
});
