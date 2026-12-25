import { describe, expect, it } from "vitest";
import { type Route, mapOf, pathOf, readRoute } from "./route";

// 30 every screen of the redesign's address table, read and written back.
const TABLE: [string, Route][] = [
  ["/", { screen: "home" }],
  ["/maps", { screen: "maps" }],
  ["/maps/M1", { screen: "map", map: "M1" }],
  ["/maps/M1/style/S2", { screen: "map", map: "M1", style: "S2" }],
  ["/maps/M1/layers", { screen: "map", map: "M1", panel: "layers" }],
  ["/maps/M1/search/Hlavn%C3%A1%20stanica", { screen: "search", map: "M1", text: "Hlavná stanica" }],
  ["/maps/M1/place/L1/F9", { screen: "place", map: "M1", layer: "L1", feature: "F9" }],
  ["/maps/M1/edit/layers", { screen: "edit", map: "M1", tab: "layers" }],
  // 366 an opened layer and its part have a page of their own; a layer may be called anything
  ...(["general", "styling", "details", "data"] as const).map((part): [string, Route] => [
    `/maps/M1/edit/layers/L1/${part}`,
    { screen: "edit", map: "M1", tab: "layers", layer: "L1", part },
  ]),
  [
    "/maps/M1/edit/layers/a%2Fb%20%C4%8D/data",
    { screen: "edit", map: "M1", tab: "layers", layer: "a/b č", part: "data" },
  ],
  ["/maps/M1/edit/general", { screen: "edit", map: "M1", tab: "general" }],
  ["/maps/M1/edit/styling", { screen: "edit", map: "M1", tab: "styling" }],
  ["/maps/M1/edit/styling/S2", { screen: "edit", map: "M1", tab: "styling", style: "S2" }],
  ["/maps/M1/edit/sharing", { screen: "edit", map: "M1", tab: "sharing" }],
  ["/maps/M1/edit/offline", { screen: "edit", map: "M1", tab: "offline" }],
  ["/maps/M1/layers/L1/details", { screen: "details", map: "M1", layer: "L1" }],
  // 260 the layer's pictures have a page of their own
  ["/maps/M1/layers/L1/assets", { screen: "assets", map: "M1", layer: "L1" }],
  ["/new", { screen: "home", modal: { kind: "new" } }],
  ["/maps/M1/layers/new/tile", { screen: "map", map: "M1", modal: { kind: "add", source: "tile" } }],
  ["/maps/M1/layers/new/server", { screen: "map", map: "M1", modal: { kind: "add", source: "server" } }],
  ["/maps/M1/layers/new/builtin", { screen: "map", map: "M1", modal: { kind: "add", source: "builtin" } }],
  ["/maps/M1/layers/new/file", { screen: "map", map: "M1", modal: { kind: "add", source: "file" } }],
  ["/data/layers", { screen: "data", tab: "layers" }],
  ["/data/servers", { screen: "data", tab: "servers" }],
  ["/data/regions", { screen: "data", tab: "regions" }],
  ["/servers", { screen: "servers" }],
  ["/servers/S1/layers", { screen: "servers", server: "S1", part: "layers" }],
  ["/servers/S1/general", { screen: "servers", server: "S1", part: "general" }],
  ["/servers/S1/sharing", { screen: "servers", server: "S1", part: "sharing" }],
  // 186 a server's own layer page, an empty id and a directory's service kept in one segment
  ["/servers/S1/layers/0%40", { screen: "servers", server: "S1", part: "layers", layer: { layer: "0" } }],
  ["/servers/S1/layers/%40", { screen: "servers", server: "S1", part: "layers", layer: { layer: "" } }],
  [
    "/servers/S1/layers/1%40https%3A%2F%2Fgis.test%2FBase%2FMapServer",
    {
      screen: "servers",
      server: "S1",
      part: "layers",
      layer: { layer: "1", service: "https://gis.test/Base/MapServer" },
    },
  ],
  // 135 the phone's saved places, and the one open
  ["/saved", { screen: "saved" }],
  ["/saved/6F1E2A10-0000-4000-8000-0000000000A1", { screen: "saved", id: "6F1E2A10-0000-4000-8000-0000000000A1" }],
  ["/settings", { screen: "settings" }],
  ["/unlock/7Q4K29", { screen: "unlock", key: "7Q4K29" }],
];

describe("readRoute and pathOf", () => {
  it.each(TABLE)("%s both ways", (path, route) => {
    expect(readRoute(path)).toEqual(route);
    expect(pathOf(route)).toBe(path);
  });

  it("reads unknown and broken paths as home", () => {
    for (const path of ["/mapsx", "/web/app/x.js", "/%E0%A4%A", "/unlock", "/unlock/"]) {
      expect(readRoute(path)).toEqual({ screen: "home" });
    }
  });

  it("fills in what a partial path leaves out", () => {
    // 101 the Data page opens on its layers, as the design's W4 does (148: it had opened on its maps)
    expect(readRoute("/data")).toEqual({ screen: "data", tab: "layers" });
    // 148 W4 lost its Maps tab, so the old address opens on Layers
    expect(readRoute("/data/maps")).toEqual({ screen: "data", tab: "layers" });
    expect(readRoute("/data/nothing")).toEqual({ screen: "data", tab: "layers" });
    expect(readRoute("/maps/M1/edit")).toEqual({ screen: "edit", map: "M1", tab: "layers" });
    // 366 a layer without its part, or with one the page has not, opens on General
    const general = { screen: "edit", map: "M1", tab: "layers", layer: "L1", part: "general" };
    expect(readRoute("/maps/M1/edit/layers/L1")).toEqual(general);
    expect(readRoute("/maps/M1/edit/layers/L1/")).toEqual(general);
    expect(readRoute("/maps/M1/edit/layers/L1/colours")).toEqual(general);
    expect(pathOf({ screen: "edit", map: "M1", tab: "layers", layer: "L1" })).toBe("/maps/M1/edit/layers/L1/general");
    expect(pathOf({ screen: "edit", map: "M1", tab: "general", layer: "L1" })).toBe("/maps/M1/edit/general");
    expect(readRoute("/maps/M1/edit/colours")).toEqual({ screen: "edit", map: "M1", tab: "layers" });
    expect(readRoute("/maps/M1/style")).toEqual({ screen: "map", map: "M1" });
    expect(readRoute("/maps/M1/place/L1")).toEqual({ screen: "map", map: "M1" });
    expect(readRoute("/maps/M1/search")).toEqual({ screen: "map", map: "M1" });
    expect(readRoute("/maps/M1/elsewhere")).toEqual({ screen: "map", map: "M1" });
    expect(readRoute("/servers/S1")).toEqual({ screen: "servers", server: "S1", part: "layers" });
    expect(pathOf({ screen: "servers", server: "S1" })).toBe("/servers/S1/layers");
  });

  it("ignores a trailing slash, a query and the camera", () => {
    expect(readRoute("/maps/M1/")).toEqual({ screen: "map", map: "M1" });
    expect(readRoute("/maps/")).toEqual({ screen: "maps" });
    expect(readRoute("/maps/M1?edit=1#14/48.1/17.1")).toEqual({ screen: "map", map: "M1" });
    expect(readRoute("/index.html")).toEqual({ screen: "home" });
  });

  it("encodes and decodes each segment once", () => {
    const route: Route = { screen: "search", map: "a/b", text: "50% off?#" };
    expect(pathOf(route)).toBe("/maps/a%2Fb/search/50%25%20off%3F%23");
    expect(readRoute(pathOf(route))).toEqual(route);
    expect(readRoute("/maps/M1/search/%2541")).toEqual({ screen: "search", map: "M1", text: "%41" });
  });

  it("names the map a route draws", () => {
    expect(mapOf({ screen: "edit", map: "M1", tab: "general" })).toBe("M1");
    expect(mapOf({ screen: "maps" })).toBeUndefined();
  });
});

// 31 only the redesign's addresses are read; an old query is ignored.
describe("old addresses", () => {
  it("reads the page's own address with an old query as home", () => {
    expect(readRoute("/?map=M1&style=S2")).toEqual({ screen: "home" });
    expect(readRoute("/?edit=7Q4K29")).toEqual({ screen: "home" });
  });
});

// 36 the site is served under any path; every address carries it, and reading drops it
describe("a base path", () => {
  it.each(TABLE)("%s under /editor both ways", (path, route) => {
    const based = path === "/" ? "/editor/" : "/editor" + path;
    expect(pathOf(route, "/editor")).toBe(based);
    expect(readRoute(based, "/editor")).toEqual(route);
  });

  it("reads the base itself as home, and a path outside it as home", () => {
    expect(readRoute("/editor", "/editor")).toEqual({ screen: "home" });
    expect(readRoute("/editorial/maps", "/editor")).toEqual({ screen: "home" });
  });

  it("adds nothing for the phone, which serves the page at its root", () => {
    expect(pathOf({ screen: "maps" })).toBe("/maps");
    expect(readRoute("/maps")).toEqual({ screen: "maps" });
  });
});
