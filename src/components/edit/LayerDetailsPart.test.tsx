import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Device, DetailsLayout, LayerOptions, Portable } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { Layers } from "./Layers";

const portable: Portable = {
  id: "a",
  name: "Tatras",
  stack: [
    { id: "B", name: "Base", isEnabled: true },
    { id: "T", name: "Trails", isEnabled: true },
  ],
};
const device: Device = {
  name: "iPad",
  maps: [
    {
      id: "a",
      name: "Tatras",
      layers: [
        { id: "B", name: "Base", kind: "Tiles" },
        { id: "T", name: "Trails", kind: "Vector" },
      ],
    },
  ],
};

const taps = (on: boolean[]) =>
  ["points", "paths", "areas"].map((kind, index) => ({
    kind,
    name: kind[0]!.toUpperCase() + kind.slice(1),
    isOn: on[index] ?? false,
  }));

const layout = (on: boolean[]): DetailsLayout => ({
  sections: [],
  used: 0,
  limit: 10,
  parts: [],
  keys: [],
  offers: [],
  words: { used: "0 of 10", taps: "A tap opens Details on", tapsNote: "A tap on a shape that is off goes through." },
  taps: taps(on),
});

const options = (on: boolean[], more: LayerOptions["layers"][number]["sections"] = []): LayerOptions =>
  ({
    layers: [
      {
        id: "T",
        sections: [
          { kind: "details", part: "styling", layout: layout(on) },
          { kind: "switch", key: "darkenInDark", label: "Darken in Dark Mode", part: "styling", isOn: false },
          ...more,
        ],
      },
    ],
  }) as unknown as LayerOptions;

function open(layerOptions: LayerOptions) {
  useViewer.setState({ mapID: "a", device, portable, editToken: "t", hidden: new Set(), layerOptions });
  render(<Layers portable={portable} />);
  fireEvent.click(screen.getByRole("button", { name: "Options Trails" }));
}

const sent = () => {
  const ask = vi.fn((input: RequestInfo | URL) => new Promise<Response>(() => void input));
  vi.stubGlobal("fetch", ask);
  return () => ask.mock.calls.map((call) => Object.fromEntries(new URLSearchParams(String(call[0]).split("?")[1])));
};

describe("Edit layer's Details part", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 327 the app's tabs are General, Styling, Details and Data, and the sheet's row moves off Styling
  it("offers Details as a tab holding the sheet's row, and Styling no longer does", () => {
    open(options([true, true, true]));
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["General", "Styling", "Details"]);
    fireEvent.click(screen.getByRole("tab", { name: "Styling" }));
    expect(document.querySelector(".open-details")).toBeNull();
    expect(screen.getByRole("switch", { name: "Darken in Dark Mode" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    expect(document.querySelector(".open-details")).toBeTruthy();
    expect(screen.queryByRole("switch", { name: "Darken in Dark Mode" })).toBeNull();
  });

  // 327 one switch for the layer, its shapes shown while it is on
  it("shows one Answers taps switch, with the shapes under it while any answers", () => {
    open(options([true, false, false]));
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    expect(screen.getByText("When it is tapped")).toBeTruthy();
    expect((screen.getByRole("switch", { name: "Answers taps" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("switch", { name: "Points" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("switch", { name: "Paths" }) as HTMLInputElement).checked).toBe(false);
  });

  // 327 off for every shape hides them; the switch is off
  it("hides the shapes while none answers", () => {
    open(options([false, false, false]));
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    expect((screen.getByRole("switch", { name: "Answers taps" }) as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByRole("switch", { name: "Points" })).toBeNull();
  });

  // 327 switching it off sends each shape that answers, once, off; the others are left
  it("switches off only the shapes that answer", () => {
    const calls = sent();
    open(options([true, false, true]));
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    fireEvent.click(screen.getByRole("switch", { name: "Answers taps" }));
    expect(calls()[0]).toMatchObject({ layer: "T", details: "taps", kind: "points", on: "0" });
  });

  // 327 switching it on turns every shape on, as the app's switch does
  it("turns every shape on from the one switch", async () => {
    const calls = vi.fn(async (input: RequestInfo | URL) => {
      void input;
      return new Response("{}", { status: 500 });
    });
    vi.stubGlobal("fetch", calls);
    open(options([false, false, false]));
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    fireEvent.click(screen.getByRole("switch", { name: "Answers taps" }));
    await vi.waitFor(() => expect(calls).toHaveBeenCalled());
    expect(String(calls.mock.calls[0]?.[0])).toContain("kind=points");
    expect(String(calls.mock.calls[0]?.[0])).toContain("on=1");
  });

  // 327 one shape is set by its own switch, by its kind
  it("sets one shape by its kind", () => {
    const calls = sent();
    open(options([true, true, true]));
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    fireEvent.click(screen.getByRole("switch", { name: "Areas" }));
    expect(calls()[0]).toMatchObject({ layer: "T", details: "taps", kind: "areas", on: "0" });
  });

  // 327 an older phone lists no taps: no switch, and the part still opens the sheet
  it("offers no taps switch to a phone that lists none", () => {
    const old = options([true]);
    (old.layers[0]!.sections[0]!.layout as DetailsLayout).taps = undefined;
    open(old);
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    expect(screen.queryByRole("switch", { name: "Answers taps" })).toBeNull();
    expect(document.querySelector(".open-details")).toBeTruthy();
  });

  // 327 a layer with nothing to show on Details has no such tab
  it("has no Details tab for a layer without a sheet", () => {
    open({
      layers: [{ id: "T", sections: [{ kind: "switch", part: "styling", key: "x", isOn: false }] }],
    } as unknown as LayerOptions);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["General", "Styling"]);
  });

  // 327 a server's tap requests are the app's Details too, off Data
  it("moves a layer's tap requests from Data to Details", () => {
    open(
      options([true], [
        { kind: "switch", key: "answersFromServer", label: "Answers from the server", part: "data", isOn: true },
        { kind: "switch", key: "offlineDownload", label: "Download for offline", part: "data", isOn: false },
      ] as never),
    );
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["General", "Styling", "Details", "Data"]);
    fireEvent.click(screen.getByRole("tab", { name: "Data" }));
    expect(screen.queryByRole("switch", { name: "Answers from the server" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    expect(screen.getByRole("switch", { name: "Answers from the server" })).toBeTruthy();
  });
});
