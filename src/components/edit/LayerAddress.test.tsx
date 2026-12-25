import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LayerOptions, MapSwitches, Portable } from "@/lib/types";
import { readAddress, resetViewer, settleAddress, useViewer } from "@/store/viewer";
import { Layers } from "./Layers";

const names = ["Trails", "Huts"];
const layers = names.map((name) => ({
  id: name[0]!,
  name,
  kind: "Vector",
  origin: { key: name, title: name, symbol: "map" },
}));
const portable = { id: "a", name: "Tatras", stack: layers.map((each) => ({ ...each, isEnabled: true })) } as Portable;
const device = { name: "iPad", maps: [{ id: "a", name: "Tatras", layers }] };
const styled = { kind: "choice", key: "x", title: "", footnote: "", part: "styling", options: [] };
const options = (...ids: string[]) =>
  ({ layers: ids.map((id) => ({ id, sections: [styled] })) }) as unknown as LayerOptions;
const path = () => location.pathname;
const open = (name: string) => screen.getByRole("button", { name: `Options ${name}` });
const isOpen = (name: string) => open(name).getAttribute("aria-expanded") === "true";
const at = (address: string) => {
  history.replaceState(null, "", address);
  act(readAddress);
};
const show = () =>
  render(
    <div id="editBody">
      <Layers portable={portable} />
    </div>,
  );

// 366 the opened layer and its part are in the address
describe("a layer's address", () => {
  let stop = () => {};
  beforeEach(() => {
    resetViewer();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    history.replaceState(null, "", "/maps/a/edit/layers");
    useViewer.setState({ standing: "admitted", mapID: "a", device, portable, editToken: "t" });
    stop = useViewer.subscribe(settleAddress);
    act(readAddress);
  });
  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("opens by a step in the history, changes part in place and closes by a step", () => {
    show();
    const length = history.length;
    fireEvent.click(open("Trails"));
    expect(path()).toBe("/maps/a/edit/layers/T/general");
    expect(history.length).toBe(length + 1);
    fireEvent.click(screen.getByRole("tab", { name: "Styling" }));
    expect(path()).toBe("/maps/a/edit/layers/T/styling");
    expect(history.length).toBe(length + 1);
    fireEvent.click(open("Huts"));
    expect(path()).toBe("/maps/a/edit/layers/H/general");
    expect([isOpen("Trails"), isOpen("Huts")]).toEqual([false, true]);
    fireEvent.click(open("Huts"));
    expect(path()).toBe("/maps/a/edit/layers");
    expect(isOpen("Huts")).toBe(false);
  });

  it("opens the layer and part an address names, whatever the id's case", () => {
    at("/maps/a/edit/layers/h/styling");
    show();
    expect([isOpen("Trails"), isOpen("Huts")]).toEqual([false, true]);
    expect(screen.getByRole("tab", { name: "Styling" }).getAttribute("aria-selected")).toBe("true");
    at("/maps/a/edit/layers");
    expect(isOpen("Huts")).toBe(false);
  });

  it("moves on once a layer is gone or its part proves missing", () => {
    at("/maps/a/edit/layers/T/data");
    expect(path()).toBe("/maps/a/edit/layers/T/data");
    useViewer.setState({ layerOptions: options("T") });
    expect(path()).toBe("/maps/a/edit/layers/T/general");
    useViewer.setState({ portable: { ...portable, stack: portable.stack!.slice(1) } });
    expect(path()).toBe("/maps/a/edit/layers");
  });

  it("judges nothing before the map is read or while the browser waits to be let in", () => {
    useViewer.setState({ picking: true });
    at("/maps/a/edit/layers/gone/data");
    useViewer.setState({ picking: false, standing: "waiting" });
    expect(path()).toBe("/maps/a/edit/layers/gone/data");
    useViewer.setState({ standing: "admitted" });
    expect(path()).toBe("/maps/a/edit/layers");
  });

  it("opens the map for a browser that may not edit", () => {
    useViewer.setState({ editToken: null });
    at("/maps/a/edit/layers/T/styling");
    expect(path()).toBe("/maps/a");
  });

  it("scrolls to the layer an address opens until its options fill it, never to one pressed", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return new DOMRect(0, this.id === "editBody" ? 100 : 700);
    });
    at("/maps/a/edit/layers/H/general");
    show();
    const body = document.getElementById("editBody")!;
    expect(body.scrollTop).toBe(600);
    body.scrollTop = 0;
    act(() => useViewer.setState({ layerOptions: options("T", "H") }));
    expect(body.scrollTop).toBe(600);
    body.scrollTop = 0;
    act(() => useViewer.setState({ layerOptions: null }));
    act(() => useViewer.setState({ layerOptions: options("T", "H") }));
    fireEvent.click(open("Trails"));
    expect(body.scrollTop).toBe(0);
  });

  it("unfolds the source that holds the layer, and lets it be folded", () => {
    const switches = { groupsByOrigin: true, groupingOffered: true } as MapSwitches;
    useViewer.setState({ switches });
    at("/maps/a/edit/layers/H/general");
    show();
    expect(isOpen("Huts")).toBe(true);
    expect(screen.queryByRole("button", { name: "Options Trails" })).toBeNull();
    fireEvent.click(document.querySelector("[data-origin=Huts]")!);
    expect(screen.queryByRole("button", { name: "Options Huts" })).toBeNull();
  });
});
