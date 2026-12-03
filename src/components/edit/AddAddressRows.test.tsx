import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import { ENGLISH } from "@/lib/words";
import { resetViewer, useViewer } from "@/store/viewer";
import { AddLayer, addSources, wholeTitle } from "./AddLayer";

const portable = { id: "M", name: "Tatras" };
const seed = () => useViewer.setState({ mapID: "M", editToken: "t", portable });

beforeEach(() => {
  resetViewer();
  vi.restoreAllMocks();
});
afterEach(cleanup);

const typed = (value: string) => {
  const field = document.querySelector("input[type=url]") as HTMLInputElement;
  fireEvent.change(field, { target: { value } });
};

describe("Add layer's address rows", () => {
  // 241 the rows sit where the app lists them: WMS and WMTS after Tile URL, files after API
  it("lists WMS and WMTS after Tile URL and the file rows after the API rows", () => {
    vi.spyOn(backend, "offers").mockReturnValue(true);
    const sources = addSources();
    expect(sources.slice(sources.indexOf("tile"), sources.indexOf("tile") + 3)).toEqual(["tile", "wms", "wmts"]);
    expect(sources.indexOf("geojson")).toBe(sources.indexOf("stations") + 1);
    expect(sources.indexOf("archive")).toBe(sources.indexOf("geojson") + 1);
  });

  // 241 the site reads neither by kind nor fetches files, so it offers none of them
  it("leaves the rows out where they are not offered", () => {
    vi.spyOn(backend, "offers").mockImplementation((feature) => feature === "addLayer");
    expect(addSources()).toEqual(["tile"]);
  });

  // 241 the whole file says its size when the server tells it
  it("names the whole file's size", () => {
    expect(wholeTitle(ENGLISH, null)).toBe("Download the whole file");
    expect(wholeTitle(ENGLISH, 2_500_000)).toBe("Download the whole file · 2.5 MB");
  });

  // 241 TestFlight AH1E's WMS row reads any address as a WMS, then lists its layers
  it("reads a WMS address by its kind and adds the ticked layers by it", async () => {
    seed();
    const read = vi.spyOn(backend, "readAddress").mockResolvedValue({
      ok: true,
      value: { kind: "layers", title: "Geology", rows: [{ id: "rocks", title: "Rocks" }] },
    } as never);
    const add = vi.spyOn(backend, "addServiceLayers").mockResolvedValue({ ok: true, value: portable } as never);
    render(<AddLayer source="wms" />);
    typed("https://maps.example.org/ows");
    fireEvent.click(document.getElementById("readService")!);
    await waitFor(() => expect(document.querySelector("[data-service-layer=rocks]")).toBeTruthy());
    expect(read).toHaveBeenCalledWith("https://maps.example.org/ows", "wms");
    fireEvent.click(document.querySelector("[data-service-layer=rocks]")!);
    fireEvent.click(document.getElementById("addServiceLayers")!);
    await waitFor(() => expect(add).toHaveBeenCalledWith("M", "https://maps.example.org/ows", ["rocks"], "wms"));
  });

  // 241 TestFlight ABcj's GeoJSON row downloads straight away
  it("downloads a GeoJSON by its address", async () => {
    seed();
    const add = vi.spyOn(backend, "addFileAddress").mockResolvedValue({ ok: true, value: portable } as never);
    render(<AddLayer source="geojson" />);
    typed("https://example.org/huts.geojson");
    fireEvent.click(document.getElementById("fileFirstStep")!);
    await waitFor(() => expect(add).toHaveBeenCalledWith("M", "https://example.org/huts.geojson", "geojson"));
  });

  // 241 a .pmtiles address offers the whole file with its size, or only the tiles in view
  it("reads an archive first and offers the whole file or the tiles in view", async () => {
    seed();
    vi.spyOn(backend, "lookAddress").mockResolvedValue({
      ok: true,
      value: { kind: "pmtiles", bytes: 84_000_000, streams: true },
    });
    const stream = vi.spyOn(backend, "addTiles").mockResolvedValue({ ok: true, value: portable } as never);
    render(<AddLayer source="archive" />);
    typed("https://tiles.example.org/area.pmtiles");
    fireEvent.click(document.getElementById("fileFirstStep")!);
    await waitFor(() => expect(screen.getByText("Download the whole file · 84 MB")).toBeTruthy());
    fireEvent.click(document.getElementById("fileInView")!);
    await waitFor(() => expect(stream).toHaveBeenCalledWith("M", "https://tiles.example.org/area.pmtiles"));
  });

  // 241 an MBTiles archive cannot stream, so only the whole file is offered
  it("offers only the whole file for an MBTiles archive", async () => {
    seed();
    vi.spyOn(backend, "lookAddress").mockResolvedValue({
      ok: true,
      value: { kind: "mbtiles", bytes: null, streams: false },
    });
    const add = vi.spyOn(backend, "addFileAddress").mockResolvedValue({ ok: true, value: portable } as never);
    render(<AddLayer source="archive" />);
    typed("https://tiles.example.org/area.mbtiles");
    fireEvent.click(document.getElementById("fileFirstStep")!);
    await waitFor(() => expect(document.getElementById("fileWhole")).toBeTruthy());
    expect(document.getElementById("fileInView")).toBeNull();
    fireEvent.click(document.getElementById("fileWhole")!);
    await waitFor(() => expect(add).toHaveBeenCalledWith("M", "https://tiles.example.org/area.mbtiles", "archive"));
  });
});
