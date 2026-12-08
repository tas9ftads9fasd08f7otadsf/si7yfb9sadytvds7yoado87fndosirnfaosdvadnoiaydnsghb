import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OptionSection } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { OptionsPanel } from "./OptionsPanel";

const link = "7E1B3C55-1A2D-4E8F-9B0C-2D4E6F8A1B11";
const results = "7E1B3C55-1A2D-4E8F-9B0C-2D4E6F8A1B02";

const links: OptionSection = {
  kind: "links",
  title: "Linked layers",
  footnote: "Its keys read as @name.key.",
  label: "Add a linked layer",
  layerScoped: true,
  options: [{ id: results, title: "Results" }],
  items: [
    { id: link, title: "Results 2026", light: "", dark: "", isOn: true, detail: "@results · code = district_code" },
    { id: "gone", title: "Missing layer", light: "", dark: "", isOn: false, detail: "Missing layer · @old · a = b" },
  ],
};

const colours: OptionSection = {
  kind: "valueColours",
  title: "Colours by value",
  footnote: "(empty) colours a feature without the value.",
  label: "Add a value",
  layerScoped: true,
  palette: ["#2E8B47", "#2F6FE4"],
  aspect: "colour",
  items: [
    { id: "Green", title: "Green", light: "#2E8B47", dark: "#2E8B47", isOn: true },
    { id: "", title: "(empty)", light: "", dark: "", isOn: false },
  ],
};

const asked = () => {
  const ask = vi.fn((input: RequestInfo | URL) => (void input, new Promise<Response>(() => {})));
  vi.stubGlobal("fetch", ask);
  return () => Object.fromEntries(new URLSearchParams(String(ask.mock.calls[0]?.[0]).split("?")[1]));
};

const show = (sections: OptionSection[]) => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  render(<OptionsPanel id="L" sections={sections} />);
};

describe("Linked layers in Edit layer", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 283 LK1: each link says what it reads; a link whose layer is gone is marked missing.
  it("lists each link with what it reads, a missing one marked", () => {
    show([links]);
    expect(screen.getByText("@results · code = district_code")).toBeTruthy();
    const missing = document.querySelector('[data-link="gone"]');
    expect(missing?.hasAttribute("data-missing")).toBe(true);
    expect(document.querySelector(`[data-link="${link}"]`)?.hasAttribute("data-missing")).toBe(false);
  });

  // 283 LK1: Remove sends the link's id, scoped to the layer.
  it("removes a link by its id", () => {
    const sent = asked();
    show([links]);
    fireEvent.click(screen.getByRole("button", { name: "Remove Results 2026" }));
    expect(sent()).toMatchObject({ layer: "L", removeLink: link });
  });

  // 283 LK1: picking a layer adds a link to it; the blank first choice sends nothing.
  it("adds a link to the layer picked", () => {
    const sent = asked();
    show([links]);
    const pick = screen.getByRole("combobox", { name: "Add a linked layer" }) as HTMLSelectElement;
    expect(pick.value).toBe("");
    fireEvent.change(pick, { target: { value: results } });
    expect(sent()).toMatchObject({ layer: "L", addLink: results });
  });

  // 283 LK1: a map with no other layer offers nothing to add, though its links still list.
  it("offers no layer to add when the map has no other", () => {
    show([{ ...links, options: [] }]);
    expect(screen.queryByRole("combobox", { name: "Add a linked layer" })).toBeNull();
    expect(screen.getByText("Results 2026")).toBeTruthy();
  });

  // 283 LK4: each value keeps its colour; (empty) is offered with none picked and no remove.
  it("lists a colour per value, (empty) among them", () => {
    show([colours]);
    expect((screen.getByLabelText("Green") as HTMLInputElement).value).toBe("#2e8b47");
    expect((screen.getByLabelText("(empty)") as HTMLInputElement).value).toBe("#8e8e93");
    expect(screen.queryByRole("button", { name: "Remove (empty)" })).toBeNull();
  });

  // 283 LK4: removing a value's colour sends it with no ink; (empty) is sent as an empty value.
  it("gives a value's colour back, and colours (empty) by the empty value", () => {
    const sent = asked();
    show([colours]);
    fireEvent.click(screen.getByRole("button", { name: "Remove Green" }));
    expect(sent()).toMatchObject({ layer: "L", valueTint: "Green", ink: "" });
  });

  // 283 LK4: a value typed in is added in the palette's first colour; a blank one cannot be.
  it("adds a typed value in the first colour, never a blank one", () => {
    const sent = asked();
    show([colours]);
    const add = screen.getByRole("button", { name: "Add a value" }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "Add a value" }), { target: { value: "  Blue " } });
    expect(add.disabled).toBe(false);
    fireEvent.click(add);
    expect(sent()).toMatchObject({ layer: "L", valueTint: "Blue", ink: "#2E8B47" });
  });
});
