import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Portable } from "@/lib/types";
import { NO_SPLIT, resetViewer, useViewer } from "@/store/viewer";
import { SplitOverlay, SplitToggle } from "./SplitView";

const device = {
  name: "iPad",
  maps: [
    { id: "a", name: "Tatras", layers: [] },
    { id: "b", name: "Fatra", layers: [] },
  ],
};
const fatra = {
  id: "b",
  name: "Fatra",
  styles: [],
  stack: [{ id: "roads", name: "Roads", isEnabled: true }],
} as unknown as Portable;
const shown = { ...NO_SPLIT, shown: true, mapID: "b", portable: fatra, hidden: new Set<string>() };

describe("SplitView", () => {
  beforeEach(() => {
    resetViewer();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(fatra))),
    );
  });

  // 320 shown only on the map with a map shared; no phone renders once, not without end
  it("offers the split only when a map is shared", () => {
    const { container, rerender } = render(<SplitToggle />);
    expect(container.textContent).toBe("");
    useViewer.setState({ device });
    rerender(<SplitToggle />);
    expect(screen.getByRole("button", { name: "Split view" }).getAttribute("aria-pressed")).toBe("false");
    useViewer.setState({ route: { screen: "settings" } as never });
    rerender(<SplitToggle />);
    expect(screen.queryByRole("button", { name: "Split view" })).toBeNull();
  });

  // 320 turned on, it names the right map and lets another be picked
  it("turns the split on and picks the right map", () => {
    useViewer.setState({ device, mapID: "a" });
    render(<SplitToggle />);
    fireEvent.click(screen.getByRole("button", { name: "Split view" }));
    expect(useViewer.getState().split.shown).toBe(true);
    const picker = screen.getByRole("combobox", { name: "Map on the right" }) as HTMLSelectElement;
    expect(picker.value).toBe("b");
    fireEvent.change(picker, { target: { value: "a" } });
    expect(useViewer.getState().split.mapID).toBe("a");
  });

  // 340 bug: the list was itself the dialog, so its items belonged to no list, and Escape left it open
  it("lists the right map's layers as a list, shut by Escape", () => {
    useViewer.setState({ split: shown });
    render(<SplitOverlay />);
    const opener = screen.getByRole("button", { name: "Layers" });
    fireEvent.click(opener);
    expect(screen.getByRole("dialog", { name: "Layers" }).querySelector("ul > li")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("checkbox", { name: "Roads" }), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  // 320 the border moves by arrow keys and stays off the map's edges
  it("moves the border by keys", () => {
    useViewer.setState({ split: { ...shown, at: 0.5 } });
    render(<SplitOverlay />);
    const border = screen.getByRole("separator", { name: "Drag to move the border between the maps" });
    fireEvent.keyDown(border, { key: "ArrowLeft" });
    expect(useViewer.getState().split.at).toBeCloseTo(0.45);
    act(() => useViewer.setState({ split: { ...useViewer.getState().split, at: 0.1 } }));
    fireEvent.keyDown(border, { key: "ArrowLeft" });
    expect(useViewer.getState().split.at).toBeCloseTo(0.1);
  });

  // 320 the right map's layers are switched from its own list
  it("switches a layer of the right map", () => {
    useViewer.setState({ split: shown });
    render(<SplitOverlay />);
    fireEvent.click(screen.getByRole("button", { name: /Layers/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Roads" }));
    expect(useViewer.getState().split.hidden.has("roads")).toBe(true);
  });

  it("draws nothing while the split is off", () => {
    const { container } = render(<SplitOverlay />);
    expect(container.textContent).toBe("");
  });
});
