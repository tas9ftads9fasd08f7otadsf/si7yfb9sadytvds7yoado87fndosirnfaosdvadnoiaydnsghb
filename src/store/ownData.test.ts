import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Portable, SharedLayer } from "@/lib/types";
import { type MapControl, setMapControl } from "@/map/control";
import { allowEditing, applySession, editing, resetViewer, showPlace, useViewer } from "./viewer";

const get = useViewer.getState;
const roads = { id: "roads", name: "Roads", isEnabled: true };
const contacts = { id: "contacts", name: "Contacts", isEnabled: true };
const photos = { id: "photos", name: "Photos", isEnabled: false };
const map = { draw: vi.fn(), drawSplit: vi.fn(), stopLive: vi.fn(), namedFeatures: vi.fn(() => []) };
const lists = () => get().device!.maps[0]!.layers.map((layer) => layer.id);
const stack = (portable: Portable | null) => portable?.stack?.map((layer) => layer.id);

/** A phone of #808: the person's own layers are told to a request with the key alone. */
function phone({ away = false } = {}) {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (away) throw new TypeError("offline");
    const own = new Headers(init?.headers).has("Authorization");
    const layers = own ? [roads, contacts, photos] : [roads];
    const picture = own ? "b3du" : undefined;
    if (url.endsWith("/device")) {
      return new Response(JSON.stringify({ name: "iPad", maps: [{ id: "a", name: "Tatras", layers }] }));
    }
    if (url.includes("/search")) return new Response(JSON.stringify({ places: [] }));
    return new Response(JSON.stringify({ id: "a", name: "Tatras", stack: layers, previewPicture: picture }));
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

const guest = () => ({
  standing: "admitted" as const,
  mapID: "a",
  device: { name: "iPad", maps: [{ id: "a", name: "Tatras", layers: [roads as unknown as SharedLayer] }] },
  portable: { id: "a", name: "Tatras", stack: [roads] } as Portable,
});

beforeEach(() => {
  resetViewer();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  setMapControl(map as unknown as MapControl);
  vi.clearAllMocks();
  useViewer.setState(guest());
});

async function unlocked() {
  phone();
  allowEditing("one");
  await vi.waitFor(() => expect(get().pictures.get("a")?.preview).toBeTruthy());
}

describe("the person's own layers", () => {
  // 418 unlocking lists them without a reload, what a style leaves off staying off
  it("are listed once unlocked", async () => {
    await unlocked();
    expect(lists()).toEqual(["roads", "contacts", "photos"]);
    expect(stack(get().portable)).toEqual(["roads", "contacts", "photos"]);
    expect([...get().hidden]).toEqual(["photos"]);
  });

  // 418 this browser's own switches outlive the unlock
  it("leave the browser's own switches as they were", async () => {
    useViewer.setState({ hidden: new Set(["roads"]) });
    await unlocked();
    expect([...get().hidden]).toEqual(["roads", "photos"]);
  });

  // 418 a key the phone refuses midway takes the rows, pictures and cards with it
  it("vanish once the phone refuses the key", async () => {
    await unlocked();
    showPlace({ found: [{ properties: { name: "Jana" }, layer: "Contacts" }], lng: 19, lat: 49 });
    await editing(async () => ({ ok: false, status: 401, said: "" }));
    expect(get().place).toBeNull();
    await vi.waitFor(() => expect(lists()).toEqual(["roads"]));
    await vi.waitFor(() => expect(stack(get().portable)).toEqual(["roads"]));
    await vi.waitFor(() => expect(get().pictures.get("a")?.preview).toBeNull());
  });

  // 418 the phone switching editing off locks the same way, search results included
  it("vanish from the search once the session says there is no editing", async () => {
    await unlocked();
    useViewer.setState({
      route: { screen: "search", map: "a", text: "Jana" },
      nameHits: [{ name: "Jana", layer: "Contacts", lat: 49, lng: 19, properties: {} }],
      foundPlaces: [],
    });
    applySession({ standing: "admitted", edits: false });
    expect(get().nameHits).toBeNull();
    expect(get().foundPlaces).toBeNull();
    expect(get().route.screen).toBe("map");
    await vi.waitFor(() => expect(lists()).toEqual(["roads"]));
  });

  // 418 a lock with the phone out of reach keeps no editor's copy of the map
  it("leave the map even where it cannot be read again", async () => {
    await unlocked();
    phone({ away: true });
    applySession({ standing: "admitted", edits: false });
    await vi.waitFor(() => expect(get().portable).toBeNull());
  });

  // 418 a browser the phone has not let in asks for nothing
  it("are not asked for before this browser is let in", () => {
    useViewer.setState({ standing: "waiting" });
    const fetcher = phone();
    allowEditing("one");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
