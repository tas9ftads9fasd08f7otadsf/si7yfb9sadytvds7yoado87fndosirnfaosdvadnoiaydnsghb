import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { AssetsPanel } from "./AssetsPanel";

const words: Record<string, string> = {
  assets: "Assets",
  assetsTotals: "{count} pictures · {unused} not used",
  assetsFilter: "Show",
  assets_all: "All",
  assets_files: "Files",
  assets_links: "Links",
  assets_unused: "Not used",
  assetUsed: "Used {count}×",
  assetNotUsed: "Not used",
  assetsNone: "No pictures here.",
  assetPick: "Pick a picture",
  addPictureFile: "Add from a file",
  addPictureLink: "Link to a picture",
  assetOffline: "Keep offline",
  assetOne: "Picture",
  assetName: "Name",
  assetRenameNote: "Renaming changes every use.",
  assetUsedIn: "Used in",
  assetReplace: "Replace",
  assetDuplicate: "Duplicate",
  assetDelete: "Delete",
  assetDeleteNote: "Its uses then show an empty frame.",
  assetBytes: "{bytes} bytes · {width}×{height}",
  assetBadName: "Use a-z, 0-9 and dashes, up to 40.",
  assetNameTaken: "That name is taken.",
  assetBadLink: "A link starts with https://",
  assetWrongType: "Only PNG, SVG or JPG",
  assetTooBig: "Over 2 MB",
};

const assets = [
  { name: "tram", file: "assets/tram.png", bytes: 6144, width: 96, height: 96 },
  { name: "logo", url: "https://example.org/logo.png" },
  { name: "spare", file: "assets/spare.png", bytes: 10 },
];

const layout: DetailsLayout = {
  sections: [
    {
      name: "Section 1",
      title: "Stop",
      blocks: [
        { handle: "i1", kind: "image", name: "Picture", counts: true, settings: { picture: { asset: "tram" } } },
        {
          handle: "i2",
          kind: "image",
          name: "Picture",
          counts: true,
          settings: { picture: { byValue: { key: "type", map: { x: "tram" }, otherwise: "logo" } } },
        },
      ],
    },
  ],
  used: 2,
  limit: 10,
  parts: [],
  keys: [],
  offers: [],
  assets,
  words,
};

const listing = {
  assets,
  limits: { file: 2097152, layer: 10485760 },
  accepts: ["image/png", "image/svg+xml", "image/jpeg"],
};

let calls: string[] = [];
const phone = () => {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${String(input)}`);
      return String(input).includes("/assets")
        ? new Response(JSON.stringify(listing))
        : new Response("", { status: 409 });
    }),
  );
};

const show = async () => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  phone();
  render(<AssetsPanel layout={layout} layerID="L" />);
  await waitFor(() => expect(calls).toContain("GET /riki/v1/maps/a/assets?layer=L"));
};

const card = (name: string) => document.querySelector(`.asset-card[data-asset='${name}']`) as HTMLElement;

describe("AssetsPanel", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 260 A2: the grid names each picture and how often it is used
  it("lists the pictures with how often each is used, and the totals", async () => {
    await show();
    expect(within(card("tram")).getByText("Used 2×")).toBeTruthy();
    expect(within(card("logo")).getByText("Used 1×")).toBeTruthy();
    expect(within(card("spare")).getByText("Not used")).toBeTruthy();
    expect(document.querySelector("[data-totals]")?.textContent).toBe("3 pictures · 1 not used");
  });

  it("filters by files, links and not used", async () => {
    await show();
    const shown = () => [...document.querySelectorAll(".asset-card")].map((each) => each.getAttribute("data-asset"));
    fireEvent.click(screen.getByRole("button", { name: "Files" }));
    expect(shown()).toEqual(["tram", "spare"]);
    fireEvent.click(screen.getByRole("button", { name: "Links" }));
    expect(shown()).toEqual(["logo"]);
    fireEvent.click(screen.getByRole("button", { name: "Not used" }));
    expect(shown()).toEqual(["spare"]);
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(shown()).toHaveLength(3);
  });

  it("thumbnails a file by the phone's address and a link by its own", async () => {
    await show();
    expect(card("tram").querySelector("[data-src]")?.getAttribute("data-src")).toBe(
      "/riki/v1/maps/a/assets/tram/file?layer=L",
    );
    expect(card("logo").querySelector("[data-src]")?.getAttribute("data-src")).toBe("https://example.org/logo.png");
  });

  // 260 A3: one picture's page
  it("opens one picture with its reference and where it is used", async () => {
    await show();
    fireEvent.click(card("tram"));
    expect(screen.getByText("asset:tram")).toBeTruthy();
    const used = within(document.querySelector(".used-in") as HTMLElement);
    expect(used.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Stop · Picture", "Stop · Picture"]);
    expect(screen.getByText("6144 bytes · 96×96")).toBeTruthy();
  });

  it("renames through the phone and refuses a name the format does not allow or one taken", async () => {
    await show();
    fireEvent.click(card("tram"));
    const name = screen.getByRole("textbox", { name: "Name" });
    fireEvent.change(name, { target: { value: "Tram 2" } });
    expect(useViewer.getState().notice).toBe("Use a-z, 0-9 and dashes, up to 40.");
    fireEvent.change(name, { target: { value: "logo" } });
    expect(useViewer.getState().notice).toBe("That name is taken.");
    expect(calls.filter((call) => call.includes("/rename"))).toEqual([]);

    fireEvent.change(name, { target: { value: "tram-old" } });
    await waitFor(() => expect(calls).toContain("POST /riki/v1/maps/a/assets/tram/rename?layer=L&to=tram-old"));
  });

  it("duplicates under a free name and deletes", async () => {
    await show();
    fireEvent.click(card("tram"));
    fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));
    await waitFor(() => expect(calls).toContain("POST /riki/v1/maps/a/assets?layer=L&name=tram-copy&copyOf=tram"));
    fireEvent.click(card("tram"));
    expect(screen.getByText("Its uses then show an empty frame.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls).toContain("DELETE /riki/v1/maps/a/assets/tram?layer=L"));
  });

  it("adds a link named from its path, keeping a key-free one offline on request", async () => {
    await show();
    const link = screen.getByRole("textbox", { name: "Link to a picture" });
    fireEvent.change(link, { target: { value: "http://example.org/a.png" } });
    fireEvent.click(screen.getByRole("button", { name: "Link to a picture" }));
    expect(useViewer.getState().notice).toBe("A link starts with https://");

    fireEvent.change(link, { target: { value: "https://example.org/img/Arriva%20Bus.png" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Keep offline" }));
    fireEvent.click(screen.getByRole("button", { name: "Link to a picture" }));
    await waitFor(() =>
      expect(calls.filter((call) => call.startsWith("POST"))).toEqual([expect.stringContaining("name=arriva-bus")]),
    );
    expect(calls.at(-1)).toContain("offline=1");
  });

  it("offers no offline copy of a link that holds a key", async () => {
    await show();
    fireEvent.change(screen.getByRole("textbox", { name: "Link to a picture" }), {
      target: { value: "https://example.org/stops/{stop_id}.jpg" },
    });
    expect(screen.queryByRole("checkbox", { name: "Keep offline" })).toBeNull();
  });

  it("refuses a file over two megabytes without asking the phone", async () => {
    await show();
    const before = calls.length;
    const input = document.querySelector("[data-add-picture-file]") as HTMLInputElement;
    const big = new File(["x"], "big.png", { type: "image/png" });
    Object.defineProperty(big, "size", { value: 2 * 1024 * 1024 + 1 });
    fireEvent.change(input, { target: { files: [big] } });
    expect(useViewer.getState().notice).toBe("Over 2 MB");
    expect(calls).toHaveLength(before);
  });
});

const sets = {
  title: "Import a set from a link",
  address: "Address",
  note: "The address of a .laysets folder or of its laysets.json.",
  fetching: "Downloading the set…",
  commit: "Import",
};

const setPhone = (answer: (url: string) => Response | Promise<Response>) => {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${String(input)}`);
      if (init?.method === "POST") return answer(String(input));
      return new Response(JSON.stringify({ ...listing, sets }));
    }),
  );
};

const showSets = async (answer: (url: string) => Response | Promise<Response>) => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  setPhone(answer);
  render(<AssetsPanel layout={layout} layerID="L" />);
  return screen.findByRole("form", { name: "Import a set from a link" });
};

describe("AssetsPanel's Import a set from a link", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 314 the phone fetches the set; the form says so while it waits, then shows the new pictures
  it("sends the address as set= and lists the pictures the phone answers", async () => {
    let finish: (response: Response) => void = () => {};
    const form = await showSets(() => new Promise((resolve) => (finish = resolve)));
    const field = within(form).getByRole("textbox", { name: "Address" });
    expect(within(form).getByRole("button", { name: "Import" })).toHaveProperty("disabled", true);
    fireEvent.change(field, { target: { value: " https://example.org/transit.laysets " } });
    fireEvent.click(within(form).getByRole("button", { name: "Import" }));
    await waitFor(() =>
      expect(calls).toContain("POST /riki/v1/maps/a/assets?layer=L&set=https%3A%2F%2Fexample.org%2Ftransit.laysets"),
    );
    expect(within(form).getByRole("status").textContent).toBe("Downloading the set…");
    expect(form.getAttribute("aria-busy")).toBe("true");
    expect(field).toHaveProperty("disabled", true);
    finish(
      new Response(JSON.stringify({ ...listing, sets, assets: [...assets, { name: "bus", file: "assets/bus.png" }] })),
    );
    await waitFor(() => expect(card("bus")).toBeTruthy());
    expect(within(form).getByRole("status").textContent).toBe(sets.note);
    expect(field).toHaveProperty("value", "");
  });

  // 314 a refused set keeps the address so it can be corrected, and says the phone's words
  it("keeps the address and shows the phone's words when the set is refused", async () => {
    const form = await showSets(
      () => new Response("The set could not be downloaded. Try again when online", { status: 502 }),
    );
    const field = within(form).getByRole("textbox", { name: "Address" });
    fireEvent.change(field, { target: { value: "https://example.org/gone.laysets" } });
    fireEvent.click(within(form).getByRole("button", { name: "Import" }));
    await waitFor(() =>
      expect(useViewer.getState().notice).toBe("The set could not be downloaded. Try again when online"),
    );
    expect(field).toHaveProperty("value", "https://example.org/gone.laysets");
    expect(within(form).getByRole("button", { name: "Import" })).toHaveProperty("disabled", false);
  });

  // 314 an older phone sends no words for it and would refuse set=
  it("is not offered by a phone that sends no set words", async () => {
    await show();
    expect(screen.queryByRole("form", { name: "Import a set from a link" })).toBeNull();
  });
});
