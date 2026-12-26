import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import { resetViewer, useViewer } from "@/store/viewer";
import { SendToServers } from "./SendToServers";

describe("Send to Servers", () => {
  beforeEach(resetViewer);
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // 4684 the phone reads the layer's address and names the kept server; the list is asked after
  it("asks the phone for the layer, then lists the servers with the kept one", async () => {
    const listed = { servers: [{ id: "S", name: "tiles.test", line: "Tile server", rows: [] }] };
    const fetcher = vi.fn(
      async (asked: unknown) =>
        new Response(JSON.stringify(String(asked).includes("send-layer") ? { server: "S" } : listed)),
    );
    vi.stubGlobal("fetch", fetcher);
    useViewer.setState({ editToken: "t", mapID: "M" });
    render(<SendToServers layer="L1" />);
    fireEvent.click(screen.getByRole("button", { name: /Send to Servers/ }));
    const button = screen.getByRole<HTMLButtonElement>("button", { name: /Send to Servers/ });
    await waitFor(() => expect(button.textContent).toContain("Added"));
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toBe("/riki/v1/maps/M/send-layer-to-servers?layer=L1");
    expect(useViewer.getState().servers?.servers.map((each) => each.name)).toEqual(["tiles.test"]);
    expect(button.disabled).toBe(true);
  });

  // 376 the kept server is named and marked here, as the phone's sheet does before it saves
  it("lets the kept server be named and marked", async () => {
    const listed = (name: string, symbol: string) => ({
      servers: [{ id: "S", name, symbol, line: "Tile server", rows: [] }],
    });
    vi.spyOn(backend, "sendLayerToServers").mockResolvedValue({ ok: true, value: { server: "S" } });
    vi.spyOn(backend, "servers").mockResolvedValue({ ok: true, value: listed("tiles.test", "server.rack") });
    const edit = vi
      .spyOn(backend, "editServer")
      .mockResolvedValue({ ok: true, value: listed("Aerial", "server.rack") });
    const words = { ...useViewer.getState().words, serverSymbols: "server.rack,globe" };
    useViewer.setState({ editToken: "t", mapID: "M", words });
    render(<SendToServers layer="L1" />);
    expect(screen.queryByLabelText("Name")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Send to Servers/ }));
    const name = await screen.findByLabelText<HTMLInputElement>("Name");
    expect(name.value).toBe("tiles.test");
    fireEvent.change(name, { target: { value: " Aerial " } });
    fireEvent.blur(name);
    await waitFor(() => expect(edit).toHaveBeenCalledWith("S", { name: "Aerial" }));
    fireEvent.click(screen.getByRole("button", { name: "globe" }));
    await waitFor(() => expect(edit).toHaveBeenLastCalledWith("S", { symbol: "globe" }));
  });

  // 4684 a refusal is shown in the phone's words and the button stays to ask again
  it("keeps the button when the phone refuses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Server replied 404", { status: 409 })),
    );
    useViewer.setState({ editToken: "t", mapID: "M" });
    render(<SendToServers layer="L1" />);
    fireEvent.click(screen.getByRole("button", { name: /Send to Servers/ }));
    await waitFor(() => expect(useViewer.getState().servers).toBeNull());
    await waitFor(() => expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByRole("button").textContent).not.toContain("Added");
  });

  // 4684 with no map open nothing is asked
  it("asks nothing without a map", async () => {
    const fetcher = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    useViewer.setState({ editToken: "t", mapID: null });
    render(<SendToServers layer="L1" />);
    fireEvent.click(screen.getByRole("button", { name: /Send to Servers/ }));
    await waitFor(() => expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false));
    expect(fetcher).not.toHaveBeenCalled();
  });

  // 4684 the iCloud site offers no servers, so no button is drawn there
  it("draws nothing where the target keeps no servers", () => {
    vi.spyOn(backend, "offers").mockReturnValue(false);
    render(<SendToServers layer="L1" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
