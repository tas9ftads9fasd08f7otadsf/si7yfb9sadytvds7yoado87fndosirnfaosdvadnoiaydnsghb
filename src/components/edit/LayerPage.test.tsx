import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout, Device, OptionSection, Portable } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { Layers } from "./Layers";

// 289 Edit layer's card above its General, Styling and Data tabs, Appearance as one row.
const portable: Portable = {
  id: "a",
  name: "Tatras",
  stack: [
    { id: "T", name: "Trails", symbol: "figure.hiking", tintHex: "#336699", isEnabled: true },
    { id: "H", name: "Huts", isEnabled: true },
  ],
};
const device: Device = {
  name: "iPad",
  maps: [
    {
      id: "a",
      name: "Tatras",
      layers: [
        { id: "T", name: "Trails", kind: "Tiles", symbol: "figure.hiking" },
        { id: "H", name: "Huts", kind: "Vector" },
      ],
    },
  ],
};

const appearance: OptionSection = {
  kind: "choice",
  title: "Appearance",
  footnote: "Follows the map: light or dark as it is.",
  key: "appearance",
  layerScoped: true,
  part: "styling",
  value: "automatic",
  options: [
    { id: "automatic", title: "Automatic" },
    { id: "light", title: "Light" },
    { id: "dark", title: "Dark" },
  ],
};
const darken: OptionSection = {
  kind: "switch",
  title: "",
  footnote: "",
  key: "darkens",
  label: "Darken in Dark Mode",
  layerScoped: true,
  part: "styling",
  isOn: false,
};
const address: OptionSection = {
  kind: "text",
  title: "Address",
  footnote: "",
  key: "address",
  layerScoped: true,
  part: "data",
  value: "https://t.test/{z}/{x}/{y}.png",
};

const layout: DetailsLayout = {
  sections: [],
  used: 0,
  limit: 10,
  parts: [],
  keys: [],
  offers: [],
  assets: [{ name: "tram", file: "assets/tram.png" }],
  words: {
    used: "0 of 10 content blocks used",
    assets: "Assets",
    assetsTotals: "{count} pictures · {unused} not used",
  },
};
const details: OptionSection = { kind: "details", title: "Details", footnote: "", part: "styling", layout };

const open = (sections: OptionSection[]) => {
  useViewer.setState({
    mapID: "a",
    device,
    portable,
    editToken: "t",
    hidden: new Set(),
    layerOptions: { layers: [{ id: "T", sections }] },
  });
  render(<Layers portable={portable} />);
  fireEvent.click(screen.getByRole("button", { name: "Options Trails" }));
};

const asked = () => {
  const ask = vi.fn((input: RequestInfo | URL) => new Promise<Response>(() => void input));
  vi.stubGlobal("fetch", ask);
  return () => decodeURIComponent(String(ask.mock.calls[0]?.[0]));
};

describe("Edit layer's card and parts", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 289 (3725) the tile, name, kind and map stand above the tabs
  it("opens on the layer's card, its kind and map under its name, above the tabs", () => {
    open([appearance, address]);
    const card = document.querySelector("[data-layer-card]")!;
    expect(within(card as HTMLElement).getByText("Trails")).toBeTruthy();
    expect(within(card as HTMLElement).getByText("Tiles · Tatras")).toBeTruthy();
    const tabs = screen.getByRole("tablist", { name: "Options" });
    expect(card.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // 289 (3713) General first, Styling, then Data where something stands on it
  it("shows General, Styling and Data, one at a time, General first", () => {
    open([appearance, address]);
    const tabs = screen.getAllByRole("tab").map((tab) => tab.textContent);
    expect(tabs).toEqual(["General", "Styling", "Data"]);
    expect(screen.getByRole("tab", { name: "General" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("button", { name: "Delete layer" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Appearance Automatic" })).toBeNull();
    expect(document.querySelector("[data-options]")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Styling" }));
    expect(screen.getByRole("slider", { name: "Opacity" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete layer" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Address" })).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    expect(screen.getByRole("textbox", { name: "Address" })).toBeTruthy();
    expect(screen.queryByRole("slider", { name: "Opacity" })).toBeNull();
  });

  // 347 (3712) an API layer with no place had a tab of nothing but its opacity
  it("asks for the place's keys instead of a look, then shows the look", () => {
    const sent = asked();
    const place = (part: "styling" | "data"): OptionSection[] => [
      {
        kind: "choice",
        key: "coordinates",
        title: "Coordinates",
        part,
        layerScoped: true,
        value: "decimal",
        options: [],
      },
      { kind: "text", key: "latitudeKey", title: "Latitude", part, layerScoped: true, value: "", keys: ["lat"] },
    ];
    open(place("styling"));
    fireEvent.click(screen.getByRole("tab", { name: "Styling" }));
    expect(screen.queryByRole("slider", { name: "Opacity" })).toBeNull();
    const latitude = screen.getByRole("combobox", { name: "Latitude" });
    fireEvent.change(latitude, { target: { value: "{lat}" } });
    expect(sent()).toContain("latitudeKey={lat}");

    act(() =>
      useViewer.setState({ layerOptions: { layers: [{ id: "T", sections: [appearance, ...place("data")] }] } }),
    );
    expect(screen.getByRole("slider", { name: "Opacity" })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Latitude" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    expect(screen.getByRole("combobox", { name: "Latitude" })).toBeTruthy();
  });

  // 347 a phone that hides the look and lists no keys to pick says where to pick them
  it("sends to the phone where it lists neither a look nor the place's keys", () => {
    const refresh: OptionSection = { kind: "choice", key: "refresh", title: "Asks again", part: "data", options: [] };
    open([refresh]);
    expect(screen.queryByText(/Nothing places its points yet/)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Styling" }));
    expect(screen.getByText(/Nothing places its points yet/)).toBeTruthy();
    expect(screen.queryByRole("slider", { name: "Opacity" })).toBeNull();
    act(() => useViewer.setState({ layerOptions: { layers: [{ id: "T", sections: [appearance, refresh] }] } }));
    expect(screen.queryByText(/Nothing places its points yet/)).toBeNull();
    expect(screen.getByRole("slider", { name: "Opacity" })).toBeTruthy();
  });

  // 289 (3713) a layer with nothing to read keeps no Data tab
  it("offers no Data tab where nothing stands on it", () => {
    open([appearance, darken]);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["General", "Styling"]);
  });

  // 289 (3725) light or dark is one row, shut, which opens to its cards
  it("draws Appearance as a shut row that opens to Automatic, Light and Dark", () => {
    const sent = asked();
    open([appearance, darken]);
    fireEvent.click(screen.getByRole("tab", { name: "Styling" }));
    const row = screen.getByRole("button", { name: /Appearance/ });
    expect(row.textContent).toContain("Automatic");
    expect(row.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("combobox", { name: "Appearance" })).toBeNull();
    expect(document.querySelector("[data-appearance-card]")).toBeNull();

    fireEvent.click(row);
    expect(row.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelectorAll("[data-appearance-card]")).toHaveLength(3);
    expect(screen.getByText("Follows the map: light or dark as it is.")).toBeTruthy();
    expect(document.querySelector("[data-appearance-card=automatic]")?.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(document.querySelector("[data-appearance-card=dark]")!);
    expect(sent()).toContain("appearance=dark");
    expect(sent()).toContain("layer=T");
    // the switches stay below it, in the same tab
    expect(screen.getByRole("switch", { name: "Darken in Dark Mode" })).toBeTruthy();
  });

  // 289 (3725) picking the card already worn sends nothing
  it("sends nothing for the card already picked", () => {
    const ask = vi.fn((input: RequestInfo | URL) => new Promise<Response>(() => void input));
    vi.stubGlobal("fetch", ask);
    open([appearance]);
    fireEvent.click(screen.getByRole("tab", { name: "Styling" }));
    fireEvent.click(screen.getByRole("button", { name: /Appearance/ }));
    fireEvent.click(document.querySelector("[data-appearance-card=automatic]")!);
    expect(ask).not.toHaveBeenCalled();
  });

  // 289 General's name goes to the layer's name, as the row's own field does
  it("renames the layer from General", () => {
    const sent = asked();
    open([appearance]);
    const field = screen.getByRole("textbox", { name: "Name" });
    fireEvent.change(field, { target: { value: "Paths" } });
    fireEvent.blur(field);
    expect(sent()).toContain("name=Paths");
  });

  // 289 an older phone names no part: one column, no tabs, its select, as before
  it("keeps one column of every control for a phone that names no parts", () => {
    open([{ ...appearance, part: undefined }]);
    expect(screen.queryByRole("tablist", { name: "Options" })).toBeNull();
    expect(screen.getByRole("slider", { name: "Opacity" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete layer" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Appearance" })).toBeTruthy();
    expect(document.querySelector("[data-layer-card]")).toBeTruthy();
  });

  // 289 no sections at all: the card, General and Styling still stand
  it("opens a layer the phone lists no options for on its card and two tabs", () => {
    useViewer.setState({ mapID: "a", device, portable, editToken: "t", hidden: new Set(), layerOptions: null });
    render(<Layers portable={portable} />);
    fireEvent.click(screen.getByRole("button", { name: "Options Huts" }));
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["General", "Styling"]);
    expect(screen.getByText("Vector · Tatras")).toBeTruthy();
  });

  // 289 the part picked is held to those offered
  it("falls back to General when its tab is no longer offered", () => {
    open([appearance, address]);
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    act(() => useViewer.setState({ layerOptions: { layers: [{ id: "T", sections: [appearance] }] } }));
    expect(screen.getByRole("tab", { name: "General" }).getAttribute("aria-selected")).toBe("true");
  });

  // 327 the Details section has its own part, as the app's: its layout and its pictures
  it("puts the Details section's layout and pictures on a Details tab", () => {
    open([appearance, details]);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["General", "Styling", "Details"]);
    fireEvent.click(screen.getByRole("tab", { name: "Styling" }));
    expect(document.querySelector("[data-layer-details]")).toBeNull();
    expect(document.querySelector("[data-layer-assets]")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    expect(document.querySelector("[data-layer-details]")).toBeTruthy();
    expect(document.querySelector("[data-layer-assets]")?.textContent).toContain("1 pictures · 1 not used");
  });

  // 327 (260) a layout with no pictures list keeps its Details tab, without the Assets row
  it("keeps the Details tab, without pictures, for a layout with no pictures listed", () => {
    open([{ ...details, layout: { ...layout, assets: undefined } }]);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["General", "Styling", "Details"]);
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    expect(document.querySelector("[data-layer-details]")).toBeTruthy();
    expect(document.querySelector("[data-layer-assets]")).toBeNull();
  });

  // 289 (172) the server's banner stands above every part, as the app's does
  it("keeps the server update's banner on every tab", () => {
    useViewer.setState({
      mapID: "a",
      device,
      portable,
      editToken: "t",
      hidden: new Set(),
      layerOptions: {
        layers: [
          {
            id: "T",
            sections: [appearance, address],
            serverLook: { server: "Coffee", version: 5, parts: [{ id: "markers", title: "Map content" }] },
          },
        ],
      },
    });
    render(<Layers portable={portable} />);
    fireEvent.click(screen.getByRole("button", { name: "Options Trails" }));
    for (const tab of ["General", "Styling", "Data"]) {
      fireEvent.click(screen.getByRole("tab", { name: tab }));
      expect(screen.getByRole("status").textContent).toContain("Map content");
    }
  });

  // 289 a refused change draws the whole page anew, which must not send the tab back to General
  it("keeps the tab picked when the page is drawn anew", () => {
    open([appearance, address]);
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    cleanup();
    render(<Layers portable={portable} />);
    expect(screen.getByRole("tab", { name: "Data" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("textbox", { name: "Address" })).toBeTruthy();
  });
});

// 301 General's icon, its ground and its colour, sent by the phone as sections of the General part
const icon: OptionSection = {
  kind: "symbols",
  title: "Icon",
  footnote: "",
  key: "symbol",
  layerScoped: true,
  part: "general",
  value: "figure.hiking",
  options: [
    { id: "bus.fill", title: "bus.fill", detail: "Transport" },
    { id: "mappin", title: "mappin", detail: "Places" },
  ],
  palette: ["map", "flame"],
};
const ground: OptionSection = {
  kind: "colour",
  title: "Icon background",
  footnote: "",
  key: "iconTint",
  layerScoped: true,
  part: "general",
  value: "#112233",
  automatic: "#5B8DEF",
  palette: ["#FF3B30", "#34C759"],
};
const ink: OptionSection = {
  kind: "colour",
  title: "Icon colour",
  footnote: "",
  key: "iconInk",
  layerScoped: true,
  part: "general",
  value: null,
  automatic: "#000000",
  palette: ["#FFFFFF"],
};

describe("Edit layer's General icon and colours", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 301 the icon and its colours stand on General, above Move up, and on no other tab
  it("lists the icon, its background and its colour on General only, before Move up", () => {
    open([icon, ground, ink, appearance]);
    expect(screen.getByRole("group", { name: "Icon" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Icon background" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Icon colour" })).toBeTruthy();
    const options = document.querySelector("[data-options]")!;
    const move = screen.getByRole("button", { name: "Move up" });
    expect(options.compareDocumentPosition(move) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Styling" }));
    expect(screen.queryByRole("group", { name: "Icon background" })).toBeNull();
    expect(screen.queryByRole("button", { name: "bus.fill" })).toBeNull();
  });

  // 301 the icon in use is pressed, a pick sends the layer's own symbol, not the map's
  it("sends the symbol picked for the layer", () => {
    const sent = asked();
    open([icon, ground, ink]);
    expect(screen.getByRole("button", { name: "figure.hiking" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "bus.fill" }));
    expect(sent()).toContain("layer=T");
    expect(sent()).toContain("symbol=bus.fill");
    expect(sent()).not.toContain("iconTint");
  });

  // 301 picking the icon already worn sends nothing
  it("sends nothing for the icon already worn", () => {
    const ask = vi.fn((input: RequestInfo | URL) => new Promise<Response>(() => void input));
    vi.stubGlobal("fetch", ask);
    open([icon]);
    fireEvent.click(screen.getByRole("button", { name: "figure.hiking" }));
    expect(ask).not.toHaveBeenCalled();
  });

  // 301 each colour has its own key, and blank is the app's own pick
  it("sends the ground and the colour under their own keys, blank for automatic", () => {
    const sent = asked();
    open([icon, ground, ink]);
    const background = within(screen.getByRole("group", { name: "Icon background" }));
    expect(background.getByRole("button", { name: "#112233" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(background.getByRole("button", { name: "#34C759" }));
    expect(sent()).toContain("iconTint=#34C759");
    expect(sent()).toContain("layer=T");
  });

  it("sends a blank iconTint for the automatic ground and an iconInk for the colour", () => {
    const sent = asked();
    open([icon, ground, ink]);
    fireEvent.click(
      within(screen.getByRole("group", { name: "Icon background" })).getByRole("button", { name: /auto/i }),
    );
    expect(sent()).toMatch(/layer=T&iconTint=$/);
  });

  it("sends an iconInk for the colour, automatic worn while none is set", () => {
    const sent = asked();
    open([icon, ground, ink]);
    const colour = within(screen.getByRole("group", { name: "Icon colour" }));
    expect(colour.getByRole("button", { name: /auto/i }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(colour.getByRole("button", { name: "#FFFFFF" }));
    expect(sent()).toContain("iconInk=#FFFFFF");
  });

  // 301 an older core lists none of them: General keeps its name, kind and buttons
  it("keeps General as it was where the phone lists no icon", () => {
    open([appearance]);
    expect(screen.queryByRole("group", { name: "Icon" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Name" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete layer" })).toBeTruthy();
  });

  // 301 the tile wears the ground and colour the layer holds, else its paint colour as before
  it("draws the layer's tile in its icon ground and colour", () => {
    const own: Portable = {
      ...portable,
      stack: [
        {
          id: "T",
          name: "Trails",
          symbol: "figure.hiking",
          tintHex: "#336699",
          iconTintHex: "#AA0000",
          iconInkHex: "#00FF00",
        },
        { id: "H", name: "Huts" },
      ],
    };
    useViewer.setState({ mapID: "a", device, portable: own, editToken: "t", hidden: new Set(), layerOptions: null });
    render(<Layers portable={own} />);
    fireEvent.click(screen.getByRole("button", { name: "Options Trails" }));
    const tile = document.querySelector("[data-layer-card] .mark") as HTMLElement;
    expect(tile.style.backgroundColor).toContain("#AA0000");
    expect(tile.style.color).toBe("rgb(0, 255, 0)");
  });

  it("draws the layer's tile in its paint colour where it holds no icon ground", () => {
    useViewer.setState({ mapID: "a", device, portable, editToken: "t", hidden: new Set(), layerOptions: null });
    render(<Layers portable={portable} />);
    fireEvent.click(screen.getByRole("button", { name: "Options Trails" }));
    const paint = document.querySelector("[data-layer-card] .mark") as HTMLElement;
    expect(paint.style.backgroundColor).toContain("#336699");
    expect(paint.style.color).toBe("");
  });
});
