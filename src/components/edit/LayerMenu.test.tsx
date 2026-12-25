import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Portable } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { Layers } from "./Layers";

const layers = ["Base", "Trails", "Huts"].map((name) => ({ id: name[0]!, name, kind: "Vector", isEnabled: true }));
const portable: Portable = { id: "a", name: "Tatras", stack: layers };
const row = (id: string) => document.querySelector<HTMLElement>(`[data-layer="${id}"] .row`)!;
const options = (id: string) => row(id).querySelector<HTMLElement>(".settings")!;
const items = () => screen.getAllByRole("menuitem").map((each) => each.textContent);
const press = (key: string, more = {}) => fireEvent.keyDown(document.activeElement!, { key, ...more });
let asked: ReturnType<typeof vi.fn>;
const query = () => decodeURIComponent(String(asked.mock.calls[0]?.[0]));

describe("a layer row's menu", () => {
  beforeEach(() => {
    resetViewer();
    // Never answered: what follows an answer is the map's redraw, not this test's.
    asked = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", asked);
    useViewer.setState({
      mapID: "a",
      portable,
      editToken: "t",
      hidden: new Set(["H"]),
      device: { name: "iPad", maps: [{ id: "a", name: "Tatras", layers }] },
    });
    render(<Layers portable={portable} />);
  });

  // 344 what the row's switch, its › and its General part do, in one place
  it("opens on a right click with what the row can do", () => {
    expect(fireEvent.contextMenu(row("T"))).toBe(false);
    expect(screen.getByRole("menu", { name: "Trails" })).toBeTruthy();
    expect(items()).toEqual(["Hide", "Open", "Move up", "Move down", "Delete layer"]);
    expect(document.activeElement?.textContent).toBe("Hide");
    fireEvent.click(screen.getByRole("menuitem", { name: "Hide" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(query()).toContain("layer=T");
    expect(query()).toContain("shown=0");
  });

  it("offers Show on a hidden layer and Close on an open one", () => {
    fireEvent.contextMenu(row("H"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Open" }));
    // 366 Open leads to the layer's address
    expect(useViewer.getState().route).toMatchObject({ screen: "edit", map: "a", layer: "H", part: "general" });
    expect(options("H").getAttribute("aria-expanded")).toBe("true");
    fireEvent.contextMenu(row("H"));
    expect(items().slice(0, 2)).toEqual(["Show", "Close"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Close" }));
    expect(useViewer.getState().route).toEqual({ screen: "edit", map: "a", tab: "layers" });
  });

  it("moves a layer, and not past the list's ends", () => {
    fireEvent.contextMenu(row("B"));
    expect((screen.getByRole("menuitem", { name: "Move up" }) as HTMLButtonElement).disabled).toBe(true);
    press("Escape");
    fireEvent.contextMenu(row("H"));
    expect((screen.getByRole("menuitem", { name: "Move down" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("menuitem", { name: "Move up" }));
    expect(query()).toContain("order=B,H,T");
  });

  // 344 Delete asks as the General part's button does
  it("deletes only once the question is answered yes", () => {
    const ask = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    fireEvent.contextMenu(row("T"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete layer" }));
    expect(ask).toHaveBeenCalledWith("Remove Trails?");
    expect(asked).not.toHaveBeenCalled();
    fireEvent.contextMenu(row("T"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete layer" }));
    expect(query()).toContain("removeLayer=T");
  });

  it.each([
    ["the menu key", { key: "ContextMenu" }],
    ["Shift+F10", { key: "F10", shiftKey: true }],
  ])("opens by %s, walks by arrows and gives the focus back", (_, key) => {
    options("B").focus();
    fireEvent.keyDown(options("B"), key);
    const focused = () => document.activeElement?.textContent;
    expect(focused()).toBe("Hide");
    press("ArrowUp");
    expect(focused()).toBe("Delete layer");
    press("ArrowDown");
    expect(focused()).toBe("Hide");
    press("ArrowDown");
    press("ArrowDown");
    // Move up is off on the first row, so the arrows pass it by.
    expect(focused()).toBe("Move down");
    press("Home");
    expect(focused()).toBe("Hide");
    press("End");
    expect(focused()).toBe("Delete layer");
    expect(press("Escape")).toBe(false);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(options("B"));
  });

  it("closes on Tab and on a press elsewhere, one menu at a time", () => {
    options("B").focus();
    press("F10");
    expect(screen.queryByRole("menu")).toBeNull();
    press("F10", { shiftKey: true });
    expect(press("Tab")).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(options("B"));
    fireEvent.contextMenu(row("B"));
    fireEvent.pointerDown(row("T"));
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.contextMenu(row("T"));
    expect(screen.getAllByRole("menu")).toHaveLength(1);
  });

  // 352 a scroll or a shift of the page closed the menu that had just opened
  it("stays open through the page's scrolls, and closes on a wheel or a swipe elsewhere", () => {
    fireEvent.contextMenu(row("T"));
    fireEvent.scroll(document);
    fireEvent.wheel(screen.getByRole("menu"));
    fireEvent.touchMove(screen.getByRole("menu"));
    expect(screen.getByRole("menu", { name: "Trails" })).toBeTruthy();
    fireEvent.wheel(row("B"));
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.contextMenu(row("T"));
    fireEvent.touchMove(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  // 344 the browser's menu holds paste and spelling, so a name being typed keeps it
  it("leaves the browser's menu to a name being typed", () => {
    const name = row("T").querySelector<HTMLInputElement>("input[type=text]")!;
    fireEvent.pointerDown(name);
    name.focus();
    expect(fireEvent.contextMenu(name)).toBe(false);
    press("Escape");
    expect(document.activeElement).toBe(options("T"));
    name.focus();
    fireEvent.pointerDown(name);
    expect(fireEvent.contextMenu(name)).toBe(true);
    expect(press("ContextMenu")).toBe(true);
    expect(fireEvent.contextMenu(name)).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  // 344 a moved row is taken out of the list and put back, which loses the focus
  it("holds the focus on the row once its move is done", async () => {
    options("T").focus();
    press("ContextMenu");
    asked.mockImplementation(async () => new Response("no", { status: 409 }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Move up" }));
    act(() => options("T").blur());
    await waitFor(() => expect(document.activeElement).toBe(options("T")));
  });
});
