import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { DetailsLayoutPanel } from "./DetailsLayoutPanel";

const words = {
  addContent: "Add content",
  addSection: "Add section",
  removeSection: "Remove section",
  sectionTitle: "Title",
  fromTheApp: "From the app",
  name: "Name",
  value: "Value",
  label: "Label",
  link: "Link",
  heading: "Title",
  plain: "Plain",
  box: "Box",
  warning: "Warning",
  used: "2 of 10 content blocks used",
  full: "This layout holds 10 content blocks",
};

const layout = (used = 2): DetailsLayout => ({
  sections: [
    {
      name: "Section 1",
      blocks: [
        { handle: "r1", kind: "rows", name: "Info rows", counts: true },
        { handle: "t1", kind: "text", name: "Text", value: "{note}", style: "box", counts: true },
      ],
    },
    {
      title: "Source",
      name: "Source",
      blocks: [{ handle: "a1", kind: "app", name: "Source and every tag", part: "allTags", counts: false }],
    },
  ],
  used,
  limit: 10,
  parts: [{ handle: "p1", kind: "app", name: "Get in touch", part: "contact", counts: false }],
  keys: ["note", "speed"],
  offers: [
    { id: "rows", title: "Info rows" },
    { id: "text", title: "Text" },
  ],
  words,
});

const asked = () => {
  const ask = vi.fn((input: RequestInfo | URL) => new Promise<Response>(() => void input));
  vi.stubGlobal("fetch", ask);
  return () => new URLSearchParams(String(ask.mock.calls[0]?.[0]).split("?")[1]);
};

const show = (shown = layout()) => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  render(<DetailsLayoutPanel layout={shown} scoped={(query) => ({ layer: "L", ...query })} />);
};

describe("DetailsLayoutPanel", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 29: a block is moved by its place and its handle, so a stale page is refused.
  it("moves the last block of a section into the next one", () => {
    const query = asked();
    show();
    // 95 a block's moves are in its settings, once its card is picked
    fireEvent.click(screen.getByRole("button", { name: /^Text/ }));
    fireEvent.click(screen.getByRole("button", { name: "Move down Text" }));
    const sent = query();
    expect(sent.get("details")).toBe("move");
    expect(sent.get("layer")).toBe("L");
    expect([sent.get("section"), sent.get("block"), sent.get("was")]).toEqual(["0", "1", "t1"]);
    expect([sent.get("toSection"), sent.get("toPlace")]).toEqual(["1", "0"]);
  });

  // 29: the first block of the first section has nowhere to go up to.
  it("offers no move up for the very first block", () => {
    show();
    expect((screen.getByRole("button", { name: "Move up Info rows" }) as HTMLButtonElement).disabled).toBe(true);
  });

  // 29
  it("removes a block by its handle", () => {
    const query = asked();
    show();
    fireEvent.click(screen.getByRole("button", { name: "Remove Source and every tag" }));
    expect([query().get("details"), query().get("section"), query().get("was")]).toEqual(["remove", "1", "a1"]);
  });

  // 29: a new block goes at the foot of its section, with the fields its kind needs.
  it("adds a text block at the foot of the section", () => {
    const query = asked();
    show();
    // 95 the section's dashed Add content opens the picker under it
    fireEvent.click(screen.getAllByRole("button", { name: "Add content" })[0]!);
    const [first] = screen.getAllByRole("combobox", { name: "Add content" });
    fireEvent.change(first!, { target: { value: "text" } });
    const button = screen
      .getAllByRole("button", { name: "Add content" })
      .find((each) => !each.classList.contains("add-content-toggle")) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    // The new block's value offers the layer's keys, which makes it a combobox.
    fireEvent.change(screen.getByRole("combobox", { name: "Value" }), { target: { value: "{speed}" } });
    fireEvent.click(button);
    const sent = query();
    expect([sent.get("details"), sent.get("kind"), sent.get("value")]).toEqual(["add", "text", "{speed}"]);
    expect([sent.get("section"), sent.get("place")]).toEqual(["0", "2"]);
  });

  // 29: a full layout offers only the app's parts, which do not count.
  it("offers only the app's parts once the layout is full", () => {
    show(layout(10));
    fireEvent.click(screen.getAllByRole("button", { name: "Add content" })[0]!);
    const [first] = screen.getAllByRole("combobox", { name: "Add content" });
    const offered = Array.from((first as HTMLSelectElement).options).map((option) => option.value);
    expect(offered).toEqual(["", "app:contact"]);
    expect(screen.getByText("This layout holds 10 content blocks")).toBeTruthy();
  });

  // 79: the preview of a sample point; 95 in W16's third pane, beside the layout and its settings.
  it("puts the preview of a sample point in its own pane", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    show({ ...layout(), samples: [{ caption: "Hut · Feature 1 of 1", properties: { note: "Open" } }] });
    const preview = screen.getByRole("group", { name: "Preview" });
    expect(preview.textContent).toContain("Hut · Feature 1 of 1");
    expect(preview.closest(".preview-pane")).toBeTruthy();
  });

  // 95 with no point to fill it, the sheet says so in the phone's words
  it("says so when the layer has no point to preview", () => {
    show({ ...layout(), sampleNote: "No point yet" });
    expect(screen.getByText("No point yet").closest(".preview-pane")).toBeTruthy();
  });

  // 95 a picked card is pressed, and its settings take the middle pane
  it("shows the picked block's settings beside the layout", () => {
    show();
    const text = screen.getByRole("button", { name: /^Text/ });
    expect(text.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(text);
    expect(text.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".settings-pane")?.textContent).toContain("Text");
    expect(screen.getByRole("combobox", { name: "Text" })).toBeTruthy();
  });

  // 309: Reset is asked twice, as the app asks it, and sends nothing the first time
  it("resets the layout on the second press only", () => {
    const query = asked();
    show({ ...layout(), reset: { button: "Reset Details", confirm: "Tap again to reset", note: "Puts back" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset Details" }));
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Tap again to reset" }));
    expect(query().get("details")).toBe("reset");
    expect(query().get("layer")).toBe("L");
    expect(screen.getByRole("button", { name: "Reset Details" })).toBeTruthy();
  });

  // 309: a press, then a press away, leaves the layout alone
  it("sends nothing when Reset is pressed and then pressed back", () => {
    asked();
    show({ ...layout(), reset: { button: "Reset Details", confirm: "Tap again to reset", note: "Puts back" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset Details" }));
    fireEvent.click(screen.getByRole("button", { name: "Tap again to reset" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset Details" }));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  // 309: an older phone sends no Reset
  it("offers no Reset from a phone that sends none", () => {
    show();
    expect(document.querySelector(".layout-reset")).toBeNull();
  });

  // 309: the app's picker offers the Connection card, added with the key its delay is read from
  it("adds a Connection card with its delay key", () => {
    const query = asked();
    show({
      ...layout(),
      offers: [{ id: "connectionCard", title: "Connection card" }],
      choices: { cardParts: [{ id: "delay", title: "Delay in minutes" }] },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Add content" })[0]!);
    const [first] = screen.getAllByRole("combobox", { name: "Add content" });
    fireEvent.change(first!, { target: { value: "connectionCard" } });
    const button = screen
      .getAllByRole("button", { name: "Add content" })
      .find((each) => !each.classList.contains("add-content-toggle")) as HTMLButtonElement;
    // an empty card is not kept by the phone, so one with no key is not sent
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByRole("combobox", { name: "Delay in minutes" }), { target: { value: "{delay}" } });
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    const sent = query();
    expect([sent.get("details"), sent.get("kind"), sent.get("value"), sent.get("section"), sent.get("place")]).toEqual([
      "add",
      "connectionCard",
      "{delay}",
      "0",
      "2",
    ]);
  });

  // 309: Get in touch lists the keys the app fills it from, and Set its keys turns it into rows
  it("turns a part with keys into rows by its handle", () => {
    const query = asked();
    const held = layout();
    held.sections[1]!.blocks.push({
      handle: "g1",
      kind: "app",
      name: "Get in touch",
      part: "contact",
      counts: false,
      settings: {
        partKeys: [
          { index: 0, title: "Call", value: "{phone}" },
          { index: 1, title: "Website", value: "{website}" },
        ],
      },
    });
    show({ ...held, words: { ...words, setKeys: "Set its keys", partKeysNote: "The app fills this" } });
    fireEvent.click(screen.getByRole("button", { name: /^Get in touch/ }));
    expect(screen.getByText("{phone}")).toBeTruthy();
    expect(screen.getByText("The app fills this")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Set its keys" }));
    const sent = query();
    expect([sent.get("details"), sent.get("section"), sent.get("block"), sent.get("was")]).toEqual([
      "partRows",
      "1",
      "1",
      "g1",
    ]);
  });

  // 309: a part the app fills from no key has nothing to set
  it("offers no Set its keys on a part with no keys", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /^Source and every tag/ }));
    expect(screen.queryByRole("button", { name: "Set its keys" })).toBeNull();
  });

  // 309: the app's Use key menu: a field that reads a key offers the layer's keys as {key}
  it("offers the layer's keys to the fields that read one", () => {
    const held = layout();
    held.sections[0]!.blocks[0] = {
      handle: "r1",
      kind: "rows",
      name: "Info rows",
      counts: true,
      settings: {
        look: "nameAboveValue",
        icons: true,
        hidesEmpty: true,
        rows: [{ index: 0, title: "Speed", value: "{speed}" }],
      },
    };
    show({ ...held, header: { title: "{note}", layerSymbol: "tram" }, words: { ...words, header: "Header" } });
    const offered = Array.from(document.querySelectorAll("#layout-keys option")).map((one) =>
      one.getAttribute("value"),
    );
    expect(offered).toEqual(["{note}", "{speed}"]);
    expect(screen.getByRole("combobox", { name: /Header/ }).getAttribute("list")).toBe("layout-keys");
    fireEvent.click(screen.getByRole("button", { name: /^Info rows/ }));
    expect(screen.getByRole("combobox", { name: "Value 1" }).getAttribute("list")).toBe("layout-keys");
  });

  // 309: a layer with no key offers none
  it("offers no key where the layer has none", () => {
    show({ ...layout(), keys: [] });
    expect(document.querySelectorAll("#layout-keys option")).toHaveLength(0);
  });
});
