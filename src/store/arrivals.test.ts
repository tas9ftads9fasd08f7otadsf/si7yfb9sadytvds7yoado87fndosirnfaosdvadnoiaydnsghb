import { beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "@backend";
import type { Feature } from "@/backend/types";
import type { SharedMap } from "@/lib/types";
import { ENGLISH } from "@/lib/words";
import {
  addressArrived,
  addressIn,
  arrivalRefusal,
  fileArrived,
  forgetArrival,
  sourceOf,
  takeFile,
  takesArrivals,
  useArrival,
} from "./arrivals";
import { resetViewer, useViewer } from "./viewer";

const map: SharedMap = { id: "a", name: "Tatras", layers: [] };
const show = (more: Partial<SharedMap> = {}, editToken: string | null = "t") =>
  useViewer.setState({
    standing: "admitted",
    route: { screen: "map", map: "a" },
    mapID: "a",
    editToken,
    device: { name: "iPad", maps: [{ ...map, ...more }] },
  });
const file = new File(["{}"], "huts.geojson");

beforeEach(() => {
  resetViewer();
  forgetArrival();
  document.body.innerHTML = "";
  history.replaceState(null, "", "/");
});

// 344 only a lone web address is one: text around it is something else someone pasted
describe("addressIn", () => {
  it.each([
    ["https://t.test/{z}/{x}/{y}.png", "https://t.test/{z}/{x}/{y}.png"],
    ["  http://192.168.1.2:8080/wms\n", "http://192.168.1.2:8080/wms"],
    ["https://{s}.t.test/{z}/{x}/{y}", "https://{s}.t.test/{z}/{x}/{y}"],
    ["HTTPS://T.TEST/a", "HTTPS://T.TEST/a"],
    ["https://mapy.test/Kováčová", "https://mapy.test/Kováčová"],
    ["", null],
    ["https://", null],
    ["https:///a", null],
    ["see https://t.test", null],
    ["https://t.test https://u.test", null],
    ["https://t.test/a\nhttps://t.test/b", null],
    ["ftp://t.test/a", null],
    ["javascript:alert(1)", null],
    ["file:///etc/passwd", null],
    ["t.test/a", null],
  ])("reads %j as %j", (text, address) => {
    expect(addressIn(text)).toBe(address);
  });
});

// 344 the part Add layer opens at; what no part names goes to Tile URL, which asks what it is
describe("sourceOf", () => {
  it.each([
    ["https://t.test/{z}/{x}/{y}.png", "tile"],
    ["https://t.test/tiles.json", "tile"],
    ["https://t.test", "tile"],
    ["https://t.test/arcgis/rest/services/A/MapServer", "tile"],
    ["https://t.test/ows?SERVICE=WMS&REQUEST=GetCapabilities", "wms"],
    ["https://t.test/ows?request=GetCapabilities&service=wmts#top", "wmts"],
    ["https://t.test/1.0.0/WMTSCapabilities.xml", "wmts"],
    ["https://t.test/ows?service=WMS&bbox={bbox-epsg-3857}", "tile"],
    ["https://t.test/ows?service=WMSX", "tile"],
    ["https://t.test/huts.GeoJSON?v=2", "geojson"],
    ["https://t.test/area.pmtiles", "archive"],
    ["https://t.test/area.mbtiles#a", "archive"],
    ["https://t.test/find?file=a.pmtiles", "tile"],
  ])("opens %s at %s", (address, source) => {
    expect(sourceOf(address)).toBe(source);
  });

  it("opens Tile URL where the target has no part for the kind", () => {
    vi.spyOn(backend, "offers").mockImplementation((each: Feature) => each === "addLayer");
    for (const address of ["https://t.test/a.pmtiles", "https://t.test/a.geojson", "https://t.test/?service=wms"])
      expect(sourceOf(address)).toBe("tile");
  });
});

describe("an arrival", () => {
  // 344 the file waits for Add layer's file part, which takes it once
  it("opens Add layer with a dropped file, handed over once", () => {
    show();
    fileArrived(file);
    expect(useViewer.getState().addingPackages).toBe(true);
    expect(useArrival.getState().source).toBe("file");
    expect(takeFile()).toBe(file);
    expect(takeFile()).toBeNull();
  });

  // 344 a second one while the window is open fills it anew rather than closing it
  it("keeps the window open for the next one", () => {
    show();
    addressArrived("https://t.test/a");
    const { count } = useArrival.getState();
    addressArrived("https://t.test/b.pmtiles");
    expect(useViewer.getState().addingPackages).toBe(true);
    expect(useArrival.getState()).toMatchObject({ count: count + 1, source: "archive", file: null });
  });

  // 344 a phone from before roles and locks sends neither, and may be edited
  it.each([
    ["a guest", {}, null, ENGLISH.arrivalNeedsEdit],
    ["a map shared to look at", { role: "view" as const }, "t", ENGLISH.arrivalReadOnly],
    ["a locked map", { isLocked: true }, "t", ENGLISH.arrivalLocked],
    ["a map shared to edit", { role: "edit" as const, isLocked: false }, "t", null],
    ["an older phone's map", {}, "t", null],
  ])("is answered on %s in words", (_, more, token, said) => {
    show(more, token);
    expect(arrivalRefusal("addFile")).toBe(said);
    fileArrived(file);
    addressArrived("https://t.test/a");
    expect(useViewer.getState().addingPackages).toBe(said == null);
    expect(useViewer.getState().notice).toBe(said);
    if (said) expect(takeFile()).toBeNull();
  });

  it("says so where the target adds no files", () => {
    show();
    vi.spyOn(backend, "offers").mockReturnValue(false);
    fileArrived(file);
    expect(useViewer.getState().notice).toBe(ENGLISH.notOnSite);
    expect(useViewer.getState().addingPackages).toBe(false);
  });

  it("is let go where no map is on screen or another window stands over it", () => {
    show();
    expect(takesArrivals()).toBe(true);
    for (const route of [{ screen: "settings" }, { screen: "maps" }, { screen: "data", tab: "layers" }] as const) {
      useViewer.setState({ route });
      expect(takesArrivals()).toBe(false);
    }
    show();
    useViewer.setState({ standing: "waiting" });
    expect(takesArrivals()).toBe(false);
    show();
    useViewer.setState({ mapID: "gone" });
    expect(takesArrivals()).toBe(false);
    show();
    document.body.innerHTML = "<dialog open></dialog>";
    expect(takesArrivals()).toBe(false);
    fileArrived(file);
    expect(useViewer.getState().addingPackages).toBe(false);
    useViewer.setState({ addingPackages: true });
    expect(takesArrivals()).toBe(true);
  });
});
