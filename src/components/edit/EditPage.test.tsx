import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { Device, Portable } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { EditPage, EditTabs } from "./EditPage";

const portable: Portable = {
  id: "a",
  name: "Tatras",
  note: "Trails",
  stack: [{ id: "T", name: "Trails", isEnabled: true }],
  styles: [{ id: "s", name: "Summer" }],
};
const device: Device = {
  name: "iPad",
  maps: [{ id: "a", name: "Tatras", layers: [{ id: "T", name: "Trails", kind: "Vector" }] }],
};

describe("Edit map's tabs", () => {
  beforeEach(() => {
    resetViewer();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    history.replaceState(null, "", "/maps/a/edit/layers");
    useViewer.setState({
      device,
      portable,
      mapID: "a",
      editToken: "t",
      editing: true,
      route: { screen: "edit", map: "a", tab: "layers" },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // 94 the five tabs of W5–W9, the one in the address picked
  it("lists the five tabs and picks the address's", () => {
    render(<EditTabs />);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Layers",
      "General",
      "Styling",
      "Sharing",
      "Offline",
    ]);
    expect(screen.getByRole("tab", { name: "Layers" }).getAttribute("aria-selected")).toBe("true");
  });

  // 371 a phone sends a taken map's repository twice, and General drew a card for each
  it("draws one repository card whichever of the two fields a phone sends", () => {
    const listed = { host: "github", name: "me/maps", branch: "main", path: "a.mapson", changedHere: false } as const;
    const origin = { host: "github", repository: "me/maps", branch: "main", path: "a.mapson", changedHere: false };
    const from = (repository?: typeof listed) => ({ ...device, maps: [{ ...device.maps[0]!, repository }] });
    useViewer.setState({ route: { screen: "edit", map: "a", tab: "general" } });
    render(<EditPage />);
    const cards = () => document.querySelectorAll("#repositoryOrigin").length;
    expect(cards()).toBe(0);
    act(() => useViewer.setState({ device: from(listed), portable: { ...portable, origin } }));
    expect(cards()).toBe(1);
    act(() => useViewer.setState({ device: from() }));
    expect(cards()).toBe(1);
    act(() => useViewer.setState({ device: from(listed), portable }));
    expect(cards()).toBe(1);
  });

  // 3701 the site offers no offline download, so its address falls back to Layers
  it("leaves Offline out where the target offers no offline download", () => {
    vi.spyOn(backend, "offers").mockImplementation((feature) => feature !== "offline");
    useViewer.setState({ route: { screen: "edit", map: "a", tab: "offline" } });
    render(<EditTabs />);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Layers",
      "General",
      "Styling",
      "Sharing",
    ]);
    expect(screen.getByRole("tab", { name: "Layers" }).getAttribute("aria-selected")).toBe("true");
  });

  // 94 a tab is an address of its own, and shows only its part of Edit map
  it("moves to a tab's address and shows its fields alone", () => {
    render(
      <>
        <EditTabs />
        <EditPage />
      </>,
    );
    expect(screen.getByRole("switch", { name: "Trails" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
    act(() => fireEvent.click(screen.getByRole("tab", { name: "General" })));
    expect(location.pathname).toBe("/maps/a/edit/general");
    expect(useViewer.getState().route).toEqual({ screen: "edit", map: "a", tab: "general" });
    expect(screen.getByRole("textbox", { name: "Name" })).toBeTruthy();
    expect(screen.queryByRole("switch", { name: "Trails" })).toBeNull();
    expect(screen.getByRole("tab", { name: "General" }).getAttribute("aria-selected")).toBe("true");
  });

  // 118 Privacy shows only for a phone that sent a lock, so the site has none
  it("draws Privacy under General when the phone offers a lock, and not otherwise", () => {
    const base = {
      picker: true,
      carPlay: true,
      legend: true,
      world: true,
      legendEverywhere: true,
      worldEverywhere: true,
      hasNothingToDraw: false,
      ownsSettings: true,
      groupsByOrigin: false,
      groupingOffered: false,
      groupingReorders: false,
      stylesDisagree: false,
      differsFromDefault: false,
      layersWithoutStyle: 0,
      removedStyles: 0,
    };
    useViewer.setState({ route: { screen: "edit", map: "a", tab: "general" }, switches: base });
    const { unmount } = render(<EditPage />);
    expect(screen.queryByText("Privacy")).toBeNull();
    unmount();
    useViewer.setState({ switches: { ...base, lock: { isOn: false, mayChange: true, brand: "Face ID", note: "N" } } });
    render(<EditPage />);
    expect(screen.getByRole("heading", { name: "Privacy" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Lock with Face ID" })).toBeTruthy();
  });
});
