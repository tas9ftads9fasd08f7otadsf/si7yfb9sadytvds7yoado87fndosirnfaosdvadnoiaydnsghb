import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DetailsLayout } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { DetailsLayoutPanel } from "./DetailsLayoutPanel";
import { KeyChips, keyHint, keyTitle, pickedText, readsKey } from "./KeyChips";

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
  used: "1 of 10",
  full: "Full",
  useKey: "Use {key}",
  allKeys: "All keys and their values",
  keyName: "Name",
};

const panel = (extra: Partial<DetailsLayout> = {}): DetailsLayout => ({
  sections: [
    {
      name: "Section 1",
      blocks: [{ handle: "t1", kind: "text", name: "Text", value: "{note}", style: "box", counts: true }],
    },
  ],
  used: 1,
  limit: 10,
  parts: [],
  keys: ["note", "speed", "riki_name"],
  offers: [{ id: "text", title: "Text" }],
  words,
  samples: [{ caption: "Tram 3", properties: { note: "Late again today, sorry", speed: "40" } }],
  ...extra,
});

const asked = () => {
  const ask = vi.fn((input: RequestInfo | URL) => new Promise<Response>(() => void input));
  vi.stubGlobal("fetch", ask);
  return {
    all: () => ask.mock.calls.map((call) => new URLSearchParams(String(call[0]).split("?")[1])),
  };
};

const show = (shown: DetailsLayout) => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  render(<DetailsLayoutPanel layout={shown} scoped={(query) => ({ layer: "L", ...query })} />);
  fireEvent.click(screen.getByRole("button", { name: /^Text/ }));
};

describe("the Use key chips' rules", () => {
  // 313 a chip adds its key after what is written, as the app's composing FeatureKeyField does
  it("adds a key after the text, or writes it alone into an empty field", () => {
    expect(pickedText("Speed", "speed", true)).toBe("Speed {speed}");
    expect(pickedText("  ", "speed", true)).toBe("{speed}");
    expect(pickedText("{note}", "speed", false)).toBe("{speed}");
  });

  it("knows a key as chosen once the text reads it, a lone key only when it is the whole field", () => {
    expect(readsKey("Late {note}", "note", true)).toBe(true);
    expect(readsKey("Late {notes}", "note", true)).toBe(false);
    expect(readsKey(" {note} ", "note", false)).toBe(true);
    expect(readsKey("{note} km", "note", false)).toBe(false);
  });

  it("says the name key by the phone's word and every other key as it is", () => {
    expect(keyTitle("riki_name", words)).toBe("Name");
    expect(keyTitle("riki_name", {})).toBe("riki_name");
    expect(keyTitle("speed", words)).toBe("speed");
  });

  it("cuts a value to a chip's length on one line, and none where the point has none", () => {
    expect(keyHint("40")).toBe("40");
    expect(keyHint("Late again today, sorry")).toBe("Late again today,…");
    expect(keyHint("one\ntwo")).toBe("one two");
    expect(keyHint("  ")).toBeUndefined();
    expect(keyHint(undefined)).toBeUndefined();
  });
});

describe("KeyChips", () => {
  afterEach(() => vi.unstubAllGlobals());

  // 313 an older phone sends no Use word, so its page keeps the field alone
  it("shows nothing for a phone that sends no Use word, or a layer with no keys", () => {
    const { container, rerender } = render(
      <KeyChips label="Value" text="" keys={["speed"]} words={{}} onPick={() => undefined} />,
    );
    expect(container.querySelector(".key-chips")).toBeNull();
    rerender(<KeyChips label="Value" text="" keys={[]} words={words} onPick={() => undefined} />);
    expect(container.querySelector(".key-chips")).toBeNull();
  });

  it("names each chip Use and the key, with the sample's value, and marks the one the text reads", () => {
    render(
      <KeyChips
        label="Value"
        text="{speed}"
        keys={["speed", "riki_name"]}
        words={words}
        values={{ speed: "40" }}
        onPick={() => undefined}
      />,
    );
    expect(screen.getByRole("group", { name: "Value" })).toBeTruthy();
    const speed = screen.getByRole("button", { name: "Use speed, 40" });
    expect(speed.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Use Name" }).getAttribute("aria-pressed")).toBe("false");
  });

  // 313 two chips tapped before the phone answers must both stay, not the second alone
  it("builds a second pick on the first before the phone's answer comes", () => {
    const picks: string[] = [];
    render(
      <KeyChips label="Value" text="Tram" keys={["note", "speed"]} words={words} onPick={(text) => picks.push(text)} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Use note" }));
    fireEvent.click(screen.getByRole("button", { name: "Use speed" }));
    expect(picks).toEqual(["Tram {note}", "Tram {note} {speed}"]);
  });

  it("replaces the key in a field that holds one alone", () => {
    const picks: string[] = [];
    render(
      <KeyChips
        label="Kind"
        text="{amenity}"
        keys={["amenity", "shop"]}
        words={words}
        composes={false}
        onPick={(text) => picks.push(text)}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Use shop" }));
    expect(picks).toEqual(["{shop}"]);
  });

  it("shows eight keys, and All shows the rest", () => {
    const keys = Array.from({ length: 11 }, (_, index) => `k${index}`);
    render(<KeyChips label="Value" text="" keys={keys} words={words} onPick={() => undefined} />);
    expect(screen.queryByRole("button", { name: "Use k8" })).toBeNull();
    const all = screen.getByRole("button", { name: "All keys and their values" });
    expect(all.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(all);
    expect(screen.getByRole("button", { name: "Use k10" })).toBeTruthy();
    expect(all.getAttribute("aria-expanded")).toBe("true");
  });

  it("offers no All for eight keys or fewer", () => {
    render(<KeyChips label="Value" text="" keys={["a", "b"]} words={words} onPick={() => undefined} />);
    expect(screen.queryByRole("button", { name: "All keys and their values" })).toBeNull();
  });
});

describe("the Use key chips in the Details editor", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 313 a text block's value gets the app's chips, and a pick is sent as the block's edit
  it("sends a text block's value with the picked key added", () => {
    const query = asked();
    show(panel());
    const chips = screen.getByRole("group", { name: "Value" });
    expect(chips.textContent).toContain("Late again today,…");
    fireEvent.click(screen.getByRole("button", { name: "Use speed, 40" }));
    const sent = query.all().at(-1)!;
    expect([sent.get("details"), sent.get("kind"), sent.get("value"), sent.get("was")]).toEqual([
      "edit",
      "text",
      "{note} {speed}",
      "t1",
    ]);
  });

  it("keeps the field's own role, so it is still a text box the page finds by its name", () => {
    show(panel());
    expect(screen.getByRole("textbox", { name: "Value" })).toBeTruthy();
  });

  it("shows no chips beside the fields of a phone that sends no Use word", () => {
    show(panel({ words: { ...words, useKey: "" } }));
    expect(document.querySelector(".key-chips")).toBeNull();
  });
});
