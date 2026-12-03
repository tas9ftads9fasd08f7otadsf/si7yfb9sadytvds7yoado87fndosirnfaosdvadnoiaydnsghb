import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { APIRead, APIReading } from "@/lib/types";
import { resetViewer } from "@/store/viewer";
import { STATION_EXAMPLE } from "./AddLayer";
import { StationsLayer } from "./StationsLayer";

const plain: APIReading = {
  itemsPath: "features",
  spelling: "position",
  latitudeKey: "",
  longitudeKey: "",
  positionKey: "geometry.coordinates",
  nameKey: "name",
};
const station = (id: string, properties: Record<string, unknown>) => ({
  type: "Feature",
  id,
  geometry: { type: "Point", coordinates: [11.1, 47.2, 1850] },
  properties,
});
const fake = vi.hoisted(() => ({ answer: null as unknown }));
vi.mock("@backend", async (original) => {
  const phone = await original<typeof import("@/targets/phone/backend")>();
  return { backend: { ...phone.backend, readAPI: async () => fake.answer } };
});
const read = (answer: unknown): APIRead => ({
  reading: plain,
  paths: ["features"],
  keys: [],
  points: 2,
  name: "ogd",
  said: "",
  answer,
});

beforeEach(() => resetViewer());
afterEach(cleanup);

describe("Weather stations' own page", () => {
  // 245 TestFlight ABrh: the row opened the API page, its connection and key mapping
  it("asks only the network's address, prefilled with LWD Tirol's", () => {
    render(<StationsLayer start={STATION_EXAMPLE} />);
    expect((document.getElementById("stationsAddress") as HTMLInputElement).value).toBe(STATION_EXAMPLE);
    expect(document.getElementById("readStations")).not.toBeNull();
    for (const id of ["apiParts", "apiCard", "apiCookies", "apiItemsPath"])
      expect(document.getElementById(id)).toBeNull();
  });

  // 245 read, it counts the stations and asks what they show, then Add
  it("shows the stations found and what they show", async () => {
    const network = {
      type: "FeatureCollection",
      features: [station("a", { LT: -3, HS: "145" }), station("b", { LT: 1 })],
    };
    fake.answer = { ok: true, value: read(network) };
    render(<StationsLayer start={STATION_EXAMPLE} />);
    await act(async () => fireEvent.click(document.getElementById("readStations")!));
    expect(document.getElementById("stationsFound")?.textContent).toContain("2");
    expect(document.getElementById("apiStations")).not.toBeNull();
    expect(document.getElementById("addStations")).not.toBeNull();
  });

  // 245 an address that is no network says so, and offers no Add
  it("says when the address is no station network", async () => {
    fake.answer = { ok: true, value: read({ features: [station("a", { name: "A" })] }) };
    render(<StationsLayer start="https://example.invalid/places.json" />);
    await act(async () => fireEvent.click(document.getElementById("readStations")!));
    expect(document.getElementById("stationsNotNetwork")).not.toBeNull();
    expect(document.getElementById("addStations")).toBeNull();
  });
});
