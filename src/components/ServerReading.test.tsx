import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Feature } from "@/backend/types";
import type { Server, ServerLayerPage as LayerPageRead, ServerList } from "@/lib/types";
import { addServerLayers, resetViewer, useViewer } from "@/store/viewer";
import { DataPage } from "./DataPage";
import { ServerCards, ServerPage } from "./Servers";
import { AddLayer } from "./edit/AddLayer";
import { SendToServers } from "./edit/SendToServers";
import { ServerLayerPage } from "./edit/ServerLayerPage";

const fake = vi.hoisted(() => ({ reads: true, said: "" }));
vi.mock("@backend", async (original) => {
  const phone = await original<typeof import("@/targets/phone/backend")>();
  return {
    backend: {
      ...phone.backend,
      offers: (feature: Feature) => fake.reads || feature !== "serverReading",
      addServerLayers: async () => ({ ok: false as const, status: 409, said: fake.said }),
    },
  };
});

const tiles: Server = {
  id: "t",
  name: "Tiles",
  line: "Tile server",
  kind: "Tile server",
  kindID: "tiles",
  address: "https://tiles.example.org/{z}/{x}/{y}.png",
  takesLayers: true,
  rows: [{ kind: "layer", title: "Base", depth: 0, pick: { layer: "0" } }],
};
const api: Server = {
  id: "a",
  name: "Shops",
  line: "API",
  kind: "API",
  kindID: "api",
  address: "https://api.example.org/shops.json",
  takesLayers: true,
  rows: [{ kind: "layer", title: "Shops", depth: 0, pick: { layer: "s" } }],
};
const listing: ServerList = { servers: [tiles, api] };
const layerPage: LayerPageRead = {
  name: "Shops",
  serverName: "Shops",
  address: "https://api.example.org/shops.json",
  look: [{ part: "styling", title: "Styling" }],
  maps: [],
  footnote: "Kept here",
};

// 346 what reading an address takes is offered only where the target reads one
describe.each([{ reads: true }, { reads: false }])("server pages, reading an address: $reads", ({ reads }) => {
  beforeEach(() => {
    resetViewer();
    fake.reads = reads;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url: string) => new Response(JSON.stringify(String(url).includes("/servers") ? listing : layerPage)),
      ),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  const seed = (part: Record<string, unknown> = {}) =>
    useViewer.setState({ servers: listing, editToken: "t", mapID: "M", ...part });

  // 346 the address form, or the address and kind to read
  it("shows a tile server's General", () => {
    seed({ serverID: "t", serverPart: "general" });
    render(<ServerPage />);
    expect(document.querySelector("#serverForm") != null).toBe(reads);
    expect(document.querySelector("#serverHeaders") != null).toBe(reads);
    expect(document.querySelector("#serverLogin") != null).toBe(reads);
    expect(screen.queryByText(tiles.address!) != null).toBe(!reads);
    expect(document.querySelector("#serverLook")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Duplicate/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete server Tiles" })).toBeTruthy();
  });

  // 346 New layer by hand stays on a server without reading
  it("keeps New layer by hand", () => {
    seed({ serverID: "t", serverPart: "layers" });
    render(<ServerPage />);
    expect(document.querySelector("#serverNewLayer")).toBeTruthy();
  });

  // 346 an API layer's page keeps its address; its connection and look editor need reading
  it("shows an API layer's page", async () => {
    seed({ serverID: "a", route: { screen: "servers", server: "a", part: "layers", layer: { layer: "s" } } });
    const fetcher = vi.fn(
      async (url: string) =>
        new Response(
          JSON.stringify(
            String(url).includes("server-look") ? { layer: "s", name: "Shops", kind: "API", sections: [] } : layerPage,
          ),
        ),
    );
    vi.stubGlobal("fetch", fetcher);
    render(<ServerPage />);
    await screen.findByText("Kept here");
    expect(document.querySelector("#serverLayerAddress")?.textContent).toBe(api.address);
    expect(document.querySelector("#serverLayerConnection") != null).toBe(reads);
    const asked = () => fetcher.mock.calls.some(([url]) => String(url).includes("server-look"));
    if (reads) await waitFor(() => expect(asked()).toBe(true));
    else expect(asked()).toBe(false);
  });

  // 346 Add layer keeps the ticks and the files; a server named by address needs reading
  it("shows Add layer's Servers", () => {
    seed();
    render(<AddLayer source="server" />);
    expect(document.querySelector("#addServer") != null).toBe(reads);
    expect(document.querySelector("#serverWebsite") != null).toBe(reads);
    expect(document.querySelector("#serverNew") != null).toBe(reads);
    fireEvent.click(screen.getByRole("button", { name: /^Shops$/ }));
    expect(screen.getByRole("button", { name: "Add 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Import servers/ })).toBeTruthy();
  });

  // 346 an empty list on the site says so and still takes a file
  it("says an empty list and offers import in Add layer", () => {
    seed({ servers: { servers: [] } });
    render(<AddLayer source="server" />);
    expect(screen.getByText("No server saved yet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Import servers/ })).toBeTruthy();
  });

  // 346 the phone's Maps screen stays as it was with no server
  it("offers import under Maps only where no address can be typed", () => {
    seed({ servers: { servers: [] } });
    render(<ServerCards />);
    expect(screen.queryByText("No server saved yet.") != null).toBe(!reads);
    expect(screen.queryByRole("button", { name: /Import servers/ }) != null).toBe(!reads);
  });

  // 346 Data's empty Servers tab offers import where no address can be typed
  it("offers import on Data's empty Servers tab", () => {
    seed({ servers: { servers: [] }, route: { screen: "data", tab: "servers" } });
    render(<DataPage />);
    expect(screen.queryByText("Nothing here yet.") != null).toBe(reads);
    expect(screen.queryByRole("button", { name: /Import servers/ }) != null).toBe(!reads);
  });

  // 346 sending a layer to servers reads its address first
  it("offers Send to Servers", () => {
    seed();
    render(<SendToServers layer="L1" />);
    expect(screen.queryByRole("button", { name: /Send to Servers/ }) != null).toBe(reads);
  });

  // 346 the preview and Read again draw from the address
  it("previews a layer before adding it", () => {
    seed();
    render(<ServerLayerPage server={tiles} row={tiles.rows[0]!} />);
    expect(document.querySelector("#serverLayerPreview") != null).toBe(reads);
    expect(document.querySelector("#addTunedServerLayer")).toBeTruthy();
  });
});

describe("a server's layer the core refuses", () => {
  beforeEach(resetViewer);

  // 346 an API layer with no saved look is refused in the core's words
  it("says the refusal's words and keeps the tick", async () => {
    fake.said = "Open this API layer in the app first.";
    useViewer.setState({ editToken: "t", mapID: "M", serverPicks: new Map([["k", { layer: "s" }]]) });
    await addServerLayers();
    expect(useViewer.getState().notice).toBe(fake.said);
    expect(useViewer.getState().serverPicks.size).toBe(1);
  });
});
