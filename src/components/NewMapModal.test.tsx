import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Device } from "@/lib/types";
import { resetViewer, useViewer } from "@/store/viewer";
import { AddLayerModal } from "./edit/AddLayerModal";
import { NewMapModal } from "./NewMapModal";

const device: Device = { name: "iPad", maps: [{ id: "a", name: "Tatras", layers: [] }] };

describe("the windows", () => {
  beforeEach(() => {
    resetViewer();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    history.replaceState(null, "", "/new");
    useViewer.setState({
      device,
      mapID: "a",
      editToken: "t",
      route: { screen: "map", map: "a", modal: { kind: "new" } },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  // 97 W10: a name, a colour, what it starts from; Create waits for a name
  it("asks New map's name before it creates an empty map", () => {
    render(<NewMapModal />);
    expect(screen.getByRole("dialog", { name: "New map" })).toBeTruthy();
    const create = screen.getByRole("button", { name: "Create and edit" }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    expect(screen.getByRole("button", { name: /^Empty map/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "Low Tatras" } });
    expect(create.disabled).toBe(false);
  });

  // 97 Cancel and Escape take the window away and leave the map under it
  it("closes back to the map under it", () => {
    render(<NewMapModal />);
    act(() => fireEvent.click(screen.getByRole("button", { name: "Cancel" })));
    expect(useViewer.getState().route).toEqual({ screen: "map", map: "a" });
    expect(location.pathname).toBe("/maps/a");
  });

  // 97 W11: the sources on the left, the first one's part beside them, another picked by its button
  it("lists Add layer's sources and shows the picked one's part", () => {
    useViewer.setState({ addingPackages: true, portable: { id: "a", name: "Tatras" } });
    render(<AddLayerModal />);
    expect(screen.getByRole("dialog", { name: "Add layer" })).toBeTruthy();
    expect(screen.getByText("Tatras")).toBeTruthy();
    const tile = screen.getByRole("button", { name: /^Tile URL/ });
    act(() => fireEvent.click(tile));
    expect(tile.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector("#tileAddress")).toBeTruthy();
    act(() => fireEvent.click(screen.getByRole("button", { name: "Close" })));
    expect(useViewer.getState().addingPackages).toBe(false);
  });
});

describe("New map's built-in maps", () => {
  const riki = { id: "r", name: "Riki Maps", summary: "Riki's own cartography", symbol: "map" };
  let asked: string[];
  let adding: () => Response;

  beforeEach(() => {
    resetViewer();
    asked = [];
    adding = () => Response.json({ id: "n" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        asked.push(String(input));
        if (String(input).endsWith("/built-in-maps")) return Response.json([riki]);
        if (String(input).includes("builtIn=")) return adding();
        return new Response("", { status: 404 });
      }),
    );
    history.replaceState(null, "", "/new");
    useViewer.setState({
      device,
      mapID: "a",
      editToken: "t",
      builtInOffered: true,
      route: { screen: "map", map: "a", modal: { kind: "new" } },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const addButton = async () => (await screen.findByRole("button", { name: "Add Riki Maps" })) as HTMLButtonElement;
  const additions = () => asked.filter((path) => path.includes("builtIn="));

  // 413 the phone's names and summaries; Add asks for that map once however often it is pressed
  it("lists them and adds the picked one once", async () => {
    render(<NewMapModal />);
    const add = await addButton();
    expect(screen.getByText("Riki's own cartography")).toBeTruthy();
    fireEvent.click(add);
    fireEvent.click(add);
    expect(additions()).toEqual(["/riki/v1/new-map?builtIn=r"]);
    await vi.waitFor(() => expect(useViewer.getState().mapID).toBe("n"));
    expect(useViewer.getState().route.modal).toBeUndefined();
  });

  // 413 a refusal is said in the phone's words, and the window stays to try again
  it("keeps the window open when the phone refuses", async () => {
    adding = () => new Response("No such built-in map", { status: 404 });
    render(<NewMapModal />);
    const add = await addButton();
    await act(async () => fireEvent.click(add));
    await vi.waitFor(() => expect(add.disabled).toBe(false));
    expect(useViewer.getState().route.modal).toEqual({ kind: "new" });
    expect(useViewer.getState().mapID).toBe("a");
  });

  // 413 an older phone says nothing of them, and the site never does: neither is asked
  it("asks nothing of a phone that does not offer them", async () => {
    useViewer.setState({ builtInOffered: false });
    await act(async () => void render(<NewMapModal />));
    expect(asked).toEqual([]);
    expect(screen.queryByRole("group", { name: "Built-in maps" })).toBeNull();
  });

  // 413 the listing takes the edit token, so none is asked without one
  it("asks nothing without the edit token", async () => {
    useViewer.setState({ editToken: null });
    await act(async () => void render(<NewMapModal />));
    expect(asked).toEqual([]);
  });

  // 413 a phone whose app hands over none answers an empty list, and no heading is drawn
  it("draws no section for an empty list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json([])),
    );
    await act(async () => void render(<NewMapModal />));
    expect(screen.queryByText("Built-in maps")).toBeNull();
  });
});
