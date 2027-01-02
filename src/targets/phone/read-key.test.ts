import { afterEach, describe, expect, it, vi } from "vitest";
import { mapRequest } from "@/map/heights";
import { backend } from "./backend";

// jsdom has no WebGL, and only the request's headers are asked of the map here
vi.mock("maplibre-gl", () => ({ default: {} }));

const style = { mapID: "M", styleID: null, hidden: [], theme: "light" as const, tiles: "4.00" };
const tap = {
  lon: 19,
  lat: 49,
  box: [1, 2, 3, 4] as [number, number, number, number],
  size: [5, 6] as [number, number],
  styleID: null,
};

/** Every read the phone answers fuller with the key. */
const keyedReads = [
  () => backend.maps(),
  () => backend.map("M"),
  () => backend.search("M", "Jana", null),
  () => backend.identify("M", tap),
  () => backend.details("M", "L", {}),
  () => backend.style(style),
];

function phone(during?: () => void) {
  const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
    during?.();
    const key = new Headers(init?.headers).get("Authorization");
    return new Response(JSON.stringify(key ? { places: [{ title: key }] } : { places: [] }));
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

const sent = (fetcher: ReturnType<typeof phone>) =>
  fetcher.mock.calls.map(([url, init]) => ({ url, key: new Headers(init?.headers).get("Authorization") }));

describe("the key on what the phone lists", () => {
  afterEach(() => {
    backend.useToken(() => null);
    vi.unstubAllGlobals();
  });

  // 418 each goes to the phone's own address, the key in a header and never in the URL
  it("goes with every read the phone tells an editor more in", async () => {
    const fetcher = phone();
    backend.useToken(() => "secret-key");
    for (const read of keyedReads) await read();
    expect(sent(fetcher)).toHaveLength(keyedReads.length);
    for (const { url, key } of sent(fetcher)) {
      expect(url.startsWith("/riki/v1/")).toBe(true);
      expect(url).not.toContain("secret-key");
      expect(key).toBe("Bearer secret-key");
    }
  });

  // 418 a browser that may not edit asks as before
  it("is not sent by a browser without one", async () => {
    const fetcher = phone();
    for (const read of keyedReads) await read();
    expect(sent(fetcher).map(({ key }) => key)).toEqual(keyedReads.map(() => null));
  });

  // 418 what the phone answers alike to everyone gets no key
  it("stays off the reads the phone does not tell apart", async () => {
    const fetcher = phone();
    backend.useToken(() => "secret-key");
    await backend.regions("M");
    await backend.live("M", "L", "1,2,3,4");
    await backend.phoneLocation!();
    await backend.stationCharts("M", { layer: "L", station: "S" }, "day");
    expect(sent(fetcher).map(({ key }) => key)).toEqual([null, null, null, null]);
  });

  // 418 a lock while a read is out: the editor's answer is thrown away and asked again
  it("asks again where the key went while the answer was out", async () => {
    let key: string | null = "one";
    const fetcher = phone(() => (key = null));
    backend.useToken(() => key);
    expect(await backend.search("M", "Jana", null)).toEqual([]);
    expect(sent(fetcher).map((each) => each.key)).toEqual(["Bearer one", null]);
  });

  // 418 an unlock while a read is out brings the editor's answer
  it("asks again where a key came while the answer was out", async () => {
    let key: string | null = null;
    const fetcher = phone(() => (key = "two"));
    backend.useToken(() => key);
    expect(await backend.search("M", "Jana", null)).toEqual([{ title: "Bearer two" }]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  // 418 another host named by a style is never handed the key
  it("goes to no other host the map draws from", async () => {
    phone();
    backend.useToken(() => "secret-key");
    await backend.map("M");
    expect(mapRequest("https://tiles.example/1/2/3.png")).toEqual({ url: "https://tiles.example/1/2/3.png" });
    expect(mapRequest("riki-heights://https://dem.example/1.png")).toEqual({
      url: "riki-heights://https://dem.example/1.png",
    });
  });
});
