import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailPicture, DetailsLayout } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { DetailsLayoutPanel } from "./DetailsLayoutPanel";

const words = {
  addContent: "Add content",
  name: "Name",
  value: "Value",
  label: "Label",
  link: "Link",
  heading: "Title",
  used: "1 of 10",
  full: "Full",
  look: "Look",
  hidesText: "Hide when empty",
  icon: "Icon",
  pictureFrom: "Picture from",
  fromAsset: "Layer asset",
  fromValue: "By value",
  fromData: "From data",
  fromDataNote: "The key or address the data holds.",
  pictureAsset: "Asset",
  pictureKey: "Key of the value",
  pictureValue: "Value to match",
  pictureOtherwise: "Anything else",
  pictureOtherwiseData: "When it does not load",
  pictureNone: "No picture",
  addValue: "Add value",
  removeValue: "Remove value",
  pictureChecks: "Each point",
  addPictureFile: "Add from a file",
  assetWrongType: "Only PNG, SVG or JPG",
  assetTooBig: "Over 2 MB",
};

const assets = [
  { name: "tram", file: "assets/tram.png" },
  { name: "bus", file: "assets/bus.png" },
];

const layout = (picture?: DetailPicture, withAssets = true): DetailsLayout => ({
  sections: [
    {
      name: "Section 1",
      blocks: [
        {
          handle: "i1",
          kind: "image",
          name: "Picture",
          value: "{photo}",
          counts: true,
          settings: { hides: true, look: "wide", picture },
        },
      ],
    },
  ],
  used: 1,
  limit: 10,
  parts: [],
  keys: ["type", "photo"],
  offers: [],
  ...(withAssets ? { assets } : {}),
  choices: {
    pictureLooks: [
      { id: "icon", title: "Icon" },
      { id: "wide", title: "Wide picture" },
    ],
  },
  samples: [
    { caption: "A", properties: { type: "tram" } },
    { caption: "B", properties: { type: "boat" } },
  ],
  words,
});

const asked = () => {
  const ask = vi.fn((input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>(() => void [input, init]));
  vi.stubGlobal("fetch", ask);
  return {
    query: () => Object.fromEntries(new URLSearchParams(String(ask.mock.calls.at(-1)?.[0]).split("?")[1])),
    calls: ask.mock.calls,
  };
};

const show = (shown: DetailsLayout) => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  render(<DetailsLayoutPanel layout={shown} scoped={(query) => ({ layer: "L", ...query })} />);
  fireEvent.click(screen.getByRole("button", { name: /^Picture/ }));
};

describe("Picture block", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 260 an old image block, with no picture, still reads its link
  it("keeps an image with no picture as From data, with its link", () => {
    show(layout());
    expect((screen.getByRole("combobox", { name: "Picture from" }) as HTMLSelectElement).value).toBe("fromData");
    expect(screen.getByRole("textbox", { name: "Link" })).toBeTruthy();
  });

  it("offers no sources on a phone that keeps no assets", () => {
    show(layout(undefined, false));
    expect(screen.queryByRole("combobox", { name: "Picture from" })).toBeNull();
  });

  it("switches to a layer asset, the first one", () => {
    const { query } = asked();
    show(layout());
    fireEvent.change(screen.getByRole("combobox", { name: "Picture from" }), { target: { value: "asset" } });
    expect(query()).toMatchObject({
      details: "picture",
      section: "0",
      block: "0",
      was: "i1",
      source: "asset",
      asset: "tram",
      look: "wide",
    });
  });

  // 306 the look change builds on the asset just picked, not on the listing before it
  it("picks one asset by its tile and sets the look", () => {
    const { query } = asked();
    show(layout({ asset: "tram" }));
    expect(screen.queryByRole("textbox", { name: "Link" })).toBeNull();
    const group = within(screen.getByRole("group", { name: "Asset" }));
    expect(group.getByRole("button", { name: "tram" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(group.getByRole("button", { name: "bus" }));
    expect(query()).toMatchObject({ source: "asset", asset: "bus" });
    fireEvent.change(screen.getByRole("combobox", { name: "Look" }), { target: { value: "icon" } });
    expect(query()).toMatchObject({ source: "asset", asset: "bus", look: "icon" });
  });

  // 260 By value: a key's value picks an asset, then Anything else
  // 306 each change carries the values added before the phone's listing came back
  it("maps a key's values to assets and says what each point shows", () => {
    const { query } = asked();
    show(layout({ byValue: { key: "type", map: { tram: "tram" }, otherwise: "bus" } }));
    const picks = within(screen.getByRole("list", { name: "Each point" }));
    expect(picks.getByText("A").parentElement?.textContent).toContain("tram");
    expect(picks.getByText("B").parentElement?.textContent).toContain("bus");

    fireEvent.change(screen.getByRole("textbox", { name: "Value to match" }), { target: { value: "boat" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Asset" }), { target: { value: "bus" } });
    fireEvent.click(screen.getByRole("button", { name: "Add value" }));
    expect(query()).toMatchObject({ source: "byValue", key: "type", otherwise: "bus" });
    expect(JSON.parse(query().map ?? "")).toEqual({ tram: "tram", boat: "bus" });

    fireEvent.click(screen.getByRole("button", { name: "Remove value tram" }));
    expect(JSON.parse(query().map ?? "")).toEqual({ boat: "bus" });
    fireEvent.change(screen.getByRole("combobox", { name: "Anything else" }), { target: { value: "" } });
    expect(query().otherwise).toBe("");
    expect(JSON.parse(query().map ?? "")).toEqual({ boat: "bus" });
  });

  // 306 From data follows the By value just sent, whose listing has not come back
  it("starts By value on the layer's first key, and From data keeps an asset for when it fails", () => {
    const { query } = asked();
    show(layout());
    fireEvent.change(screen.getByRole("combobox", { name: "Picture from" }), { target: { value: "byValue" } });
    expect(query()).toMatchObject({ source: "byValue", key: "type", map: "{}" });
    fireEvent.change(screen.getByRole("combobox", { name: "Picture from" }), { target: { value: "fromData" } });
    expect(query()).toMatchObject({ source: "fromData", otherwise: "" });
    fireEvent.change(screen.getByRole("combobox", { name: "When it does not load" }), { target: { value: "bus" } });
    expect(query()).toMatchObject({ source: "fromData", otherwise: "bus" });
  });

  it("refuses a file of another type before asking the phone", () => {
    const { calls } = asked();
    show(layout({ asset: "tram" }));
    const input = document.querySelector("[data-add-picture-file]") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "a.gif", { type: "image/gif" })] } });
    expect(useViewer.getState().notice).toBe("Only PNG, SVG or JPG");
    expect(calls.filter(([input]) => String(input).includes("/assets"))).toHaveLength(0);
  });

  // 260 a new picture is added into the layer and picked at once
  it("adds a file into the layer and then picks it", async () => {
    const listing = {
      assets: [...assets, { name: "ferry", file: "assets/ferry.png" }],
      limits: { file: 2097152, layer: 10485760 },
      accepts: [],
    };
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const path = String(input);
        calls.push(`${init?.method ?? "GET"} ${path}`);
        if (path.includes("/assets")) return new Response(JSON.stringify(listing));
        return new Response("", { status: path.includes("/details") ? 204 : 409 });
      }),
    );
    show(layout({ asset: "tram" }));
    const input = document.querySelector("[data-add-picture-file]") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "Ferry.PNG", { type: "image/png" })] } });
    await waitFor(() => expect(calls.some((call) => call.includes("details=picture"))).toBe(true));
    expect(calls).toContain("POST /riki/v1/maps/a/assets?layer=L&name=ferry");
    expect(calls.find((call) => call.includes("details=picture"))).toContain("asset=ferry");
  });
});
