import { describe, expect, it } from "vitest";
import type { APIReading, WeatherCardSpec } from "./types";
import {
  cardNames,
  isNetworkKey,
  isStationNetwork,
  readingNoStations,
  readingStations,
  shownKey,
  stationShown,
  storedKey,
  valueWritten,
  withKey,
  withUnit,
} from "./weather";

const station = (id: string, properties: Record<string, unknown>) => ({
  type: "Feature",
  id,
  geometry: { type: "Point", coordinates: [11.1, 47.2, 1850] },
  properties,
});

const plain: APIReading = {
  itemsPath: "features",
  spelling: "position",
  latitudeKey: "",
  longitudeKey: "",
  positionKey: "geometry.coordinates",
  nameKey: "name",
};

describe("weather stations", () => {
  // 234 Add layer › API offered a station network's keys to map, where the app reads stations
  it("reads an answer as a station network as the core's StationNetwork.isNetwork does", () => {
    const network = {
      type: "FeatureCollection",
      features: [
        station("43dd7dc6-62ae-b649-09f9-877cdd59adf6", { name: "Norderbergalm", LT: -3.5, HS: "145", HSD24: 12 }),
        station("b", { name: "Proviantdepot", OFT: -50.5 }),
        station("c", { name: "Silent" }),
      ],
    };
    expect(isStationNetwork(network)).toBe(true);
    expect(isStationNetwork({ features: [station("a", { name: "A" }), station("b", { temp: 3 })] })).toBe(false);
    expect(isStationNetwork({ features: [{ id: "a", properties: { LT: 1 } }] })).toBe(false);
    expect(isStationNetwork({ features: [] })).toBe(false);
    expect(isStationNetwork([station("a", { LT: 1 })])).toBe(false);
    expect([isNetworkKey("N24"), isNetworkKey("HSD72"), isNetworkKey("NAME"), isNetworkKey("WG_BOE")]).toEqual([
      true,
      true,
      false,
      true,
    ]);
  });

  // 234 the reading the phone adds, as StationShown.reading(over:) sets it
  it("sets a reading to show stations, and takes it back off", () => {
    const read = readingStations(
      { ...plain, refreshSeconds: 600, stations: { shown: "humidity", weekSeries: "w" } },
      "wind",
    );
    expect(read).toMatchObject({
      nameKey: "riki_name",
      colourKey: "riki_color",
      headingKey: "riki_heading",
      refreshSeconds: 600,
      keepsLastAnswer: true,
      stations: { shown: "wind", weekSeries: "w" },
    });
    // 242 as often as stations send, as the core's StationShown.refreshSeconds
    expect(readingStations(plain, "snowDepth")).toMatchObject({ headingKey: null, refreshSeconds: 600 });
    expect(stationShown(read)).toBe("wind");
    expect(stationShown(plain)).toBeNull();
    expect(readingNoStations(read)).toMatchObject({ stations: null, nameKey: null, colourKey: null });
  });

  // 234 the settings page sets a key and a unit as the app's DetailWeatherCardSettings does
  it("places a new key in the card's order, drops a cleared one and stores the usual unit as none", () => {
    const order = ["airTemperature", "snowDepth", "windSpeed"];
    const card: WeatherCardSpec = {
      values: [
        { quantity: "airTemperature", key: "temp" },
        { quantity: "windSpeed", key: "wind" },
      ],
    };
    const added = withKey(card, "snowDepth", "snow", order);
    expect(added.values.map((value) => value.quantity)).toEqual(order);
    expect(withKey(added, "snowDepth", " ", order).values.map((value) => value.key)).toEqual(["temp", "wind"]);
    const kelvin = withUnit(card, "airTemperature", "K", "°C");
    expect(kelvin.values[0]).toEqual({ quantity: "airTemperature", key: "temp", unit: "K" });
    expect(withUnit(kelvin, "airTemperature", "°C", "°C").values[0]).toEqual({
      quantity: "airTemperature",
      key: "temp",
    });
    expect(cardNames({ values: [{ quantity: "snowTemperature40cm", key: "TS" }] }, order)).toEqual([
      ...order,
      "snowTemperature40cm",
    ]);
    expect([storedKey(" {LT} "), storedKey("{a} {b}"), shownKey("LT"), shownKey(null)]).toEqual([
      "LT",
      "{a} {b}",
      "{LT}",
      "",
    ]);
  });

  // 234 the tap card writes a value as the app does
  it("writes a value in its unit", () => {
    const line = (quantity: string, value: number, unit: string) => ({ quantity, value, unit, doubtful: false });
    expect(valueWritten(line("airTemperature", -3.54, "°C"))).toBe(
      `${(-3.5).toLocaleString(undefined, { minimumFractionDigits: 1 })} °C`,
    );
    expect(valueWritten(line("snowChange24h", 12, "cm"))).toBe("+12 cm");
    expect(valueWritten(line("windDirection", 270, "°"))).toBe("270°");
  });
});
