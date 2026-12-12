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

  // 289 (260) the app's Details is a row on Styling, and its pictures are a row of Data
  it("splits the Details section: its layout on Styling, its pictures on Data", () => {
    open([appearance, details]);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["General", "Styling", "Data"]);
    fireEvent.click(screen.getByRole("tab", { name: "Styling" }));
    expect(document.querySelector("[data-layer-details]")).toBeTruthy();
    expect(document.querySelector("[data-layer-assets]")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    expect(document.querySelector("[data-layer-details]")).toBeNull();
    expect(document.querySelector("[data-layer-assets]")?.textContent).toContain("1 pictures · 1 not used");
  });

  // 289 (260) a layout with no pictures list sends no Assets row, so no Data tab for it either
  it("offers no Data tab for a Details section with no pictures listed", () => {
    open([{ ...details, layout: { ...layout, assets: undefined } }]);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["General", "Styling"]);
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
