import { describe, expect, it } from "vitest";
import { groundID } from "./ground";
import type { Route } from "./route";
import { standingRoute } from "./standing-route";
import type { LayerOptions, OptionSection, Portable } from "./types";

const MAP = "6F1E2A10-0000-4000-8000-000000000001";
const ground = groundID(MAP);
const portable: Portable = {
  id: MAP,
  name: "Tatras",
  stack: ["L1", "OLD", ground].map((id) => ({ id, name: id, isEnabled: true })),
};
const section = (more: object) => ({ title: "", footnote: "", ...more }) as OptionSection;
const styling = section({ kind: "choice", part: "styling" });
const data = section({ kind: "text", part: "data" });
const details = section({ kind: "details", part: "styling", layout: { sections: [] } });
const optionsOf = (id: string, ...sections: OptionSection[]) => ({ layers: [{ id, sections }] }) as LayerOptions;

const list: Route = { screen: "edit", map: MAP, tab: "layers" };
const onPart = (part: string, layer = "L1") => ({ ...list, layer, part }) as Route;
const inside = (screen: "details" | "assets", layer = "L1"): Route => ({ screen, map: MAP, layer });

// 366 an address naming what is not there opens the nearest page that is
describe("standingRoute", () => {
  const full = optionsOf("L1", styling, data, details);
  it.each<[string, Route, LayerOptions | null, Route]>([
    ["a layer that is gone", onPart("data", "gone"), full, list],
    ["the ground, which has no settings", onPart("general", ground), full, list],
    ["the Details of a layer that is gone", inside("details", "gone"), null, list],
    ["the pictures of a layer that is gone", inside("assets", "gone"), null, list],
    ["a Data part the layer lacks", onPart("data"), optionsOf("L1", styling), onPart("general")],
    ["a Details part the layer lacks", onPart("details"), optionsOf("L1", data), onPart("general")],
    ["a part of an older phone's single column", onPart("styling"), optionsOf("L1", section({})), onPart("general")],
    ["the Details of a layer without any", inside("details"), optionsOf("L1", data), onPart("general")],
    ["the pictures of a layer without a layout", inside("assets"), optionsOf("L1", data), onPart("general")],
  ])("moves %s", (_, route, options, nearest) => {
    expect(standingRoute(route, { portable, options, mayEdit: true })).toEqual(nearest);
  });

  it.each<[string, Route, LayerOptions | null]>([
    ["a part the layer offers", onPart("data"), full],
    ["an id in the other case", onPart("styling", "l1"), full],
    ["an address without its part", { ...list, layer: "L1" }, full],
    ["a part while the options are read", onPart("data"), null],
    ["a part of a layer the options do not list yet", onPart("data", "OLD"), full],
    ["Details with a layout", inside("details"), full],
    ["pictures while the options are read", inside("assets"), null],
    ["Edit map itself", list, full],
    ["Edit map's General", { screen: "edit", map: MAP, tab: "general" }, full],
  ])("keeps %s", (_, route, options) => {
    expect(standingRoute(route, { portable, options, mayEdit: true })).toBe(route);
  });

  it("opens the map for a browser that may not edit it, and leaves the other pages alone", () => {
    const asked = { portable, options: null, mayEdit: false };
    for (const route of [list, onPart("data"), inside("details"), inside("assets")]) {
      expect(standingRoute(route, asked)).toEqual({ screen: "map", map: MAP });
    }
    const map: Route = { screen: "map", map: MAP, style: "S" };
    expect(standingRoute(map, asked)).toBe(map);
    const place: Route = { screen: "place", map: MAP, layer: "gone", feature: "F" };
    expect(standingRoute(place, asked)).toBe(place);
  });

  it("reads a map without layers as holding none", () => {
    expect(standingRoute(onPart("data"), { portable: { id: MAP, name: "" }, options: null, mayEdit: true })).toEqual(
      list,
    );
  });
});
