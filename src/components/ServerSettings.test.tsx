import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Server, ServerList } from "@/lib/types";
import { resetViewer, unusedName, useViewer } from "@/store/viewer";
import { ServerPage } from "./Servers";

const server: Server = {
  id: "s",
  name: "Parcels",
  line: "Esri / ArcGIS",
  symbol: "globe",
  iconTintHex: "#B5D8F2",
  rows: [],
  iCloud: "on",
};
const image = { take: { id: "image", title: "Image", explains: "A picture." }, layers: ["0", "1"] };
const live = { take: { id: "live", title: "Live", explains: "As you pan." }, layers: ["0"] };
const map = (id: string, name: string, more = {}) => ({ id, name, layers: [], ...more });

/** Answers each address by the first pattern it holds. */
function answering(...answers: [string, unknown][]) {
  const fetcher = vi.fn<(url: string) => Promise<Response>>(async (url) => {
    const found = answers.find(([part]) => String(url).includes(part));
    return new Response(JSON.stringify(found?.[1] ?? {}), { status: found ? 200 : 404 });
  });
  vi.stubGlobal("fetch", fetcher);
  return { asked: () => fetcher.mock.calls.map(([url]) => String(url)) };
}

function open(more: Partial<Server>, part: "layers" | "general" | "sharing", state = {}) {
  const servers: ServerList = { servers: [{ ...server, ...more }] };
  useViewer.setState({ servers, editToken: "t", serverID: "s", serverPart: part, ...state });
  return render(<ServerPage />);
}

const creditOf = (url: string | undefined) =>
  JSON.parse(new URL(url ?? "", "http://phone").searchParams.get("credit") ?? "null");

const type = (label: string, text: string) => {
  const field = screen.getByLabelText<HTMLInputElement>(label);
  act(() => {
    field.value = text;
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });
};

describe("A server's settings", () => {
  beforeEach(resetViewer);
  afterEach(() => vi.unstubAllGlobals());

  // 406 the server's own line is what Include credits starts with
  it("includes the offered credit at once, and takes it away again", async () => {
    const credit = { holder: "Example Maps", source_url: "https://t.test" };
    const { asked } = answering(["/edit", { servers: [{ ...server, credit }] }]);
    open({ offeredCredit: credit }, "general");
    expect(screen.queryByLabelText("Holder")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Include credits" }));
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>("Holder").value).toBe("Example Maps"));
    await waitFor(() => expect(useViewer.getState().servers?.servers[0]?.credit).toEqual(credit));
    expect(creditOf(asked()[0])).toEqual(credit);
    fireEvent.click(screen.getByRole("switch", { name: "Include credits" }));
    await waitFor(() => expect(asked()).toHaveLength(2));
    expect(creditOf(asked()[1])).toEqual({ holder: "" });
  });

  // 406 a credit is nothing without a holder, yet what was typed before it is not lost
  it("waits for a holder, then sends every field typed", async () => {
    const { asked } = answering(["/edit", { servers: [{ ...server, credit: { holder: "GKU" } }] }]);
    open({}, "general");
    fireEvent.click(screen.getByRole("switch", { name: "Include credits" }));
    type("Work", "Aerial 2024");
    expect(asked()).toEqual([]);
    expect(screen.getByRole<HTMLInputElement>("switch", { name: "Written with ©" }).disabled).toBe(true);
    type("Holder", " GKU ");
    await waitFor(() => expect(asked()).toHaveLength(1));
    expect(creditOf(asked()[0])).toEqual({ holder: "GKU", work: "Aerial 2024" });
  });

  // 406
  it("writes a kept credit with or without its ©", async () => {
    const credit = { holder: "GKU", license: "CC BY 4.0" };
    const { asked } = answering(["/edit", { servers: [{ ...server, credit: { ...credit, copyright: false } }] }]);
    open({ credit }, "general");
    expect(screen.getByText("© GKU")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Written with ©" }));
    await waitFor(() => expect(screen.getByText("GKU")).toBeTruthy());
    expect(creditOf(asked()[0])).toEqual({ ...credit, copyright: false });
  });

  // 406 a phone from before says nothing of iCloud, and would drop a credit unsaid
  it("offers an older phone neither credits nor iCloud", () => {
    const { unmount } = open({ iCloud: undefined }, "general");
    expect(screen.queryByText("Include credits")).toBeNull();
    unmount();
    open({ iCloud: undefined }, "sharing");
    expect(screen.queryByText("Carry it in iCloud")).toBeNull();
    expect(document.getElementById("serverICloud")).toBeNull();
  });

  // 406
  it("switches iCloud, or says the server stays on the phone", async () => {
    const { asked } = answering(["/edit", { servers: [{ ...server, iCloud: "off" }] }]);
    const { unmount } = open({}, "sharing");
    const box = screen.getByRole<HTMLInputElement>("switch", { name: "Carry it in iCloud" });
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    await waitFor(() => expect(useViewer.getState().servers?.servers[0]?.iCloud).toBe("off"));
    expect(asked()).toEqual(["/riki/v1/servers/s/edit?carried=0"]);
    unmount();
    open({ iCloud: "device" }, "sharing");
    expect(screen.getByText("Only on this device")).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  // 406 the way picked is the way asked, and what joined is counted off the map
  it("adds every layer to a map, the way picked", async () => {
    const { asked } = answering(
      ["add-server-layers", { id: "m", name: "Hills", stack: [{ id: "old" }, { id: "new", name: "Parcels C" }] }],
      ["/maps/m", { id: "m", name: "Hills", stack: [{ id: "old" }] }],
      ["/maps", { name: "Phone", maps: [map("m", "Hills")] }],
    );
    const maps = [map("m", "Hills"), map("v", "Seen", { role: "view" }), map("l", "Locked", { isLocked: true })];
    open({ every: [image, live] }, "layers", { device: { name: "Phone", maps } });
    expect(screen.queryByRole("button", { name: "Seen" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Locked" })).toBeNull();
    expect(screen.getByText("A picture.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Live" }));
    expect(screen.getByText("As you pan.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hills" }));
    await waitFor(() => expect(screen.getByText("Layers added to “Hills”: 1.")).toBeTruthy());
    expect(asked().find((url) => url.includes("add-server-layers"))).toBe(
      "/riki/v1/maps/m/add-server-layers?every=s&take=live",
    );
  });

  // 406 as the phone says where the map already draws them
  it("says when a map gained nothing, and asks no way off Esri", async () => {
    const held = { id: "m", name: "Hills", stack: [{ id: "old" }] };
    const { asked } = answering(
      ["add-server-layers", held],
      ["/maps/m", held],
      ["/maps", { name: "Phone", maps: [map("m", "Hills")] }],
    );
    open({ every: [{ layers: [""] }] }, "layers", { device: { name: "Phone", maps: [map("m", "Hills")] } });
    expect(screen.queryByText("Take them as")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Hills" }));
    await waitFor(() => expect(screen.getByText(/Nothing added/)).toBeTruthy());
    expect(asked().find((url) => url.includes("add-server-layers"))).toBe("/riki/v1/maps/m/add-server-layers?every=s");
  });

  // 406 the new map is named and marked after the server, and the page stays on it
  it("adds every layer to a new map of the server's own", async () => {
    const { asked } = answering(
      ["new-map", { id: "n" }],
      ["add-server-layers", { id: "n", name: "Parcels 2", stack: [{ id: "new" }] }],
      ["/maps/n", { id: "n", name: "Parcels 2", stack: [] }],
      ["/maps", { name: "Phone", maps: [] }],
    );
    open({ every: [image] }, "layers", { device: { name: "Phone", maps: [map("m", "Parcels")] } });
    fireEvent.click(screen.getByRole("button", { name: "New map" }));
    await waitFor(() => expect(screen.getByText("Layers added to “Parcels 2”: 1.")).toBeTruthy());
    expect(asked()[0]).toBe("/riki/v1/new-map?name=Parcels+2");
    expect(asked().some((url) => url.includes("/maps/n/edit?") && url.includes("globe"))).toBe(true);
    expect(useViewer.getState().serverID).toBe("s");
  });

  // 406 as the phone's `MapCopy.unusedName`
  it("numbers a name already taken", () => {
    expect(unusedName("A", [])).toBe("A");
    expect(unusedName("A", ["A", "A 2"])).toBe("A 3");
  });
});
