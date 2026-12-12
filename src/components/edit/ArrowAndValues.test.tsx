import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OptionSection } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { OptionsPanel } from "./OptionsPanel";

const arrow = (value: string): OptionSection => ({
  kind: "text",
  title: "Direction arrow",
  footnote: "An arrow on each point turns to the {key}'s angle — 0 north, 90 east.",
  key: "pointHeading",
  layerScoped: true,
  value,
  keys: ["bearing", "status"],
});

const values: OptionSection = {
  kind: "valueColours",
  title: "Colours by value",
  footnote: "(empty) colours a feature without the value.",
  label: "Add a value",
  layerScoped: true,
  palette: ["#E5533D", "#2E9E5B"],
  items: [
    { id: "late", title: "late", light: "#E5533D", dark: "#E5533D", isOn: true },
    { id: "on time", title: "on time", light: "", dark: "", isOn: false },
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

describe("Direction arrow and the colour of each answered value", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 293: the arrow's key is shown as the phone holds it and the layer's keys are offered.
  it("shows the arrow's key and offers the keys of the answer", () => {
    show([arrow("{bearing}")]);
    expect((screen.getByRole("combobox", { name: "Direction arrow" }) as HTMLInputElement).value).toBe("{bearing}");
    const offered = Array.from(document.querySelectorAll("datalist option")).map((one) => one.getAttribute("value"));
    expect(offered).toEqual(["{bearing}", "{status}"]);
  });

  // 293: a key is sent as written; emptying the field sends an empty key, which takes the arrow off.
  it("sends the key written and an empty one to take the arrow off", () => {
    const sent = asked();
    show([arrow("{bearing}")]);
    fireEvent.change(screen.getByRole("combobox", { name: "Direction arrow" }), { target: { value: "" } });
    expect(sent()).toMatchObject({ layer: "L", pointHeading: "" });
  });

  // 293: a value the answer carried is listed with no colour until one is picked; it has nothing to remove.
  it("lists an answered value with no colour and nothing to remove", () => {
    show([values]);
    expect((screen.getByLabelText("on time") as HTMLInputElement).value).toBe("#8e8e93");
    expect(screen.queryByRole("button", { name: "Remove on time" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove late" })).toBeTruthy();
  });

  // 293: picking a colour for an answered value sends it upper-cased, scoped to the layer.
  it("colours an answered value by the colour picked", () => {
    const sent = asked();
    show([values]);
    fireEvent.change(screen.getByLabelText("on time"), { target: { value: "#2e9e5b" } });
    expect(sent()).toMatchObject({ layer: "L", valueTint: "on time", ink: "#2E9E5B" });
  });
});
