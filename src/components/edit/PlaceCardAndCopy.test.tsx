import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout, PlaceCardSpec } from "@/lib/types";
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
  used: "2 of 10",
  full: "Full",
  card: "What the card shows",
  weatherKeysNote: "Each part shows its key",
  closesSoon: "Closes soon",
  closesSoonNote: "Open turns to Closes soon this long before closing.",
  noKeyShown: "No key set",
};

const parts = ["picture", "kind", "cuisine", "hours", "rating", "reviews", "price", "highlights", "address"];

const placed: PlaceCardSpec = {
  kindKey: "amenity",
  hoursKey: "opening_hours",
  addressKey: "{addr:street} {addr:housenumber}",
};

const layout = (extra: Partial<DetailsLayout> = {}, card: PlaceCardSpec = placed): DetailsLayout => ({
  sections: [
    {
      name: "Section 1",
      blocks: [{ handle: "p1", kind: "placeCard", name: "Place card", counts: true, settings: { place: card } }],
    },
  ],
  used: 1,
  limit: 10,
  parts: [],
  keys: ["amenity", "rating", "opening_hours"],
  offers: [
    { id: "placeCard", title: "Place card" },
    { id: "text", title: "Text" },
  ],
  words,
  choices: {
    placeParts: parts.map((part) => ({ id: `${part}Key`, title: `T ${part}`, detail: `note ${part}` })),
    placeHints: parts.map((part) => ({ id: `${part}Key`, title: `{${part}}` })),
  },
  ...extra,
});

const asked = () => {
  const ask = vi.fn((input: RequestInfo | URL) => new Promise<Response>(() => void input));
  vi.stubGlobal("fetch", ask);
  return {
    last: () => new URLSearchParams(String(ask.mock.calls.at(-1)?.[0]).split("?")[1]),
    count: () => ask.mock.calls.length,
  };
};

const show = (shown: DetailsLayout) => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  render(<DetailsLayoutPanel layout={shown} scoped={(query) => ({ layer: "L", ...query })} />);
};

const copy = {
  siblings: 2,
  button: "Copy Details to 2 other layers",
  confirm: "Tap again to lay out 2 layers like this",
  done: "The map's 2 other layers show this now.",
  note: "Lays out the map's other layers from the same source as this one.",
};

describe("the place card in the editor", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 288 the page could not add the place card the app's Add content offers (3667)
  it("adds a place card without asking for a key, the phone fills in the app's own", () => {
    const query = asked();
    show(layout());
    fireEvent.click(screen.getByRole("button", { name: "Add content" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Add content" }), { target: { value: "placeCard" } });
    expect(document.querySelectorAll(".add-content input")).toHaveLength(0);
    fireEvent.click(screen.getAllByRole("button", { name: "Add content" }).at(-1)!);
    expect(Object.fromEntries(query.last())).toEqual({
      layer: "L",
      details: "add",
      section: "0",
      place: "1",
      kind: "placeCard",
    });
  });

  it("offers Place card only where the phone lists it", () => {
    show(layout({ offers: [{ id: "text", title: "Text" }] }));
    fireEvent.click(screen.getByRole("button", { name: "Add content" }));
    const options = [...screen.getByRole("combobox", { name: "Add content" }).querySelectorAll("option")];
    expect(options.map((option) => option.value)).not.toContain("placeCard");
  });

  // 288 each part shows its key as the app's settings do, and says so where it has none
  it("lists every part with its key shown in braces and a note, or that it has none", () => {
    show(layout());
    fireEvent.click(screen.getByRole("button", { name: /^Place card/ }));
    const fields = document.querySelectorAll(".place-fields [data-part]");
    expect([...fields].map((field) => field.getAttribute("data-part"))).toEqual(parts.map((part) => `${part}Key`));
    expect((screen.getByRole("combobox", { name: "T kind" }) as HTMLInputElement).value).toBe("{amenity}");
    expect((screen.getByRole("combobox", { name: "T address" }) as HTMLInputElement).value).toBe(
      "{addr:street} {addr:housenumber}",
    );
    expect(screen.getByRole("combobox", { name: "T rating" }).getAttribute("placeholder")).toBe("{rating}");
    const kind = document.querySelector("[data-part='kindKey']")!;
    expect(kind.textContent).toContain("note kind");
    expect(document.querySelector("[data-part='ratingKey']")!.textContent).toContain("No key set");
  });

  // 288 a part's key is sent with the whole card, a lone {key} kept bare, and clearing it sends none
  it("sends the card whole with a key set, bare, or cleared", () => {
    const query = asked();
    show(layout());
    fireEvent.click(screen.getByRole("button", { name: /^Place card/ }));
    const rating = screen.getByRole("combobox", { name: "T rating" });
    fireEvent.change(rating, { target: { value: "{rating}" } });
    fireEvent.blur(rating);
    let sent = query.last();
    expect([sent.get("details"), sent.get("section"), sent.get("block"), sent.get("was")]).toEqual([
      "placeCard",
      "0",
      "0",
      "p1",
    ]);
    expect(JSON.parse(sent.get("card") ?? "")).toEqual({ ...placed, ratingKey: "rating" });

    const price = screen.getByRole("combobox", { name: "T price" });
    fireEvent.change(price, { target: { value: "{cost} {currency}" } });
    fireEvent.blur(price);
    expect(JSON.parse(query.last().get("card") ?? "").priceKey).toBe("{cost} {currency}");

    const kind = screen.getByRole("combobox", { name: "T kind" });
    fireEvent.change(kind, { target: { value: "" } });
    fireEvent.blur(kind);
    sent = query.last();
    expect(JSON.parse(sent.get("card") ?? "").kindKey).toBeNull();
  });

  // 306 a second field committed before the page re-reads the listing dropped the first one
  it("sends a second field on top of the first, with no re-read between", () => {
    const query = asked();
    show(layout());
    fireEvent.click(screen.getByRole("button", { name: /^Place card/ }));
    const rating = screen.getByRole("combobox", { name: "T rating" });
    fireEvent.change(rating, { target: { value: "{stars}" } });
    fireEvent.blur(rating);
    const closes = screen.getByRole("spinbutton", { name: "Closes soon" });
    fireEvent.change(closes, { target: { value: "45" } });
    fireEvent.blur(closes);
    expect(query.count()).toBe(2);
    expect(JSON.parse(query.last().get("card") ?? "")).toEqual({
      ...placed,
      ratingKey: "stars",
      closesSoonMinutes: 45,
    });
  });

  // 306 once the phone's listing changes, the page builds on that listing again
  it("builds on the phone's listing once it has come back", () => {
    const query = asked();
    useViewer.setState({ mapID: "a", editToken: "t" });
    const panel = (shown: DetailsLayout) => (
      <DetailsLayoutPanel layout={shown} scoped={(asking) => ({ layer: "L", ...asking })} />
    );
    const { rerender } = render(panel(layout()));
    fireEvent.click(screen.getByRole("button", { name: /^Place card/ }));
    const rating = screen.getByRole("combobox", { name: "T rating" });
    fireEvent.change(rating, { target: { value: "{stars}" } });
    fireEvent.blur(rating);
    // 375 the listing counts once every change sent is answered
    act(() => useViewer.setState({ layoutAsks: { waiting: 0, round: 1 } }));
    rerender(panel(layout({}, { ...placed, ratingKey: "rating", priceKey: "cost" })));
    const closes = screen.getByRole("spinbutton", { name: "Closes soon" });
    fireEvent.change(closes, { target: { value: "45" } });
    fireEvent.blur(closes);
    expect(JSON.parse(query.last().get("card") ?? "")).toEqual({
      ...placed,
      ratingKey: "rating",
      priceKey: "cost",
      closesSoonMinutes: 45,
    });
  });

  // 288 Closes soon: the app's stepper runs 0 to 120 and 30 is its default, stored as none
  it.each([
    ["45", 45],
    ["30", null],
    ["0", 0],
    ["500", 120],
    ["-10", 0],
    ["", null],
    ["abc", null],
    ["22.6", 23],
  ])("sets Closes soon from %j as %j", (typed, stored) => {
    const query = asked();
    show(layout());
    fireEvent.click(screen.getByRole("button", { name: /^Place card/ }));
    const field = screen.getByRole("spinbutton", { name: "Closes soon" });
    fireEvent.change(field, { target: { value: typed } });
    fireEvent.blur(field);
    expect(query.count()).toBe(1);
    expect(JSON.parse(query.last().get("card") ?? "").closesSoonMinutes).toBe(stored);
  });

  it("shows a held Closes soon and the note under it", () => {
    show(layout({}, { ...placed, closesSoonMinutes: 45 }));
    fireEvent.click(screen.getByRole("button", { name: /^Place card/ }));
    expect((screen.getByRole("spinbutton", { name: "Closes soon" }) as HTMLInputElement).value).toBe("45");
    expect(screen.getByText(words.closesSoonNote)).toBeTruthy();
  });

  it("shows a card the phone sent with no key and no Closes soon", () => {
    show(layout({}, {}));
    fireEvent.click(screen.getByRole("button", { name: /^Place card/ }));
    expect(document.querySelectorAll(".place-fields [data-part]")).toHaveLength(9);
    expect((screen.getByRole("spinbutton", { name: "Closes soon" }) as HTMLInputElement).value).toBe("30");
  });
});

describe("Copy to the map's other layers", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 288 3478 the app copies a layout to the layers from the same source; the page did not offer it
  it("asks twice, as the app does, then sends details=copy once and says it is done", () => {
    const query = asked();
    show(layout({ copy }));
    expect(screen.getByText(copy.note)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: copy.button }));
    expect(query.count()).toBe(0);
    expect(screen.queryByRole("button", { name: copy.button })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: copy.confirm }));
    expect(query.count()).toBe(1);
    expect(Object.fromEntries(query.last())).toEqual({ layer: "L", details: "copy" });
    expect(screen.getByText(copy.done)).toBeTruthy();
    expect(screen.getByRole("button", { name: copy.button })).toBeTruthy();
  });

  it("is left out where the phone lists no sibling layer, or is older", () => {
    show(layout());
    expect(document.querySelector("[data-part='copy']")).toBeNull();
    resetViewer();
    document.body.innerHTML = "";
    show(layout({ copy: null }));
    expect(document.querySelector("[data-part='copy']")).toBeNull();
  });

  it("goes back to asking once when the first tap is taken back by a second one", () => {
    const query = asked();
    show(layout({ copy }));
    fireEvent.click(screen.getByRole("button", { name: copy.button }));
    // the confirming tap sends; a layout that moved on drops no request before it
    fireEvent.click(screen.getByRole("button", { name: copy.confirm }));
    fireEvent.click(screen.getByRole("button", { name: copy.button }));
    expect(query.count()).toBe(1);
  });
});
