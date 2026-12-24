import { describe, expect, it } from "vitest";
import { candidates, degrees, namesAPosition, orderNamed, orderOf, pairOf, placeOf } from "./position";
import type { APIReading } from "./types";

const one = (positionKey: string, positionOrder: string | null = null): APIReading => ({
  itemsPath: "",
  spelling: "position",
  latitudeKey: "",
  longitudeKey: "",
  positionKey,
  positionOrder,
});
const two = (spelling = "decimal"): APIReading => ({
  itemsPath: "",
  spelling,
  latitudeKey: "a",
  longitudeKey: "o",
  positionKey: "",
});

describe("where the first point lands", () => {
  // 339 one key: a text reads latitude first, a list longitude first, past ±90 settles it
  it.each([
    ["47.49, 19.05", null, { lat: 47.49, lon: 19.05 }],
    ["47.49;19.05", "longitudeFirst", { lat: 19.05, lon: 47.49 }],
    [["19.05", "47.49"], null, { lat: 47.49, lon: 19.05 }],
    [[19.05, 47.49, 120], "latitudeFirst", { lat: 19.05, lon: 47.49 }],
    ["151.2, -33.8", null, { lat: -33.8, lon: 151.2 }],
    ["90 180", null, { lat: 90, lon: 180 }],
    ["48°30'N 17°30'W", null, { lat: 48.5, lon: -17.5 }],
    ["91, 181", null, null],
    ["47.49", null, null],
    ["north, south", null, null],
    ["", null, null],
    [[1], null, null],
    [true, null, null],
    [null, null, null],
  ])("reads %j", (value, order, place) => {
    expect(placeOf({ p: value }, one("p", order))).toEqual(place);
  });

  // 339 two keys, decimal or degrees; a missing key or item places nothing
  it("reads two keys", () => {
    expect(placeOf({ a: "47,5", o: 19 }, two())).toEqual({ lat: 47.5, lon: 19 });
    expect(placeOf({ a: "33°30'S", o: "70°15'W" }, two("degreesMinutesSeconds"))).toEqual({ lat: -33.5, lon: -70.25 });
    expect(placeOf({ a: 1 }, two())).toBeNull();
    expect(placeOf({ a: 91, o: 0 }, two())).toBeNull();
    expect(placeOf(undefined, two())).toBeNull();
    expect(placeOf({ p: "1,2" }, one(""))).toBeNull();
  });

  // 339 what a degrees text reads as
  it("reads degrees", () => {
    expect([degrees("-12.5"), degrees("S 10"), degrees("x")]).toEqual([-12.5, -10, Number.NaN]);
  });

  // 339 the keys offered are those that place the first point, else every text or list key
  it("offers the keys that place the first point", () => {
    const answer = [{ name: "a", latLng: ["47", "19"], at: "47, 19", n: 3 }];
    expect(candidates(answer, one(""))).toEqual(["at", "latLng"]);
    expect(candidates([{ name: "a", tags: ["x"], n: 3 }], one(""))).toEqual(["name", "tags"]);
    expect(candidates([], one(""))).toEqual([]);
  });

  // 339 the pair, the order a key's name says and the one read now
  it("names the pair and the order", () => {
    expect([pairOf(two()), pairOf(one("p")), pairOf({ ...two(), latitudeKey: " " })]).toEqual(["a, o", "", ""]);
    expect([namesAPosition(two()), namesAPosition(one(" "))]).toEqual([true, false]);
    expect(["latLng", "x.lon_lat", "lngLat", "where"].map(orderNamed)).toEqual([
      "latitudeFirst",
      "longitudeFirst",
      "longitudeFirst",
      null,
    ]);
    expect(orderOf(one("p"), { p: [1, 2] })).toBe("longitudeFirst");
    expect(orderOf(one("p"), { p: "1,2" })).toBe("latitudeFirst");
    expect(orderOf(one("p", "latitudeFirst"), { p: [1, 2] })).toBe("latitudeFirst");
  });
});
