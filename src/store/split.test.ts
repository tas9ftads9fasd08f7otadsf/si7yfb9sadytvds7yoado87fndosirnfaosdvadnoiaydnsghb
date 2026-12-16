import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Portable } from "@/lib/types";
import { type MapControl, setMapControl } from "@/map/control";
import { moveSplit, pickSplitMap, resetViewer, setSplitLayerShown, showSplit, useViewer } from "./viewer";

const get = useViewer.getState;
const device = {
  name: "iPad",
  maps: [
    { id: "a", name: "Tatras", layers: [] },
    { id: "b", name: "Fatra", layers: [] },
  ],
};
const fatra: Portable = {
  id: "b",
  name: "Fatra",
  styles: [{ id: "w", name: "Winter" }],
  selectedStyleID: "w",
  stack: [
    { id: "roads", name: "Roads", isEnabled: true },
    { id: "huts", name: "Huts", isEnabled: false },
  ],
} as Portable;
const control = () =>
  ({ drawSplit: vi.fn(), placeSplit: vi.fn() }) as unknown as MapControl & {
    drawSplit: ReturnType<typeof vi.fn>;
    placeSplit: ReturnType<typeof vi.fn>;
  };

function answering(body: unknown, status = 200) {
  const fetcher = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

beforeEach(() => {
  resetViewer();
  setMapControl(null);
  vi.unstubAllGlobals();
});

describe("split view", () => {
  // 320 turned on, the right half opens with a map other than the one shown
  it("opens with another map and its switched-off layers hidden", async () => {
    useViewer.setState({ device, mapID: "a" });
    const map = control();
    setMapControl(map);
    const fetcher = answering(fatra);
    showSplit(true);
    await vi.waitFor(() => expect(get().split.portable?.id).toBe("b"));
    expect(String(fetcher.mock.calls[0])).toContain("/maps/b");
    expect(get().split).toMatchObject({ shown: true, mapID: "b" });
    expect([...get().split.hidden]).toEqual(["huts"]);
    expect(map.drawSplit).toHaveBeenCalled();
  });

  // 320 a phone sharing one map splits it with itself
  it("splits the one shared map with itself", async () => {
    useViewer.setState({ device: { ...device, maps: device.maps.slice(0, 1) }, mapID: "a" });
    answering({ ...fatra, id: "a" });
    showSplit(true);
    await vi.waitFor(() => expect(get().split.portable?.id).toBe("a"));
  });

  // 320 off and on again keeps the map picked and asks the phone nothing
  it("keeps the picked map when turned off and on", async () => {
    useViewer.setState({ device, mapID: "a" });
    answering(fatra);
    showSplit(true);
    await vi.waitFor(() => expect(get().split.portable).not.toBeNull());
    const fetcher = answering(fatra);
    showSplit(false);
    expect(get().split.shown).toBe(false);
    showSplit(true);
    expect(get().split.mapID).toBe("b");
    expect(fetcher).not.toHaveBeenCalled();
  });

  // 320 a phone that does not answer leaves the map drawn as it keeps it
  it("draws the map without its details when the phone fails", async () => {
    answering({}, 500);
    await pickSplitMap("b");
    expect(get().split).toMatchObject({ mapID: "b", portable: null });
    expect(get().split.hidden.size).toBe(0);
  });

  // 320 an answer for a map picked before the last one is dropped
  it("drops an answer for a map no longer picked", async () => {
    let answer: (value: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((done) => (answer = done))),
    );
    const first = pickSplitMap("b");
    useViewer.setState({ split: { ...get().split, mapID: "a" } });
    answer(new Response(JSON.stringify(fatra)));
    await first;
    expect(get().split.portable).toBeNull();
  });

  // 320 each layer of the right map is switched on its own
  it("hides and shows a layer of the right map", () => {
    const map = control();
    setMapControl(map);
    setSplitLayerShown("roads", false);
    expect(get().split.hidden.has("roads")).toBe(true);
    setSplitLayerShown("roads", true);
    expect(get().split.hidden.has("roads")).toBe(false);
    expect(map.drawSplit).toHaveBeenCalledTimes(2);
  });

  // 320 moving the border only places it, without drawing the map again
  it("moves the border", () => {
    const map = control();
    setMapControl(map);
    moveSplit(0.3);
    expect(get().split.at).toBe(0.3);
    expect(map.placeSplit).toHaveBeenCalledOnce();
    expect(map.drawSplit).not.toHaveBeenCalled();
  });
});
