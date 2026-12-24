import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OptionSection } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { OptionsPanel } from "./OptionsPanel";

const item = (id: string, title: string, isOn: boolean) => ({ id, title, light: "", dark: "", isOn });

const continents = (items: OptionSection["items"], footnote: string): OptionSection => ({
  kind: "ticks",
  title: "Continents",
  footnote,
  key: "avalancheContinent",
  layerScoped: true,
  part: "data",
  items,
});

const asked = () => {
  const ask = vi.fn((input: RequestInfo | URL) => (void input, new Promise<Response>(() => {})));
  vi.stubGlobal("fetch", ask);
  return () => ask.mock.calls.map(([input]) => Object.fromEntries(new URLSearchParams(String(input).split("?")[1])));
};

const show = (section: OptionSection, part?: "data" | "styling") => {
  useViewer.setState({ mapID: "a", editToken: "t" });
  return render(<OptionsPanel id="L" sections={[section]} part={part} />);
};

const pressed = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed");

// 343: the phone's rows are drawn as it lists them, its summary beneath.
describe("An avalanche layer's continents", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  it("ticks what the phone says is read, in its order, over its summary", () => {
    show(continents([item("europe", "Europe", true), item("asia", "Asia", false)], "Europe · 4 MB"), "data");
    const group = screen.getByRole("group", { name: "Continents" });
    expect([...group.querySelectorAll("[data-tick]")].map((one) => one.textContent)).toEqual(["Europe", "Asia"]);
    expect([pressed("Europe"), pressed("Asia")]).toEqual(["true", "false"]);
    expect(screen.getByText("Europe · 4 MB")).toBeTruthy();
  });

  it("sends the continent and what it becomes, for its layer", () => {
    const sent = asked();
    show(continents([item("europe", "Europe", true), item("asia", "Asia", false)], ""));
    fireEvent.click(screen.getByRole("button", { name: "Asia" }));
    expect(sent()[0]).toMatchObject({ layer: "L", avalancheContinent: "asia", ticked: "1" });
  });

  // 343: the phone keeps the last tick, so the page must not untick it ahead of the answer.
  it("leaves the last tick on until the phone says otherwise", () => {
    const sent = asked();
    show(continents([item("europe", "Europe", true)], "Europe · 4 MB"));
    fireEvent.click(screen.getByRole("button", { name: "Europe" }));
    expect(sent()[0]).toMatchObject({ avalancheContinent: "europe", ticked: "0" });
    expect(pressed("Europe")).toBe("true");
  });

  it("says the phone's sentence with nothing to tick when the index was not read", () => {
    show(continents([], "The continents could not be read. Try again when online."));
    expect(screen.getByText("The continents could not be read. Try again when online.")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Continents" })).toBeNull();
  });

  it("stands on Data alone", () => {
    const { container } = show(continents([item("europe", "Europe", true)], "Europe · 4 MB"), "styling");
    expect(container.textContent).toBe("");
  });
});
